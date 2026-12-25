/* =====================================================================
   Paneli i distributorit.
   Puna e tij eshte nje rrjedhe e vetme: merr porosine, shko, dorezo —
   ose shenoje pse nuk u dorezua. Prandaj ekrani ka tre gjendje dhe asgje
   me shume, dhe çdo porosi ka vetem veprimin qe i takon tani.
   ===================================================================== */
import { sb } from './core/sb.js';
import { el, setBusy, showAlert, hideAlert, escapeHtml,
         ditaJavës, dataPaVit, dataShkurt, ora, iso, fletë, lidhjetEHartes, gabim} from './core/ui.js';

const PAMJET = [
  { id: 'reja',     etiketa: 'Të reja',  status: 'ne_pritje' },
  { id: 'imja',     etiketa: 'Tek unë',  status: 'ne_distribuim' },
  { id: 'mbyllura', etiketa: 'Sot',      status: null }
];

let view, profile, pamja = 'reja', seria = 0;


/* Me pare kjo ishte nje kopje e shkruar me dore ketu. Tani vjen nga
   ui.js, ku rri e vetmja kopje — kopja e dyte do te thote se çdo ndreqje
   e njeres nuk e arrin kurre tjetren. */
const sotISO = () => iso(new Date());

/* ------------------------------------------------------------ guacka */
function skelet() {
  view.innerHTML = `
    <div class="bar">
      <div class="bar__row"><span class="bar__plan">Distribuimi</span></div>
      <div class="bar__meta">${escapeHtml(ditaJavës(new Date()))}, ${escapeHtml(dataPaVit(new Date()))}</div>
      <div class="tabs tabs--rrjeta tabs--tre" role="tablist">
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
      ngarko();
    }));
}

/* ------------------------------------------------------------ lista */
async function ngarko() {
  const out = el('#out'), al = el('#al');
  const imja = ++seria;
  hideAlert(al);
  out.innerHTML = '<div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i><i></i></div>';

  const p = PAMJET.find(x => x.id === pamja);
  const args = p.status ? { p_status: p.status } : { p_date: sotISO() };

  const { data, error } = await sb.rpc('distributor_orders', args);
  if (imja !== seria) return;
  if (error) { out.innerHTML = ''; return showAlert(al, gabim(error)); }

  let lista = data || [];
  if (pamja === 'imja')     lista = lista.filter(o => o.imja);
  if (pamja === 'mbyllura') lista = lista.filter(o => o.status === 'e_dorezuar'
                                                   || o.status === 'e_paderguar');

  if (!lista.length) {
    out.innerHTML = `<p class="empty">${
      pamja === 'reja'     ? 'Asnjë porosi e re.'
    : pamja === 'imja'     ? 'Nuk ke asnjë porosi në dorë.'
                           : 'Ende asnjë porosi e mbyllur sot.'}</p>`;
    return;
  }

  /* Permbledhja ne krye. Distributori qe nis diten do te dije se sa
     ndalesa ka perpara dhe sa prej tyre nuk presin — jo ta numeroje
     vete duke rreshqitur listen. */
  const urg = lista.filter(o => o.urgency === 'urgjente').length;
  let html = `<p class="lst__sa">${lista.length} ${
    lista.length === 1 ? 'porosi' : 'porosi'}${
    urg ? ` · <b>${urg} urgjente</b>` : ''}</p><ul class="lst">`;

  for (const o of lista) {
    const urgjente = o.urgency === 'urgjente';
    const ku = [o.territory_name, o.plan_title].filter(Boolean).map(escapeHtml).join(' · ');
    const koha = o.status === 'e_dorezuar' && o.delivered_at
        ? 'dorëzuar ' + ora(new Date(o.delivered_at))
      : o.status === 'e_paderguar' ? 'nuk u dorëzua'
      : o.picked_up_at ? 'marrë ' + ora(new Date(o.picked_up_at))
      : dataShkurt(new Date(o.order_date + 'T00:00:00'));

    /* Harta si rresht i prekshem, jo si lidhje e vogel brenda nje
       rreshti gri. Distributori e shtyp ne makine, shpesh me doreza. */
    const harta = (o.latitude != null && o.longitude != null)
      ? lidhjetEHartes(o.latitude, o.longitude) : [];

    html += `<li class="ord${urgjente ? ' ord--urgjente' : ''}" data-o="${o.order_id}">
      <div class="ord__top">
        <span class="ord__name">${escapeHtml(o.client_name || '(pa emër)')}</span>
        ${urgjente ? '<span class="flamur">urgjente</span>' : ''}
      </div>
      ${/* Porosia eshte arsyeja e kesaj karte: çfare duhet ngarkuar.
           Rri e para dhe me e dukshme se gjithçka tjeter. */''}
      ${o.note ? `<div class="ord__porosi">${escapeHtml(o.note)}</div>` : ''}
      ${o.address_text || harta.length
        ? `<div class="ord__vend">
             ${o.address_text ? `<span class="ord__adr">${escapeHtml(o.address_text)}</span>` : ''}
             ${harta.map(l => `<a class="ord__harte" target="_blank" rel="noopener"
                   href="${l.href}">${l.ikona}<span>${escapeHtml(l.teksti)}</span></a>`).join('')}
           </div>` : ''}
      ${o.undelivered_reason ? `<div class="ord__arsye">${escapeHtml(o.undelivered_reason)}</div>` : ''}
      <div class="ord__meta">${ku}${ku ? ' · ' : ''}${escapeHtml(koha)}</div>
      ${/* Veprimet gjithmone ne rreshtin e vet, gjithmone ne te njejtin
           vend. Me pare rrinin here djathtas nje rreshti teksti e here
           poshte tij, varesisht sa i gjate ishte ai tekst — pra syri
           duhej ta rigjente butonin ne çdo karte. */''}
      <div class="ord__act">${butonat(o)}</div>
    </li>`;
  }
  out.innerHTML = html + '</ul>';

  out.querySelectorAll('[data-s]').forEach(b =>
    b.addEventListener('click', () => vendos(b, b.closest('.ord').dataset.o,
                                            b.dataset.s, b.dataset.emri)));
}

function butonat(o) {
  if (o.status === 'ne_pritje')
    return `<button class="act" data-s="ne_distribuim">Merr</button>`;
  if (o.status === 'ne_distribuim')
    return `<button class="act act--quiet" data-s="e_paderguar"
              data-emri="${escapeHtml(o.client_name || '')}">Nuk u dorëzua</button>
            <button class="act act--ok" data-s="e_dorezuar">Dorëzova</button>`;
  return `<button class="act act--quiet" data-s="ne_distribuim">Kthe në dorë</button>`;
}

/* ---------------------------------------------------------- veprimet */
async function vendos(btn, orderId, status, emri) {
  if (status === 'e_paderguar') return sheetArsyeja(orderId, emri);

  const al = el('#al'); hideAlert(al);
  const teksti = btn.textContent;
  setBusy(btn, true, '…');
  try {
    const { error } = await sb.rpc('set_order_status',
      { p_order_id: orderId, p_status: status });
    if (error) throw error;
    await ngarko();
  } catch (e) {
    setBusy(btn, false, teksti);
    showAlert(al, gabim(e));
  }
}

function sheetArsyeja(orderId, emri) {
  /* Me pare kjo flete ndertohej dhe mbyllej me kod te vetin, kopje e asaj
     te agjentit. Dy kopje do te thone se çdo ndreqje e njeres nuk e arrin
     kurre tjetren. Tani te dyja vijne nga i njejti vend. */
  const wrap = fletë(`
      <div class="sheet__h">Nuk u dorëzua</div>
      <div class="sheet__sub">${escapeHtml(emri || '')}</div>
      <div class="alert" id="sAl" role="alert" hidden></div>
      <div class="field" style="margin-top:16px">
        <label class="field__label" for="ars">Arsyeja</label>
        <textarea id="ars" placeholder="p.sh. lokali i mbyllur, klienti e anuloi"></textarea>
      </div>
      <div class="sheet__btns">
        <button class="btn btn--ghost2" data-x type="button">Anulo</button>
        <button class="btn" id="ruaj" type="button">Ruaj</button>
      </div>`);

  const close = () => wrap.querySelector('.sheet__veil').click();
  const sAl = wrap.querySelector('#sAl');
  const ta = wrap.querySelector('#ars');
  const ruaj = wrap.querySelector('#ruaj');
  /* Arsyeja eshte e detyrueshme, pra fokusi ka vend ketu — por pret sa te
     mbarroje hyrja e fletes, qe tastiera te mos luftoje me animacionin. */
  setTimeout(() => ta.focus(), 320);

  ruaj.addEventListener('click', async () => {
    hideAlert(sAl);
    const v = ta.value.trim();
    if (!v) { ta.setAttribute('aria-invalid','true'); return showAlert(sAl, 'Shkruaj arsyen.'); }
    setBusy(ruaj, true, 'Po ruaj…');
    try {
      const { error } = await sb.rpc('set_order_status',
        { p_order_id: orderId, p_status: 'e_paderguar', p_reason: v });
      if (error) throw error;
      /* Thote se u ruajt para se te mbyllet: pa kete shenje distributori
         mbetet duke u pyetur nese shtypja u regjistrua. */
      setBusy(ruaj, false, 'U ruajt');
      ruaj.classList.add('btn--kryer');
      await new Promise(res => setTimeout(res, 420));
      close();
      await ngarko();
    } catch (e) {
      setBusy(ruaj, false, 'Ruaj');
      showAlert(sAl, gabim(e));
    }
  });
}

/* --------------------------------------------------------- hyrja */
export async function renderDistributor(node, prof) {
  view = node; profile = prof; pamja = 'reja';
  skelet();
  await ngarko();
}
