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
     Freskimi ka kuptim vetem kur nje version i ri zevendeson nje te vjeter.
     Vendimi merret ne çastin e ngjarjes, jo ne ngarkim: nje faqe e hapur para
     se te ekzistonte sherbimi do ta mbante "pa kontrollues" gjithe sesionin
     dhe nuk do te perditesohej kurre. Marrja e PARE e kontrollit kapercehet;
     çdo nderrim pas saj eshte version i ri. */
  let kaKontrollues = !!navigator.serviceWorker.controller;

  /* A ka pune te pashkruar ne ekran? Nje flete e hapur e thote qarte, por jo
     vetem ajo: nje fjalekalim i shkruar perguysem, nje koment, emri i nje
     pike te re. Ringarkimi i fshin te gjitha pa pyetur, dhe puntori nuk merr
     vesh kurre pse u zbraz fusha — thjesht e shkruan dy here dhe nuk i beson
     me sistemit. */
  function neShkrim() {
    if (document.querySelector('.sheet')) return true;
    const f = document.activeElement;
    if (f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) && !f.readOnly && !f.disabled) return true;
    return [...document.querySelectorAll('input, textarea')].some(
      (e) => e.type !== 'checkbox' && e.type !== 'radio' && !e.readOnly && e.value && e.value.trim());
  }

  /* Freskimi nuk guxon as te nderpresë, as te mos ndodhë kurre. Prandaj pret
     nje çast te sigurt; dhe nese ai nuk vjen brenda nje kohe te arsyeshme,
     nuk hiqet dore — behet ne çastin kur perdoruesi e len faqen, qe eshte
     momenti me i sigurt qe ekziston. */
  let pritje = 0;
  const KUFIRI = 40;                      // ~1 minute me 1.5s
  function ringarko() {
    if (uRingarkua || !kaKontrollues) return;
    if (neShkrim()) {
      if (++pritje <= KUFIRI) { setTimeout(ringarko, 1500); return; }
      if (!document.hidden) {
        document.addEventListener('visibilitychange', function sapoTeDalesh() {
          if (document.hidden) {
            document.removeEventListener('visibilitychange', sapoTeDalesh);
            uRingarkua = true; location.reload();
          }
        });
        return;
      }
    }
    uRingarkua = true;
    location.reload();
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!kaKontrollues) { kaKontrollues = true; return; }   // marrja e pare
    ringarko();
  });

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
