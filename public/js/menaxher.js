/* =====================================================================
   Paneli i menaxherit.
   Menaxheri nuk ka nje plan te vetëm: brenda dites leviz neper terrene
   dhe viziton pika te zgjedhura. Prandaj ekrani i pare nuk eshte liste
   planesh, por gjendja e dites — dhe mbi te nje kerkim qe gjen çdo pike
   pa ditur se ne cilin plan ndodhet.
   ===================================================================== */
import { sb } from './core/sb.js';
import { viewRaportet } from './core/raportet.js';
import { el, setBusy, showAlert, hideAlert, escapeHtml,
         emriIDites, ditaJavës, dataPaVit, njesia, gabim} from './core/ui.js';
import { renderAgjent } from './agjent.js';

let view, profile, kerkimi = '', koha = null;
let pamja = 'sot';
/* Numruesi i kerkesave: nje pergjigje e vonuar nuk e mbishkruan dot nje
   me te re. Pa te, ne sinjal te dobet ekrani tregon rezultatet e gjysmes
   se fjales qe menaxheri sapo e mbaroi. */
let seria = 0;


function statusLabel(s) {
  return s === 'nderprere' ? 'bashkëpunim i ndërprerë'
       : s === 'jo'        ? 'jo bashkëpunuese'
       : s === 'paplotesuar' ? 'e paplotësuar' : '';
}

/* ------------------------------------------------------------ guacka */
function skelet() {
  view.innerHTML = `
    <div class="bar">
      <div class="bar__row"><span class="bar__plan">Dita e sotme</span></div>
      <div class="bar__meta">${escapeHtml(ditaJavës(new Date()))}, ${escapeHtml(dataPaVit(new Date()))}</div>
      <div class="srch" id="srch">
        <input id="q" type="search" placeholder="Kërko një pikë në të gjitha terrenet…"
               autocomplete="off" autocapitalize="none" spellcheck="false">
        <button class="srch__x" id="qx" type="button" aria-label="Pastro" hidden>×</button>
      </div>
      <div class="tabs tabs--tre" role="tablist">
        <button type="button" role="tab" data-p="sot" aria-selected="true">Sot</button>
        <button type="button" role="tab" data-p="raportet" aria-selected="false">Raportet</button>
      </div>
    </div>
    <div class="alert" id="al" role="alert" hidden></div>
    <div id="out"><div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div></div>`;

  const q = el('#q'), qx = el('#qx');
  q.addEventListener('input', () => {
    kerkimi = q.value;
    qx.hidden = !q.value;
    // Nje pauze e shkurter: pa te, çdo shkronje do te ishte nje kerkese.
    clearTimeout(koha);
    koha = setTimeout(() => {
      kerkimi.trim().length >= 2 ? kerko() : permbledhje();
    }, 220);
  });
  qx.addEventListener('click', () => {
    q.value = ''; kerkimi = ''; qx.hidden = true; q.focus(); permbledhje();
  });

  /* Kerkimi i perket vetem pamjes se dites: nje fushe kerkimi qe rri mbi
     raportet dhe nuk ben gje aty do te dukej e prishur. */
  view.querySelectorAll('[data-p]').forEach(b =>
    b.addEventListener('click', () => {
      pamja = b.dataset.p;
      view.querySelectorAll('[data-p]').forEach(x =>
        x.setAttribute('aria-selected', String(x.dataset.p === pamja)));
      el('#srch').hidden = pamja !== 'sot';
      if (pamja === 'raportet') viewRaportet(el('#out'));
      else { kerkimi.trim().length >= 2 ? kerko() : permbledhje(); }
    }));
}

/* ------------------------------------------------- gjendja e dites */
async function permbledhje() {
  const out = el('#out'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);
  out.innerHTML = '<div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div>';

  const { data, error } = await sb.rpc('day_overview');
  if (imja !== seria) return;
  if (error) { out.innerHTML = ''; return showAlert(al, gabim(error)); }
  if (!data || !data.length) {
    out.innerHTML = `<p class="empty">Nuk ka terrene të caktuara për ty.<br>
      Administratori duhet të të caktojë rajonin në panelin e përdoruesve.</p>`;
    return;
  }

  const totali = data.reduce((a, t) => ({
    pika: a.pika + t.pika, bere: a.bere + t.vizituar_sot,
    hapur: a.hapur + t.hapur_tani, porosi: a.porosi + t.porosi_sot
  }), { pika:0, bere:0, hapur:0, porosi:0 });

  let html = `<div class="sum">
      <div class="sum__cell"><b>${totali.bere}</b><span>vizita sot</span></div>
      <div class="sum__cell"><b>${totali.porosi}</b><span>porosi sot</span></div>
      <div class="sum__cell"><b>${totali.hapur}</b><span>të hapura tani</span></div>
      <div class="sum__cell"><b>${totali.pika}</b><span>pika gjithsej</span></div>
    </div><ul class="terr">`;

  let rajon = null;
  for (const t of data) {
    if (t.region_name !== rajon) {
      rajon = t.region_name;
      html += `<li class="terr__rajon">${escapeHtml(rajon)}</li>`;
    }
    const perq = t.pika ? Math.round(t.vizituar_sot / t.pika * 100) : 0;
    html += `<li class="terr__row">
      <button type="button" data-t="${t.territory_id}" data-emri="${escapeHtml(t.territory_name)}">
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

/* --------------------------------------------- planet e nje terreni */
async function planetETerrenit(terrId, emri) {
  const out = el('#out'), al = el('#al');
  /* I njejti numrues si te permbledhja dhe kerkimi. Pa te, nje terren i hapur
     me lidhje te dobet kthehej pas dhe e mbishkruante ekranin e kerkimit qe
     menaxheri kishte nisur nderkohe — pra pergjigjja e vjeter fitonte mbi te renë. */
  const imja = ++seria;
  hideAlert(al);
  out.innerHTML = '<div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div>';

  const { data, error } = await sb.from('route_plans')
    .select('id, original_title, workday, sheet_order')
    .eq('territory_id', terrId)
    .order('workday').order('sheet_order');

  if (imja !== seria) return;
  if (error) { out.innerHTML = ''; return showAlert(al, gabim(error)); }

  let rreshtat = '';
  let dita = null;
  for (const p of (data || [])) {
    if (p.workday !== dita) {
      dita = p.workday;
      rreshtat += `<li class="plans__day">${escapeHtml(emriIDites(dita))}</li>`;
    }
    rreshtat += `<li><button type="button" data-p="${p.id}">
        <span>${escapeHtml(p.original_title)}</span></button></li>`;
  }

  /* Nje terren pa plane jepte nje liste bosh pa asnje fjale: menaxheri shihte
     vetem butonin e kthimit dhe nuk kuptonte nese ngarkimi kishte deshtuar. */
  out.innerHTML = `<button class="kthe" id="back" type="button">← Të gjitha terrenet</button>
    <h2 class="nen">${escapeHtml(emri)}</h2>`
    + (rreshtat ? `<ul class="plans">${rreshtat}</ul>`
                : '<p class="empty">Ky terren nuk ka ende asnjë plan.</p>');

  el('#back').addEventListener('click', permbledhje);
  out.querySelectorAll('button[data-p]').forEach(b =>
    b.addEventListener('click', () => hapPlanin(b.dataset.p)));
}

function hapPlanin(planId, filtro) {
  // Kerkimi nuk humbet: menaxheri qe kerkoi "market" e viziton njerin dhe
  // kthehet te e njejta liste per te vazhduar me tjetrin.
  const kishte = kerkimi;
  renderAgjent(view, profile, {
    planId, filtro,
    onBack: () => {
      kerkimi = kishte;
      skelet();
      const q = el('#q');
      if (kerkimi) { q.value = kerkimi; el('#qx').hidden = false; kerko(); }
      else permbledhje();
    }
  });
}

/* ------------------------------------------------------- kerkimi */
async function kerko() {
  const out = el('#out'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);
  out.innerHTML = '<p class="empty">Po kërkoj…</p>';

  const { data, error } = await sb.rpc('search_points', { p_query: kerkimi.trim() });
  if (imja !== seria) return;            // ka ardhur nje kerkim me i ri
  if (error) { out.innerHTML = ''; return showAlert(al, gabim(error)); }
  if (!data || !data.length) {
    out.innerHTML = '<p class="empty">Asnjë pikë nuk përputhet.</p>'; return;
  }

  let html = `<p class="udhezim">${njesia(data.length,'pikë u gjet','pika u gjetën')}. Prek një pikë për ta hapur te plani i saj.</p>
    <ul class="lst">`;
  for (const r of data) {
    const st = statusLabel(r.cooperation_status);
    const meta = [r.address_text, r.type_label || r.type_code].filter(Boolean)
      .map(escapeHtml).join(' · ');
    html += `<li class="row${r.done_today ? ' row--bere' : ''}${r.open_visit_id ? ' row--hapur' : ''}">
      <span class="row__body" role="button" tabindex="0"
            data-p="${r.plan_id}" data-emri="${escapeHtml(r.name || '')}">
        <span class="row__name">${escapeHtml(r.name || '(pa emër)')}</span>
        <span class="row__meta">${meta}</span>${
          /* Statusi ne rresht te vetin, jo i ngjitur pas adreses. I ngjitur,
             "bashkëpunim i ndërprerë" thyhej ne mes dhe e shtrembëronte
             rreshtin — e njejta ndreqje qe mori lista e agjentit. */
          st ? `<span class="row__st${r.cooperation_status === 'nderprere'
                ? ' row__st--x' : ''}">${escapeHtml(st)}</span>` : ''}
        <span class="row__ku">${escapeHtml(r.plan_title)} · ${escapeHtml(r.territory_name)}</span>
      </span>
      <span class="row__side">${
        r.open_visit_id ? '<span class="tag tag--hapur">vizitë e hapur</span>'
        : r.done_today ? '<span class="tag">✓ sot</span>' : ''}</span>
    </li>`;
  }
  out.innerHTML = html + '</ul>';
  out.querySelectorAll('.row__body').forEach(b => {
    const hap = () => hapPlanin(b.dataset.p, b.dataset.emri);
    b.addEventListener('click', hap);
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hap(); }
    });
  });
}

/* --------------------------------------------------------- hyrja */
export async function renderMenaxher(node, prof) {
  clearTimeout(koha);
  view = node; profile = prof; kerkimi = '';
  skelet();
  await permbledhje();
}
