/* =====================================================================
   Regjistrimi i service worker-it dhe marrja e versionit te ri.
   ---------------------------------------------------------------------
   Service worker-i e merr kontrollin menjehere (skipWaiting + claim),
   por faqja qe eshte tashme e hapur vazhdon me kodin e vjeter derisa
   dikush ta rifreskoje. Per nje agjent qe e mban aplikacionin te hapur
   gjithe diten, kjo do te thote se nje rregullim i derguar sot mund te
   mos e arrije kurre — dhe askush nuk duhet t'i mesoje "shtyp Ctrl
   Shift R" nje punetori ne terren.

   Prandaj faqja ringarkohet vete sapo versioni i ri merr kontrollin.
   Nje here e vetme, dhe jo kur agjenti ka nje flete te hapur: aty mund
   te jete duke shkruar komentin e nje vizite.
   ===================================================================== */
export function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost'
      && location.hostname !== '127.0.0.1') return;

  let uRingarkua = false;

  /* Ne instalimin e PARE nuk ka çfare te freskohet: faqja qe sapo u hap ESHTE
     versioni i ri. Megjithate skipWaiting + claim e ndezin 'controllerchange'
     edhe atehere, dhe faqja ringarkohej nen duart e perdoruesit. Ne vizite te
     pare kjo bie pikerisht mbi ekranin e kyçjes: shkruan fjalekalimin, shtyp
     Kyçu, dhe faqja rifillon pa thene asgje — edhe mesazhi i gabimit zhduket.
     U zbulua nga nje prove qe priste mesazhin "fjalekalimi nuk eshte i sakte"
     dhe nuk e gjente kurre.
     Freskimi ka kuptim vetem kur KISHTE nje kontrollues te meparshem, pra kur
     bëhet fjale per nje version te ri qe zevendeson nje te vjeter. */
  const kishteKontrollues = !!navigator.serviceWorker.controller;

  function ringarko() {
    if (uRingarkua || !kishteKontrollues) return;
    // Mos e nderprit nje flete te hapur — prit sa te mbyllet.
    if (document.querySelector('.sheet')) {
      setTimeout(ringarko, 1500);
      return;
    }
    uRingarkua = true;
    location.reload();
  }

  navigator.serviceWorker.addEventListener('controllerchange', ringarko);

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((reg) => {
        // Kontrollo per version te ri sa here aplikacioni kthehet ne plan te pare.
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) reg.update().catch(() => {});
        });
      })
      .catch(() => {});
  });
}
