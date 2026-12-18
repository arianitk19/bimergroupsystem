/* ===================================================================
   Tema: e errët ose e bardhë, e zgjedhur nga vetë përdoruesi
   ------------------------------------------------------------------
   Deri tani temën e vendoste sistemi i telefonit dhe asgjë tjetër. Kush
   e ka telefonin në të errët, por punon në një dyqan me dritë të fortë,
   nuk kishte si ta ndryshonte.

   Zgjedhja ruhet në localStorage — është preferencë pamjeje, jo e dhënë
   e sistemit. Pa zgjedhje, ndiqet sistemi, dhe ndiqet edhe kur ai
   ndërron gjatë ditës; sapo përdoruesi zgjedh vetë, zgjedhja e tij fiton.

   Atributi vendoset te <html> nga një skript i vogël brenda <head>, para
   se faqja të vizatohet. Po të bëhej këtu, faqja do të ndizej bardh për
   një çast para se të errësohej — pikërisht ajo ndezje që bezdis natën.
   =================================================================== */
const ÇELËSI = 'bimer.tema';
const NGJYRAT = { drite: '#ffffff', erret: '#1a1a16' };

export function temaTani() {
  return document.documentElement.dataset.tema === 'erret' ? 'erret' : 'drite';
}

function eRuajtura() {
  try { return localStorage.getItem(ÇELËSI); } catch (_) { return null; }
}

export function vendosTemen(tema, ruaje) {
  document.documentElement.dataset.tema = tema;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', NGJYRAT[tema]);
  if (ruaje) { try { localStorage.setItem(ÇELËSI, tema); } catch (_) { /* pa ruajtje */ } }
  const b = document.getElementById('tema');
  if (b) {
    const eErret = tema === 'erret';
    b.setAttribute('aria-pressed', String(eErret));
    const fjala = eErret ? 'të ndritshme' : 'të errët';
    b.setAttribute('aria-label', 'Kalo te tema ' + fjala);
    b.title = 'Tema ' + fjala;
  }
}

/* Lidh butonin e kokës dhe sistemin. Thirret njëherë, kur niset aplikacioni. */
export function lidhTemen() {
  vendosTemen(temaTani(), false);

  const b = document.getElementById('tema');
  if (b) b.addEventListener('click', () => {
    vendosTemen(temaTani() === 'erret' ? 'drite' : 'erret', true);
  });

  /* Pa zgjedhje të vetën, aplikacioni ndjek sistemin edhe kur ai ndërron
     vetë në mbrëmje. Me zgjedhje të vetën, sistemi nuk e prek më. */
  const m = window.matchMedia('(prefers-color-scheme: dark)');
  const ndiq = (e) => { if (!eRuajtura()) vendosTemen(e.matches ? 'erret' : 'drite', false); };
  if (m.addEventListener) m.addEventListener('change', ndiq);
  else if (m.addListener) m.addListener(ndiq);
}
