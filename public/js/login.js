import { sb, normalizeUsername } from './core/sb.js';
import { signIn, loadProfile, signOut, authError, panelFor } from './core/auth.js';
import { el, setBusy, showAlert, hideAlert } from './core/ui.js';
import { registerSW } from './core/pwa.js';

registerSW();

const form = el('#form');
const user = el('#username');
const pass = el('#password');
const remember = el('#remember');
const submit = el('#submit');
const alertBox = el('#alert');
const peek = el('#peek');

const REMEMBER_KEY = 'bimer.username';

/* Preferencat e pajisjes. Vetem kaq mban localStorage.

   Mbeshtjella nuk eshte kujdes i tepert. Ne Safari me "Block all cookies",
   ne shfletim privat dhe ne disa WebView te kufizuara, vete leximi i
   localStorage hedh perjashtim. Ky rresht rri ne krye te modulit: nje
   perjashtim ketu e ndal gjithe skriptin, pra forma nuk e merr kurre
   degjuesin e saj dhe butoni "Kyçu" nuk ben asgje. Askush nuk hyn dot ne
   sistem, dhe asgje ne ekran nuk thote pse. */
let saved = null;
try { saved = localStorage.getItem(REMEMBER_KEY); } catch (_) { /* pa kujtese */ }
const prefersKeyboard = window.matchMedia('(pointer: fine)').matches;
if (saved) { user.value = saved; remember.checked = true; if (prefersKeyboard) pass.focus(); }
else if (prefersKeyboard) { user.focus(); }

/* Mesazhet qe vijne nga nje ridrejtim. */
const reason = new URLSearchParams(location.search).get('e');
if (reason === 'joaktiv') showAlert(alertBox, 'Llogaria jote është çaktivizuar. Kontakto administratorin.');
if (reason === 'pa-profil') showAlert(alertBox, 'Llogaria nuk ka profil në sistem. Kontakto administratorin.');
if (reason === 'dole') showAlert(alertBox, 'Dole nga sistemi.', 'ok');

peek.addEventListener('click', () => {
  const shown = pass.type === 'text';
  pass.type = shown ? 'password' : 'text';
  peek.setAttribute('aria-pressed', String(!shown));
  peek.setAttribute('aria-label', shown ? 'Shfaq fjalëkalimin' : 'Fshih fjalëkalimin');
  pass.focus();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideAlert(alertBox);
  user.removeAttribute('aria-invalid');
  pass.removeAttribute('aria-invalid');

  const u = normalizeUsername(user.value);
  const p = pass.value;

  if (!u) { user.setAttribute('aria-invalid','true'); user.focus();
            return showAlert(alertBox, 'Shkruaj përdoruesin.'); }
  if (!p) { pass.setAttribute('aria-invalid','true'); pass.focus();
            return showAlert(alertBox, 'Shkruaj fjalëkalimin.'); }

  setBusy(submit, true, 'Po kyçem…');
  try {
    const { user: authUser } = await signIn(u, p);

    let profile;
    try {
      profile = await loadProfile(authUser.id);
    } catch (e2) {
      // Kredencialet ishin te sakta, por profili mungon. Nuk e leme sesionin
      // gjysme te hapur: dalim plotesisht dhe e themi qarte problemin.
      await signOut();
      const bad = new Error('pa profil'); bad.code = 'PA_PROFIL'; throw bad;
    }

    if (!profile.is_active) {
      await signOut();
      pass.value = '';
      setBusy(submit, false, 'Kyçu');
      return showAlert(alertBox, 'Llogaria jote është çaktivizuar. Kontakto administratorin.');
    }

    /* Veçmas nga try-ja e madhe me qellim. Ketu kyçja ka SHKUAR MIRE: nje
       deshtim i kujteses se pajisjes nuk guxon te bjere ne kapjen e meposhtme,
       sepse ajo e fshin fjalekalimin dhe thote "nuk u kyçe" — nderkohe qe
       perdoruesi eshte brenda. Nje emer i paruajtur nuk e ndal hyrjen. */
    try {
      if (remember.checked) localStorage.setItem(REMEMBER_KEY, u);
      else localStorage.removeItem(REMEMBER_KEY);
    } catch (_) { /* pa kujtese: emri nuk mbahet mend, kaq */ }

    location.replace(profile.must_change_password ? '/app.html#/fjalekalimi' : panelFor(profile.role));
  } catch (err) {
    pass.value = '';
    pass.setAttribute('aria-invalid','true');
    setBusy(submit, false, 'Kyçu');
    showAlert(alertBox, err.code === 'PA_PROFIL'
      ? 'Llogaria nuk ka profil në sistem. Kontakto administratorin.'
      : authError(err));
    pass.focus();
  }
});

/* Rivendosja behet nga administratori: nuk ka email te vertete per te derguar. */
el('#reset').addEventListener('click', () => {
  showAlert(alertBox,
    'Fjalëkalimin e rivendos administratori. Kërkoji të ta ndërrojë, pastaj kyçu dhe vendos një të ri.',
    'ok');
});

/* Nese sesioni eshte ende i gjalle, mos e mbaj ne login. */
(async () => {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return;
  try {
    const profile = await loadProfile(session.user.id);
    if (profile.is_active) {
      location.replace(profile.must_change_password ? '/app.html#/fjalekalimi' : panelFor(profile.role));
    }
  } catch (_) { /* profili mungon: le te kyçet perseri */ }
})();
