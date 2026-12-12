/* =====================================================================
   Paneli i administratorit.
   Tri pamje: Pulsi (dita ne kohe reale), Perdoruesit dhe Raportet.
   Pulsi degjon ndryshimet e `visits` dhe `orders` permes Realtime, keshtu
   qe nuk ka nevoje per rifreskim me dore.
   ===================================================================== */
import { sb } from './core/sb.js';
import { el, setBusy, showAlert, hideAlert, escapeHtml,
         ditaJavës, dataPaVit, dataGjatë, ora } from './core/ui.js';
import { bejXlsx, shkarko } from './core/xlsx.js';

const PAMJET = [
  { id: 'pulsi',       etiketa: 'Pulsi' },
  { id: 'perdoruesit', etiketa: 'Përdoruesit' },
  { id: 'raportet',    etiketa: 'Raporte' },
  { id: 'cilesia',     etiketa: 'Cilësia' }
];

/* Tri raportet. Kolonat dhe perkthimi i rreshtit jane ketu, keshtu qe
   tabela, eksporti dhe printimi perdorin te njejtin pershkrim. */
const RAPORTET = {
  person: {
    etiketa: 'Sipas personit',
    rpc: 'report_by_person',
    krye: ['Personi','Roli','Ditë pune','Vizita','Pika unike','Të anuluara','Porosi','Minuta'],
    numra: 2,
    rresht: (r) => [r.person_name, ROLE_SQ[r.person_role] || r.person_role || '',
                    r.dite_pune, r.vizita, r.pika_unike, r.te_anuluara, r.porosi, r.minuta_total],
    bosh: 'Asnjë vizitë në këtë interval.'
  },
  terren: {
    etiketa: 'Sipas terrenit',
    rpc: 'report_by_territory',
    krye: ['Terreni','Rajoni','Pika','Të vizituara','Mbulimi %','Vizita','Porosi'],
    numra: 2,
    rresht: (r) => [r.territory_name, r.region_name, r.pika, r.vizituara,
                    r.mbulimi, r.vizita, r.porosi],
    bosh: 'Asnjë terren me pika.'
  },
  pambuluar: {
    etiketa: 'Pa vizitë',
    rpc: 'report_uncovered',
    krye: ['Pika','Adresa','Lloji','Bashkëpunimi','Plani','Terreni','Nr.','Vizita e fundit'],
    numra: 6,
    rresht: (r) => [r.client_name, r.address_text || '', r.type_code || '',
                    r.cooperation || '', r.plan_title || '', r.territory_name || '',
                    r.original_nr ?? '', r.vizita_e_fundit || 'kurrë'],
    bosh: 'Të gjitha pikat janë vizituar në këtë interval.'
  }
};
const ROLE_SQ = { super_admin:'Administrator', menaxher:'Menaxher',
                  agjent:'Agjent', distributor:'Distributor' };

let view, profile, pamja = 'pulsi', seria = 0, kanali = null, rifresko = null;
let llojiRaportit = 'person';

function gabim(e) {
  const m = (e && e.message || '').toLowerCase();
  if (m.includes('failed to fetch') || m.includes('network'))
    return 'Nuk ka lidhje me serverin. Provo përsëri.';
  return (e && e.message) || 'Diçka nuk shkoi. Provo përsëri.';
}

const iso = (d) => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0')
                 + '-' + String(d.getDate()).padStart(2,'0');

function largoKanalin() {
  if (kanali) { try { sb.removeChannel(kanali); } catch (_) {} kanali = null; }
  clearTimeout(rifresko); rifresko = null;
}

/* ------------------------------------------------------------ guacka */
function skelet() {
  view.innerHTML = `
    <div class="bar">
      <div class="bar__row">
        <span class="bar__plan">Mbikëqyrja</span>
        <span class="live" id="live" hidden>drejtpërdrejt</span>
      </div>
      <div class="bar__meta">${escapeHtml(ditaJavës(new Date()))}, ${escapeHtml(dataPaVit(new Date()))}</div>
      <div class="tabs" role="tablist">
        ${PAMJET.map(p => `<button role="tab" type="button" data-v="${p.id}"
            aria-selected="${p.id === pamja}">${escapeHtml(p.etiketa)}</button>`).join('')}
      </div>
    </div>
    <div class="alert" id="al" role="alert" hidden></div>
    <div id="out"><div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div></div>`;

  view.querySelectorAll('[data-v]').forEach(b =>
    b.addEventListener('click', () => {
      if (pamja === b.dataset.v) return;
      pamja = b.dataset.v;
      view.querySelectorAll('[data-v]').forEach(x =>
        x.setAttribute('aria-selected', String(x.dataset.v === pamja)));
      hap();
    }));
}

function hap() {
  largoKanalin();
  el('#live').hidden = pamja !== 'pulsi';
  if (pamja === 'pulsi')       return viewPulsi();
  if (pamja === 'perdoruesit') return viewPerdoruesit();
  if (pamja === 'cilesia')     return viewCilesia();
  return viewRaportet();
}

/* Vlerat e fundit te vizatuara, qe te dallohet cili numer ndryshoi. */
const fundit = {};

/* ------------------------------------------------------------- pulsi */
async function viewPulsi() {
  const out = el('#out'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);

  const [{ data: puls, error: e1 }, { data: hapur, error: e2 }] = await Promise.all([
    sb.rpc('admin_pulse'),
    sb.rpc('open_visits_now')
  ]);
  if (imja !== seria) return;
  if (e1 || e2) { out.innerHTML = ''; return showAlert(al, gabim(e1 || e2)); }

  const p = (puls && puls[0]) || {};
  /* Dy grupe, jo tete kuti te njejta: terreni pergjigjet "a po punohet sot",
     porosite "a po shitet". Jane dy pyetje te ndryshme. */
  const grupet = [
    ['Terreni', [
      [p.vizita_sot ?? 0,        'vizita sot'],
      [p.pika_te_vizituara ?? 0, 'pika të vizituara'],
      [p.agjente_aktive ?? 0,    'persona në punë'],
      [p.minuta_mesatare ?? 0,   'min mesatarisht']
    ]],
    ['Porositë', [
      [p.porosi_sot ?? 0,    'porosi sot'],
      [p.ne_pritje ?? 0,     'në pritje'],
      [p.ne_distribuim ?? 0, 'në distribuim'],
      [p.te_dorezuara ?? 0,  'të dorëzuara']
    ]]
  ];

  let html = grupet.map(([titulli, qelizat]) => `
    <h2 class="grup">${escapeHtml(titulli)}</h2>
    <div class="sum">
      ${qelizat.map(([n, t]) => {
        const ndryshoi = (t in fundit) && fundit[t] !== n;
        fundit[t] = n;
        return `<div class="sum__cell${ndryshoi ? ' sum__cell--ndryshoi' : ''}">`
             + `<b>${n}</b><span>${escapeHtml(t)}</span></div>`;
      }).join('')}
    </div>`).join('')
  + `<h2 class="nen" style="margin-top:26px">Brenda një vizite tani</h2>`;

  if (!hapur || !hapur.length) {
    html += '<p class="det__none">Askush nuk është brenda një vizite në këtë moment.</p>';
  } else {
    html += '<ul class="lst">';
    for (const v of hapur) {
      const gjate = v.minuta > 45;
      const ku = [v.territory_name, v.plan_title].filter(Boolean).map(escapeHtml).join(' · ');
      html += `<li class="row">
        <span class="row__body" style="cursor:default">
          <span class="row__name">${escapeHtml(v.client_name || '(pa emër)')}</span>
          <span class="row__meta">${escapeHtml(v.person_name || ROLE_SQ[v.person_role] || '—')}${
            ku ? ' · ' + ku : ''}</span>
        </span>
        <span class="row__side">
          <span class="tag${gjate ? ' tag--hapur' : ''}">${v.minuta} min</span>
          <span class="tag">${escapeHtml(ora(new Date(v.check_in_at)))}</span>
        </span>
      </li>`;
    }
    html += '</ul>';
  }
  out.innerHTML = html;

  degjo();
}

/* Realtime: çdo ndryshim ne vizita ose porosi e rifreskon pulsin.
   Rifreskimi vonohet pak, qe dhjetë ndryshime te njepasnjeshme te mos
   behen dhjete kerkesa. */
function degjo() {
  if (kanali) return;
  kanali = sb.channel('pulsi-bimer')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'visits' }, cek)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, cek)
    .subscribe();
}

function cek() {
  if (pamja !== 'pulsi') return;
  clearTimeout(rifresko);
  rifresko = setTimeout(() => { if (pamja === 'pulsi') viewPulsi(); }, 900);
}

/* ------------------------------------------------------- perdoruesit */
async function viewPerdoruesit() {
  const out = el('#out'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);
  out.innerHTML = '<div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div>';

  const [{ data: ps, error }, { data: rajonet }] = await Promise.all([
    sb.from('profiles')
      .select('id, username, first_name, last_name, role, region_id, is_active, must_change_password')
      .order('role').order('username'),
    sb.from('regions').select('id, name').order('name')
  ]);
  if (imja !== seria) return;
  if (error) { out.innerHTML = ''; return showAlert(al, gabim(error)); }

  const emriRajonit = Object.fromEntries((rajonet || []).map(r => [r.id, r.name]));

  let html = `<p class="udhezim">Llogaritë e reja krijohen në Supabase, që fjalëkalimi
    të mos kalojë kurrë nëpër këtë ekran. Këtu caktohet roli, rajoni dhe qasja.</p>
    <ul class="usr">`;
  let roli = null;
  for (const u of (ps || [])) {
    if (u.role !== roli) {
      roli = u.role;
      html += `<li class="usr__rol">${escapeHtml(ROLE_SQ[roli] || roli)}</li>`;
    }
    const emri = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username;
    // Agjenti dhe menaxheri pa rajon nuk shohin asgje ne aplikacion.
    const paRajon = !u.region_id && (u.role === 'agjent' || u.role === 'menaxher');
    /* Rreshti yt nuk ka kontrolle: askush nuk duhet ta ndryshoje rolin e vet
       as ta çaktivizoje veten nga ky ekran — nje klikim i rastesishem e mbyll
       panelin e administrimit per veten. */
    const vetja = u.id === profile.id;
    html += `<li class="usr__row${u.is_active ? '' : ' usr__row--off'}" data-u="${u.id}">
      <span class="usr__body">
        <span class="usr__name">${escapeHtml(emri)}</span>
        <span class="usr__meta">${escapeHtml(u.username)}${
          u.region_id ? ' · ' + escapeHtml(emriRajonit[u.region_id] || '') : ''}${
          u.must_change_password ? ' · fjalëkalim i përkohshëm' : ''}${
          paRajon ? ' · <b class="st--x">pa rajon — nuk sheh asgjë</b>' : ''}</span>
      </span>
      <span class="usr__act">${vetja ? `<span class="usr__vetja">llogaria jote</span>` : `
        <select class="roli" data-u="${u.id}" aria-label="Roli i ${escapeHtml(emri)}">
          ${Object.entries(ROLE_SQ).map(([k, v]) => `<option value="${k}"${
            k === u.role ? ' selected' : ''}>${escapeHtml(v)}</option>`).join('')}
        </select>
        <select class="rajon" data-u="${u.id}" aria-label="Rajoni i ${escapeHtml(emri)}">
          <option value="">— pa rajon —</option>
          ${(rajonet || []).map(r => `<option value="${r.id}"${
            r.id === u.region_id ? ' selected' : ''}>${escapeHtml(r.name)}</option>`).join('')}
        </select>
        <button class="act ${u.is_active ? 'act--quiet' : ''}" data-toggle="${u.id}"
          data-on="${u.is_active}">${u.is_active ? 'Çaktivizo' : 'Aktivizo'}</button>`}
      </span>
    </li>`;
  }
  out.innerHTML = html + '</ul>';

  out.querySelectorAll('[data-toggle]').forEach(b =>
    b.addEventListener('click', () => ndryshoAktiv(b)));
  out.querySelectorAll('select.rajon').forEach(s =>
    s.addEventListener('change', () => ruajFushen(s, { region_id: s.value || null }, 'Rajoni u ruajt.')));
  out.querySelectorAll('select.roli').forEach(s =>
    s.addEventListener('change', () => ruajFushen(s, { role: s.value }, 'Roli u ruajt.', true)));
}

async function ndryshoAktiv(btn) {
  const al = el('#al'); hideAlert(al);
  const id = btn.dataset.toggle;
  const po = btn.dataset.on !== 'true';
  const teksti = btn.textContent;
  setBusy(btn, true, '…');
  try {
    const { error } = await sb.from('profiles').update({ is_active: po }).eq('id', id);
    if (error) throw error;
    await viewPerdoruesit();
  } catch (e) {
    setBusy(btn, false, teksti);
    showAlert(al, gabim(e));
  }
}

async function ruajFushen(sel, fusha, mesazhi, rivizato) {
  const al = el('#al'); hideAlert(al);
  sel.disabled = true;
  try {
    const { error } = await sb.from('profiles').update(fusha).eq('id', sel.dataset.u);
    if (error) throw error;
    if (rivizato) { await viewPerdoruesit(); return; }
    showAlert(al, mesazhi, 'ok');
    setTimeout(() => hideAlert(al), 2500);
  } catch (e) {
    showAlert(al, gabim(e));
  } finally {
    sel.disabled = false;
  }
}

/* ---------------------------------------------------------- raportet */
function viewRaportet() {
  const sot = new Date();
  const para7 = new Date(sot); para7.setDate(sot.getDate() - 6);

  el('#out').innerHTML = `
    <div class="seg seg--raport">
      ${Object.entries(RAPORTET).map(([k, r]) =>
        `<button type="button" data-r="${k}" aria-pressed="${k === llojiRaportit}"
          >${escapeHtml(r.etiketa)}</button>`).join('')}
    </div>
    <div class="rng">
      <label class="field__label" for="nga">Nga</label>
      <input id="nga" type="date" value="${iso(para7)}">
      <label class="field__label" for="deri">Deri</label>
      <input id="deri" type="date" value="${iso(sot)}">
      <button class="act" id="gjej" type="button">Shfaq</button>
    </div>
    <div class="shpejt">
      <button class="chip" data-d="0" type="button">Sot</button>
      <button class="chip" data-d="6" type="button">7 ditë</button>
      <button class="chip" data-d="29" type="button">30 ditë</button>
    </div>
    <div id="rez"></div>`;

  el('#gjej').addEventListener('click', raporti);
  el('#out').querySelectorAll('[data-r]').forEach(b =>
    b.addEventListener('click', () => {
      llojiRaportit = b.dataset.r;
      el('#out').querySelectorAll('[data-r]').forEach(x =>
        x.setAttribute('aria-pressed', String(x.dataset.r === llojiRaportit)));
      raporti();
    }));
  el('#out').querySelectorAll('[data-d]').forEach(b =>
    b.addEventListener('click', () => {
      const n = Number(b.dataset.d);
      const d = new Date(); const nga = new Date(); nga.setDate(d.getDate() - n);
      el('#nga').value = iso(nga); el('#deri').value = iso(d);
      raporti();
    }));
  raporti();
}

async function raporti() {
  const rez = el('#rez'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);
  const nga = el('#nga').value, deri = el('#deri').value;
  if (!nga || !deri) return showAlert(al, 'Zgjidh të dyja datat.');
  if (nga > deri)    return showAlert(al, 'Data e parë duhet të jetë para së dytës.');

  const def = RAPORTET[llojiRaportit];
  rez.innerHTML = '<p class="empty">Po llogaritet…</p>';
  const { data, error } = await sb.rpc(def.rpc, { p_nga: nga, p_deri: deri });
  if (imja !== seria) return;
  if (error) { rez.innerHTML = ''; return showAlert(al, gabim(error)); }
  if (!data || !data.length) { rez.innerHTML = `<p class="empty">${escapeHtml(def.bosh)}</p>`; return; }

  const rreshtat = data.map(def.rresht);
  const titulli = def.etiketa + ' · ' + dataGjatë(new Date(nga + 'T00:00:00'))
                + ' – ' + dataGjatë(new Date(deri + 'T00:00:00'));

  rez.innerHTML = `
    <div class="eks">
      <button class="act" id="xls" type="button">Shkarko Excel</button>
      <button class="act act--quiet" id="pdf" type="button">Printo / PDF</button>
      <span class="eks__n">${rreshtat.length} rreshta</span>
    </div>
    <div class="tbl-wrap"><table class="tbl">
      <caption>${escapeHtml(titulli)}</caption>
      <thead><tr>${def.krye.map((h, i) =>
        `<th${i >= def.numra ? ' class="num"' : ''}>${escapeHtml(h)}</th>`).join('')}</tr></thead>
      <tbody>${rreshtat.map(r => `<tr>${r.map((v, i) =>
        `<td${i >= def.numra ? ' class="num"' : ''}>${escapeHtml(v)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;

  el('#xls').addEventListener('click', () => {
    shkarko(bejXlsx(def.krye, rreshtat, def.etiketa),
            `bimer-${llojiRaportit}-${nga}-${deri}.xlsx`);
  });
  el('#pdf').addEventListener('click', () => window.print());
}

/* ---------------------------------------------------------- cilesia */
async function viewCilesia() {
  const out = el('#out'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);
  out.innerHTML = '<div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div>';

  const { data, error } = await sb.rpc('data_quality');
  if (imja !== seria) return;
  if (error) { out.innerHTML = ''; return showAlert(al, gabim(error)); }
  const q = (data && data[0]) || {};

  const qeliza = [
    [q.gjithsej ?? 0,        'pika gjithsej'],
    [q.dublikate ?? 0,       'dublikate'],
    [q.grupe_dublikate ?? 0, 'grupe për rishikim'],
    [q.pa_lloj ?? 0,         'pa lloj'],
    [q.pa_adrese ?? 0,       'pa adresë'],
    [q.pa_koordinata ?? 0,   'pa koordinata'],
    [q.pika_pa_plan ?? 0,    'pa plan']
  ];

  out.innerHTML = `
    <div class="sum sum--8">
      ${qeliza.map(([n, t]) =>
        `<div class="sum__cell"><b>${n}</b><span>${escapeHtml(t)}</span></div>`).join('')}
      ${/* Mbush rreshtin e fundit, qe te mos mbetet nje kuti bosh gri. */''}
      ${'<div class="sum__cell"></div>'.repeat((4 - qeliza.length % 4) % 4)}
    </div>
    <h2 class="nen" style="margin-top:22px">Dublikatat</h2>
    <p class="udhezim">I njëjti emër dy herë brenda një plani. Mund të jenë dy
      dyqane të vërteta, ose një gabim i Excel-it — vendimi është i yti.
      Pikat me vizita të regjistruara nuk largohen.</p>
    <div id="dupe"><div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div></div>`;

  await dublikatet(0);
}

let faqjaDupe = 0;

async function dublikatet(faqe) {
  const box = el('#dupe'), al = el('#al');
  if (!box) return;
  faqjaDupe = Math.max(0, faqe);
  box.innerHTML = '<div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div>';

  const SA = 10;
  const { data, error } = await sb.rpc('duplicate_groups',
    { p_limit: SA, p_offset: faqjaDupe * SA });
  if (error) { box.innerHTML = ''; return showAlert(al, gabim(error)); }
  if (!data || !data.length) {
    box.innerHTML = faqjaDupe === 0
      ? '<p class="det__none">Nuk ka dublikate për rishikim.</p>'
      : '<p class="det__none">Fundi i listës.</p>';
    if (faqjaDupe > 0) {
      box.innerHTML += '<div class="faqe"><button class="act act--quiet" id="para" type="button">← Mbrapa</button></div>';
      el('#para').addEventListener('click', () => dublikatet(faqjaDupe - 1));
    }
    return;
  }

  // Rreshtat vijne te renditur sipas grupit; i ndajme ne kuti.
  const grupe = [];
  for (const r of data) {
    const i = grupe.findIndex(g => g.grup === r.grup);
    if (i === -1) grupe.push({ grup: r.grup, rreshtat: [r] });
    else grupe[i].rreshtat.push(r);
  }

  box.innerHTML = grupe.map(g => `
    <div class="dup">
      <div class="dup__koke">${escapeHtml(g.rreshtat[0].name || '(pa emër)')}
        <span>${escapeHtml(g.rreshtat[0].plan_title || '')}${
          g.rreshtat[0].territory_name ? ' · ' + escapeHtml(g.rreshtat[0].territory_name) : ''}</span>
      </div>
      ${g.rreshtat.map(r => `
        <div class="dup__rresht" data-id="${r.route_plan_client_id}">
          <span class="dup__nr">${r.original_nr ?? '+'}</span>
          <span class="dup__info">
            <span class="dup__adr">${escapeHtml(r.address_text || 'pa adresë')}</span>
            <span class="dup__meta">${escapeHtml(r.type_code || 'pa lloj')} ·
              ${r.vizita} vizita · ${r.porosi} porosi</span>
          </span>
          <span class="dup__act">
            <button class="act act--quiet" data-v="ndryshe" type="button">E ndryshme</button>
            <button class="act act--quiet" data-v="hiq" type="button"
              ${r.vizita > 0 ? 'disabled title="Ka vizita të regjistruara"' : ''}>Largo</button>
          </span>
        </div>`).join('')}
    </div>`).join('') + `
    <div class="faqe">
      ${faqjaDupe > 0 ? '<button class="act act--quiet" id="para" type="button">← Mbrapa</button>' : ''}
      <span class="faqe__n">grupet ${faqjaDupe * SA + 1}–${faqjaDupe * SA + grupe.length}</span>
      <button class="act act--quiet" id="pas" type="button">Tjera →</button>
    </div>`;

  if (el('#para')) el('#para').addEventListener('click', () => dublikatet(faqjaDupe - 1));
  el('#pas').addEventListener('click', () => dublikatet(faqjaDupe + 1));

  box.querySelectorAll('[data-v]').forEach(b =>
    b.addEventListener('click', () => zgjidh(b)));
}

async function zgjidh(btn) {
  const al = el('#al'); hideAlert(al);
  const id = btn.closest('[data-id]').dataset.id;
  const teksti = btn.textContent;
  setBusy(btn, true, '…');
  try {
    const { data, error } = await sb.rpc('resolve_duplicate',
      { p_route_plan_client_id: id, p_vendim: btn.dataset.v });
    if (error) throw error;
    showAlert(al, 'Pika ' + data + '.', 'ok');
    setTimeout(() => hideAlert(al), 2500);
    await viewCilesia();
  } catch (e) {
    setBusy(btn, false, teksti);
    showAlert(al, gabim(e));
  }
}

/* --------------------------------------------------------- hyrja */
export async function renderAdmin(node, prof) {
  largoKanalin();
  view = node; profile = prof; pamja = 'pulsi';
  skelet();
  await hap();
}
