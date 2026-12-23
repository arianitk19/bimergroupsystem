/* Raportet.
   -------------------------------------------------------------------
   Ky modul rri jashte paneleve sepse e perdorin te dy: administratorja
   dhe menaxheret. Kopjimi do te ishte me i shpejte per nje çast dhe me i
   shtrenjte perjetesisht — pikerisht ajo ndodhi me fleten e detajeve te
   distributorit, ku nje kopje e vjeter mbeti pa çdo ndreqje qe mori
   origjinali per dite me radhe, pa qe askush ta vinte re.

   Pamja eshte e njejta per te dy rolet. Ajo qe ndryshon eshte çfare
   kthejne vete funksionet e bazes: RLS-ja dhe terrenet e perdoruesit
   vendosin, jo kjo faqe. Pra nje menaxhere nuk sheh me shume duke hapur
   te njejtin ekran. */
import { sb } from './sb.js';
import { el, setBusy, showAlert, hideAlert, escapeHtml, iso, dataGjatë, gabim } from './ui.js';
import { bejXlsx, shkarko } from './xlsx.js';
import { pdfTabele } from './pdf.js';
import { zgjidhDaten, dataShqip } from './kalendar.js';

const ROLE_SQ = { super_admin:'Administrator', menaxher:'Menaxher',
                  agjent:'Agjent', distributor:'Distributor' };

/* Dy emra per secilin raport me qellim: `etiketa` hyn ne titullin e
   tabeles dhe ne emrin e dosjes se shkarkuar, ku duhet e plote; `skeda`
   eshte ajo qe shkruhet mbi butonin, ku nje emer i gjate thyhet ne dy
   rreshta dhe e ben rreshtin e butonave te pabarabarte. */
const RAPORTET = {
  person: {
    etiketa: 'Sipas personit', skeda: 'Personi',
    rpc: 'report_by_person',
    krye: ['Personi','Roli','Ditë pune','Vizita','Pika unike','Të anuluara','Porosi','Minuta'],
    numra: 2,
    rresht: (r) => [r.person_name, ROLE_SQ[r.person_role] || r.person_role || '',
                    r.dite_pune, r.vizita, r.pika_unike, r.te_anuluara, r.porosi, r.minuta_total],
    bosh: 'Asnjë vizitë në këtë interval.'
  },
  terren: {
    etiketa: 'Sipas terrenit', skeda: 'Terreni',
    rpc: 'report_by_territory',
    krye: ['Terreni','Rajoni','Pika','Të vizituara','Mbulimi %','Vizita','Porosi'],
    numra: 2,
    rresht: (r) => [r.territory_name, r.region_name, r.pika, r.vizituara,
                    r.mbulimi, r.vizita, r.porosi],
    bosh: 'Asnjë terren me pika.'
  },
  probleme: {
    etiketa: 'Problemet e terrenit', skeda: 'Problemet',
    rpc: 'report_problems',
    krye: ['Terreni','Arsyeja','Sa herë','Ende të hapura','Pika të ndryshme'],
    numra: 2,
    /* "Sa here" dhe "Pika te ndryshme" ndahen me qellim: dhjete raporte
       nga nje pike e vetme jane nje dyqan kokeforte, ndersa dhjete nga
       dhjete pika jane nje model qe kerkon vendim. Nje numer i vetem i
       ngaterron te dyja. */
    rresht: (r) => [r.territory_name, r.kategoria, r.sa, r.te_hapura, r.pika_te_ndryshme],
    bosh: 'Asnjë problem i shënuar në këtë interval.'
  },
  pambuluar: {
    etiketa: 'Pa vizitë', skeda: 'Pa vizitë',
    rpc: 'report_uncovered',
    krye: ['Pika','Adresa','Lloji','Bashkëpunimi','Plani','Terreni','Nr.','Vizita e fundit'],
    numra: 6,
    rresht: (r) => [r.client_name, r.address_text || '', r.type_code || '',
                    r.cooperation || '', r.plan_title || '', r.territory_name || '',
                    r.original_nr ?? '', r.vizita_e_fundit || 'kurrë'],
    bosh: 'Të gjitha pikat janë vizituar në këtë interval.'
  }
};

let llojiRaportit = 'person';
let seria = 0;
let kutia = null;   // elementi ku vizatohet gjithçka

export function viewRaportet(node) {
  kutia = node;
  const sot = new Date();
  const para7 = new Date(sot); para7.setDate(sot.getDate() - 6);

  kutia.innerHTML = `
    <div class="seg seg--raport">
      ${Object.entries(RAPORTET).map(([k, r]) =>
        `<button type="button" data-r="${k}" aria-pressed="${k === llojiRaportit}"
          >${escapeHtml(r.skeda || r.etiketa)}</button>`).join('')}
    </div>
    <div class="rng">
      <label class="field__label" for="nga">Nga</label>
      <input id="nga" type="hidden" value="${iso(para7)}">
      <button class="dt" id="ngaBtn" type="button">${escapeHtml(dataShqip(iso(para7)))}</button>
      <label class="field__label" for="deri">Deri</label>
      <input id="deri" type="hidden" value="${iso(sot)}">
      <button class="dt" id="deriBtn" type="button">${escapeHtml(dataShqip(iso(sot)))}</button>
      <button class="act" id="gjej" type="button">Shfaq</button>
    </div>
    <div class="shpejt">
      <button class="chip" data-d="0" type="button">Sot</button>
      <button class="chip" data-d="6" type="button">7 ditë</button>
      <button class="chip" data-d="29" type="button">30 ditë</button>
    </div>
    <div id="rez"></div>`;

  el('#gjej').addEventListener('click', raporti);
  kutia.querySelectorAll('[data-r]').forEach(b =>
    b.addEventListener('click', () => {
      llojiRaportit = b.dataset.r;
      kutia.querySelectorAll('[data-r]').forEach(x =>
        x.setAttribute('aria-pressed', String(x.dataset.r === llojiRaportit)));
      raporti();
    }));
  kutia.querySelectorAll('[data-d]').forEach(b =>
    b.addEventListener('click', () => {
      const n = Number(b.dataset.d);
      const d = new Date(); const nga = new Date(); nga.setDate(d.getDate() - n);
      vendosDaten('nga', iso(nga)); vendosDaten('deri', iso(d));
      raporti();
    }));

  /* Kalendari i sistemit vjen ne gjuhen e telefonit — ne nje pajisje me
     anglisht, "December 2026" brenda nje paneli krejt shqip. Prandaj datat
     zgjidhen me kalendarin tone. */
  for (const fushë of ['nga', 'deri']) {
    el('#' + fushë + 'Btn').addEventListener('click', async () => {
      const zgjedhur = await zgjidhDaten({
        vlera: el('#' + fushë).value,
        titull: fushë === 'nga' ? 'Nga data' : 'Deri më'
      });
      if (!zgjedhur) return;
      vendosDaten(fushë, zgjedhur);
      raporti();
    });
  }
  raporti();
}

/* Vlera dhe teksti i dukshem mbahen ne hap ne nje vend te vetem. */
function vendosDaten(fushë, vlerë) {
  const f = el('#' + fushë), b = el('#' + fushë + 'Btn');
  if (f) f.value = vlerë;
  if (b) b.textContent = dataShqip(vlerë);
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
      <button class="act act--quiet" id="pdf" type="button">Shkarko PDF</button>
      ${/* "1 rreshta" nuk eshte shqip. Nje raport qe kthen nje rresht te
             vetem eshte i zakonshem — nje terren, nje person, nje dite —
             dhe gabimi del pikerisht atehere. */''}
      <span class="eks__n">${rreshtat.length} ${
        rreshtat.length === 1 ? 'rresht' : 'rreshta'}</span>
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
  /* Me pare kjo therriste window.print(). Shfletuesi i vinte vete koka-kembet
     e tij ne flete: adresen e plote te faqes poshte majtas dhe "Page 1 of 2"
     poshte djathtas. Ato nuk hiqen dot me CSS — jane te shfletuesit, jo te
     faqes. Tani fleten e shkruan vete aplikacioni, me "Faqja 1/2" ne shqip. */
  el('#pdf').addEventListener('click', () => {
    shkarko(pdfTabele({
      titull: def.etiketa,
      nentitull: dataGjatë(new Date(nga + 'T00:00:00')) + ' \u2013 '
               + dataGjatë(new Date(deri + 'T00:00:00')),
      krye: def.krye,
      rreshtat,
      ngaNumri: def.numra
    }), `bimer-${llojiRaportit}-${nga}-${deri}.pdf`);
  });
}

