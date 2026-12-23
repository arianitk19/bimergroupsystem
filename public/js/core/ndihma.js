/* =========================================================================
   Ndihma — pikëpyetja në kokë
   -------------------------------------------------------------------------
   Nje sistem qe duhet shpjeguar nga goja e nje personi tjeter nuk eshte i
   mbaruar. Agjenti qe ngec ne terren ne oren 9 nuk ka ke te pyese; dhe
   administratorja nuk mund te jete telefon ndihme per kater role njekohesisht.

   Prandaj udhezimet rrine brenda vete aplikacionit, ndahen sipas rolit, dhe
   jane te shkurtra sa te lexohen duke ecur. Administratorja i sheh te
   gjitha, qe te mund t'ua shpjegoje punetoreve kur e marrin ne telefon.

   Nuk ka asnje thirrje ne rrjet ketu: ndihma duhet te hapet edhe kur
   interneti mungon, sepse pikerisht atehere nevojitet me shume.
   ========================================================================= */

import { fletë, escapeHtml } from './ui.js';

/* Nje seksion: titulli qe shtypet, dhe hapat brenda.
   Hapat jane fjali te plota, jo fjale kyçe: lexuesi eshte nje punetor ne
   terren, jo nje programues qe plote boshllequt vete. */
const UDHEZIMET = {

  /* ---------------------------------------------------------------- agjent */
  agjent: {
    emri: 'Agjenti',
    hyrje: 'Gjithçka që të duhet për një ditë pune, nga hyrja deri te mbyllja e vizitës së fundit.',
    pjeset: [
      { t: 'Si hyj në sistem',
        h: ['Hape aplikacionin dhe shkruaj përdoruesin që të ka dhënë administratorja — pa hapësira, pa pika.',
            'Shkruaj fjalëkalimin. Syri në anën e djathtë e shfaq, nëse do ta kontrollosh.',
            'Herën e parë sistemi të kërkon ta ndërrosh fjalëkalimin. Zgjidh një që e mban mend, së paku 8 shenja.',
            'Pas kësaj sistemi të mban të kyçur. Nuk ke nevojë të hysh çdo mëngjes.'] },

      { t: 'Si e nis dhe e mbyll një vizitë',
        h: ['Lista e ditës hapet vetë, me pikat sipas radhës që ke në terren.',
            'Shtyp pikën ku ndodhesh, pastaj "Fillo vizitën". Sistemi e shënon orën.',
            'Kur të mbarosh, shtyp "Mbyll vizitën". Aty shënon nëse ka porosi, komentin, dhe nëse ka ndonjë problem.',
            'Numri lart (p.sh. 3/44) tregon sa pika ke mbyllur sot. Shiriti mbushet vetë.'] },

      { t: 'Kur dyqani ka një problem',
        h: ['Te detajet e pikës, ose te mbyllja e vizitës, shtyp "Shëno një problem".',
            'Zgjidh arsyen: dyqani i mbyllur, nuk pranon bashkëpunim, pronari mungon, mall i prishur, ose shkruaje vetë.',
            'Mund të shtosh një foto — nga kamera ose nga galeria. Vetëm një, dhe vetëm nëse ndihmon.',
            'Administratorja e merr lajmërimin menjëherë. Ti vazhdo rrugën.'] },

      { t: 'Kur nuk ka internet',
        h: ['Puno normalisht. Sistemi i ruan vizitat në telefon dhe i dërgon vetë sapo kthehet lidhja.',
            'Nën kokë del një shirit që tregon sa veprime presin.',
            'Nëse diçka nuk u ruajt, shtyp atë shirit: sheh çfarë ndodhi, pse, dhe mund ta provosh sërish.',
            'Asgjë nuk humbet. Mos e rishkruaj të njëjtën vizitë dy herë.'] },

      { t: 'Pika e re dhe renditja',
        h: ['Nëse gjen një dyqan që nuk është në listë, shtyp "Shto pikë" dhe shkruaj emrin e adresën.',
            'Për ta ndërruar radhën e pikave, shtyp "Rendit" dhe lëvizi aty ku i do.',
            'Renditja ruhet për ty, jo për të tjerët.'] },

      { t: 'Lokacioni',
        h: ['Herën e parë telefoni pyet për lejen e lokacionit. Jepe — pa të, pika nuk e ruan dot vendin.',
            'Kur mbyll një vizitë, sistemi e ruan vendin e dyqanit. Herën tjetër të tregon sa larg je.',
            'Nëse lokacioni duket gabim, administratorja mund ta fshijë dhe ta ruash sërish.'] },
    ],
  },

  /* -------------------------------------------------------------- menaxher */
  menaxher: {
    emri: 'Menaxherja',
    hyrje: 'Ti i sheh të gjitha terrenet dhe të gjitha pikat, në çdo rajon.',
    pjeset: [
      { t: 'Çfarë sheh ti',
        h: ['Të gjitha rajonet, terrenet dhe pikat e kompanisë — jo vetëm një.',
            'Për secilin terren sheh sa pika janë mbyllur sot dhe sa kanë mbetur.',
            'Mund të punosh disa terrene në një ditë të vetme.'] },
      { t: 'Si e ndjek punën e ditës',
        h: ['Hape rajonin, pastaj terrenin. Lista tregon pikat me radhën e tyre.',
            'Shenja ✓ do të thotë vizituar sot; ✕ do të thotë jo.',
            'Historiku i katër vizitave të fundit qëndron pranë secilës pikë.'] },
      { t: 'Problemet dhe porositë',
        h: ['Problemet e shënuara nga agjentët shfaqen me terrenin dhe arsyen.',
            'Porositë shkojnë te distributori automatikisht; ti i sheh, nuk ke nevojë t\'i përcjellësh.'] },
    ],
  },

  /* ----------------------------------------------------------- distributor */
  distributor: {
    emri: 'Distributori',
    hyrje: 'Këtu vijnë porositë që shënojnë agjentët, me adresë dhe me hartë.',
    pjeset: [
      { t: 'Si e marr një porosi',
        h: ['Lista tregon porositë e hapura, me emrin e pikës dhe adresën.',
            'Shtyp "Merr" kur e ngarkon mallin. Agjenti dhe administratorja e shohin ndryshimin.',
            'Shtyp "Dorëzo" kur e lë te dyqani.'] },
      { t: 'Kur nuk arrin ta dorëzosh',
        h: ['Shtyp "Nuk u dorëzua" dhe shkruaj arsyen shkurt.',
            'Arsyeja shkon te administratorja. Pa të, askush nuk e di pse malli u kthye.'] },
      { t: 'Harta',
        h: ['Butoni i hartës e hap vendin te Google Maps, ose te harta e telefonit tënd.',
            'Nëse pika nuk ka lokacion të ruajtur, hapet adresa si tekst.'] },
    ],
  },

  /* ----------------------------------------------------------- super_admin */
  super_admin: {
    emri: 'Administratorja',
    hyrje: 'Ti i kontrollon llogaritë, terrenet, problemet dhe raportet e gjithë kompanisë.',
    pjeset: [
      { t: 'Si krijoj një llogari',
        h: ['Hape skedën "Punëtorët", pastaj "Shto punëtor".',
            'Shkruaj emrin, zgjidh rolin (agjent, menaxher, distributor) dhe cakto rajonin.',
            'Fjalëkalimin e parë ia jep ti. Punëtori detyrohet ta ndërrojë herën e parë që hyn.',
            'Pa rajon, agjenti nuk sheh asnjë plan. Menaxheret i shohin të gjitha pa rajon.'] },

      { t: 'Fjalëkalimi i harruar',
        h: ['Punëtori nuk mund ta rivendosë vetë — kjo është me qëllim.',
            'Hape "Punëtorët", gjeje personin, shtyp "Fjalëkalim i ri" dhe jepi një të përkohshëm.',
            'Ai detyrohet ta ndërrojë sapo të hyjë. Ti nuk e sheh kurrë fjalëkalimin e tij.'] },

      { t: 'Problemet',
        h: ['Skeda "Problemet" i mbledh të gjitha, me terrenin, agjentin, arsyen dhe foton.',
            'Shtyp një problem për ta parë të plotë. Fotoja hapet me një shtypje.',
            'Kur çështja zgjidhet, shtyp "Mbylle" dhe shkruaj çfarë u bë. Mbetet në histori.'] },

      { t: 'Raportet',
        h: ['Skeda "Raportet" nxjerr punën sipas terrenit, agjentit, problemeve dhe porosive.',
            'Zgjidh periudhën, pastaj shkarko si PDF ose si Excel.',
            'Raportet i sheh edhe menaxherja.'] },

      { t: 'Kur të merr dikush në telefon',
        h: ['Pyete së pari: a sheh shiritin nën kokë? Nëse po, është pa internet — puna ruhet vetë.',
            'Nëse thotë "një veprim nuk u ruajt", thuaji ta shtypë atë shirit dhe të provojë sërish.',
            'Nëse nuk hyn dot, kontrollo përdoruesin te "Punëtorët" dhe jepi fjalëkalim të ri.',
            'Udhëzimet e secilit rol i ke këtu lart — zgjidh rolin dhe lexoja bashkë me të.'] },
    ],
  },
};

/* Renditja e roleve ne zgjedhesin qe sheh vetem administratorja. */
const RADHA = ['super_admin', 'menaxher', 'agjent', 'distributor'];

function trupi(roli) {
  const u = UDHEZIMET[roli] || UDHEZIMET.agjent;
  return `
    <p class="ndh__hyrje">${escapeHtml(u.hyrje)}</p>
    ${u.pjeset.map((p, i) => `
      <details class="ndh__p"${i === 0 ? ' open' : ''}>
        <summary class="ndh__t">${escapeHtml(p.t)}</summary>
        <ol class="ndh__h">${p.h.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ol>
      </details>`).join('')}`;
}

export function hap(roli) {
  /* Administratorja i sheh te gjitha udhezimet, sepse pikerisht ajo i
     shpjegon kur dikush e merr ne telefon. Te tjeret shohin vetem te vetat:
     nje agjent qe hap ndihmen mes rruge nuk do te lexoje si krijohen
     llogarite. */
  const admin = roli === 'super_admin';
  const wrap = fletë(`
    <div class="sheet__h">Si përdoret</div>
    ${admin ? `<div class="seg seg--ndh" role="tablist">
      ${RADHA.map(r => `<button type="button" data-rol="${r}"
        aria-pressed="${r === roli}">${escapeHtml(UDHEZIMET[r].emri)}</button>`).join('')}
    </div>` : ''}
    <div class="ndh" id="ndhTrup">${trupi(roli)}</div>
    <div class="sheet__btns"><button class="btn" data-x type="button">Mbyll</button></div>`);

  if (admin) {
    const trup = wrap.querySelector('#ndhTrup');
    wrap.querySelectorAll('[data-rol]').forEach(b =>
      b.addEventListener('click', () => {
        wrap.querySelectorAll('[data-rol]').forEach(x => x.setAttribute('aria-pressed', 'false'));
        b.setAttribute('aria-pressed', 'true');
        trup.innerHTML = trupi(b.dataset.rol);
        trup.scrollIntoView({ block: 'nearest' });
      }));
  }
}

/* Lidh butonin ne koke. Thirret nje here, nga app.js, kur dihet roli. */
export function nis(roli) {
  const b = document.getElementById('ndihma');
  if (!b) return;
  b.hidden = false;
  b.addEventListener('click', () => hap(roli));
}
