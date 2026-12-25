/* Copeza te vogla nderfaqeje qe perdoren kudo. */

/* Kthen elementin e pare qe perputhet.
   Nje id i dyfishte ne faqe eshte gabimi qe i bllokoi te kater panelet me
   12.12.2026: butoni i daljes dhe kontejneri i permbajtjes kishin te dyja
   id="out", dhe paneli i shkruante te dhenat brenda butonit. Nga jashte
   dukej sikur asgje nuk ngarkohej. Prandaj ketu nuk kthehet vetem i pari
   ne heshtje — nese ka me shume se nje, kjo thuhet menjehere ne konsole,
   qe gabimi te kapet ne minuten e pare dhe jo pas nje dite ne terren. */
export function el(sel) {
  const te_gjithe = document.querySelectorAll(sel);
  if (te_gjithe.length > 1) {
    console.error(
      `[bimer] "${sel}" perputhet me ${te_gjithe.length} elemente. `
      + 'Nje id duhet te jete unik: paneli mund te po shkruan ne elementin e gabuar.',
      te_gjithe);
  }
  return te_gjithe[0] || null;
}

export function setBusy(button, busy, label) {
  button.disabled = busy;
  // Ndertohet me nyje, jo me innerHTML: etiketa mund te vije nje dite nga
  // te dhenat, dhe atehere nje emer me <b> do te ishte vrime e hapur.
  button.textContent = '';
  if (busy) {
    const sp = document.createElement('span');
    sp.className = 'spinner';
    sp.setAttribute('aria-hidden', 'true');
    button.appendChild(sp);
  }
  button.appendChild(document.createTextNode(label));
}

export function showAlert(node, message, kind) {
  if (!node) return;
  node.textContent = message;
  node.className = 'alert' + (kind === 'ok' ? ' alert--ok' : '');
  node.hidden = false;
  // Njoftimi rri ne krye te pamjes. Nese perdoruesi eshte rreshkitur poshte
  // — p.sh. te rreshti i fundit i listes se perdoruesve — mesazhi shfaqet
  // jashte ekranit dhe veprimi duket sikur nuk ndodhi fare. Prandaj e
  // sjellim ne shikim: nje njoftim qe nuk shihet nuk eshte njoftim.
  try { node.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  catch { try { node.scrollIntoView(); } catch { /* s'ka ku te rreshkitet */ } }
}

export function hideAlert(node) { if (node) node.hidden = true; }

export function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

/* ---------------------------------------------------------------- datat
   Nuk mbeshtetemi te Intl me 'sq-AL': shumica e shfletuesve nuk e kane ate
   locale dhe bien ne anglisht. Emrat i shkruajme vete, qe çdo pajisje te
   tregoje te njejten gje ne shqip. */
const MUAJT = ['janar','shkurt','mars','prill','maj','qershor',
               'korrik','gusht','shtator','tetor','nëntor','dhjetor'];
const MUAJT_SHK = ['jan','shk','mar','pri','maj','qer','kor','gsh','sht','tet','nën','dhj'];
export const DITET = ['e hënë','e martë','e mërkurë','e enjte','e premte','e shtunë','e diel'];

const dy = (n) => String(n).padStart(2, '0');

/** E hënë, e martë… për një Date (0 = e hënë). */
export function ditaJavës(d) { return DITET[(d.getDay() + 6) % 7]; }

/* Dita e planit ruhet ne baze si tekst pa theks — 'hane', 'merkure'.
   DITET eshte varg me indeks 0–6, keshtu qe DITET['hane'] jep undefined dhe
   emri i grupit binte gjithmone te "pa dite", edhe kur dita ishte e ditur.
   Kjo e perkthen kodin ne emer te lexueshem. */
const DITE_KOD = {
  hane: 'E hënë', marte: 'E martë', merkure: 'E mërkurë', enjte: 'E enjte',
  premte: 'E premte', shtune: 'E shtunë', diel: 'E diel', diele: 'E diel'
};

export function emriIDites(kodi) {
  if (!kodi) return 'Pa ditë të caktuar';
  const k = String(kodi).trim().toLowerCase();
  return DITE_KOD[k] || String(kodi);
}

/* Rendi i vertete i javes. Renditja e bazes eshte alfabetike mbi tekstin,
   keshtu qe 'enjte' dilte para 'hane' dhe agjenti e mërkurën shihte ne krye
   planet e se enjtes. 1 = e hene. 98 = dite e panjohur, 99 = pa dite. */
const DITE_RENDI = {
  hane: 1, marte: 2, merkure: 3, enjte: 4, premte: 5, shtune: 6, diel: 7, diele: 7
};

export function rendiIDites(kodi) {
  if (!kodi) return 99;
  const r = DITE_RENDI[String(kodi).trim().toLowerCase()];
  return r === undefined ? 98 : r;
}

/** Rendi i sotem: 1 = e hene ... 7 = e diel. */
export function rendiISotem(d = new Date()) { return ((d.getDay() + 6) % 7) + 1; }

/* Kodi i dites, si e shkruan baza te route_plans.workday. E shtuna dhe e
   diela kthejne null: nuk ka plan pune per to, dhe nje plan i shpikur eshte
   me keq se asnje. */
const DITE_KODI = { 1: 'hane', 2: 'marte', 3: 'merkure', 4: 'enjte', 5: 'premte' };
export function kodiISotem(d = new Date()) { return DITE_KODI[rendiISotem(d)] || null; }

/** 11 dhjetor 2026 */
export function dataGjatë(d) { return d.getDate() + ' ' + MUAJT[d.getMonth()] + ' ' + d.getFullYear(); }

/** 11 dhjetor */
export function dataPaVit(d) { return d.getDate() + ' ' + MUAJT[d.getMonth()]; }

/** 11 dhj */
export function dataShkurt(d) { return d.getDate() + ' ' + MUAJT_SHK[d.getMonth()]; }

/** 10:43 — gjithmonë 24-orësh, si në Kosovë. */
export function ora(d) { return dy(d.getHours()) + ':' + dy(d.getMinutes()); }

/* Njejes apo shumes.
   -------------------------------------------------------------------
   Shqipja nuk e fal "1 pika" ose "1 vizita", dhe raportet kthejne shpesh
   nje rresht te vetem — nje terren, nje person, nje dite. Pra gabimi nuk
   eshte i rralle: del pikerisht ne rastin me te thjeshte. */
export function njesia(n, njejes, shumes) {
  return n + ' ' + (n === 1 ? njejes : shumes);
}

/* Data si 'VVVV-MM-DD', per fushat e datave dhe per thirrjet e bazes.
   -------------------------------------------------------------------
   Shkruhet nga pjeset LOKALE te dates, jo me toISOString(): ai kthen
   kohen UTC, pra çdo mbremje pas ores 01:00 tonen do te jepte diten e
   nesermen. Nje raport "sot" i hapur ne mbremje do te kerkonte nje dite
   qe ende nuk ka nisur, dhe do te kthehej bosh pa shpjegim.

   Ky funksion mungonte: raportet e importonin nga ketu, por askush nuk
   e kishte shkruar. Importi deshtonte, dhe me te binte i gjithe paneli i
   administratores — nuk hapej fare. */
export function iso(d) {
  return d.getFullYear() + '-' + dy(d.getMonth() + 1) + '-' + dy(d.getDate());
}


/* ===================================================================
   Fleta e poshtme — nje zbatim i vetem per gjithe sistemin
   ------------------------------------------------------------------
   Rrinte brenda panelit te agjentit, dhe distributori kishte nje kopje
   te vetën, te shkruar me dore. Dy kopje do te thote se çdo ndreqje e
   njeres nuk e arrin kurre tjetren — dhe mbyllja e fletes eshte
   pikerisht vendi ku nje gabim e kthen dritaren ne kurth pa dalje.
   =================================================================== */
/* Fletet mund te rrine njera mbi tjetren: fleta e problemit hapet mbi
   fleten e pikes. Pa kete varg, çdo flete e hapur degjonte Escape-n ne
   dokument dhe nje shtypje e vetme i mbyllte te gjitha — pra agjenti
   humbiste edhe fleten poshte, qe nuk kishte ndermend ta mbyllte.
   Tani Escape e mbyll vetem ate te siperm. */
const vargu = [];

export function fletë(html) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet';
  wrap.innerHTML = `<div class="sheet__veil" data-x></div>
    <div class="sheet__box" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(wrap);
  /* Zhdukja e menjehershme e nje dritareje te le pershtypjen se diçka
     shkoi keq. Mbyllet duke rreshqitur poshte, siç u hap duke ardhur lart.
     Afati e heq nga faqja edhe nese animacioni nuk niset fare. */
  let mbyllet = false;
  vargu.push(wrap);
  const close = () => {
    if (mbyllet) return;
    mbyllet = true;
    const i = vargu.indexOf(wrap);
    if (i >= 0) vargu.splice(i, 1);
    document.removeEventListener('keydown', esc);
    wrap.classList.add('sheet--mbyllet');
    setTimeout(() => wrap.remove(), 260);
  };
  function esc(e) {
    if (e.key !== 'Escape') return;
    if (vargu[vargu.length - 1] !== wrap) return;   // vetem e siperma
    close();
  }
  wrap.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', close));
  document.addEventListener('keydown', esc);
  return wrap;
}

/* ===================================================================
   Lidhjet e hartes
   ------------------------------------------------------------------
   Google Maps punon kudo, prandaj mbetet e para dhe e sigurta. Por nje
   agjente me iPhone e ka Apple Maps si harte te saj, dhe nje me Samsung
   mund te kete Samsung Maps: hapja me force e Google-it i nxjerr nga
   programi qe perdorin çdo dite.

   Ne Android, "geo:" ia dorezon sistemit — hapet harta qe ka vendosur
   vete perdoruesi, çfaredo qofte ajo. Ne iPhone, maps.apple.com hap Apple
   Maps drejtperdrejt. Gjetke shfaqet vetem Google.

   Numrat shkruhen me String(): JavaScript perdor gjithmone pike dhjetore,
   pra nje pajisje me gjuhe qe shkruan presje nuk e prish dot adresen.
   =================================================================== */
/* Ikona per lidhjet e hartes.
   -------------------------------------------------------------------
   Keto jane vizatime tonat, jo logot e Google-it apo te Apple-it: ato jane
   shenja marke dhe nuk riprodhohen. Qellimi eshte qe distributori ta njohe
   me nje shikim se ku e çon butoni, dhe per kete mjafton qe te dyja te jene
   qarte te ndryshme nga njera-tjetra: nje gjilpere harte, nje shigjete
   navigimi, nje harte e palosur. Emri rri bri tyre, pra asgje nuk mbetet me
   hamendje. */
const IKONA_GJILPERE =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" ' +
  'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"/>' +
  '<circle cx="12" cy="10" r="2.6"/></svg>';

const IKONA_SHIGJETE =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" ' +
  'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M21 3 10.5 21l-2-8.5L0 10.5 21 3Z" transform="translate(1.5 0)"/></svg>';

const IKONA_HARTE =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" ' +
  'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4Z"/>' +
  '<path d="M9 4v13M15 6.5v13"/></svg>';

export function lidhjetEHartes(lat, lng) {
  if (lat == null || lng == null) return [];
  const p = String(lat) + ',' + String(lng);
  const lidhjet = [{
    href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(p),
    teksti: 'Google Maps',
    ikona: IKONA_GJILPERE
  }];

  const ua = navigator.userAgent || '';
  const iOS = /iPad|iPhone|iPod/.test(ua)
    || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);   // iPad modern

  if (iOS) {
    lidhjet.push({ href: 'https://maps.apple.com/?q=' + encodeURIComponent(p),
                   teksti: 'Apple Maps', ikona: IKONA_SHIGJETE });
  } else if (/Android/.test(ua)) {
    /* Ia le sistemit: hapet harta e parazgjedhur e pajisjes. */
    lidhjet.push({ href: 'geo:' + p + '?q=' + encodeURIComponent(p),
                   teksti: 'Harta e telefonit', ikona: IKONA_HARTE });
  }
  return lidhjet;
}

/* Perkthimi i gabimeve ne fjale qe i kuptojne njerezit.
   Rrinte i kopjuar fjale per fjale ne te kater panelet — admin, menaxher,
   distributor, agjent — bashke me komentin e vet. Kater kopje te njejta
   do te thote qe nje ndreqje duhet mbajtur mend kater here, dhe heren qe
   harrohet, nje panel mbetet me sjelljen e vjeter pa qe askush ta vere re.
   Pikerisht kjo ndodhi me fleten e detajeve te distributorit. */
export function gabim(e) {
  const m = (e && e.message || '').toLowerCase();
  if (m.includes('failed to fetch') || m.includes('network'))
    return 'Nuk ka lidhje me serverin. Provo përsëri.';
  /* Kodi shfaqet bashke me mesazhin. Nje gabim qe ndodh ne terren vjen te
     ne i treguar me fjale — "me doli njefare gabimi" — dhe pa kod askush
     nuk e vendos dot ku ndodhi. Me kodin, mesazhi e thote vete vendin:
     42501 eshte autorizim, 23505 dublikate, PGRST nje mospërputhje e API-se. */
  const baza = (e && e.message) || 'Diçka nuk shkoi. Provo përsëri.';
  const kodi = e && e.code ? String(e.code) : '';
  return kodi ? baza + ' [' + kodi + ']' : baza;
}
