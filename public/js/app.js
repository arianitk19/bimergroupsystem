import { sb } from './core/sb.js';
import { requireProfile, signOut } from './core/auth.js';
import { el, setBusy, showAlert, hideAlert, escapeHtml, fletë} from './core/ui.js';
import { registerSW } from './core/pwa.js';
import { lidhTemen } from './core/tema.js';
import { sa as saNeRadhe, sadeshtuara, deshtuarat, riprovo, pershkrimi,
         radhaIPlote, degjo as degjoRadhen, derdh } from './core/radha.js';
import * as Kambana from './core/kambana.js';
import * as Ndihma from './core/ndihma.js';
import { gjendja, kerkoLejen, degjoRiperteritjen } from './core/njoftimet.js';
import * as Instalo from './core/instalo.js';
import { renderAgjent } from './agjent.js';
import { renderMenaxher } from './menaxher.js';
import { renderDistributor } from './distributor.js';
import { renderAdmin } from './admin.js';

const HASH = {
  agjent: '#/agjent', menaxher: '#/menaxher',
  distributor: '#/distributor', super_admin: '#/admin'
};
registerSW();
lidhTemen();
matKoken();
/* Kapet heret: nese ngjarja le te kaloje, Chrome e harron dhe
   butoni i shtimit nuk ka me çfare te hape. */
Instalo.nis();

/* ===================================================================
   Lartësia e kokës matet nga vetë koka
   ------------------------------------------------------------------
   Shiriti i planit ngjitet nën kokën e ngjitur, pra i duhet të dijë sa
   e lartë është ajo. Deri tani ajo lartësi ishte një numër i shkruar me
   dorë në CSS — dhe dy herë radhazi ai numër humbi pa e vënë re askush.
   Kur mungon, top-i bëhet "auto" dhe ngjitja vdes në heshtje: shiriti
   thjesht ikën me faqen, dhe asgjë nuk duket si gabim.

   Tani numri vjen nga elementi vetë, pra nuk ka si të dalë nga rendi —
   as kur ndërron logoja, as kur rrotullohet telefoni, as kur shkronjat
   ngarkohen vonë dhe koka rritet me një piksel.
   =================================================================== */
function matKoken() {
  const koka = document.querySelector('.top');
  if (!koka) return;
  const mat = () => document.documentElement.style.setProperty(
    '--top-h', Math.round(koka.getBoundingClientRect().height) + 'px');
  mat();
  if (window.ResizeObserver) new window.ResizeObserver(mat).observe(koka);
  else window.addEventListener('resize', mat);
  /* Logoja dhe shkronjat mund të vijnë pas këtij çasti dhe ta rrisin kokën. */
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(mat).catch(() => {});
  const logo = koka.querySelector('img');
  if (logo && !logo.complete) logo.addEventListener('load', mat, { once: true });
}

const ROLE_SQ = {
  agjent: 'Agjent', menaxher: 'Menaxher',
  distributor: 'Distributor', super_admin: 'Administrator'
};

const view = el('#view');
let profile = null;

el('#dilja').addEventListener('click', async () => {
  await signOut();
  location.replace('/?e=dole');
});

function emri(p) {
  return [p.first_name, p.last_name].filter(Boolean).join(' ') || p.username;
}

/* ------------------------------------------------ ndrrimi i fjalekalimit */
function viewPasswordChange() {
  view.innerHTML = `
    <section class="pw">
      <h2>Vendos një fjalëkalim të ri</h2>
      <p>Fjalëkalimi i parë është i përkohshëm. Vendos një që e di vetëm ti para se të vazhdosh.</p>
      <div class="alert" id="pwAlert" role="alert" hidden></div>
      <div class="field field--pw">
        <label class="field__label" for="pw1">Fjalëkalimi i ri</label>
        <div class="field__box">
          <input id="pw1" type="password" autocomplete="new-password">
          <button type="button" class="field__peek" data-peek
            aria-label="Shfaq fjalëkalimin" aria-pressed="false">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
        </div>
        <div class="meter" id="meter"><span></span><span></span><span></span><span></span></div>
        <p class="field__hint" id="hint">Të paktën 8 shkronja ose numra.</p>
      </div>
      <div class="field field--pw">
        <label class="field__label" for="pw2">Përsërite</label>
        <div class="field__box">
          <input id="pw2" type="password" autocomplete="new-password">
          <button type="button" class="field__peek" data-peek
            aria-label="Shfaq fjalëkalimin" aria-pressed="false">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                 stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>
            </svg>
          </button>
        </div>
      </div>
      <button class="btn" id="pwSave" type="button">Ruaj dhe vazhdo</button>
    </section>`;

  const pw1 = el('#pw1'), pw2 = el('#pw2'), save = el('#pwSave'), box = el('#pwAlert');

  /* Syri mungonte ketu, ndersa kyçja e ka. Pikerisht ne kete ekran punetori
     shpik nje fjalekalim dhe duhet ta rishkruaje dy here, me gishta, ne
     telefon, pa e pare kurre — dhe nje gabim shkrimi e kthen pas pa i thene
     ku gaboi. Sjellja eshte e njejta me ate te kyçjes, deri te teksti. */
  view.querySelectorAll('[data-peek]').forEach(b => {
    const inp = b.previousElementSibling;
    b.addEventListener('click', () => {
      const duket = inp.type === 'text';
      inp.type = duket ? 'password' : 'text';
      b.setAttribute('aria-pressed', String(!duket));
      b.setAttribute('aria-label', duket ? 'Shfaq fjalëkalimin' : 'Fshih fjalëkalimin');
      inp.focus();
    });
  });
  const meter = el('#meter').children, hint = el('#hint');

  pw1.addEventListener('input', () => {
    const v = pw1.value;
    let s = 0;
    if (v.length >= 8) s++;
    if (/[a-zë]/i.test(v) && /\d/.test(v)) s++;
    if (v.length >= 12) s++;
    if (/[^A-Za-z0-9]/.test(v)) s++;
    for (let i = 0; i < 4; i++) {
      meter[i].className = i < s ? (s <= 1 ? 'warn' : 'on') : '';
    }
    hint.textContent = v.length < 8
      ? 'Të paktën 8 shkronja ose numra.'
      : (s <= 1 ? 'I dobët — shto numra ose shkronja të tjera.'
               : s === 2 ? 'I pranueshëm.' : 'I fortë.');
  });

  save.addEventListener('click', async () => {
    hideAlert(box);
    if (pw1.value.length < 8) return showAlert(box, 'Fjalëkalimi duhet të ketë të paktën 8 karaktere.');
    if (pw1.value !== pw2.value) return showAlert(box, 'Të dy fjalëkalimet nuk përputhen.');

    setBusy(save, true, 'Po ruaj…');
    try {
      const { error } = await sb.auth.updateUser({ password: pw1.value });
      if (error) throw error;
      const { error: e2 } = await sb.from('profiles')
        .update({ must_change_password: false }).eq('id', profile.id);
      if (e2) throw e2;
      profile.must_change_password = false;
      const dest = HASH[profile.role] || '#/agjent';
      if (location.hash === dest) render();
      else location.hash = dest;
    } catch (err) {
      setBusy(save, false, 'Ruaj dhe vazhdo');
      const m = (err.message || '').toLowerCase();
      showAlert(box,
        m.includes('should be different')
          ? 'Fjalëkalimi i ri duhet të jetë ndryshe nga i vjetri.'
        : m.includes('failed to fetch') || m.includes('network')
          ? 'Nuk ka lidhje me serverin. Kontrollo internetin dhe provo përsëri.'
        : m.includes('weak') || m.includes('at least')
          ? 'Fjalëkalimi është shumë i dobët. Zgjidh një më të gjatë.'
          : 'Fjalëkalimi nuk u ndërrua. Provo përsëri.');
    }
  });
}


/* ---------------------------------------------------------------- pelqimi
   Sistemi ruan koordinatat e punetorit ne kater veprime qe i nis ai vete:
   check-in, check-out, shtim pike, dhe ruajtje me dore e lokacionit. Kjo
   eshte e dhene personale e tij, jo e kompanise, dhe deri tani ai nuk ishte
   pyetur kurre. Teksti ketu e thote sakte se çfare ndodh dhe — po aq me
   rendesi — çfare NUK ndodh, sepse nje njoftim privatesie qe premton me
   shume se sa mban eshte me keq se asnje.

   Pa internet nuk shfaqet fare: pelqimi kerkon serverin, dhe nje buton qe
   nuk ben gje do t'i dukej i prishur. Agjenti me pelqim te dhene me pare
   vazhdon normalisht edhe pa rrjet, sepse profili i ruajtur e mban oren. */
function viewConsent() {
  const dest = HASH[profile.role] || '#/agjent';
  view.innerHTML = `
    <div class="panel-note pelq">
      <h2>Si e përdor sistemi vendndodhjen tuaj</h2>
      <p>Sistemi e ruan vendndodhjen tuaj vetëm kur ju prekni diçka vetë:</p>
      <ul class="pelq__lst">
        <li>kur bëni <b>check-in</b> te një pikë</li>
        <li>kur bëni <b>check-out</b></li>
        <li>kur <b>shtoni një pikë të re</b></li>
        <li>kur <b>ruani me dorë</b> lokacionin e një pike</li>
      </ul>
      <p>Kjo shërben për dy gjëra: të vërtetojë se vizita u bë te vendi i
         duhur, dhe ta mbushë vetë lokacionin e pikës, që herën tjetër ju ta
         gjeni më lehtë.</p>
      <h3 class="pelq__h">Çfarë nuk bën sistemi</h3>
      <p>Nuk ju ndjek gjatë ditës. Nuk e ruan rrugën tuaj mes dy pikave. Nuk
         e dërgon pozicionin tuaj askund në kohë reale, dhe askush — as
         administratorja — nuk mund të shohë ku ndodheni tani.</p>
      <p>Ndërsa aplikacioni është i hapur, telefoni mban një lexim të freskët
         të pozicionit, që check-in-i të jetë i menjëhershëm. Ai lexim
         qëndron vetëm në telefonin tuaj.</p>
      <p>Administratorja dhe menaxherja shohin pikat ku keni bërë check-in
         dhe orën — asgjë më shumë.</p>
      <div class="alert" id="pelqGab" hidden></div>
      <button class="btn" id="pelqOk" type="button">Pranoj dhe vazhdoj</button>
    </div>`;

  const btn = el('#pelqOk');
  const box = el('#pelqGab');
  btn.addEventListener('click', async () => {
    hideAlert(box);
    if (!navigator.onLine) {
      return showAlert(box, 'Nuk ka lidhje me internetin. Pëlqimi ruhet në server, '
        + 'prandaj lidhu një herë dhe provo përsëri.');
    }
    setBusy(btn, true, 'Po ruaj…');
    try {
      const { data, error } = await sb.rpc('prano_lokacionin');
      if (error) throw error;
      profile.location_consent_at = data || new Date().toISOString();
      if (location.hash === dest) render(); else location.hash = dest;
    } catch (err) {
      setBusy(btn, false, 'Pranoj dhe vazhdoj');
      const m = (err.message || '').toLowerCase();
      showAlert(box, m.includes('failed to fetch') || m.includes('network')
        ? 'Nuk ka lidhje me serverin. Provo përsëri.'
        : 'Pëlqimi nuk u ruajt. Provo përsëri.');
    }
  });
}



/* ------------------------------------------------------- ftesa per njoftime
   Leja kerkohet me nje prekje, kurre vete. Nje shfletues qe e sheh kerkesen
   te ngrihet pa veprim te perdoruesit e bllokon ate pergjithmone per faqen,
   dhe nje leje e bllokuar nuk kerkohet dot me nga kodi: agjenti do te mbetej
   pa njoftime pa rruge kthimi perveç rregullimeve te shfletuesit, te cilat
   nuk do t'i gjente. Prandaj nje rresht i qete, qe shfaqet nje here dhe del
   nga rruga sapo vendoset. */
const NJFT_HESHTUR = 'bimer.njoftimet.heshtur';

function ftesaENjoftimeve() {
  const kuti = el('#njft');
  if (!kuti) return;

  let heshtur = false;
  try { heshtur = localStorage.getItem(NJFT_HESHTUR) === '1'; } catch (_) { /* pa kujtese */ }
  if (heshtur) { kuti.hidden = true; return; }

  const inst = Instalo.gjendja();
  const njft = gjendja();

  /* Shkalla ka nje rend te detyruar, jo nje preference: ne iPhone njoftimet
     nuk punojne fare derisa aplikacioni te hapet nga Home Screen. Po ta
     pyesnim per njoftime perpara, agjenti do te jepte lejen, nuk do te
     merrte asgje, dhe nuk do ta merrte vesh kurre pse. */
  let teksti, veprimi = null;

  if (inst === 'me-buton') {
    teksti  = 'Shtoje Bimer-in në ekranin kryesor — hapet si aplikacion dhe punon edhe pa internet.';
    veprimi = { etiketa: 'Shto', bej: async () => {
      const u = await Instalo.instalo();
      if (!u) throw new Error('Nuk u shtua. Mund ta provosh përsëri më vonë.');
      return 'U shtua në ekranin kryesor.';
    } };
  } else if (inst === 'me-dore-ios') {
    teksti = 'Për njoftime, shtoje në Home Screen: prek butonin e ndarjes poshtë, '
           + 'zgjidh "Add to Home Screen", pastaj hape prej andej.';
  } else if (njft === 'pa-vendosur') {
    teksti  = 'Dëshiron njoftime për planin e ditës dhe vizitat e hapura?';
    veprimi = { etiketa: 'Po, lejo', bej: async () => {
      await kerkoLejen();
      degjoRiperteritjen();
      return 'Njoftimet u aktivizuan.';
    } };
  } else {
    kuti.hidden = true;
    if (njft === 'i-lejuar') degjoRiperteritjen();
    return;
  }

  kuti.hidden = false;
  kuti.innerHTML = `<span class="njft__tekst">${escapeHtml(teksti)}</span>
    ${veprimi ? `<button class="njft__po" id="njftPo" type="button">${escapeHtml(veprimi.etiketa)}</button>` : ''}
    <button class="njft__jo" id="njftJo" type="button">Jo tani</button>`;

  const mbyll = () => {
    try { localStorage.setItem(NJFT_HESHTUR, '1'); } catch (_) { /* pa kujtese */ }
    kuti.hidden = true;
  };
  el('#njftJo').addEventListener('click', mbyll);

  const po = el('#njftPo');
  if (po && veprimi) po.addEventListener('click', async () => {
    setBusy(po, true, 'Një çast…');
    try {
      const mesazhi = await veprimi.bej();
      kuti.innerHTML = `<span class="njft__tekst">${escapeHtml(mesazhi)}</span>`;
      /* Pas shtimit vjen hapi tjeter i shkalles — njoftimet. */
      setTimeout(() => { kuti.hidden = true; ftesaENjoftimeve(); }, 2200);
    } catch (err) {
      setBusy(po, false, veprimi.etiketa);
      kuti.innerHTML = `<span class="njft__tekst">${escapeHtml(err.message || 'Nuk u krye.')}</span>
        <button class="njft__jo" id="njftJo2" type="button">Mirë</button>`;
      el('#njftJo2').addEventListener('click', mbyll);
    }
  });
}

const ROUTES = {
  '#/fjalekalimi': viewPasswordChange,
  '#/agjent':      () => renderAgjent(view, profile),
  '#/menaxher':    () => renderMenaxher(view, profile),
  '#/distributor': () => renderDistributor(view, profile),
  '#/admin':       () => renderAdmin(view, profile)
};

/* Ruteri eshte edhe roja: nje rol nuk hyn dot ne panelin e nje roli tjeter
   duke shkruar hash-in me dore, dhe askush nuk e kalon dot ekranin e
   fjalekalimit. Kjo eshte vetem rehati — mbrojtja e vertete eshte RLS. */
function render() {
  if (profile.must_change_password) {
    if (location.hash !== '#/fjalekalimi') history.replaceState(null, '', '#/fjalekalimi');
    viewPasswordChange();
    return;
  }

  /* Pelqimi vjen pas fjalekalimit dhe para çdo paneli: nje punetor qe
     detyrohet ta nderroje fjalekalimin e ben ate te paren, dhe askush nuk
     hyn ne pune pa e pare njoftimin. Offline e kalon rojen, sepse profili i
     ruajtur e mban oren e pelqimit te dhene me pare; vetem hyrja e pare
     kerkon rrjet. */
  if (!profile.location_consent_at && !profile.offline) {
    viewConsent();
    return;
  }

  const mine = HASH[profile.role] || '#/agjent';
  const wanted = location.hash;

  if (wanted !== mine) { history.replaceState(null, '', mine); }

  /* Agjenti punon me telefon dhe me nje kolone te vetme: 560px eshte e sakta.
     Menaxheri, distributori dhe admini punojne me tabela dhe numra ne desktop,
     prandaj marrin gjeresine e plote. */
  const gjere = mine !== '#/agjent' && mine !== '#/fjalekalimi';
  document.querySelector('.page').classList.toggle('page--wide', gjere);

  /* Nje perjashtim ketu linte ekran krejt bosh. Agjenti e kishte rrjeten e
     vet brenda panelit, por menaxheri, distributori dhe administratorja jo:
     per ta, nje gabim i vetem do te thoshte aplikacion qe thjesht nuk hapet,
     pa asnje shpjegim dhe pa dalje. Rrjeta rri ketu, pra i mbulon te katert.

     Premtimi kapet veç: nje panel asinkron qe deshton nuk hedh dot gabim ne
     kete rresht — ai bie si refuzim i pakapur, dhe ekrani mbetet bosh
     njesoj. */
  try {
    const r = ROUTES[mine]();
    if (r && typeof r.catch === 'function') r.catch(deshtoiPaneli);
  } catch (e) {
    deshtoiPaneli(e);
  }

  /* Pas panelit, jo para: ftesa per njoftime nuk duhet te jete gjeja e pare
     qe sheh agjenti kur hap punen e dites. */
  ftesaENjoftimeve();
}

function deshtoiPaneli(e) {
  const kodi = e && e.code ? ' [' + String(e.code) + ']' : '';
  const teksti = (e && e.message) || 'Diçka nuk shkoi.';
  view.innerHTML = `<div class="alert" role="alert">
      Paneli nuk u hap: ${escapeHtml(teksti + kodi)}
    </div>
    <button class="btn" id="riprovo" type="button">Provo përsëri</button>`;
  const b = view.querySelector('#riprovo');
  if (b) b.addEventListener('click', render);
}

/* Shirit i hollë kur s'ka lidhje ose kur ka punë që pret të dërgohet.
   Agjenti duhet ta dijë pse lista nuk ngarkohet — dhe, më e rëndësishmja,
   se vizitat e tij nuk humbën, thjesht presin sinjalin. */
const koha = (k) => {
  if (!k) return '';
  const d = new Date(k);
  return isNaN(d) ? '' : d.toLocaleString('sq', { day: 'numeric', month: 'short',
                                                  hour: '2-digit', minute: '2-digit' });
};

/* ===================================================== puna e paruajtur
   Nje veprim qe deshton nuk humbet: radha e ruan me arsyen e vet. Por
   deri tani askush nuk i shihte dot, pra agjentja dinte vetem se "nje
   veprim nuk u ruajt" — pa ditur cili, pse, as si te vazhdonte.

   Kjo flete eshte rruga e dales. Tregon çfare pret, çfare deshtoi dhe
   pse; lejon nje prove te dyte, sepse shumica e refuzimeve jane te
   perkohshme; dhe, nese asgje nuk ndihmon, e nxjerr gjithçka si tekst
   qe agjentja t'ia dergoje administratores. Puna e nje dite nuk humbet
   per shkak te nje gabimi qe askush nuk e sheh. */
function fletaEPunes() {
  const pret = radhaIPlote();
  const keq  = deshtuarat();

  const rresht = (op, eKeq) => `
    <li class="pun__it${eKeq ? ' pun__it--keq' : ''}">
      <div class="pun__t">${escapeHtml(pershkrimi(op))}</div>
      <div class="pun__k">${escapeHtml(koha(op.kur))}</div>
      ${eKeq ? `<div class="pun__a">${escapeHtml(op.arsyeja || '')}</div>
        <button type="button" class="act" data-riprovo="${escapeHtml(op.id)}">Provo sërish</button>`
      : '<div class="pun__k">niset vetë kur të kthehet interneti</div>'}
    </li>`;

  const wrap = fletë(`
    <div class="sheet__h">Puna e paruajtur</div>
    <div class="sheet__sub">${pret.length + keq.length === 0
      ? 'Gjithçka u ruajt. Nuk ka asgjë në pritje.'
      : 'Asgjë nuk humbet. Këto presin ose duan një provë të dytë.'}</div>
    ${pret.length ? `<h3 class="nen">Po presin (${pret.length})</h3>
      <ul class="pun">${pret.map(o => rresht(o, false)).join('')}</ul>` : ''}
    ${keq.length ? `<h3 class="nen">Nuk u ruajtën (${keq.length})</h3>
      <ul class="pun">${keq.map(o => rresht(o, true)).join('')}</ul>` : ''}
    <div class="sheet__btns">
      ${keq.length ? '<button class="btn btn--ghost2" id="punKopjo" type="button">Kopjo për administratoren</button>' : ''}
      <button class="btn" data-x type="button">Mbyll</button>
    </div>`);

  wrap.querySelectorAll('[data-riprovo]').forEach(b =>
    b.addEventListener('click', () => {
      setBusy(b, true, 'Po provoj…');
      riprovo(b.dataset.riprovo);
      setTimeout(() => { wrap.querySelector('[data-x]').click(); fletaEPunes(); }, 600);
    }));

  const kop = wrap.querySelector('#punKopjo');
  if (kop) kop.addEventListener('click', async () => {
    /* Rruga e fundit: nese asgje nuk punon, puna del si tekst dhe shkon
       me dore. Me mire e shkruar ne nje mesazh sesa e humbur. */
    const teksti = keq.map(o =>
      `• ${pershkrimi(o)} — ${koha(o.kur)} — ${o.arsyeja || ''}`).join('\n');
    try {
      await navigator.clipboard.writeText('BIMER — punë e paruajtur:\n' + teksti);
      setBusy(kop, false, 'U kopjua');
    } catch {
      setBusy(kop, false, 'Kopjimi nuk u lejua');
    }
  });
}

function shiriti() {
  const n = saNeRadhe();
  /* Veprimet qe deshtuan vertet — jo per rrjetin, por sepse serveri i
     refuzoi — dilnin nga radha dhe nuk i shihte askush. Agjenti mbetej
     duke besuar se vizita u ruajt. Tani shiriti e thote, dhe nuk ikën
     derisa ta dije. */
  const d = sadeshtuara();
  const jashte = !navigator.onLine;
  let b = document.getElementById('netbar');

  if (!jashte && !n && !d) { if (b) b.remove(); return; }

  if (!b) {
    b = document.createElement('div');
    b.id = 'netbar'; b.className = 'netbar'; b.setAttribute('role', 'status');
    document.querySelector('.app').prepend(b);
  }

  b.classList.toggle('netbar--pret', !jashte && n > 0 && !d);
  b.classList.toggle('netbar--keq', d > 0);
  /* Shiriti behet buton: nje numer pa rruge perpara eshte lajm i keq dhe
     asgje me shume. Duke e shtypur, agjentja sheh çfare pret, çfare
     deshtoi dhe pse — dhe mund ta provoje perseri. */
  if (!b.dataset.lidhur) {
    b.dataset.lidhur = '1';
    b.setAttribute('role', 'button');
    b.setAttribute('tabindex', '0');
    b.addEventListener('click', fletaEPunes);
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fletaEPunes(); }
    });
  }
  if (d > 0) {
    /* "Lajmëro administratoren" ishte e vetmja gje qe mund te thuhej kur
       shiriti ishte vetem tekst. Tani ka nje rruge me te mire: shtypja
       e hap listen, tregon arsyen dhe lejon nje prove te dyte. */
    b.textContent = `${d} ${d === 1 ? 'veprim nuk u ruajt' : 'veprime nuk u ruajtën'}`
      + ' — shtyp për t\'i parë';
    return;
  }
  b.textContent = jashte
    ? (n ? `Pa lidhje — ${n} ${n === 1 ? 'veprim i ruajtur' : 'veprime të ruajtura'}, nisen vetë`
         : 'Pa lidhje me internetin — të dhënat e reja nuk ngarkohen.')
    : `Po dërgohen ${n} ${n === 1 ? 'veprim' : 'veprime'}…`;
}

const shfaqOffline = shiriti;

window.addEventListener('online',  shiriti);
window.addEventListener('offline', shiriti);
degjoRadhen(shiriti);

(async () => {
  try {
    profile = await requireProfile();
  } catch (_) {
    return;                       // requireProfile e ka bere ridrejtimin
  }
  el('#who').textContent = emri(profile);
  el('#role').textContent = ROLE_SQ[profile.role] || profile.role;
  /* Kambana nuk varet nga roli: çdo perdorues merr njoftime per punen e
     vet. Nuk niset pa profil, sepse pa te nuk dihet kujt i perkasin. */
  if (!profile.offline) Kambana.nis(profile.id);
  /* Pikepytja: e njejta koke, por permbajtja ndryshon sipas rolit.
     Nuk ben asnje thirrje ne rrjet — hapet edhe pa internet, qe eshte
     pikerisht çasti kur nevojitet me shume. */
  Ndihma.nis(profile.role);
  if (profile.offline) shfaqOffline();
  render();
  window.addEventListener('hashchange', render);
})();
