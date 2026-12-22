/* Njoftimet ne telefon.
   -------------------------------------------------------------------
   Lejen e kerkon vete perdoruesi, me nje prekje. Kjo nuk eshte formalitet:
   nje shfletues qe e sheh kerkesen te ngrihet vete sapo hapet faqja, e
   bllokon ate pergjithmone per ate faqe — dhe nje leje e refuzuar nje here
   nuk kerkohet dot me nga kodi. Pra nje kerkese e pamatur ne ngarkim do ta
   mbyllte push-in per ate agjent, pa rruge kthimi perveç rregullimeve te
   shfletuesit, te cilat ai nuk do t'i gjente kurre.

   iPhone: njoftimet punojne vetem kur aplikacioni eshte shtuar ne Home
   Screen. Kjo nuk eshte zgjedhje e jona — eshte kufi i vete iOS-it. Kodi e
   dallon gjendjen dhe e thote me fjale, sepse nje buton qe nuk ben asgje i
   duket i prishur perdoruesit, kurse nje fjali e qarte i thote çfare te
   beje. */
import { sb } from './sb.js';

/* Çelesi vjen si tekst base64url; API-ja e abonimit kerkon bajte. */
function nePajisje(base64) {
  const i = (base64 + '='.repeat((4 - base64.length % 4) % 4))
    .replace(/-/g, '+').replace(/_/g, '/');
  const b = atob(i);
  const out = new Uint8Array(b.length);
  for (let k = 0; k < b.length; k++) out[k] = b.charCodeAt(k);
  return out;
}

export function nePritjeTeHomeScreen() {
  const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const vetvetiu = window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
  return iOS && !vetvetiu;
}

export function gjendja() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'pa-mbeshtetje';
  if (nePritjeTeHomeScreen()) return 'duhet-home-screen';
  if (!('Notification' in window)) return 'pa-mbeshtetje';
  if (Notification.permission === 'granted') return 'i-lejuar';
  if (Notification.permission === 'denied')  return 'i-bllokuar';
  return 'pa-vendosur';
}

/* Kthen gjendjen e re, ose hedh nje gabim me fjale te kuptueshme. */
export async function kerkoLejen() {
  const g = gjendja();
  if (g === 'pa-mbeshtetje') {
    throw new Error('Ky shfletues nuk i mbështet njoftimet.');
  }
  if (g === 'duhet-home-screen') {
    throw new Error('Në iPhone njoftimet punojnë vetëm pasi aplikacioni shtohet '
      + 'në Home Screen. Prek butonin e ndarjes dhe zgjidh "Add to Home Screen", '
      + 'pastaj hape prej andej.');
  }
  if (g === 'i-bllokuar') {
    throw new Error('Njoftimet janë të bllokuara për këtë faqe. Lejoji nga '
      + 'rregullimet e shfletuesit, pastaj provo përsëri.');
  }

  const leja = await Notification.requestPermission();
  if (leja !== 'granted') throw new Error('Leja nuk u dha.');

  return abonohu();
}

/* Abonimi vete. Ndahet nga kerkesa e lejes sepse thirret edhe nga
   pushsubscriptionchange, kur sherbimi i push-it i nderron çelesat dhe
   abonimi i vjeter vdes pa e thene askush. */
export async function abonohu() {
  const çelesi = (window.BIMER_CONFIG || {}).VAPID_PUBLIC_KEY;
  if (!çelesi) throw new Error('Mungon çelësi i njoftimeve në konfigurim.');

  const reg = await navigator.serviceWorker.ready;
  let ab = await reg.pushManager.getSubscription();

  /* Nje abonim ekzistues me nje çeles tjeter nga ai i tanishmi nuk do te
     marre kurre asgje: sherbimi i push-it e quan te vlefshem, por derguesi
     nuk e nenshkruan dot. Prandaj kontrollohet dhe hiqet, perndryshe
     agjenti do te rrinte i abonuar dhe pa njoftime, pa asnje shenje. */
  if (ab) {
    const i_vjetri = ab.options && ab.options.applicationServerKey;
    if (i_vjetri) {
      const a = new Uint8Array(i_vjetri);
      const b = nePajisje(çelesi);
      let njejte = a.length === b.length;
      if (njejte) for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { njejte = false; break; }
      if (!njejte) { await ab.unsubscribe(); ab = null; }
    }
  }

  if (!ab) {
    ab = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: nePajisje(çelesi)
    });
  }

  const j = ab.toJSON();
  const { error } = await sb.rpc('regjistro_pajisjen', {
    p_endpoint: ab.endpoint,
    p_p256dh:   j.keys && j.keys.p256dh,
    p_auth:     j.keys && j.keys.auth,
    p_ua:       navigator.userAgent
  });
  if (error) throw error;
  return 'i-lejuar';
}

/* Kur sherbimi i push-it i nderron çelesat, sherbyesi i punes na e thote. */
export function degjoRiperteritjen() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data && e.data.lloji === 'ripërtëri-abonimin') {
      abonohu().catch(() => { /* heshtje: do te riprovohet heren tjeter */ });
    }
  });
}
