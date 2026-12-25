/* =========================================================================
   Prova e lokacionit gjate vizites
   -------------------------------------------------------------------------
   Kjo eshte e vetmja ankese nga terreni qe nuk u riprodhua dot ne desktop:
   check-out qe deshton ne telefon. Nje sjellje qe nuk matet mbetet hamendje,
   pra ketu matet.

   Rregulli qe duhet te mbaje: GPS-i eshte ndihmese, jo kusht. Nje leje e
   refuzuar, nje sinjal i ngadalte ose nje telefon pa GPS nuk guxojne ta
   ndalin mbylljen e vizites — vizita shkon pa koordinate. Nje vizite e
   humbur eshte me keq se nje vizite pa pike ne harte.
   ========================================================================= */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
catch { console.log('     (Playwright mungon — lokacioni nuk u provua)'); process.exit(0); }

const RRENJA = new URL('../public/', import.meta.url).pathname;
const PORTA = 8861;
const LLOJET = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' };
const STUB = 'export const sb = { rpc: async () => ({ error: null }), from: () => ({}) };';

const FAQJA = `<!DOCTYPE html><html><head><meta charset="utf-8">
<script type="importmap">{"imports":{"/js/core/sb.js":"/__stub-sb.js"}}<\/script>
</head><body><script type="module">
import { pozicioniSakte, koordinateEKeqe } from '/js/agjent.js';
window.P = pozicioniSakte; window.K = koordinateEKeqe; window.__gati = true;
<\/script></body></html>`;

const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__prove') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(FAQJA);
  }
  if (u.pathname === '/__stub-sb.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(STUB);
  }
  try {
    const f = normalize(join(RRENJA, u.pathname));
    if (!f.startsWith(RRENJA)) { res.writeHead(403); return res.end(); }
    res.writeHead(200, { 'content-type': LLOJET[extname(f)] || 'application/octet-stream' });
    res.end(await readFile(f));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(PORTA, '127.0.0.1', r));

const b = await chromium.launch();
const faqe = await b.newPage();
const gabime = [];
faqe.on('pageerror', e => gabime.push(e.message));
faqe.on('console', m => m.type() === 'error' && gabime.push(m.text()));
await faqe.goto(`http://127.0.0.1:${PORTA}/__prove`);
try { await faqe.waitForFunction('window.__gati === true', { timeout: 8000 }); }
catch { console.log('     ✕ moduli nuk u ngarkua'); gabime.forEach(g => console.log('        ' + g));
        await b.close(); server.close(); process.exit(1); }

const pohim = (emri, kushti, pa) => {
  if (kushti) { console.log(`     ${emri} ok`); return 0; }
  console.log(`     ✕ ${emri}`); console.log(`        ${pa}`); return 1;
};
let keq = 0;

/* Zevendeson navigator.geolocation me nje te rreme qe sillet si telefoni ne
   secilin rast. */
const vendos = (si) => faqe.evaluate((si) => {
  const g = {
    getCurrentPosition(ok, jo) {
      if (si === 'leje')    return ok({ coords: { latitude: 42.66, longitude: 21.16, accuracy: 12 } });
      if (si === 'refuzim') return jo({ code: 1, message: 'User denied Geolocation' });
      if (si === 'deshtim') return jo({ code: 2, message: 'Position unavailable' });
      if (si === 'ngadalte')return;                       // nuk pergjigjet kurre
      if (si === 'pakte')   return ok({ coords: { latitude: 42.66, longitude: 21.16, accuracy: 850 } });
      if (si === 'zero')    return ok({ coords: { latitude: 0, longitude: 0, accuracy: 10 } });
    },
    watchPosition() { return 1; }, clearWatch() {}
  };
  Object.defineProperty(navigator, 'geolocation', { value: g, configurable: true });
}, si);

const heq = () => faqe.evaluate(() =>
  Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true }));

/* L1 — leje e dhene */
await vendos('leje');
let r = await faqe.evaluate(() => P(500));
keq += pohim('L1 me leje kthen koordinatën', r.lat === 42.66 && r.sakt === 12, JSON.stringify(r));

/* L2 — leje e refuzuar: kthen arsyen, nuk hedh */
await vendos('refuzim');
r = await faqe.evaluate(async () => { try { return await P(500); } catch (e) { return { hodhi: String(e) }; } });
keq += pohim('L2 leja e refuzuar kthen arsyen, nuk e ndal vizitën',
             r.arsye === 'pa_leje' && !r.hodhi, JSON.stringify(r));

/* L3 — sinjal i ngadalte: nuk pret pafundesisht */
await vendos('ngadalte');
const t0 = Date.now();
r = await faqe.evaluate(async () => { try { return await P(400); } catch (e) { return { hodhi: String(e) }; } });
const sa = Date.now() - t0;
keq += pohim('L3 sinjali i ngadaltë dorëzohet vetë, nuk ngrin',
             r.arsye === 'vonoi' && !r.hodhi && sa < 4000, JSON.stringify(r) + ` pas ${sa} ms`);

/* L4 — telefon pa GPS */
await heq();
r = await faqe.evaluate(async () => { try { return await P(400); } catch (e) { return { hodhi: String(e) }; } });
keq += pohim('L4 pa GPS kthen arsyen, nuk hedh', r.arsye === 'pa_gps' && !r.hodhi, JSON.stringify(r));

/* L5 — deshtim tjeter i GPS-it */
await vendos('deshtim');
r = await faqe.evaluate(async () => { try { return await P(400); } catch (e) { return { hodhi: String(e) }; } });
keq += pohim('L5 dështimi i GPS-it kthen arsyen', r.arsye === 'deshtoi' && !r.hodhi, JSON.stringify(r));

/* L6/L7 — matjet qe nuk duhen ruajtur kurre */
r = await faqe.evaluate(() => K({ lat: 0, lng: 0, sakt: 10 }));
keq += pohim('L6 koordinata 0,0 refuzohet', typeof r === 'string' && r.length > 0, String(r));
r = await faqe.evaluate(() => K({ lat: 42.66, lng: 21.16, sakt: 850 }));
keq += pohim('L7 saktësia ±850 m refuzohet', typeof r === 'string' && r.includes('850'), String(r));
r = await faqe.evaluate(() => K({ lat: 42.66, lng: 21.16, sakt: 12 }));
keq += pohim('L8 një matje e mirë kalon', r === null, String(r));

if (gabime.length) { gabime.forEach(g => console.log('        gabim: ' + g)); keq++; }
await faqe.close(); await b.close(); server.close();
process.exit(keq ? 1 : 0);
