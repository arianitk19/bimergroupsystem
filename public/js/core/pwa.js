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
    /* Matet PERMBAJTJA, jo fokusi. Versioni i pare e quante "ne shkrim" çdo
       fushe te fokusuar, edhe bosh — dhe nje fushe kerkimi e zbrazur por e
       fokusuar e bllokonte perditesimin pergjithmone. Nje fushe bosh nuk ka
       çfare te humbase. */
    return [...document.querySelectorAll('input, textarea')].some(
      (e) => e.type !== 'checkbox' && e.type !== 'radio' && !e.readOnly && !e.disabled
             && e.value && e.value.trim());
  }

  /* Freskimi nuk guxon as te nderpresë, as te mos ndodhë kurre.
     Rregullimi i pare priste nje "çast te sigurt" dhe, pas nje minute,
     ringarkonte sapo perdoruesi e linte faqen. Por pikerisht ai eshte çasti
     kur punetori hap kameren per nje foto problemi, ose i kyçet ekrani,
     ndersa komenti rri i shkruar pergjysme: kthehet dhe e gjen fushen bosh.
     Prandaj rregulli eshte i thjeshte dhe pa perjashtime: sa ka tekst te
     pashkruar, nuk ringarkohet — as kur faqja fshihet. Sapo teksti ikën,
     ringarkimi behet menjehere. Ne praktike kjo ndodh brenda nje vizite;
     dhe edhe po te mos ndodhte, sherbimi i ri eshte tashme aktiv, pra
     hapja e radhes e merr versionin e ri sido qofte. */
  function ringarko() {
    if (uRingarkua || !kaKontrollues) return;
    if (neShkrim()) { setTimeout(ringarko, 1500); return; }
    uRingarkua = true;
    location.reload();
  }

  /* Kur faqja fshihet (kamera, nje aplikacion tjeter, ekrani i kyçur) dhe
     s'ka asgje te pashkruar, ky eshte çasti me i mire: perdoruesi nuk po
     shikon, dhe asgje nuk humbet. */
  document.addEventListener('visibilitychange', () => { if (document.hidden) ringarko(); });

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
