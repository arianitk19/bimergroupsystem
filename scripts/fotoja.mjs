/* =========================================================================
   Prova e ngjeshjes se fotos
   -------------------------------------------------------------------------
   Agjenti shkrep nje foto me telefon: 12 megapiksel, 3–5 MB, ndonjehere me
   shume. Kova e Supabase-it lejon 2 MB. Pra mes kameres dhe ruajtjes rri
   vetem ngjeshja — dhe nese ajo nuk mban, çdo foto deshton ne terren, aty
   ku askush nuk mund ta rregulloje.

   Kjo prove e kalon nje foto te vertete 4032x3024 neper te njejtin funksion
   qe perdor aplikacioni, dhe mat ç'del nga ana tjeter.
   ========================================================================= */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
catch { console.log('     (Playwright mungon — fotoja nuk u provua)'); process.exit(0); }

const RRENJA = new URL('../public/', import.meta.url).pathname;
const PORTA = 8851;
const KUFIRI = 2 * 1024 * 1024;        // sa lejon kova
const LLOJET = { '.html':'text/html', '.js':'text/javascript', '.jpg':'image/jpeg' };

/* problemet.js e ngarkon klientin e Supabase-it, i cili ketu nuk ka as
   konfigurim as rrjet. Ngjeshja nuk e prek fare, pra ne vend te tij vihet
   nje i rreme: provohet funksioni, jo lidhja. */
const STUB = 'export const sb = { rpc: async () => ({ error: null }), storage: {} };';

const FAQJA = `<!DOCTYPE html><html><head><meta charset="utf-8">
<script type="importmap">{"imports":{"/js/core/sb.js":"/__stub-sb.js"}}<\/script>
</head><body>
<script type="module">
import { ngjesh } from '/js/core/problemet.js';
window.ngjesh = ngjesh; window.__gati = true;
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
try {
  await faqe.waitForFunction('window.__gati === true', { timeout: 8000 });
} catch {
  console.log('     ✕ moduli nuk u ngarkua');
  gabime.forEach(g => console.log('        ' + g));
  await b.close(); server.close(); process.exit(1);
}

const r = await faqe.evaluate(async () => {
  /* Nje foto telefoni e ndertuar ketu: 4032x3024 me zhurme, qe te mos
     ngjeshet leht dhe te dale e madhe si nje foto e vertete. Keshtu prova
     nuk varet nga asnje skedar i jashtem dhe punon kudo. */
  const c = document.createElement('canvas');
  c.width = 4032; c.height = 3024;
  const ctx = c.getContext('2d');
  const im = ctx.createImageData(c.width, c.height);
  for (let i = 0; i < im.data.length; i += 4) {
    im.data[i] = Math.random() * 255; im.data[i+1] = Math.random() * 255;
    im.data[i+2] = Math.random() * 255; im.data[i+3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  const blob = await new Promise(z => c.toBlob(z, 'image/jpeg', 0.99));
  const file = new File([blob], 'foto.jpg', { type: 'image/jpeg' });
  const t0 = performance.now();
  const dale = await ngjesh(file);
  const koha = Math.round(performance.now() - t0);
  const bm = await createImageBitmap(dale);
  const o = { para: file.size, pas: dale.size, lloji: dale.type,
              gjer: bm.width, lart: bm.height, koha };
  bm.close?.();
  return o;
});

const mb = (n) => (n / 1048576).toFixed(2) + ' MB';
const pohim = (emri, kushti, pa) => {
  if (kushti) { console.log(`     ${emri} ok`); return 0; }
  console.log(`     ✕ ${emri}`); console.log(`        ${pa}`); return 1;
};
let keq = 0;
console.log(`     ${mb(r.para)} 4032x3024  →  ${mb(r.pas)} ${r.gjer}x${r.lart}  (${r.koha} ms)`);
keq += pohim('F1 hyn nën kufirin e kovës (2 MB)', r.pas <= KUFIRI, `doli ${mb(r.pas)}`);
keq += pohim('F2 ana më e gjatë nuk kalon 1280px', Math.max(r.gjer, r.lart) <= 1280,
             `doli ${r.gjer}x${r.lart}`);
keq += pohim('F3 del si JPEG', r.lloji === 'image/jpeg', `doli ${r.lloji}`);
/* Ne nje telefon te mesem procesori eshte disa here me i ngadalte se ketu.
   Nje kufi i gjere, por qe kap nje ngjeshje qe ka dale fare jashte binareve. */
keq += pohim('F4 ngjeshja mbaron shpejt', r.koha < 3000, `zgjati ${r.koha} ms`);
if (gabime.length) { gabime.forEach(g => console.log('        gabim: ' + g)); keq++; }

await faqe.close(); await b.close(); server.close();
process.exit(keq ? 1 : 0);
