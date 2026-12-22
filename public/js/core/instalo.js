/* Shtimi ne ekranin kryesor.
   -------------------------------------------------------------------
   Dy rruge krejt te ndryshme, sepse shfletuesit nuk bien dakord:

   Android/Chrome e nxjerr vete ngjarjen `beforeinstallprompt` kur faqja i
   ploteson kushtet. Ajo ngjarje duhet kapur dhe mbajtur — nese e le te
   kaloje, Chrome e harron dhe butoni yt nuk ka me çfare te hape. Kjo
   eshte arsyeja pse kapja behet sa me heret, jo kur klikohet butoni.

   iPhone nuk e ka fare ate ngjarje: aty shtimi behet me dore nga menyja e
   ndarjes, dhe e vetmja gje qe mund te bejme eshte ta themi qarte se si.
   Kjo nuk eshte hollesi kozmetike per BIMER-in: ne iPhone njoftimet nuk
   punojne derisa aplikacioni te hapet nga Home Screen, pra pa kete hap
   agjenti nuk merr asnje njoftim dhe nuk e di pse. */

let ngjarja = null;

export function nis() {
  window.addEventListener('beforeinstallprompt', (e) => {
    /* Pa kete, Chrome shfaq vete nje shirit qe e zgjedh momentin e tij —
       shpesh ne mes te punes. E mbajme ne dore dhe e hapim kur ne duam. */
    e.preventDefault();
    ngjarja = e;
  });
  window.addEventListener('appinstalled', () => { ngjarja = null; });
}

export function siAplikacion() {
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
}

function iOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/* 'tashme' | 'me-buton' | 'me-dore-ios' | 'jo-tani' */
export function gjendja() {
  if (siAplikacion()) return 'tashme';
  if (ngjarja) return 'me-buton';
  if (iOS()) return 'me-dore-ios';
  return 'jo-tani';
}

/* Kthen true nese u instalua. Ngjarja perdoret vetem nje here: Chrome nuk
   e jep perseri po te refuzohet, prandaj pastrohet sido qe te shkoje. */
export async function instalo() {
  if (!ngjarja) return false;
  const e = ngjarja;
  ngjarja = null;
  e.prompt();
  const { outcome } = await e.userChoice;
  return outcome === 'accepted';
}
