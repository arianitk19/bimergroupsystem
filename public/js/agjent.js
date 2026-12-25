/* =====================================================================
   Paneli i agjentit.
   Dy pamje: zgjedhja e planit dhe lista e dites. Prioriteti eshte telefoni
   dhe sa me pak prekje: nje prekje per Check-in, nje per Check-out.
   ===================================================================== */
import { sb } from './core/sb.js';
import { el, setBusy, showAlert, hideAlert, escapeHtml,
         emriIDites, rendiIDites, rendiISotem, kodiISotem, ditaJavës, iso, dataPaVit, dataGjatë, dataShkurt, ora, fletë, lidhjetEHartes, gabim} from './core/ui.js';
import { provoOseVendos, sa as saNeRadhe, degjo as degjoRadhen, derdh } from './core/radha.js';
import { fletaEProblemit, etiketaEKategorise } from './core/problemet.js';

const PLANI_KEY = 'bimer.plani';

const sv = (d, extra) => '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" '
  + 'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" '
  + 'aria-hidden="true">' + d + '</svg>';
const ICON = {
  plus: sv('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  sort: sv('<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="m3 8 2-2 2 2"/><path d="m3 16 2 2 2-2"/>'),
  grip: sv('<circle cx="9" cy="7" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="9" cy="17" r="1.3"/><circle cx="15" cy="7" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="15" cy="17" r="1.3"/>')
};

let view, profile, plani = null, rreshtat = [], filtri = '';
let onBack = null;   // kur paneli hapet nga menaxheri, kthimi shkon atje
/* Nje veprim ne nje kohe. Pas çdo veprimi lista rivizatohet, keshtu qe nje
   prekje e dyte ne te njejtin vend do te binte mbi nje buton tjeter — p.sh.
   Check-out mbi nje vizite qe sapo u hap. */
let punon = false;
/* Çasti i fundit kur lista u rivizatua. Nje prekje brenda nje çerek sekonde
   pas rivizatimit nuk eshte zgjedhje e agjentit — eshte prekja e dyte e se
   njejtes levizje, qe tani bie mbi nje buton tjeter. Shpërfillet. */
let uVizatua = 0;
/* Hyrja e rreshtave luhet vetem kur lista vjen e re — jo ne çdo rivizatim.
   Rri ketu lart bashke me gjendjen tjeter te modulit: e perdorin tri
   funksione me poshte, dhe nje deklarate nen perdorimin ishte pikerisht
   gabimi qe na kushtoi nje ekran bosh me pare ne kete dosje. */
let listaEre = false;
/* Nxitesi i lokacioneve: kur eshte i ndezur, lista tregon vetem pikat pa
   koordinate. Fiket vete kur nuk mbetet asnje. */
let vetemPaLok = false;
const FRENIM = 400;

/* ------------------------------------------------------------ ndihmes */
const sot = () => dataPaVit(new Date());

function statusLabel(s) {
  return s === 'nderprere' ? 'bashkëpunim i ndërprerë'
       : s === 'jo'        ? 'jo bashkëpunuese'
       : s === 'paplotesuar' ? 'e paplotësuar'
       : '';
}

/* Kater shenjat lexohen nga e vjetra te e reja, si kolonat e datave ne Excel.
   E gjelber = vizite me porosi, e zbrazet = vizite pa porosi,
   e kuqe = vizite e anuluar, gri = s'ka vizite. */
function marksHtml(lastFour) {
  const v = (Array.isArray(lastFour) ? lastFour.slice(0, 4) : []).slice().reverse();
  const fjalë = [];
  let out = '';
  for (let i = 0; i < 4; i++) {
    const x = v[i];
    let kl = '', tekst = 'pa vizitë';
    if (x) {
      if (x.status === 'anuluar') { kl = ' mark--x'; tekst = 'e anuluar'; }
      else if (x.has_order)       { kl = ' mark--v'; tekst = 'me porosi'; }
      else                        { kl = ' mark--p'; tekst = 'pa porosi'; }
    }
    fjalë.push(tekst);
    out += '<span class="mark' + kl + '"></span>';
  }
  return '<span class="marks" role="img" aria-label="Katër vizitat e fundit: '
       + fjalë.join(', ') + '" title="Katër vizitat e fundit: ' + fjalë.join(', ')
       + '">' + out + '</span>';
}


/* ------------------------------------------------- pamja: zgjidh planin */
/* Plani i sotem sipas workday-t, brenda rajonit te agjentes — RLS e kufizon
   vete. Nese dita s'ka plan (fundjava, ose nje rajon pa plan per ate dite),
   kthen null dhe hapet zgjedhesi: me mire nje pyetje se nje rruge e gabuar. */
async function planiISotem() {
  const kodi = kodiISotem();
  if (!kodi) return null;
  const { data, error } = await sb
    .from('route_plans')
    .select('id, sheet_order')
    .eq('workday', kodi)
    .eq('is_active', true)
    .order('sheet_order', { ascending: true })
    .limit(1);
  if (error || !data || !data.length) return null;
  return data[0].id;
}

async function viewPlanPicker() {
  view.innerHTML = `
    <div class="bar">
      <div class="bar__row"><span class="bar__plan">Zgjidh planin e ditës</span></div>
      <div class="bar__meta">Sot është ${escapeHtml(ditaJavës(new Date()))}, ${escapeHtml(sot())}</div>
      <div class="srch">
        <input id="q" type="search" placeholder="Kërko planin…" autocomplete="off"
               autocapitalize="none" spellcheck="false">
      </div>
    </div>
    <div class="alert" id="al" role="alert" hidden></div>
    <div id="out"><div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div></div>`;

  const out = el('#out'), al = el('#al');

  const { data, error } = await sb
    .from('route_plans')
    .select('id, original_title, workday, sheet_order, territories(name, regions(name))')
    .order('sheet_order', { ascending: true });

  if (error) { out.innerHTML = ''; return showAlert(al, gabim(error)); }

  // Dita e sotme e para, pastaj neser e keshtu me radhe; planet pa dite ne
  // fund. Renditja e bazes eshte alfabetike mbi tekstin e dites, qe do te
  // thoshte 'enjte' para 'hane' — pra te merkuren agjenti gjente ne krye
  // planet e se enjtes. Agjenti hap aplikacionin per diten qe ka perpara.
  // Emri "sot" eshte zene nga funksioni i dates ne krye te skedarit.
  // Nje const me te njejtin emer e bllokon ate per gjithe bllokun, edhe
  // me larte, keshtu qe thirrja sot() ne shiritin e siperm plaste me
  // ReferenceError dhe "Ndrysho" nuk hapte asgje.
  const rendiSot = rendiISotem();
  const rradha = (p) => {
    const r = rendiIDites(p.workday);
    return r >= 98 ? 1000 + r : (r - rendiSot + 7) % 7;
  };
  data.sort((x, y) => rradha(x) - rradha(y) || (x.sheet_order || 0) - (y.sheet_order || 0));

  if (!data.length) {
    out.innerHTML = `<p class="empty">Nuk ka asnjë plan të caktuar për ty.<br>
      Administratori duhet të të caktojë rajonin në panelin e përdoruesve.</p>`;
    return;
  }

  /* Numrat e javes merren njehere, jo ne çdo shkronje te kerkimit. Dhe
     shfaqen vetem kur lista nuk eshte e filtruar: kur agjenti po kerkon
     nje plan, ai ka nje qellim ne koke dhe çdo gje tjeter mbi liste e
     largon prej tij. */
  let javaIme = null;
  const shiritiIJaves = () => {
    if (!javaIme) return '';
    const j = javaIme;
    const qeliza = [
      [j.vizita, j.vizita === 1 ? 'vizitë' : 'vizita'],
      [j.pika_unike, j.pika_unike === 1 ? 'pikë' : 'pika'],
      [j.dite_pune, j.dite_pune === 1 ? 'ditë' : 'ditë'],
      [j.porosi, j.porosi === 1 ? 'porosi' : 'porosi']
    ];
    if (j.minuta_mesatare) qeliza.push([j.minuta_mesatare + '′', 'mesatarja']);
    if (j.probleme) qeliza.push([j.probleme, j.probleme === 1 ? 'problem' : 'probleme']);
    return `<section class="java" aria-label="Java ime">
      <h2 class="java__h">Java ime</h2>
      <div class="java__rr">${qeliza.map(([n, t]) =>
        `<div class="java__q"><b>${n}</b><span>${escapeHtml(t)}</span></div>`).join('')}</div>
    </section>`;
  };

  const draw = () => {
    const f = filtri.trim().toLowerCase();
    const lista = f
      ? data.filter(p => (p.original_title + ' ' + (p.territories?.name || '')).toLowerCase().includes(f))
      : data;
    if (!lista.length) { out.innerHTML = '<p class="empty">Asnjë plan nuk përputhet.</p>'; return; }

    let html = (f ? '' : shiritiIJaves()) + '<ul class="plans">', dita = null;
    for (const p of lista) {
      if (p.workday !== dita) {
        dita = p.workday;
        const sotKjo = rendiIDites(dita) === rendiSot;
        html += `<li class="plans__day">${escapeHtml(emriIDites(dita))}${
          sotKjo ? ' <span class="plans__sot">sot</span>' : ''}</li>`;
      }
      const terr = p.territories?.name || '';
      html += `<li><button type="button" data-id="${p.id}">
          <span>${escapeHtml(p.original_title)}</span>
          <span class="plans__n">${escapeHtml(terr)}</span>
        </button></li>`;
    }
    out.innerHTML = html + '</ul>';
    out.querySelectorAll('button[data-id]').forEach(b =>
      b.addEventListener('click', () => hapPlanin(b.dataset.id)));
  };

  el('#q').addEventListener('input', (e) => { filtri = e.target.value; draw(); });
  filtri = ''; draw();

  /* Thirret pas vizatimit te pare, jo para: lista e planeve eshte ajo qe
     i duhet agjentit ne çast, dhe nuk duhet te prese numrat e javes. Kur
     ata mberrijne, rreshti shtohet siper pa e prekur listen. */
  sb.rpc('java_ime', { p_dite: 7 })
    .then(({ data, error }) => {
      if (error || !data || !data[0]) return;
      const j = data[0];
      if (!j.vizita && !j.probleme) return;   // java e pare: asgje per te treguar
      javaIme = j;
      if (!filtri.trim()) draw();
    })
    .catch(() => { /* pa numra: lista punon njesoj */ });
}

function hapPlanin(id) {
  try { localStorage.setItem(PLANI_KEY, id + '|' + iso(new Date())); } catch (_) {}
  filtri = '';
  viewDita(id);
}

/* ------------------------------------------------------ pamja: lista e dites */
async function viewDita(planId) {
  view.innerHTML = `
    <div class="bar">
      <div class="bar__row">
        <span class="bar__plan" id="pName">…</span>
        <button class="bar__swap" id="swap" type="button">${onBack ? 'Kthehu' : 'Ndrysho'}</button>
      </div>
      <div class="bar__meta" id="pMeta">${escapeHtml(sot())}</div>
      <div class="bar__prg">
        <div class="bar__bar"><span class="bar__fill" id="pFill" style="width:0"></span></div>
        <span class="bar__num" id="pNum" aria-label="pika të vizituara sot">0/0</span>
      </div>
      <div class="bar__nen" id="pLok" hidden></div>
      <div class="srch">
        <input id="q" type="search" placeholder="Kërko pikën…" autocomplete="off"
               autocapitalize="none" spellcheck="false">
        <button class="srch__x" id="qx" type="button" aria-label="Pastro" hidden>×</button>
      </div>
      <div class="bar__acts">
        <button class="chip" id="shto" type="button">${ICON.plus} Shto pikë</button>
        <button class="chip" id="rendit" type="button" aria-pressed="false">${ICON.sort} Rendit</button>
      </div>
    </div>
    <div class="alert" id="al" role="alert" hidden></div>
    <div id="out"><div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div></div>
    <div class="hapur" id="hapur" role="status" hidden></div>`;

  el('#shto').addEventListener('click', sheetShtoPike);
  /* Butoni duket i ndezur kur renditja eshte e hapur, pra kushdo e shtyp
     perseri per te dale. Me pare ajo shtypje e rihapte renditjen nga e
     para dhe asgje nuk ndryshonte ne ekran: dalja e vetme ishte "Anulo",
     e varrosur nen 49 rreshta. Tani eshte çeles i vertete. */
  el('#rendit').addEventListener('click', () => {
    if (el('#rendit').classList.contains('chip--on')) mbyllRenditjen();
    else hapRenditjen();
  });

  el('#swap').addEventListener('click', () => {
    if (onBack) { onBack(); return; }
    try { localStorage.removeItem(PLANI_KEY); } catch (_) {}
    plani = null; viewPlanPicker();
  });
  const q = el('#q'), qx = el('#qx');
  if (filtri) { q.value = filtri; qx.hidden = false; }
  q.addEventListener('input', () => {
    filtri = q.value; qx.hidden = !q.value; vizato();
  });
  qx.addEventListener('click', () => { q.value = ''; filtri = ''; qx.hidden = true; vizato(); q.focus(); });

  await ngarko(planId);
}

async function ngarko(planId) {
  const al = el('#al'); hideAlert(al);
  /* Qe ketu e tutje agjentja eshte ne rruge. GPS-i ndizet tani, qe te jete i
     ngrohte kur te arrije te dyqani i pare — jo ne çastin kur shtyp butonin. */
  nisVezhgimin();
  /* Hyrja e rreshtave luhet vetem kur lista vjen e re. Nje rivizatim pas
     check-in-it nuk duhet ta rikthejë te gjithe listen ne levizje — ajo do
     te ishte zhurme, dhe do ta fshihte pikerisht rreshtin qe sapo ndryshoi. */
  listaEre = true;
  vetemPaLok = false;
  if (!onBack) {
    try { localStorage.setItem(PLANI_KEY, planId + '|' + iso(new Date())); } catch (_) {}
  }

  const [{ data: p, error: e1 }, { data: rows, error: e2 }] = await Promise.all([
    sb.from('route_plans')
      .select('id, original_title, workday, territories(name, regions(name))')
      .eq('id', planId).single(),
    sb.rpc('get_route_plan_day', { p_route_plan_id: planId })
  ]);

  if (e1 || e2) {
    el('#out').innerHTML = '';
    // Plani mund te mos i perkase me ketij agjenti: e heqim nga kujtesa.
    try { localStorage.removeItem(PLANI_KEY); } catch (_) {}
    return showAlert(al, gabim(e1 || e2));
  }

  plani = p;
  rreshtat = rows || [];
  el('#pName').textContent = p.original_title;
  const terr = p.territories?.name;
  const rajon = p.territories?.regions?.name;
  el('#pMeta').textContent = [terr, rajon].filter(Boolean).join(' · ') + ' — ' + sot();
  vizato();
}

/* ===================================================================
   Shiriti i vizitës së hapur
   ------------------------------------------------------------------
   Agjentja shtyp Check-in, hyn ne dyqan, flet njezet minuta — dhe kur del,
   rreshti i saj eshte diku mes dyzet e nëntë te tjereve. Duhej ta gjente
   perseri me rreshqitje ose me kerkim, çdo here.

   Tani, sa kohe nje vizite eshte e hapur, shiriti rri poshte ne ekran: emri
   i pikes, sa minuta kane kaluar, dhe mbyllja me nje prekje. Prekja e emrit
   te çon te rreshti. Kur nuk ka vizite te hapur, shiriti nuk ekziston.
   =================================================================== */
let kohaHapur = null;     // {visitId, nisi}
let oraShiritit = null;

function minutat(nisi) {
  const m = Math.max(0, Math.round((Date.now() - nisi) / 60000));
  if (m < 60) return m + ' min';
  return Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
}

/* Butoni ketu thote vetem "Mbyll", jo "Mbyll viziten". Shiriti e emeron
   tashme klientin dhe kohen qe ka kaluar, pra fjalia e plote do te ishte
   perseritje. Dhe kur rreshti i vizites se hapur eshte ne ekran, te dy
   butonat dukeshin njeheresh me te njejtin tekst: dy butona identike per
   te njejten vizite. Kjo nuk u pa kur njeri ishte "Check-out" — shqiperimi
   nuk e krijoi perseritjen, e zbuloi. */
function shiritiHapur() {
  const nyja = el('#hapur');
  if (!nyja) return;
  const r = rreshtat.find(x => x.open_visit_id);

  if (!r) {
    nyja.hidden = true;
    nyja.innerHTML = '';
    kohaHapur = null;
    if (oraShiritit) { clearInterval(oraShiritit); oraShiritit = null; }
    return;
  }

  const kohe = kohaHapur && kohaHapur.visitId === r.open_visit_id
    ? minutat(kohaHapur.nisi) : '…';
  nyja.hidden = false;
  nyja.innerHTML = `
    <button class="hapur__ku" type="button" data-shko="${r.client_id}">
      <span class="hapur__pik" aria-hidden="true"></span>
      <span class="hapur__emri">${escapeHtml(r.name || '')}</span>
      <span class="hapur__koha">${kohe}</span>
    </button>
    <button class="btn hapur__mbyll" type="button"
      data-out="${r.open_visit_id}" data-c="${r.client_id}">Mbyll</button>`;

  nyja.querySelector('[data-shko]').addEventListener('click', () => {
    const rr = el('#out').querySelector(`[data-c="${r.client_id}"]`);
    const rreshti = rr ? rr.closest('.row') : null;
    if (rreshti) rreshti.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
  nyja.querySelector('[data-out]').addEventListener('click',
    () => sheetCheckOut(r.open_visit_id, r.client_id));

  /* Ora e nisjes merret nje here per vizite. Nuk vjen me listen e dites —
     RPC-ja kthen vetem id-ne e vizites se hapur — por nje pyetje e vetme per
     nje rresht nuk kushton, dhe e ben koken e shiritit te vertete. */
  if (!kohaHapur || kohaHapur.visitId !== r.open_visit_id) {
    kohaHapur = { visitId: r.open_visit_id, nisi: Date.now() };
    sb.from('visits').select('check_in_at').eq('id', r.open_visit_id).maybeSingle()
      .then(({ data }) => {
        if (!data || !data.check_in_at) return;
        if (!kohaHapur || kohaHapur.visitId !== r.open_visit_id) return;
        kohaHapur.nisi = new Date(data.check_in_at).getTime();
        const q = nyja.querySelector('.hapur__koha');
        if (q) q.textContent = minutat(kohaHapur.nisi);
      })
      .catch(() => { /* pa ore: shiriti punon njesoj */ });
  }

  if (!oraShiritit) {
    oraShiritit = setInterval(() => {
      const q = nyja.querySelector('.hapur__koha');
      if (q && kohaHapur) q.textContent = minutat(kohaHapur.nisi);
    }, 30000);
  }
}

function vizato() {
  const out = el('#out');
  const f = filtri.trim().toLowerCase();
  let lista = f ? rreshtat.filter(r => (r.name || '').toLowerCase().includes(f)) : rreshtat;
  /* Nxitesi: shfaq vetem pikat qe ende s'kane lokacion. */
  if (vetemPaLok) lista = lista.filter(r => r.latitude == null || r.longitude == null);

  const bere = rreshtat.filter(r => r.done_today).length;
  el('#pFill').style.width = rreshtat.length ? (bere / rreshtat.length * 100) + '%' : '0';
  el('#pNum').textContent = bere + '/' + rreshtat.length;

  /* Me pare numrat shkruheshin brenda te njejtit tekst me terrenin dhe
     daten, dhe teksti rilexohej nga ekrani e ndahej te viza per te marre
     pjesen e pare. Ajo ndarje e hidhte daten qe ne rivizatimin e pare:
     koka nuk e tregonte me kurre se per cilen dite ishte plani. Tani çdo
     pjese ka vendin e vet dhe asgje nuk rilexohet nga ekrani. */
  const paLokN = rreshtat.filter(r => r.latitude == null || r.longitude == null).length;
  /* Me pare ky ishte nje rresht i qete qe vetem numeronte. Tani eshte buton:
     agjentja sheh sa pika i mbeten pa lokacion, i veçon me nje prekje, dhe i
     mbyll ato te parat. Numri bie vete sa here nje check-in e mbjell nje
     koordinate — pra nxitesi zhduket kur puna mbaron, dhe kjo eshte e gjithe
     ideja e tij. */
  const lok = el('#pLok');
  if (!paLokN) {
    lok.hidden = true;
    lok.innerHTML = '';
    if (vetemPaLok) { vetemPaLok = false; }
  } else {
    lok.hidden = false;
    const fjala = paLokN === 1 ? '1 pikë pa lokacion' : paLokN + ' pika pa lokacion';
    lok.innerHTML = `<button class="nxit${vetemPaLok ? ' nxit--on' : ''}" type="button"
      id="pLokBtn" aria-pressed="${vetemPaLok}">${escapeHtml(fjala)}${
        vetemPaLok ? ' · shfaq të gjitha' : ''}</button>`;
    el('#pLokBtn').addEventListener('click', () => { vetemPaLok = !vetemPaLok; vizato(); });
  }

  if (!lista.length) {
    out.innerHTML = `<p class="empty">${f ? 'Asnjë pikë nuk përputhet.' : 'Ky plan nuk ka pika.'}</p>`;
    return;
  }

  let html = `<ul class="lst${listaEre ? ' lst--hyn' : ''}">`;
  for (const r of lista) {
    const klasa = r.open_visit_id ? ' row--hapur' : (r.done_today ? ' row--bere' : '');
    const st = statusLabel(r.cooperation_status);
    /* Hapesire e palidhur pas pikezes: perndryshe nje adrese e gjate e le
       pikezen te vetme ne fund te rreshtit dhe e shpie kodin e llojit poshte. */
    /* type_label, jo type_code: ky rresht tregonte nje shkronje te vetme
       ("P") kur pika s'ka adrese, ndersa fleta e detajeve dhe paneli i
       menaxheres tregojne emrin e plote. Ekrani qe shihet gjithe diten
       ishte i vetmi qe fliste me kode. */
    const bazë = [r.address_text, r.type_label || r.type_code].filter(Boolean).map(escapeHtml)
      .join(' \u00b7\u00a0');
    /* Statusi dilte brenda rreshtit te meta-se, i kuq dhe i trashe. Nje
       fraze si "bashkepunim i nderprere" e thyente rreshtin ne dy dhe
       ngjeshej pas butonit. Tani ze rreshtin e vet: nuk perplaset kurre,
       dhe lexohet me shpejt sepse rri gjithmone ne te njejtin vend. */
    const stHtml = st
      ? `<span class="row__st${r.cooperation_status === 'nderprere'
          ? ' row__st--x' : ''}">${escapeHtml(st)}</span>`
      : '';
    /* Pa kete shenje, agjenti s'ka si ta dije cilat pika i mungon lokacioni —
       dhe pa te s'ka kush i mbush 2.572 koordinatat qe sot jane bosh. */
    /* Me pare kjo ishte etikete me tekst. Por 48 nga 52 pikat e nje plani
       e kane, pra perseritej ne çdo rresht, e thyente rreshtin ne dy dhe e
       ngjeshte butonin. Nje shenje e qete e thote te njejten gje pa bertitur;
       numri i plote rri ne krye, ku agjenti vepron mbi te. */
    const paLok = (r.latitude == null || r.longitude == null)
      ? '<i class="pik" role="img" aria-label="Pa lokacion të ruajtur"'
        + ' title="Pa lokacion të ruajtur"></i>' : '';

    html += `<li class="row${klasa}" data-c="${r.client_id}">
      <span class="row__nr">${r.original_nr ?? ''}</span>
      <span class="row__body" role="button" tabindex="0">
        <span class="row__name">${escapeHtml(r.name || '(pa emër)')}${paLok}</span>
        ${bazë ? `<span class="row__meta">${bazë}</span>` : ''}
        ${stHtml}
      </span>
      <span class="row__side">
        ${marksHtml(r.last_four)}
        ${r.open_visit_id
          ? `<button class="act act--out" data-out="${r.open_visit_id}" data-c="${r.client_id}">Mbyll vizitën</button>`
          : r.done_today
            ? '<span class="tag">✓ vizituar sot</span>'
            /* Te nje pike me bashkepunim te nderprere butoni e humb ngjyren e
               markes. Pa kete, rreshti thoshte dy gjera kunder njera-tjetres:
               nje rresht i vogel i kuq "mos shko", dhe mbi te butoni me i madh
               dhe i vetmi i ngjyrosur ne gjithe rreshtin qe thoshte "shko".
               Syri shkon te butoni. Agjenti ende mund ta prese — vendimi mbetet
               i tij — por sistemi nuk e fton me aty. */
            : `<button class="act${r.cooperation_status === 'nderprere' ? '' : ' act--hyn'}"
                 data-in="${r.client_id}">Fillo vizitën</button>`}
      </span>
    </li>`;
  }
  out.innerHTML = html + '</ul>';
  listaEre = false;
  shiritiHapur();
  uVizatua = Date.now();

  out.querySelectorAll('.row__body').forEach(b => {
    const hap = () => sheetDetaje(b.closest('.row').dataset.c);
    b.addEventListener('click', hap);
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hap(); }
    });
  });
  out.querySelectorAll('[data-in]').forEach(b =>
    b.addEventListener('click', () => checkIn(b, b.dataset.in)));
  out.querySelectorAll('[data-out]').forEach(b =>
    b.addEventListener('click', () => sheetCheckOut(b.dataset.out, b.dataset.c)));
}

/* ------------------------------------------------------------- veprimet */
/* Pas nje check-in ose check-out lista rivizatohet e tera, dhe rreshti qe
   ndryshoi humbiste ne te: syri nuk kishte ku ta kapte rezultatin e prekjes.
   Nje ndriçim i shkurter e lidh veprimin me pasojen. */
function ndriço(clientId) {
  const rr = document.querySelector('.row[data-c="' + clientId + '"]');
  if (!rr) return;
  rr.classList.add('row--ndryshoi');
  setTimeout(() => rr.classList.remove('row--ndryshoi'), 1400);
}

/* ===================================================================
   Pozicioni: GPS-i ndizet kur hapet lista, jo kur shtypet butoni
   ------------------------------------------------------------------
   Si ishte: check_in-i kerkonte saktesi te larte me afat 3.5 sekonda dhe
   e priste pergjigjen. Nje fiks i ftohte GPS-i ne telefon merr 5 deri 30
   sekonda — pra ne praktike afati skadonte, kthehej bosh, dhe pika nuk
   merrte kurre koordinate. Agjentja priste 4 sekonda per asgje, dhe 2.572
   nga 2.572 pikat mbeteshin pa lokacion.

   Si eshte tani: nje vezhgim i vetem nis sapo hapet lista e dites dhe e
   mban GPS-in te ngrohte. Kur agjentja arrin te dyqani dhe shtyp Check-in,
   pozicioni eshte tashme aty — kthehet ne çast, pa pritur fare.

   Vezhgimi ndalet kur aplikacioni del nga ekrani, qe te mos e thaje
   baterine gjate dites, dhe rinis kur kthehet.
   =================================================================== */

/* Sa i vjeter lejohet nje fiks. Dyqanet ne nje rruge tregu jane 20-50 m
   larg njeri-tjetrit; 15 sekonda ne ecje jane rreth 15 metra. */
const FRESKIA   = 15000;
/* Mbi kete, koordinata nuk mbillet fare. Nje fiks i gabuar do te mbetej si
   lokacioni i pikes — check_in e mbush vetem kur eshte bosh — dhe do ta
   çonte agjentin e ardhshem gabim. Me mire pa koordinate se me nje te rreme. */
const SAKTESIA  = 100;

let pozFundit = null;      // {lat, lng, sakt, kur}
let vezhgimi  = null;

/* Nje vezhgim i vazhdueshem me saktesi te larte e ha baterine. Agjentja e
   mban telefonin ne xhep mes dyqaneve: kur ekrani fiket ose aplikacioni kalon
   ne sfond, GPS-i nuk ka pse te punoje. Rinis vete kur kthehet. */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) ndalVezhgimin();
  else if (plani) nisVezhgimin();
});

function nisVezhgimin() {
  if (vezhgimi != null || !navigator.geolocation) return;
  vezhgimi = navigator.geolocation.watchPosition(
    (p) => {
      pozFundit = { lat: p.coords.latitude, lng: p.coords.longitude,
                    sakt: p.coords.accuracy, kur: Date.now() };
    },
    () => { /* leja mungon ose GPS-i deshton: puna vazhdon pa te */ },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 }
  );
}

function ndalVezhgimin() {
  if (vezhgimi == null) return;
  navigator.geolocation.clearWatch(vezhgimi);
  vezhgimi = null;
}

/* Distanca ajrore mes dy pikave, ne metra. Formula e haversine-it; per
   distanca nen disa kilometra, saktesia e saj eshte shume me e mire se sa
   na duhet ketu. */
function largesia(lat1, lng1, lat2, lng2) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2
          + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/* Mbi kete, check-in-i pyet njehere para se te kaloje. Pesëqind metra nuk i
   sjell gabimi i GPS-it, as nje koordinate e mbjellur nga nje check-in i
   meparshem te i njejti dyqan — pra alarme te rreme nuk ka. Kap pikerisht
   gabimin qe ndodh vertet: prekjen e rreshtit te gabuar ne nje liste me 49. */
const LARG = 500;

/* Thirret nga check_in dhe nga check_out. Nuk pret kurre: ose pozicioni
   eshte i gatshem, ose vizita shkon pa te. GPS-i eshte ndihmese, jo kusht. */
function pozicioni() {
  if (pozFundit
      && Date.now() - pozFundit.kur < FRESKIA
      && pozFundit.sakt != null && pozFundit.sakt <= SAKTESIA) {
    return Promise.resolve({ lat: pozFundit.lat, lng: pozFundit.lng,
                             sakt: pozFundit.sakt });
  }
  return Promise.resolve({});
}

/* Eksportohen qe te provohen: lokacioni eshte e vetmja ankese nga terreni
   qe nuk u riprodhua dot ne desktop, dhe nje sjellje qe nuk matet mbetet
   hamendje. */
export function pozicioniSakte(ms = 12000) {
  return new Promise((res) => {
    if (!navigator.geolocation) return res({ arsye: 'pa_gps' });
    const t = setTimeout(() => res({ arsye: 'vonoi' }), ms + 1000);
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(t); res({
        lat: p.coords.latitude, lng: p.coords.longitude, sakt: p.coords.accuracy }); },
      (e) => { clearTimeout(t); res({ arsye: e.code === 1 ? 'pa_leje' : 'deshtoi' }); },
      { enableHighAccuracy: true, timeout: ms, maximumAge: 0 }
    );
  });
}

/* Nje matje qe s'duhet ruajtur kurre. */
export function koordinateEKeqe(o) {
  if (o.lat == null || o.lng == null) return 'Nuk u mor pozicioni.';
  if (Math.abs(o.lat) < 0.001 && Math.abs(o.lng) < 0.001)
    return 'Pozicioni doli i pavlefshëm. Provo përsëri jashtë dyqanit.';
  if (o.sakt != null && o.sakt > 200)
    return `Saktësia është vetëm ±${Math.round(o.sakt)} m. Dil pak jashtë dhe provo përsëri.`;
  return null;
}

async function checkIn(btn, clientId) {
  if (punon || Date.now() - uVizatua < FRENIM) return;
  punon = true;
  const al = el('#al'); hideAlert(al);
  /* Pa plan te hapur, plani.id plaste me TypeError dhe agjenti lexonte nje
     mesazh teknik qe nuk i thoshte asgje. */
  if (!plani) return showAlert(al, 'Plani nuk është i hapur. Rifresko faqen dhe zgjidhe planin.');
  const { lat, lng, sakt } = await pozicioni();

  /* Je te pika e duhur? Pyetet vetem kur ka me çfare te krahasohet: nje
     koordinate e ruajtur per kete pike, dhe nje fiks i mirefillte tani.
     Shtypja e dyte brenda 5 sekondave e kalon. Pa kete, nje prekje e rreshtit
     te gabuar ne nje liste me 49 regjistron nje vizite qe nuk ndodhi kurre —
     dhe ajo vizite i hyn raporteve te menaxherit si e vertete. */
  const rr0 = rreshtat.find(x => x.client_id === clientId);
  if (lat != null && rr0 && rr0.latitude != null && rr0.longitude != null) {
    const m = Math.round(largesia(lat, lng, rr0.latitude, rr0.longitude));
    if (m > LARG && btn.dataset.larg !== '1') {
      btn.dataset.larg = '1';
      setBusy(btn, false, 'Konfirmo');
      btn.classList.add('act--konfirmo');
      showAlert(al, `Je rreth ${m >= 1000 ? (m / 1000).toFixed(1) + ' km' : m + ' m'}`
        + ' larg lokacionit të ruajtur të kësaj pike. Shtype përsëri nëse je te vendi i duhur.');
      clearTimeout(btn._larg);
      btn._larg = setTimeout(() => {
        btn.dataset.larg = '';
        btn.classList.remove('act--konfirmo');
        setBusy(btn, false, 'Fillo vizitën');
        hideAlert(al);
      }, 5000);
      punon = false;
      return;
    }
  }
  clearTimeout(btn._larg);
  btn.dataset.larg = '';
  btn.classList.remove('act--konfirmo');
  hideAlert(al);

  setBusy(btn, true, '…');
  try {
    /* ID-ja dhe ora caktohen ketu, jo ne server: keshtu vizita ka identitet
       edhe pa linje, dhe ora mbetet ajo e çastit kur agjenti hyri vertet
       ne dyqan — jo ajo kur telefoni gjeti sinjal. */
    const visitId = crypto.randomUUID();
    const kur = new Date().toISOString();

    const r = await provoOseVendos('check_in', {
      p_client_id: clientId, p_route_plan_id: plani.id,
      p_lat: lat ?? null, p_lng: lng ?? null, p_sakt: sakt ?? null,
      p_visit_id: visitId, p_at: kur
    });

    if (r.offline) {
      /* Ekrani vazhdon sikur te kishte kaluar — sepse do te kaloje. */
      const rr = rreshtat.find(x => x.client_id === clientId);
      if (rr) { rr.open_visit_id = visitId; if (rr.latitude == null && lat != null) { rr.latitude = lat; rr.longitude = lng; } }
      vizato();
    } else {
      await ngarko(plani.id);
      ndriço(clientId);
    }
  } catch (e) {
    setBusy(btn, false, 'Fillo vizitën');
    showAlert(al, gabim(e));
  } finally {
    punon = false;
  }
}

function sheetCheckOut(visitId, clientId) {
  if (punon || Date.now() - uVizatua < FRENIM) return;
  const r = rreshtat.find(x => x.client_id === clientId) || {};
  let porosi = false, urgjenca = 'normale';

  const wrap = fletë(`
      <div class="sheet__h">${escapeHtml(r.name || 'Mbyll vizitën')}</div>
      <div class="sheet__sub">Shëno çfarë ndodhi në këtë pikë.</div>
      <div class="alert" id="sAl" role="alert" hidden></div>

      <div class="field" style="margin-top:16px">
        <label class="field__label" for="cmt">Koment</label>
        <textarea id="cmt" placeholder="Jo i detyrueshëm"></textarea>
      </div>

      <div class="field">
        <span class="field__label">A la porosi?</span>
        <div class="seg">
          <button type="button" id="pJo"  aria-pressed="true">Jo</button>
          <button type="button" id="pPo"  aria-pressed="false">Po</button>
        </div>
      </div>

      <div id="porosiBox" class="zbulo">
        <div class="field">
          <label class="field__label" for="ord">Porosia</label>
          <textarea id="ord" placeholder="p.sh. 10 arka Serenata Triplo"></textarea>
        </div>
        <div class="field">
          <span class="field__label">Urgjenca</span>
          <div class="seg">
            <button type="button" id="uN" aria-pressed="true">Normale</button>
            <button type="button" id="uU" aria-pressed="false">Urgjente</button>
          </div>
        </div>
      </div>

      <div class="field">
        <span class="field__label">A pati problem?</span>
        <button type="button" class="act act--quiet" id="cProb"
                style="width:100%">Shëno problem</button>
        <span class="prob__foton" id="cProbN">Dyqan i mbyllur, pronari mungon, mall i prishur…</span>
      </div>

      <div class="sheet__btns">
        <button class="btn btn--ghost2" data-x type="button">Anulo</button>
        <button class="btn" id="ruaj" type="button">Mbyll vizitën</button>
      </div>`);

  const sAl = wrap.querySelector('#sAl');
  const close = () => wrap.querySelector('[data-x]').click();

  const pJo = wrap.querySelector('#pJo'), pPo = wrap.querySelector('#pPo');
  const box = wrap.querySelector('#porosiBox');
  pJo.addEventListener('click', () => { porosi = false; pJo.setAttribute('aria-pressed','true');
    pPo.setAttribute('aria-pressed','false'); box.classList.remove('zbulo--hap'); });
  pPo.addEventListener('click', () => { porosi = true; pPo.setAttribute('aria-pressed','true');
    pJo.setAttribute('aria-pressed','false'); box.classList.add('zbulo--hap');
    /* Fokusi pret sa te hapet: perndryshe telefoni rreshqet te nje fushe
       qe ende ka lartesi zero dhe faqja hidhet. */
    setTimeout(() => wrap.querySelector('#ord').focus(), 300); });

  const uN = wrap.querySelector('#uN'), uU = wrap.querySelector('#uU');
  uN.addEventListener('click', () => { urgjenca='normale'; uN.setAttribute('aria-pressed','true'); uU.setAttribute('aria-pressed','false'); });
  uU.addEventListener('click', () => { urgjenca='urgjente'; uU.setAttribute('aria-pressed','true'); uN.setAttribute('aria-pressed','false'); });

  /* Problemi ruhet veçmas nga vizita, dhe menjehere. Kjo eshte me qellim:
     nje dyqan i mbyllur eshte nje fakt qe administratorja duhet ta marre
     edhe nese agjentja mendohet gjate mbi komentin, edhe nese e mbyll
     fleten pa e perfunduar viziten. Lidhja me viziten ruhet gjithsesi. */
  const bProb = wrap.querySelector('#cProb');
  const nProb = wrap.querySelector('#cProbN');
  bProb.addEventListener('click', async () => {
    const res = await fletaEProblemit({ clientId, visitId, emri: r.name || '' });
    if (!res) return;
    bProb.textContent = 'Shëno një problem tjetër';
    nProb.textContent = etiketaEKategorise(res.kategoria)
      + (res.offline ? ' — ruajtur, niset kur të kthehet interneti.' : ' — u dërgua.')
      + (res.pafoto ? ' Fotoja nuk u ngjit; problemi shkoi pa të.' : '');
    nProb.classList.add('prob__foton--kryer');
  });

  /* Pozicioni nis tani, kur hapet fleta — jo kur shtypet "Mbyll vizitën".
     Agjentja shkruan komentin ndersa GPS-i punon, keshtu ruajtja nuk pret
     fare. Dhe nese sistemi kerkon lejen, dialogu del kur ka kohe per te,
     jo ne çastin kur ajo po del nga dyqani me telefonin ne dore. */
  const pozitaNisi = pozicioni();

  const ruaj = wrap.querySelector('#ruaj');
  ruaj.addEventListener('click', async () => {
    hideAlert(sAl);
    const nota = wrap.querySelector('#ord').value.trim();
    if (porosi && !nota) {
      return showAlert(sAl, 'Shkruaj çfarë porositi, ose zgjidh "Jo".');
    }
    if (punon) return;
    punon = true;
    setBusy(ruaj, true, 'Po ruaj…');
    try {
      const { lat, lng } = await pozitaNisi;
      const r = await provoOseVendos('check_out', {
        p_visit_id: visitId,
        p_comment: wrap.querySelector('#cmt').value.trim() || null,
        p_has_order: porosi,
        p_order_note: porosi ? nota : null,
        p_urgency: urgjenca,
        p_lat: lat ?? null, p_lng: lng ?? null,
        p_at: new Date().toISOString()
      });
      /* Fleta zhdukej ne çastin e shtypjes dhe agjentja nuk merrte asnje
         shenje se puna u ruajt — ne nje dyqan me zhurme, pa dridhje e pa
         tingull, ajo mbetej duke u pyetur nese duhej ta shtypte serish.
         Butoni e thote vete, pastaj fleta ikën. */
      setBusy(ruaj, false, 'U ruajt');
      ruaj.classList.add('btn--kryer');
      await new Promise(res => setTimeout(res, 420));

      if (r.offline) {
        /* Mbyllja ruhet per me vone; lista vazhdon sikur vizita te kete mbaruar. */
        const rr = rreshtat.find(x => x.open_visit_id === visitId);
        if (rr) { rr.open_visit_id = null; rr.done_today = true; }
        close();
        vizato();            // serveri s'e di ende; mos e fshij punen e ruajtur
      } else {
        close();
        await ngarko(plani.id);
        ndriço(clientId);
      }
    } catch (e) {
      setBusy(ruaj, false, 'Mbyll vizitën');
      showAlert(sAl, gabim(e));
    } finally {
      punon = false;
    }
  });

  /* Me pare fokusi shkonte vete te komenti, pra tastiera hapej ne çastin qe
     hapej fleta — mbi vete butonin "Mbyll vizitën", ne nje flete qe ende po
     rreshqiste. Komenti nuk eshte i detyrueshem dhe veprimi kryesor eshte
     mbyllja e vizites: tastiera vjen kur agjentja e prek fushen. */
}


/* ===================================================== rirenditja e planit */
function hapRenditjen() {
  const out = el('#out');
  const q = el('#q'); if (q) { q.value = ''; filtri = ''; }
  el('#rendit').classList.add('chip--on');
  el('#rendit').setAttribute('aria-pressed', 'true');
  el('#shto').disabled = true;

  const rend = rreshtat.slice();
  out.innerHTML =
    `<p class="udhezim" role="status">Tërhiqe pikën nga shenja në të djathtë për ta zhvendosur.
       Numrat e Excel-it nuk ndryshojnë.</p>
     <ul class="rend" id="rl">` +
    rend.map(r => `<li data-id="${r.route_plan_client_id}">
        <span class="rend__nr">${r.original_nr ?? '+'}</span>
        <span class="rend__name">${escapeHtml(r.name || '(pa emër)')}</span>
        <span class="rend__grip" data-grip tabindex="0" role="button"
              aria-label="Zhvendos ${escapeHtml(r.name || '')}">${ICON.grip}</span>
      </li>`).join('') +
    `</ul>
     <div class="alert" id="rAl" role="alert" hidden></div>
     <div class="rend__fund">
       <button class="btn btn--ghost2" id="rAnulo" type="button">Anulo</button>
       <button class="btn" id="rRuaj" type="button">Ruaj renditjen</button>
     </div>`;

  terhiq(el('#rl'));
  el('#rAnulo').addEventListener('click', mbyllRenditjen);
  el('#rRuaj').addEventListener('click', ruajRenditjen);
}

function mbyllRenditjen() {
  el('#rendit').classList.remove('chip--on');
  el('#rendit').setAttribute('aria-pressed', 'false');
  el('#shto').disabled = false;
  vizato();
}

async function ruajRenditjen() {
  const btn = el('#rRuaj'), al = el('#rAl');
  hideAlert(al);
  const ids = [...el('#rl').children].map(li => li.dataset.id);

  setBusy(btn, true, 'Po ruaj…');
  try {
    const { error } = await sb.rpc('reorder_plan_clients', {
      p_route_plan_id: plani.id, p_ids: ids
    });
    if (error) throw error;
    el('#rendit').classList.remove('chip--on');
    el('#shto').disabled = false;
    await ngarko(plani.id);
  } catch (e) {
    setBusy(btn, false, 'Ruaj renditjen');
    showAlert(al, gabim(e));
  }
}

/* Tërheqja punon njësoj me gisht dhe me mi: rreshti zhvendoset në DOM sapo
   kalon mesin e fqinjit, kështu që rri gjithmonë nën gisht. */
function terhiq(ul) {
  let li = null;

  ul.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('[data-grip]');
    if (!grip) return;
    e.preventDefault();
    li = grip.closest('li');
    li.classList.add('lart');
    grip.setPointerCapture(e.pointerId);
  });

  ul.addEventListener('pointermove', (e) => {
    if (!li) return;
    e.preventDefault();
    const y = e.clientY;
    for (const tjeter of ul.children) {
      if (tjeter === li) continue;
      const r = tjeter.getBoundingClientRect();
      const mesi = r.top + r.height / 2;
      if (y > r.top && y < mesi && tjeter.previousElementSibling !== li) {
        ul.insertBefore(li, tjeter); break;
      }
      if (y > mesi && y < r.bottom && tjeter.nextElementSibling !== li) {
        ul.insertBefore(li, tjeter.nextElementSibling); break;
      }
    }
  });

  const fund = () => { if (li) { li.classList.remove('lart'); li = null; } };
  ul.addEventListener('pointerup', fund);
  ul.addEventListener('pointercancel', fund);

  // Tastiera: shigjetat lart/poshtë kur shenja është e fokusuar.
  ul.addEventListener('keydown', (e) => {
    const grip = e.target.closest('[data-grip]'); if (!grip) return;
    const item = grip.closest('li');
    if (e.key === 'ArrowUp' && item.previousElementSibling) {
      e.preventDefault(); ul.insertBefore(item, item.previousElementSibling); grip.focus();
    } else if (e.key === 'ArrowDown' && item.nextElementSibling) {
      e.preventDefault(); ul.insertBefore(item.nextElementSibling, item); grip.focus();
    }
  });
}

/* ======================================================= shto pikë të re */
async function sheetShtoPike() {
  const { data: llojet } = await sb.from('client_types')
    .select('code, label').order('code');

  const wrap = fletë(`
    <div class="sheet__h">Shto pikë të re</div>
    <div class="sheet__sub">Pika shtohet në fund të planit ${escapeHtml(plani.original_title)}.</div>
    <div class="alert" id="sAl" role="alert" hidden></div>

    <div class="field" style="margin-top:16px">
      <label class="field__label" for="nEmri">Emri i pikës</label>
      <div class="field__box"><input id="nEmri" type="text" autocomplete="off"
           autocapitalize="words" placeholder="p.sh. Marketi Besa"></div>
    </div>
    <div class="field">
      <label class="field__label" for="nAdr">Adresa</label>
      <div class="field__box"><input id="nAdr" type="text" autocomplete="off"
           placeholder="Jo e detyrueshme"></div>
    </div>
    <div class="field">
      <label class="field__label" for="nLloj">Lloji</label>
      <div class="field__box"><select id="nLloj">
        <option value="">— pa lloj —</option>
        ${(llojet || []).map(t =>
          `<option value="${escapeHtml(t.code)}">${escapeHtml(t.label || t.code)}</option>`).join('')}
      </select></div>
    </div>

    <div class="sheet__btns">
      <button class="btn btn--ghost2" data-x type="button">Anulo</button>
      <button class="btn" id="nRuaj" type="button">Shto pikën</button>
    </div>`);

  const sAl = wrap.querySelector('#sAl');
  const ruaj = wrap.querySelector('#nRuaj');
  const emri = wrap.querySelector('#nEmri');
  emri.focus();

  ruaj.addEventListener('click', async () => {
    hideAlert(sAl);
    const v = emri.value.trim();
    if (!v) { emri.setAttribute('aria-invalid','true'); emri.focus();
              return showAlert(sAl, 'Shkruaj emrin e pikës.'); }
    emri.removeAttribute('aria-invalid');

    setBusy(ruaj, true, 'Po shtoj…');
    try {
      /* Agjenti qendron para dyqanit pikerisht tani — kjo eshte koordinata
         me e sakte qe do te kete ndonjehere kjo pike. Nese GPS-i nuk pergjigjet,
         pika shtohet njesoj. */
      /* maximumAge:0 edhe ketu: pa te, pika e re mund te merrte koordinaten
         e dyqanit te meparshem. 8s eshte kompromis — pika shtohet gjithsesi
         nese GPS-i nuk pergjigjet. */
      const poz = await pozicioniSakte(8000);
      const i_mire = !koordinateEKeqe(poz);
      const lat = i_mire ? poz.lat : null;
      const lng = i_mire ? poz.lng : null;
      const { error } = await sb.rpc('add_plan_client', {
        p_route_plan_id: plani.id,
        p_name: v,
        p_type_code: wrap.querySelector('#nLloj').value || null,
        p_address: wrap.querySelector('#nAdr').value.trim() || null,
        p_lat: lat ?? null,
        p_lng: lng ?? null
      });
      if (error) throw error;
      wrap.remove();
      await ngarko(plani.id);
    } catch (e) {
      setBusy(ruaj, false, 'Shto pikën');
      showAlert(sAl, gabim(e));
    }
  });
}

/* ========================================================= detajet e pikës */
async function sheetDetaje(clientId) {
  const r = rreshtat.find(x => x.client_id === clientId);
  if (!r) return;

  const koordinata = (r.latitude != null && r.longitude != null);
  const rreshtaKv = [
    ['Adresa', r.address_text || '—'],
    ['Lloji', r.type_label || r.type_code || '—'],
    ['Bashkëpunimi', statusLabel(r.cooperation_status) || 'bashkëpunuese'],
    ['Nr. në Excel', r.original_nr ?? 'e shtuar nga terreni'],
    /* Statusi dhe koha e lokacionit. Pa to, nje koordinate e vjetur nga
       nje check-in i muajit te kaluar duket njesoj si nje e ruajtur sot
       duke qendruar te dera — dhe agjenti nuk ka si ta dije cilen po sheh. */
    ['Lokacioni', '…', 'dLok']
  ];

  const wrap = fletë(`
    <div class="sheet__h">${escapeHtml(r.name || '(pa emër)')}</div>
    <div class="det__kv">
      ${rreshtaKv.map(([k, v, id]) =>
        `<span class="det__k">${escapeHtml(k)}</span><span class="det__v"${
          id ? ` id="${id}"` : ''}>${escapeHtml(String(v))}</span>`).join('')}
    </div>
    ${koordinata ? `<div class="det__maps">${
        lidhjetEHartes(r.latitude, r.longitude).map(l =>
          `<a class="det__map" target="_blank" rel="noopener"
              href="${l.href}">${l.ikona}<span>${escapeHtml(l.teksti)}</span></a>`)
          .join('')}</div>` : ''}
    <div class="det__loc">
      <button class="act" id="dRuajLok" type="button">${
        koordinata ? 'Përditëso lokacionin' : 'Ruaje lokacionin e kësaj pike'}</button>
      <span class="det__locn">${koordinata
        ? 'Shtype vetëm nëse pika ka lëvizur.'
        : 'Shtype duke qëndruar te dera — pastaj hapet në hartë.'}</span>
    </div>

    <div class="det__loc">
      <button class="act" id="dProb" type="button">Shëno problem</button>
      <span class="det__locn">Dyqan i mbyllur, pronari mungon, mall i prishur…</span>
    </div>

    <div class="det__h">Katër vizitat e fundit</div>
    <div id="dVizitat"><div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i></div></div>

    <div class="det__h">Komentet</div>
    <div id="dKomentet"><div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i></div></div>

    <div class="sheet__btns">
      <button class="btn btn--ghost2" data-x type="button">Mbyll</button>
    </div>`);

  const bProbD = wrap.querySelector('#dProb');
  if (bProbD) {
    bProbD.addEventListener('click', async () => {
      const res = await fletaEProblemit({ clientId, emri: r.name || '' });
      if (!res) return;
      const sh = bProbD.nextElementSibling;
      bProbD.textContent = 'Shëno një problem tjetër';
      sh.textContent = etiketaEKategorise(res.kategoria)
        + (res.offline ? ' — ruajtur, niset kur të kthehet interneti.' : ' — u dërgua.')
        + (res.pafoto ? ' Fotoja nuk u ngjit; problemi shkoi pa të.' : '');
    });
  }

  /* Ruajtja e lokacionit. Ky mbajtes RRI KETU, jo te fletë(): atje nuk
     ekzistojne as clientId as rreshti, dhe fletë() perdoret edhe nga
     check-out-i e nga shtimi i pikes, ku butoni nuk ekziston fare —
     nje querySelector mbi null i rrezonte te dyja ato flete. */
  const butoniLok = wrap.querySelector('#dRuajLok');
  if (butoniLok) {
    /* Ruajtja e lokacionit: GPS-i merret ne çastin e shtypjes, pra duke
       qene te pika. Ky eshte burimi me i sakte qe ka sistemi. */
    /* Mbishkrimi i nje lokacioni qe ekziston kerkon dy shtypje. Nje
       koordinate e verifikuar nga administratorja humbet me nje prekje te
       gabuar, dhe asgje nuk e kthen: nuk ruhet historik lokacionesh. */
    let pret_konfirmim = false;
    let koheKonfirmimi = null;

    butoniLok.addEventListener('click', async (ev) => {
      const b = ev.currentTarget;
      const kutia = wrap.querySelector('.det__loc');
      const shenim = wrap.querySelector('.det__locn');

      const kaKoordinate = r.latitude != null && r.longitude != null;
      if (kaKoordinate && !pret_konfirmim) {
        pret_konfirmim = true;
        b.textContent = 'Shtype sërish për ta zëvendësuar';
        b.classList.add('act--konfirmo');
        shenim.classList.remove('det__locn--keq');
        shenim.textContent = 'Lokacioni i tanishëm do të humbasë.';
        clearTimeout(koheKonfirmimi);
        koheKonfirmimi = setTimeout(() => {
          pret_konfirmim = false;
          b.textContent = 'Përditëso lokacionin';
          b.classList.remove('act--konfirmo');
          shenim.textContent = 'Shtype vetëm nëse pika ka lëvizur.';
        }, 5000);
        return;
      }
      clearTimeout(koheKonfirmimi);
      pret_konfirmim = false;
      b.classList.remove('act--konfirmo');

      const teksti = kaKoordinate ? 'Përditëso lokacionin' : 'Ruaje lokacionin e kësaj pike';
      /* Gabimi duhet te duket brenda fletes. Nje alert te paneli poshte saj
         nuk e sheh askush, sepse fleta e mbulon. */
      const thuaj = (msg) => { shenim.textContent = msg; shenim.classList.add('det__locn--keq'); };

      shenim.classList.remove('det__locn--keq');
      setBusy(b, true, 'Po marr pozicionin…');
      try {
        const poz = await pozicioniSakte();
        const keq = koordinateEKeqe(poz);
        if (keq) {
          const sqarim = poz.arsye === 'pa_leje'
            ? 'Lejo vendndodhjen për këtë faqe në cilësimet e telefonit.'
            : poz.arsye === 'vonoi' ? 'GPS-i nuk u përgjigj. Provo përsëri jashtë.' : keq;
          setBusy(b, false, teksti);
          return thuaj(sqarim);
        }

        const { error } = await sb.rpc('set_client_location',
          { p_client_id: clientId, p_lat: poz.lat, p_lng: poz.lng,
            p_sakt: poz.sakt ?? null });
        if (error) throw error;

        /* Fjalia premton harten, prandaj harta duhet te shfaqet vertet —
           pa e mbyllur e rihapur fleten. */
        r.latitude = poz.lat; r.longitude = poz.lng;

        /* Lista prapa fletes duhet ta dije. Pa kete, rreshti vazhdonte te
           mbante shenjen "pa lokacion" dhe koka numrin e vjeter: agjenti e
           ruante, e mbyllte fleten, shihte te njejten gje dhe mendonte se
           nuk kishte ndodhur — pastaj e perseriste. */
        vizato();

        /* Butoni mbetet aty. Me pare kutia zbrazej dhe ai zhdukej, keshtu
           qe nje ruajtje e bere nga vendi i gabuar — brenda dyqanit, para se
           te dilte te dera — nuk korrigjohej dot pa mbyllur e rihapur. */
        setBusy(b, false, 'Përditëso lokacionin');
        shenim.classList.remove('det__locn--keq');
        shenim.textContent =
          `Lokacioni u ruajt · saktësi ±${Math.round(poz.sakt || 0)} m`;

        /* Lidhjet rindertohen te gjitha: pas nje ruajtjeje te re, nje e
           vetme e perditesuar do te linte te tjerat duke treguar nga pika
           e vjeter. */
        let kutiaMaps = wrap.querySelector('.det__maps');
        if (!kutiaMaps) {
          kutiaMaps = document.createElement('div');
          kutiaMaps.className = 'det__maps';
          kutia.insertBefore(kutiaMaps, kutia.firstChild);
        }
        kutiaMaps.innerHTML = lidhjetEHartes(poz.lat, poz.lng).map(l =>
          `<a class="det__map" target="_blank" rel="noopener"
              href="${l.href}">${l.ikona}<span>${escapeHtml(l.teksti)}</span></a>`).join('');
      } catch (e) {
        setBusy(b, false, teksti);
        thuaj(gabim(e));
      }
    });
  }


  const v = Array.isArray(r.last_four) ? r.last_four : [];
  wrap.querySelector('#dVizitat').innerHTML = v.length
    ? '<ul class="det__list">' + v.map(x => {
        const d = x.check_in_at ? new Date(x.check_in_at) : null;
        const kur = d ? dataGjatë(d) + ' · ' + ora(d) : '—';
        const min = x.duration_seconds != null ? Math.round(x.duration_seconds / 60) + ' min' : '';
        const si = x.status === 'anuluar' ? 'e anuluar'
                 : x.has_order ? 'me porosi' : 'pa porosi';
        const kl = x.status === 'anuluar' ? 'st--x' : (x.has_order ? 'st--v' : '');
        return `<li><b class="${kl}">${escapeHtml(si)}</b>
          <div class="det__when">${escapeHtml(kur)}${min ? ' · ' + escapeHtml(min) : ''}</div></li>`;
      }).join('') + '</ul>'
    : '<p class="det__none">Kjo pikë nuk ka vizita të regjistruara.</p>';

  /* Detaji i lokacionit merret vetem kur hapet fleta, jo ne listen e dites:
     ajo pyetje ekzekutohet per 45 rreshta njeheresh dhe nuk duhet renduar
     per nje te dhene qe shihet vetem kur klienti hapet. */
  (async () => {
    const vlera = wrap.querySelector('#dLok');
    if (!vlera) return;
    const { data: lok, error: eLok } = await sb
      .from('client_locations')
      .select('latitude, longitude, accuracy_m, location_status, verified_at, updated_at')
      .eq('client_id', clientId)
      .maybeSingle();

    if (eLok) { vlera.textContent = 'nuk u lexua'; return; }
    if (!lok || lok.latitude == null || lok.longitude == null) {
      vlera.textContent = 'nuk është ruajtur ende';
      return;
    }
    const kur = lok.verified_at || lok.updated_at;
    const status = lok.location_status === 'verifikuar' ? 'i verifikuar' : 'i paverifikuar';
    /* Saktesia thote sa i besueshem eshte ky lokacion. Pa te, nje pike e matur
       nga dera dhe nje e kapur nga rruga perballe duken njesoj — dhe askush
       nuk e di cilat duhen rikontrolluar ne terren. */
    const sakt = lok.accuracy_m != null ? ` · ±${Math.round(lok.accuracy_m)} m` : '';
    vlera.textContent = (kur
      ? `${status} · ${dataShkurt(new Date(kur))}${sakt}`
      : status + sakt);
  })();

  // visit_comments e mban vete client_id, prandaj filtri shkon drejtperdrejt:
  // nuk ka nevoje per bashkim me visits dhe perputhet me politiken e RLS-se.
  const { data: kom, error } = await sb
    .from('visit_comments')
    .select('body, created_at, is_for_distribution')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false })
    .limit(10);

  wrap.querySelector('#dKomentet').innerHTML = error
    ? `<p class="det__none">${escapeHtml(gabim(error))}</p>`
    : (kom && kom.length)
      ? '<ul class="det__list">' + kom.map(k => {
          const d = new Date(k.created_at);
          return `<li>${escapeHtml(k.body || '')}
            <div class="det__when">${escapeHtml(dataShkurt(d))}${k.is_for_distribution ? ' · për distribuim' : ''}</div></li>`;
        }).join('') + '</ul>'
      : '<p class="det__none">Ende pa komente.</p>';
}


/* ------------------------------------------------------------- hyrja */
/**
 * @param node   elementi ku vizatohet
 * @param prof   profili i kycur
 * @param opts   { planId, filtro, onBack } — i perdor menaxheri per te hapur
 *               nje plan te caktuar, opsionalisht i filtruar te nje pike.
 */
export async function renderAgjent(node, prof, opts = {}) {
  view = node; profile = prof;
  onBack = opts.onBack || null;
  filtri = opts.filtro || '';

  /* Nje perjashtim ketu linte ekran krejt bosh. Agjenti nuk sheh konsole:
     per te, aplikacioni thjesht nuk hapej, pa asnje shpjegim dhe pa dalje.
     Nje mesazh dhe nje buton jane gjithmone me mire se zbrazetia. */
  try {
    if (opts.planId) { await viewDita(opts.planId); return; }

    /* Deri tani ketu rikthehej thjesht plani i fundit i hapur, pa e pyetur
       kurre se ç'dite eshte sot. Planet jane per dite te javes — 'Merkure I
       Qender I', 'Premte I-III' — pra te premten agjentja hapte rrugen e se
       merkures dhe shkonte te dyqanet e gabuara. Njoftimi i mengjesit e
       llogariste saktë diten; vetem ekrani jo, dhe te dy flisnin ndryshe.

       Tani: nje plan i zgjedhur me dore SOT mbetet i hapur gjithe diten,
       sepse ajo zgjedhje eshte e qellimshme. Nje i djeshem jo — nesër hapet
       plani i nesërm. */
    let ruajtur = null, ruajturDita = null;
    try {
      const v = localStorage.getItem(PLANI_KEY);
      if (v) { const c = v.split('|'); ruajtur = c[0]; ruajturDita = c[1] || null; }
    } catch (_) {}

    if (ruajtur && ruajturDita === iso(new Date())) { await viewDita(ruajtur); return; }

    const iSotmi = await planiISotem();
    if (iSotmi) await viewDita(iSotmi);
    else await viewPlanPicker();
  } catch (e) {
    view.innerHTML = `<div class="alert" role="alert">
        Paneli nuk u hap: ${escapeHtml(gabim(e))}
      </div>
      <button class="btn" id="riprovo" type="button">Provo përsëri</button>`;
    const b = view.querySelector('#riprovo');
    if (b) b.addEventListener('click', () => {
      try { localStorage.removeItem(PLANI_KEY); } catch (_) {}
      plani = null;
      renderAgjent(node, prof, { ...opts, planId: null });
    });
  }
}
