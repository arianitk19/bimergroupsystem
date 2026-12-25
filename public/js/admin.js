/* =====================================================================
   Paneli i administratorit — mbikeqyrja e plote.
   Shtate pamje: Sot (dita ne kohe reale), Terreni (gjendja e secilit
   terren ne te gjitha rajonet), Porosite (te gjitha, me kompetencen e
   kthimit ne pritje), Problemet e terrenit, Perdoruesit, Raportet dhe
   Cilesia.
   "Sot" degjon ndryshimet e `visits` dhe `orders` permes Realtime, keshtu
   qe nuk ka nevoje per rifreskim me dore.
   ===================================================================== */
import { sb } from './core/sb.js';
import { etiketaEKategorise, lidhjaEFotos } from './core/problemet.js';
import { renderAgjent } from './agjent.js';
import { el, setBusy, showAlert, hideAlert, escapeHtml,
         emriIDites, ditaJavës, dataPaVit, ora, njesia, iso, gabim} from './core/ui.js';
import { viewRaportet } from './core/raportet.js';

const ROLE_SQ = { super_admin:'Administrator', menaxher:'Menaxher',
                  agjent:'Agjent', distributor:'Distributor' };
let lidhurPerMasen = false, masaKoha = null;
const PAMJET = [
  { id: 'pulsi',       etiketa: 'Sot' },
  { id: 'terreni',     etiketa: 'Terreni' },
  { id: 'porosite',    etiketa: 'Porositë' },
  { id: 'problemet',   etiketa: 'Problemet' },
  { id: 'perdoruesit', etiketa: 'Përdoruesit' },
  { id: 'raportet',    etiketa: 'Raporte' },
  { id: 'cilesia',     etiketa: 'Cilësia' },
  { id: 'historiku',   etiketa: 'Historiku' }
];

/* Emrat shqip te gjendjeve te porosise (enum-i u riemertua ne migrimin 17). */
const STATUS_SQ = {
  ne_pritje:     'në pritje',
  ne_distribuim: 'në distribuim',
  e_dorezuar:    'e dorëzuar',
  e_paderguar:   'nuk u dorëzua'
};

/* Nenfiltrat e porosive per administratorin. */
const POROSITE = [
  { id: 'pritje',    etiketa: 'Në pritje',    status: 'ne_pritje' },
  { id: 'distribuim',etiketa: 'Në distribuim',status: 'ne_distribuim' },
  { id: 'mbyllura',  etiketa: 'Të mbyllura',  status: null }
];
let filtriPorosive = 'pritje';

/* Tri raportet. Kolonat dhe perkthimi i rreshtit jane ketu, keshtu qe
   tabela, eksporti dhe printimi perdorin te njejtin pershkrim. */

let view, profile, pamja = 'pulsi', seria = 0, kanali = null, rifresko = null;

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
      <div class="tabs tabs--rrjeta" role="tablist" aria-label="Kategoritë e mbikëqyrjes">
        <span class="tabs__shenja" aria-hidden="true"></span>
        ${PAMJET.map(p => `<button role="tab" type="button" data-v="${p.id}"
            id="tab-${p.id}" tabindex="${p.id === pamja ? '0' : '-1'}"
            aria-selected="${p.id === pamja}"><span class="tabs__fjala">${
              escapeHtml(p.etiketa)}</span><span class="tabs__numer" data-n="${p.id}" hidden></span></button>`).join('')}
      </div>
    </div>
    <div class="alert" id="al" role="alert" hidden></div>
    <div id="out"><div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div></div>`;

  const butonat = [...view.querySelectorAll('[data-v]')];

  function zgjidh(b, nga_tastiera) {
    if (pamja === b.dataset.v) return;
    pamja = b.dataset.v;
    butonat.forEach(x => {
      const i = x.dataset.v === pamja;
      x.setAttribute('aria-selected', String(i));
      x.tabIndex = i ? 0 : -1;
    });
    if (nga_tastiera) b.focus();
    b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    vendosShenjen();
    hap();
  }

  butonat.forEach(b => b.addEventListener('click', () => zgjidh(b)));

  /* Nje shirit kategorish pa tastiere nuk eshte mjet pune: Njomza duhet
     te kaloje mes gjashte kategorive me shigjeta, pa e leshuar tastieren. */
  view.querySelector('.tabs').addEventListener('keydown', (e) => {
    const i = butonat.findIndex(x => x.dataset.v === pamja);
    let j = null;
    if (e.key === 'ArrowRight') j = (i + 1) % butonat.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + butonat.length) % butonat.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = butonat.length - 1;
    if (j === null) return;
    e.preventDefault();
    zgjidh(butonat[j], true);
  });

  vendosShenjen();
  numrat();

  /* Kur ndryshon gjeresia — rrotullimi i telefonit, ose kalimi nga
     telefoni ne desktop — shenja duhet te rillogaritet, perndryshe
     mbetet nen kategorine e gabuar. */
  if (!lidhurPerMasen) {
    lidhurPerMasen = true;
    window.addEventListener('resize', () => {
      clearTimeout(masaKoha);
      masaKoha = setTimeout(vendosShenjen, 120);
    });
  }
}


/* Shenja rreshqet nen kategorine e hapur ne vend qe te kerceje: levizja
   tregon nga ku erdhe dhe ku je, dhe ne nje shirit me gjashte kategori
   kjo kursen nje moment orientimi çdo here. */
function vendosShenjen() {
  const tabs = view && view.querySelector('.tabs');
  if (!tabs) return;
  const sh = tabs.querySelector('.tabs__shenja');
  const ak = tabs.querySelector('[aria-selected="true"]');
  if (!sh || !ak) return;
  sh.style.width = ak.offsetWidth + 'px';
  sh.style.transform = `translateX(${ak.offsetLeft}px)`;
  sh.style.opacity = '1';

  /* Ne telefon shiriti i skedave rreshqet anash, pra skeda e zgjedhur
     mund te rrije jashte buzes — e zgjedhur, dhe e padukshme. Sillet ne
     pamje. Kur skedat rrine ne rrjete (ekran i gjere, ose pak skeda),
     nuk ka çfare te rreshqase dhe kjo nuk ben asgje. */
  if (tabs.scrollWidth > tabs.clientWidth + 1) {
    const r = ak.getBoundingClientRect(), rt = tabs.getBoundingClientRect();
    if (r.left < rt.left + 4 || r.right > rt.right - 4) {
      /* block:'nearest' e ndalon faqen te kerceje vertikalisht: pa te,
         sjellja e nje skede ne pamje e rreshqet gjithe faqen. */
      ak.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
    }
  }
}

/* Numrat mbi kategorite. Nje shirit qe vetem naviguon nuk thote asgje;
   ky i thote Njomzes para se te klikoje se ku ka pune qe pret: porosi
   pa marre, llogari pa krijuar, dublikate pa vendosur. */
async function numrat() {
  const vendos = (id, n) => {
    const el2 = view && view.querySelector(`[data-n="${id}"]`);
    if (!el2) return;
    if (n > 0) { el2.textContent = n > 99 ? '99+' : String(n); el2.hidden = false; }
    else { el2.hidden = true; }
  };

  const [porosi, llogari, cilesi, probleme] = await Promise.all([
    sb.rpc('distributor_orders', { p_status: 'ne_pritje' }),
    sb.rpc('account_plan_status'),
    sb.rpc('data_quality'),
    /* head:true e kthen vetem numrin, pa rreshtat — numri rri mbi skede
       edhe kur administratorja nuk e ka hapur fare listen. */
    sb.from('problems').select('id', { count: 'exact', head: true })
      .is('resolved_at', null)
  ]);

  if (!porosi.error)  vendos('porosite', (porosi.data || []).length);
  if (!llogari.error) vendos('perdoruesit', (llogari.data || []).filter(x => !x.ka_llogari).length);
  if (!probleme.error) vendos('problemet', probleme.count || 0);
  if (!cilesi.error) {
    const q = (cilesi.data && cilesi.data[0]) || {};
    vendos('cilesia', (q.grupe_dublikate ?? q.dublikate ?? 0));
  }
}

function hap() {
  largoKanalin();
  el('#live').hidden = pamja !== 'pulsi';
  if (pamja === 'pulsi')       return viewPulsi();
  if (pamja === 'terreni')     return viewTerreni();
  if (pamja === 'porosite')    return viewPorosite();
  if (pamja === 'problemet')   return viewProblemet();
  if (pamja === 'perdoruesit') return viewPerdoruesit();
  if (pamja === 'cilesia')     return viewCilesia();
  if (pamja === 'historiku')   return viewHistoriku();
  return viewRaportet(el('#out'));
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
  rifresko = setTimeout(() => { if (pamja === 'pulsi') viewPulsi(); numrat(); }, 900);
}

/* ---------------------------------------------------------- terreni */
/* Pamja e menaxherit, por pa kufi rajoni: day_overview() eshte security
   invoker dhe RLS-ja e super adminit i hap te gjitha terrenet. Keshtu
   Njomza sheh ne te njejten kohe cfare po ndodh ne secilin rajon. */
async function viewTerreni() {
  const out = el('#out'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);
  out.innerHTML = '<div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div>';

  const { data, error } = await sb.rpc('day_overview');
  if (imja !== seria) return;
  if (error) { out.innerHTML = ''; return showAlert(al, gabim(error)); }
  if (!data || !data.length) {
    out.innerHTML = '<p class="empty">Asnjë terren nuk ka ende plane.</p>';
    return;
  }

  const tot = data.reduce((a, t) => ({
    pika: a.pika + t.pika, bere: a.bere + t.vizituar_sot,
    hapur: a.hapur + t.hapur_tani, porosi: a.porosi + t.porosi_sot
  }), { pika:0, bere:0, hapur:0, porosi:0 });

  let html = `<div class="sum">
      <div class="sum__cell"><b>${tot.bere}</b><span>vizita sot</span></div>
      <div class="sum__cell"><b>${tot.porosi}</b><span>porosi sot</span></div>
      <div class="sum__cell"><b>${tot.hapur}</b><span>të hapura tani</span></div>
      <div class="sum__cell"><b>${tot.pika}</b><span>pika gjithsej</span></div>
    </div><ul class="terr">`;

  let rajon = null;
  for (const t of data) {
    if (t.region_name !== rajon) {
      rajon = t.region_name;
      html += `<li class="terr__rajon">${escapeHtml(rajon)}</li>`;
    }
    const perq = t.pika ? Math.round(t.vizituar_sot / t.pika * 100) : 0;
    html += `<li class="terr__row"><button type="button"
        data-t="${t.territory_id}" data-emri="${escapeHtml(t.territory_name)}">
        <span class="terr__body">
          <span class="terr__name">${escapeHtml(t.territory_name)}</span>
          <span class="terr__meta">${njesia(t.plane,'plan','plane')} · ${njesia(t.pika,'pikë','pika')}${
            t.hapur_tani ? ' · <b class="st--o2">' + t.hapur_tani + ' vizitë e hapur</b>' : ''}</span>
          <span class="terr__bar"><span style="width:${perq}%"></span></span>
        </span>
        <span class="terr__n">${t.vizituar_sot}/${t.pika}</span>
      </button></li>`;
  }
  out.innerHTML = html + '</ul>';

  out.querySelectorAll('button[data-t]').forEach(b =>
    b.addEventListener('click', () => planetETerrenit(b.dataset.t, b.dataset.emri)));
}

/* Hapja e nje terreni: planet e tij, dhe pastaj lista e dites pike per
   pike. Kjo eshte hallka qe i mungonte Njomzes — numrat i kishte, por
   jo se kush e vizitoi cilen pike dhe ne çfare ore. */
async function planetETerrenit(terrId, emri) {
  const out = el('#out'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);
  out.innerHTML = '<div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div>';

  const { data, error } = await sb.from('route_plans')
    .select('id, original_title, workday, sheet_order')
    .eq('territory_id', terrId)
    .order('workday').order('sheet_order');

  if (imja !== seria) return;
  if (error) { out.innerHTML = ''; return showAlert(al, gabim(error)); }

  let html = `<button class="kthe" id="kthehu" type="button">← Të gjitha terrenet</button>
    <h2 class="nen">${escapeHtml(emri)}</h2><ul class="plans">`;
  let dita = null;
  for (const pl of (data || [])) {
    if (pl.workday !== dita) {
      dita = pl.workday;
      html += `<li class="plans__day">${escapeHtml(emriIDites(dita))}</li>`;
    }
    html += `<li><button type="button" data-p="${pl.id}">
        <span>${escapeHtml(pl.original_title)}</span></button></li>`;
  }
  if (!data || !data.length) html += '<li class="empty">Asnjë plan për këtë terren.</li>';
  out.innerHTML = html + '</ul>';

  el('#kthehu').addEventListener('click', () => { pamja = 'terreni'; skelet(); hap(); });
  out.querySelectorAll('button[data-p]').forEach(b =>
    b.addEventListener('click', () => hapPlanin(b.dataset.p, terrId, emri)));
}

/* Lista e dites e atij plani, e njejta pamje qe sheh agjenti — keshtu
   Njomza e sheh terrenin tamam ashtu si e ka pare ai qe e punoi. */
function hapPlanin(planId, terrId, emri) {
  renderAgjent(view, profile, {
    planId,
    onBack: () => { skelet(); planetETerrenit(terrId, emri); }
  });
}

/* --------------------------------------------------------- porosite */
/* Distributori i ekzekuton porosite; administratori i mbikeqyr te gjitha
   dhe ka nje kompetence qe distributori nuk e ka: kthimin ne pritje. */
async function viewPorosite() {
  const out = el('#out'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);

  out.innerHTML = `<div class="seg seg--raport">
      ${POROSITE.map(f => `<button type="button" data-f="${f.id}"
         aria-pressed="${f.id === filtriPorosive}">${escapeHtml(f.etiketa)}</button>`).join('')}
    </div>
    <div id="lstp"><div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div></div>`;

  out.querySelectorAll('[data-f]').forEach(b =>
    b.addEventListener('click', () => {
      if (filtriPorosive === b.dataset.f) return;
      filtriPorosive = b.dataset.f;
      viewPorosite();
    }));

  const f = POROSITE.find(x => x.id === filtriPorosive);
  const { data, error } = await sb.rpc('distributor_orders',
    f.status ? { p_status: f.status } : {});
  if (imja !== seria) return;

  const box = el('#lstp');
  if (!box) return;
  if (error) { box.innerHTML = ''; return showAlert(al, gabim(error)); }

  let lista = data || [];
  if (!f.status) lista = lista.filter(o => o.status === 'e_dorezuar'
                                        || o.status === 'e_paderguar');

  if (!lista.length) {
    box.innerHTML = '<p class="empty">Asnjë porosi në këtë gjendje.</p>';
    return;
  }

  let html = '<ul class="lst">';
  for (const o of lista) {
    const urgjente = o.urgency === 'urgjente';
    const ku = [o.territory_name, o.plan_title].filter(Boolean).map(escapeHtml).join(' · ');
    html += `<li class="ord${urgjente ? ' ord--urgjente' : ''}" data-o="${o.order_id}">
      <div class="ord__top">
        <span class="ord__name">${escapeHtml(o.client_name || '(pa emër)')}</span>
        ${urgjente ? '<span class="flamur">urgjente</span>' : ''}
      </div>
      ${o.note ? `<div class="ord__note">${escapeHtml(o.note)}</div>` : ''}
      ${o.undelivered_reason ? `<div class="ord__arsye">${escapeHtml(o.undelivered_reason)}</div>` : ''}
      <div class="ord__fund">
        <span class="ord__ku">${ku}${ku ? ' · ' : ''}${escapeHtml(STATUS_SQ[o.status] || o.status)}</span>
        <span class="ord__act">${o.status !== 'ne_pritje'
          ? '<button class="act act--quiet" data-kthe="1">Kthe në pritje</button>' : ''}</span>
      </div>
    </li>`;
  }
  box.innerHTML = html + '</ul>';

  box.querySelectorAll('[data-kthe]').forEach(b =>
    b.addEventListener('click', () => kthejePorosine(b, b.closest('.ord').dataset.o)));
}

async function kthejePorosine(btn, orderId) {
  const al = el('#al');
  hideAlert(al);
  setBusy(btn, true, '…');
  try {
    const { error } = await sb.rpc('set_order_status',
      { p_order_id: orderId, p_status: 'ne_pritje', p_reason: null });
    if (error) throw error;
    await viewPorosite();
    numrat();
  } catch (e) {
    setBusy(btn, false, 'Kthe në pritje');
    showAlert(al, gabim(e));
  }
}

/* ------------------------------------------------------- perdoruesit */
async function viewPerdoruesit() {
  const out = el('#out'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);
  out.innerHTML = '<div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div>';

  const [{ data: ps, error }, { data: rajonet }, { data: plani }] = await Promise.all([
    sb.from('profiles')
      .select('id, username, first_name, last_name, role, region_id, is_active, must_change_password')
      .order('role').order('username'),
    sb.from('regions').select('id, name').order('name'),
    sb.rpc('account_plan_status')
  ]);
  if (imja !== seria) return;
  if (error) { out.innerHTML = ''; return showAlert(al, gabim(error)); }

  const emriRajonit = Object.fromEntries((rajonet || []).map(r => [r.id, r.name]));

  /* Personat e planifikuar qe ende s'kane llogari: pa ta, Njomza nuk kishte
     nga t'ia niste — profili lind vetem pasi llogaria te krijohet. */
  const paLlogari = (plani || []).filter(x => !x.ka_llogari);

  let html = `<p class="udhezim">Fjalëkalimi që vendos këtu shkon drejt e te Supabase
    dhe ruhet i koduar — nuk kalon nëpër bazën e të dhënave dhe nuk ruhet askund si tekst.
    Punëtori detyrohet ta ndërrojë në hyrjen e parë, prandaj ti nuk e di kurrë
    fjalëkalimin e tij përfundimtar.</p>`;

  if (paLlogari.length) {
    html += `<h2 class="grup">Pa llogari ende</h2><ul class="usr">`;
    for (const x of paLlogari) {
      const emri = [x.first_name, x.last_name].filter(Boolean).join(' ') || x.username;
      html += `<li class="usr__row usr__row--re">
        <span class="usr__body">
          <span class="usr__name">${escapeHtml(emri)}</span>
          <span class="usr__meta">${escapeHtml(x.username)} · ${
            escapeHtml(ROLE_SQ[x.role] || x.role)}${
            x.region_name ? ' · ' + escapeHtml(x.region_name) : ''}</span>
        </span>
        <span class="usr__act">
          <button class="act" data-krijo="${escapeHtml(x.username)}"
            data-emri="${escapeHtml(emri)}">Krijo llogarinë</button>
        </span>
      </li>`;
    }
    html += `</ul>`;
  }

  html += `<h2 class="grup">Llogaritë ekzistuese</h2><ul class="usr">`;
  let roli = null;
  for (const u of (ps || [])) {
    if (u.role !== roli) {
      roli = u.role;
      html += `<li class="usr__rol">${escapeHtml(ROLE_SQ[roli] || roli)}</li>`;
    }
    const emri = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username;
    /* Agjenti pa rajon nuk sheh asgje: 0 plane, 0 terrene. Menaxherja
       pa rajon i sheh te 57 planet dhe te 26 terrenet — kjo u ndryshua
       kur menaxheret moren pamje te plote mbi gjithçka, dhe ky
       paralajmerim mbeti pas. Pra ai i thoshte administratores se Edona
       nuk sheh asgje, ndersa Edona i sheh te gjitha. Nje panel qe
       gabon per lejet eshte me keq se nje panel qe hesht. */
    const paRajon = !u.region_id && u.role === 'agjent';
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
          data-on="${u.is_active}">${u.is_active ? 'Çaktivizo' : 'Aktivizo'}</button>
        <button class="act" data-rivendos="${escapeHtml(u.username)}"
          data-emri="${escapeHtml(emri)}">Rivendos fjalëkalimin</button>
        <button class="act act--rrezik" data-fshi="${u.id}"
          data-emri="${escapeHtml(emri)}">Fshi</button>`}
      </span>
    </li>`;
  }
  out.innerHTML = html + '</ul>';

  out.querySelectorAll('[data-fshi]').forEach(b =>
    b.addEventListener('click', () => fshiLlogarine(b)));

  out.querySelectorAll('[data-krijo]').forEach(b =>
    b.addEventListener('click', () => kerkoFjalekalim(b, 'krijo', b.dataset.krijo, b.dataset.emri)));
  out.querySelectorAll('[data-rivendos]').forEach(b =>
    b.addEventListener('click', () => kerkoFjalekalim(b, 'rivendos', b.dataset.rivendos, b.dataset.emri)));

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

/* Fshirja kerkon dy klikime, jo nje dritare: dritaret e shfletuesit i
   klikon njeriu pa i lexuar. Klikimi i pare e kthen butonin ne pyetje
   dhe i jep 4 sekonda kohe per te hequr dore. */
async function fshiLlogarine(btn) {
  const al = el('#al');
  hideAlert(al);

  if (btn.dataset.gati !== '1') {
    btn.dataset.gati = '1';
    btn.textContent = 'Konfirmo';
    btn.classList.add('act--konfirmo');
    clearTimeout(btn._koha);
    btn._koha = setTimeout(() => {
      btn.dataset.gati = '';
      btn.textContent = 'Fshi';
      btn.classList.remove('act--konfirmo');
    }, 4000);
    return;
  }

  clearTimeout(btn._koha);
  setBusy(btn, true, '…');
  try {
    const { error } = await sb.rpc('admin_delete_user', { p_id: btn.dataset.fshi });
    if (error) throw error;
    await viewPerdoruesit();
    numrat();
    showAlert(al, `Llogaria e ${btn.dataset.emri} u fshi.`, 'ok');
    setTimeout(() => hideAlert(al), 3000);
  } catch (e) {
    btn.dataset.gati = '';
    btn.classList.remove('act--konfirmo');
    setBusy(btn, false, 'Fshi');
    showAlert(al, gabim(e));
  }
}

/* ------------------------------------------------- fjalekalimet ------ */
/* Fjalekalimi nuk kalon kurre neper kete kod drejt bazes: shkon nga kjo
   fushe drejt e te funksioni "llogarite" ne Supabase, ku ruhet i koduar.
   Celesi service_role qe e ben kete rri atje dhe nuk e sheh shfletuesi. */
function kerkoFjalekalim(btn, veprimi, username, emri) {
  const rresht = btn.closest('.usr__row');
  const kutia  = btn.parentElement;
  const ruaj   = kutia.innerHTML;

  kutia.innerHTML = `<span class="pwd">
      <input type="password" class="pwd__in" autocomplete="new-password"
        placeholder="Fjalëkalimi i parë" aria-label="Fjalëkalimi për ${escapeHtml(emri)}">
      <button class="act" data-ok="1">${veprimi === 'krijo' ? 'Krijo' : 'Rivendos'}</button>
      <button class="act act--quiet" data-anulo="1">Anulo</button>
    </span>`;

  const fusha = kutia.querySelector('.pwd__in');
  fusha.focus();

  kutia.querySelector('[data-anulo]').addEventListener('click', () => { kutia.innerHTML = ruaj; lidhRadhen(rresht); });
  const nis = () => derqoFjalekalimin(kutia, fusha, veprimi, username, emri, ruaj, rresht);
  kutia.querySelector('[data-ok]').addEventListener('click', nis);
  fusha.addEventListener('keydown', (e) => { if (e.key === 'Enter') nis(); });
}

async function derqoFjalekalimin(kutia, fusha, veprimi, username, emri, ruaj, rresht) {
  const al = el('#al');
  hideAlert(al);
  const fjalekalimi = fusha.value;
  if (fjalekalimi.length < 6) { fusha.focus(); return showAlert(al, 'Fjalëkalimi duhet së paku 6 shenja.'); }

  const btn = kutia.querySelector('[data-ok]');
  setBusy(btn, true, '…');
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw new Error('Sesioni mbaroi. Kyçu përsëri.');

    const cfg = window.BIMER_CONFIG;
    const r = await fetch(`${cfg.SUPABASE_URL}/functions/v1/llogarite`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${session.access_token}`
      },
      body: JSON.stringify({ veprimi, username, fjalekalimi })
    });
    const trup = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(trup.gabim || 'Veprimi dështoi.');

    fusha.value = '';
    await viewPerdoruesit();
    numrat();
    showAlert(al, `${emri}: ${trup.mesazhi || 'u krye'} Jepja fjalëkalimin vetëm atij, dhe do t'i kërkohet ta ndërrojë në hyrjen e parë.`, 'ok');
  } catch (e) {
    setBusy(btn, false, veprimi === 'krijo' ? 'Krijo' : 'Rivendos');
    showAlert(al, gabim(e));
  }
}

/* Pas anulimit, butonat e rreshtit duhen rilidhur. */
function lidhRadhen(rresht) {
  if (!rresht) return;
  rresht.querySelectorAll('[data-krijo]').forEach(b =>
    b.addEventListener('click', () => kerkoFjalekalim(b, 'krijo', b.dataset.krijo, b.dataset.emri)));
  rresht.querySelectorAll('[data-rivendos]').forEach(b =>
    b.addEventListener('click', () => kerkoFjalekalim(b, 'rivendos', b.dataset.rivendos, b.dataset.emri)));
  rresht.querySelectorAll('[data-fshi]').forEach(b =>
    b.addEventListener('click', () => fshiLlogarine(b)));
}

/* ---------------------------------------------------------- raportet */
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
      ${/* Pa qeliza mbushese. Mbushja llogaritej per kater shtylla, por ne
           telefon rrjeta ka dy — prandaj ajo vete e krijonte kutine bosh qe
           synonte te shmangte. Tani e fundit ze hapesiren qe mbetet, nga CSS-ja. */''}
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
              ${njesia(r.vizita,'vizitë','vizita')} · ${njesia(r.porosi,'porosi','porosi')}</span>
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


/* ===================================================== problemet e terrenit
   Lista nis me te hapurat, sepse ato jane e vetmja arsye qe kjo skede
   ekziston: nje problem i mbyllur eshte histori, nje i hapur eshte punë
   qe pret. Te mbyllurat rrine nje prekje larg, jo te fshehura.

   Fotoja nuk merret bashke me listen. Kova eshte private dhe çdo foto
   kerkon nje lidhje te veçante te nenshkruar; marrja e tyre qe ne nisje
   do te thoshte dhjetera thirrje per nje liste qe shpesh shihet e
   shpejte. Merret kur administratorja e kerkon. */
let probFiltri = 'hapura';

/* ===================================================================== historiku
   audit_logs mbushej qysh nga dita e pare dhe nuk e lexonte askush. Nje
   gjurme qe nuk shihet eshte nje gjurme qe praktikisht nuk ekziston: ne
   çastin kur dikush pyet "kush ia ndryshoi rolin ketij punetori", pergjigjja
   duhet te jete nje ekran, jo nje kerkese per ndihme teknike.

   RLS e kufizon leximin te administratorja; funksioni eshte invoker pikerisht
   qe ajo kufi te zbatohet, dhe nje prove e mban ate vend. */
/* Emrat e kolonave perkthehen. 'region_id' dhe 'must_change_password' i
   thone diçka atij qe e ka shkruar bazen, jo administratores qe do te dije
   se kujt i ndryshoi rajoni. Nje fushe e panjohur mbetet si eshte: me mire
   nje emer teknik se nje heshtje. */
const FUSHAT = {
  role: 'roli', region_id: 'rajoni', is_active: 'gjendja',
  username: 'përdoruesi', first_name: 'emri', last_name: 'mbiemri',
  must_change_password: 'fjalëkalimi i përkohshëm',
  location_consent_at: 'pëlqimi i lokacionit',
  phone: 'telefoni', email: 'emaili', notes: 'shënimi',
  original_title: 'titulli', workday: 'dita', territory_id: 'terreni',
  display_order: 'renditja'
};
const emriIFushes = (k) => FUSHAT[k] || k;

async function viewHistoriku() {
  const out = el('#out'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);
  out.innerHTML = '<div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div>';

  const { data, error } = await sb.rpc('historiku', { p_limit: 80 });
  if (imja !== seria) return;
  if (error) { out.innerHTML = ''; return showAlert(al, gabim(error)); }

  const rr = data || [];
  if (!rr.length) {
    out.innerHTML = '<p class="udhezim">Ende asnjë ndryshim i regjistruar.</p>';
    return;
  }

  /* Data shkruhet vetem kur nderron dita: nje liste ku çdo rresht perserit
     "25 dhjetor" e ben me te veshtire te shohesh se ku mbaron nje dite. */
  let ditaFundit = null;
  const rreshta = rr.map((r) => {
    const d = new Date(r.kur);
    const dita = iso(d);
    const koka = dita !== ditaFundit
      ? `<li class="hist__dite">${escapeHtml(ditaJavës(d) + ', ' + dataPaVit(d))}</li>` : '';
    ditaFundit = dita;
    const ora = d.toLocaleTimeString('sq', { hour: '2-digit', minute: '2-digit' });
    return koka + `
      <li class="hist__it">
        <div class="hist__kr">
          <span class="hist__kush">${escapeHtml(r.kush || 'sistemi')}</span>
          <span class="hist__ora">${escapeHtml(ora)}</span>
        </div>
        <div class="hist__cka">
          ${escapeHtml(r.veprimi)} ${escapeHtml(r.cfare)}
          <b>${escapeHtml(r.mbi || '—')}</b>
        </div>
        ${r.detaji ? `<div class="hist__det">ndryshoi: ${escapeHtml(
            r.detaji.split(', ').map(emriIFushes).join(', '))}</div>` : ''}
      </li>`;
  }).join('');

  out.innerHTML = `
    <p class="udhezim">Kush e ndryshoi çfarë, dhe kur. Ruhet vetë nga sistemi
       dhe nuk fshihet dot nga brenda aplikacionit.</p>
    <ul class="hist">${rreshta}</ul>`;
}

async function viewProblemet() {
  const out = el('#out'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);
  out.innerHTML = '<div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div>';

  let q = sb.from('problems_view').select('*').order('created_at', { ascending: false });
  if (probFiltri === 'hapura') q = q.is('resolved_at', null);
  const { data, error } = await q.limit(200);
  if (imja !== seria) return;
  if (error) { out.innerHTML = ''; return showAlert(al, gabim(error)); }

  const rr = data || [];
  out.innerHTML = `
    <div class="seg seg--raport" role="tablist" aria-label="Cilat probleme">
      <button type="button" data-f="hapura"
        aria-pressed="${probFiltri === 'hapura'}">Të hapura</button>
      <button type="button" data-f="gjitha"
        aria-pressed="${probFiltri === 'gjitha'}">Të gjitha</button>
    </div>
    ${rr.length === 0
      ? `<p class="udhezim" style="margin-top:18px">${probFiltri === 'hapura'
          ? 'Asnjë problem i hapur. Agjentët nuk kanë shënuar asgjë që pret.'
          : 'Asnjë problem i shënuar deri tani.'}</p>`
      : `<ul class="prbl" style="margin-top:16px">${rr.map(p => rreshtiIProblemit(p)).join('')}</ul>`}`;

  out.querySelectorAll('.seg--raport button').forEach(b =>
    b.addEventListener('click', () => {
      if (probFiltri === b.dataset.f) return;
      probFiltri = b.dataset.f;
      viewProblemet();
    }));

  out.querySelectorAll('[data-foto]').forEach(b =>
    b.addEventListener('click', () => rihapFoton(b, al)));

  out.querySelectorAll('[data-mbyll]').forEach(b =>
    b.addEventListener('click', () => hapMbylljen(b, al)));
}

function rreshtiIProblemit(p) {
  const hapur = !p.resolved_at;
  const d = new Date(p.created_at);
  return `<li class="prbl__it${hapur ? ' prbl__it--hapur' : ''}">
    <div class="prbl__krye">
      <span class="prbl__emri">${escapeHtml(p.client_name || '(pa emër)')}</span>
      ${p.territory_name
        ? `<span class="prbl__terr">${escapeHtml(p.territory_name)}</span>` : ''}
    </div>
    <div class="prbl__ars">${escapeHtml(etiketaEKategorise(p.category))}</div>
    ${p.note ? `<div class="prbl__txt">${escapeHtml(p.note)}</div>` : ''}
    <div class="prbl__meta">${escapeHtml(p.agent_name || 'Agjenti')} ·
      ${escapeHtml(dataPaVit(d))}, ${escapeHtml(ora(d))}${
      p.client_address ? ' · ' + escapeHtml(p.client_address) : ''}</div>
    ${(p.photo_path || hapur)
      ? `<div class="prbl__vep">${p.photo_path
          ? `<button type="button" class="act act--quiet"
               data-foto="${escapeHtml(p.photo_path)}">Shiko foton</button>` : ''}${hapur
          ? `<button type="button" class="act" data-mbyll="${p.id}"
               data-foto2="${escapeHtml(p.photo_path || '')}">Mbylle</button>` : ''}</div>`
      : ''}
    ${hapur ? '' : `<div class="prbl__zgj">${escapeHtml(p.resolution_note || '')}
           <div class="prbl__meta" style="margin-top:4px">Mbyllur nga ${
             escapeHtml(p.resolver_name || '—')}, ${
             escapeHtml(dataPaVit(new Date(p.resolved_at)))}</div></div>`}
  </li>`;
}

/* Mbyllja kerkon nje shenim, dhe shenimi shkruhet aty ku rri problemi —
   jo ne nje flete qe e mbulon. Administratorja duhet ta kete perpara
   syve çfare po mbyll ndersa shkruan se çfare u be. */
function hapMbylljen(btn, al) {
  const kutia = btn.closest('.prbl__it');
  const vendi = btn.closest('.prbl__vep');
  const id = btn.dataset.mbyll;
  const foto = btn.dataset.foto2 || '';

  vendi.innerHTML = `
    <div class="field" style="width:100%;margin:0">
      <label class="field__label" for="mb-${id}">Çfarë u bë?</label>
      <textarea id="mb-${id}" placeholder="p.sh. Folëm me pronarin, rihapet të hënën."></textarea>
    </div>
    <button type="button" class="act act--quiet" data-anulo>Lëre hapur</button>
    <button type="button" class="act" data-ruaj>Mbylle problemin</button>`;

  const txt = vendi.querySelector('textarea');
  txt.focus();

  /* "Lëre hapur" e kthen rreshtin si ishte, butonin e fotos brenda. Pa
     kete, nje administratore qe nis mbylljen dhe heq dore humbet lidhjen
     me foton derisa ta rifreskoje gjithe listen. */
  vendi.querySelector('[data-anulo]').addEventListener('click', () => {
    vendi.innerHTML =
      (foto ? `<button type="button" class="act act--quiet"
                 data-foto="${escapeHtml(foto)}">Shiko foton</button>` : '') +
      `<button type="button" class="act" data-mbyll="${id}"
         data-foto2="${escapeHtml(foto)}">Mbylle</button>`;
    vendi.querySelector('[data-mbyll]').addEventListener('click', (e) =>
      hapMbylljen(e.currentTarget, al));
    const bf = vendi.querySelector('[data-foto]');
    if (bf) bf.addEventListener('click', () => rihapFoton(bf, al));
  });

  const ruaj = vendi.querySelector('[data-ruaj]');
  ruaj.addEventListener('click', async () => {
    const shenim = txt.value.trim();
    if (!shenim) { txt.focus(); return showAlert(al, 'Shkruaj çfarë u bë para se ta mbyllësh.'); }
    hideAlert(al);
    setBusy(ruaj, true, 'Po mbyll…');
    const { error } = await sb.rpc('mbyll_problemin', { p_id: id, p_shenim: shenim });
    if (error) { setBusy(ruaj, false, 'Mbylle problemin'); return showAlert(al, gabim(error)); }
    /* Mbyllja nuk e prek piken: nje klient qe "nuk pranon" sot mund te
       pranoje muajin tjeter, dhe ate vendim e merr administratorja
       veçmas, jo nje buton qe mbyll nje raport. */
    kutia.classList.add('prbl__it--ikën');
    setTimeout(() => { numrat(); viewProblemet(); }, 260);
  });
}


/* Fotoja merret vetem kur kerkohet: kova eshte private dhe çdo foto
   kerkon nje lidhje te veçante te nenshkruar. */
async function rihapFoton(b, al) {
  if (b.closest('.prbl__it').querySelector('.prbl__foto')) return;
  setBusy(b, true, 'Po hapet…');
  const url = await lidhjaEFotos(b.dataset.foto);
  setBusy(b, false, 'Shiko foton');
  if (!url) return showAlert(al, 'Fotoja nuk u hap. Provo sërish.');
  const img = document.createElement('img');
  img.className = 'prbl__foto';
  img.alt = 'Fotoja e problemit';
  img.src = url;
  b.replaceWith(img);
}
