/* =========================================================================
   Prova e radhes se punes
   -------------------------------------------------------------------------
   Radha eshte rrjeta e sigurise se gjithe sistemit: pa te, nje check-in ne
   nje zone pa sinjal humbet dhe agjenti duhet ta rifuse viziten nga kujtesa.
   Dhe "Puna e paruajtur" — ekrani qe tregon çfare deshtoi dhe lejon nje prove
   te dyte — u ndertua pa u ekzekutuar kurre.

   Nje rrjete sigurie e paprovuar nuk eshte rrjete. Kjo prove e kalon tere
   rrugen me nje server te rreme: veprim qe deshton vertet, kalim te te
   pashenuarat me arsyen e vet, rikthim me riprovo(), dhe ruajtje.
   ========================================================================= */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
catch { console.log('     (Playwright mungon — radha nuk u provua)'); process.exit(0); }

const RRENJA = new URL('../public/', import.meta.url).pathname;
const PORTA = 8841;
const LLOJET = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' };

/* Nje server i rreme ne vend te Supabase-it. Sillet si te duam: here refuzon
   si serveri i vertetë, here pranon. Keshtu provohet edhe deshtimi edhe
   sherimi, pa prekur asgje te vertete. */
const STUB = `
export const sb = {
  rpc: async (veprimi, args) => {
    const si = globalThis.__si || 'refuzo';
    if (si === 'refuzo') return { error: { message: 'Kjo pikë është vizituar tashmë sot.' } };
    if (si === 'rrjeti') return { error: { message: 'Failed to fetch' } };
    globalThis.__kaluan = (globalThis.__kaluan || []).concat(veprimi);
    return { error: null };
  }
};`;

const FAQJA = `<!DOCTYPE html><html><head><meta charset="utf-8">
<script type="importmap">{"imports":{"/js/core/sb.js":"/__stub-sb.js"}}<\/script>
</head><body><script type="module">
import * as R from '/js/core/radha.js';
window.R = R; window.__gati = true;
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

const shfletuesi = await chromium.launch();
const faqe = await shfletuesi.newPage();
const gabime = [];
faqe.on('pageerror', e => gabime.push('gabim: ' + e.message));

await faqe.goto(`http://127.0.0.1:${PORTA}/__prove`);
await faqe.waitForFunction('window.__gati === true', { timeout: 8000 });

const pohim = (emri, kushti, pa) => {
  if (kushti) { console.log(`     ${emri} ok`); return 0; }
  console.log(`     ✕ ${emri}`); console.log(`        ${pa}`); return 1;
};
let keq = 0;

/* R1 — nje refuzim i vertete nxjerr veprimin nga radha dhe e shenon */
let r = await faqe.evaluate(async () => {
  localStorage.clear(); globalThis.__si = 'refuzo';
  R.vendos('check_in', { p_client_id: 'x', p_visit_id: 'v1' });
  await R.derdh();
  return { radha: R.sa(), deshtuar: R.sadeshtuara(), arsyeja: R.deshtuarat()[0]?.arsyeja };
});
keq += pohim('R1 refuzimi i vërtetë shënohet me arsyen e vet',
  r.radha === 0 && r.deshtuar === 1 && /vizituar/.test(r.arsyeja || ''), JSON.stringify(r));

/* R2 — veprimi i deshtuar pershkruhet me fjale, jo me kod */
r = await faqe.evaluate(() => R.pershkrimi(R.deshtuarat()[0]));
keq += pohim('R2 veprimi përshkruhet me fjalë', r === 'Fillimi i një vizite', `doli: "${r}"`);

/* R3 — riprovo e kthen ne radhe dhe, me server te sheruar, ruhet */
r = await faqe.evaluate(async () => {
  const id = R.deshtuarat()[0].id;
  globalThis.__si = 'prano';
  R.riprovo(id);
  await new Promise(z => setTimeout(z, 300));
  return { radha: R.sa(), deshtuar: R.sadeshtuara(), kaluan: globalThis.__kaluan || [] };
});
keq += pohim('R3 "Provo sërish" e rikthen dhe e ruan',
  r.radha === 0 && r.deshtuar === 0 && r.kaluan.includes('check_in'), JSON.stringify(r));

/* R4 — nje deshtim rrjeti NUK e nxjerr nga radha: do te provohet vete me vone */
r = await faqe.evaluate(async () => {
  localStorage.clear(); globalThis.__si = 'rrjeti';
  R.vendos('check_out', { p_visit_id: 'v2' });
  await R.derdh();
  return { radha: R.sa(), deshtuar: R.sadeshtuara() };
});
keq += pohim('R4 dështimi i rrjetit e ruan në radhë, nuk e humb',
  r.radha === 1 && r.deshtuar === 0, JSON.stringify(r));

/* R5 — id-ja nuk ndryshon kur riprovohet: serveri e njeh dhe s'krijon dublikate */
r = await faqe.evaluate(async () => {
  localStorage.clear(); globalThis.__si = 'refuzo';
  R.vendos('check_in', { p_visit_id: 'v3' });
  await R.derdh();
  const para = R.deshtuarat()[0].id;
  globalThis.__si = 'rrjeti';
  R.riprovo(para);
  return { para, pas: R.radhaIPlote()[0]?.id };
});
keq += pohim('R5 id-ja mbetet e njëjta — serveri s\'krijon dublikatë',
  r.para === r.pas && !!r.para, JSON.stringify(r));

if (gabime.length) { gabime.forEach(g => console.log('        ' + g)); keq++; }
await faqe.close(); await shfletuesi.close(); server.close();
process.exit(keq ? 1 : 0);
