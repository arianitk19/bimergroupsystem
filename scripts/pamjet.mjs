/* =========================================================================
   Prova e pamjeve
   -------------------------------------------------------------------------
   Deri tani çdo ekran eshte kontrolluar me sy, nje nga nje. Kjo gjeti shume
   gabime — por vetem ato qe dikush i kerkoi. Kater nga gjashte gabimet e
   gjetura ne nje dite te vetme dolen vetem sepse dikush e hapi ate ekran.

   Keto jane dy gjerat qe nje makine i kap me mire se syri, dhe qe tani
   kontrollohen vete per çdo pamje:

   1. Gabim gjate vizatimit. Nje modul qe rrezohet duke u shfaqur le nje
      ekran bosh. Pikerisht keshtu paneli i administratores nuk u hap fare
      ne prodhim.
   2. Dalja jashte ekranit ne telefon. Nje buton 183px jashte kornizes nuk
      shihet ne laptop, por e ben faqen te rreshqase anash ne telefon.

   Nuk zevendeson shikimin me sy — ngjyrat, hapesirat dhe kuptimi mbeten
   pune njeriu. E zuri vendin e kontrollit te perseritur, jo te gjykimit.
   ========================================================================= */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

/* Playwright rri jashte projektit, dhe importi ESM nuk e gjen dot aty ku e
   gjen require. Nese mungon fare (p.sh. ne nje laptop pa te), prova
   kapercehet me nje rresht ne vend qe te rrezoje gjithe suiten. */
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.log('     (Playwright mungon — pamjet nuk u provuan)');
  process.exit(0);
}

const RRENJA = new URL('../public/', import.meta.url).pathname;
const PORTA = 8823;
const GJERESIA = 375;           // telefoni me i ngushte qe perdoret realisht

const LLOJET = { '.html': 'text/html', '.js': 'text/javascript',
                 '.css': 'text/css', '.json': 'application/json',
                 '.png': 'image/png', '.woff2': 'font/woff2' };

/* Pamjet qe provohen. Secila eshte nje modul qe vizatohet vete, pa rrjet
   dhe pa bazen e te dhenave. */
const PAMJET = [
  { emri: 'Ndihma — administratorja', moduli: '/js/core/ndihma.js', thirrja: "m.hap('super_admin')" },
  { emri: 'Ndihma — agjenti',         moduli: '/js/core/ndihma.js', thirrja: "m.hap('agjent')" },
  { emri: 'Ndihma — menaxherja',      moduli: '/js/core/ndihma.js', thirrja: "m.hap('menaxher')" },
  { emri: 'Ndihma — distributori',    moduli: '/js/core/ndihma.js', thirrja: "m.hap('distributor')" },
];

const faqja = (p) => `<!DOCTYPE html><html lang="sq"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/css/app.css"></head><body>
<div class="app"><header class="top"><div class="top__who">
<div class="top__name">Provë</div><div class="top__role">Provë</div></div></header>
<main class="page"><div class="page__inner"></div></main></div>
<script type="module">
import * as m from '${p.moduli}';
${p.thirrja};
window.__gati = true;
</script></body></html>`;

const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/__pamje/')) {
    const p = PAMJET[Number(u.pathname.split('/')[2])];
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(faqja(p));
  }
  try {
    /* normalize + prefiks: nje kerkese si /../../etc/passwd nuk del dot
       jashte dosjes public/. */
    const f = normalize(join(RRENJA, u.pathname));
    if (!f.startsWith(RRENJA)) { res.writeHead(403); return res.end(); }
    res.writeHead(200, { 'content-type': LLOJET[extname(f)] || 'application/octet-stream' });
    res.end(await readFile(f));
  } catch { res.writeHead(404); res.end(); }
});

await new Promise(r => server.listen(PORTA, '127.0.0.1', r));

const shfletuesi = await chromium.launch();
let gabime = 0;

for (const [i, p] of PAMJET.entries()) {
  const faqe = await shfletuesi.newPage({ viewport: { width: GJERESIA, height: 820 } });
  const vuajtjet = [];
  faqe.on('pageerror', e => vuajtjet.push('gabim: ' + (e.message || e)));
  faqe.on('console', m => m.type() === 'error' && vuajtjet.push('konsola: ' + m.text()));

  await faqe.goto(`http://127.0.0.1:${PORTA}/__pamje/${i}`);
  await faqe.waitForFunction('window.__gati === true', { timeout: 8000 }).catch(
    () => vuajtjet.push('moduli nuk u vizatua fare'));
  /* Te gjitha seksionet hapen: nje rresht i gjate del jashte vetem kur shihet. */
  await faqe.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
  await faqe.waitForTimeout(150);

  /* scrollWidth i dokumentit nuk mjafton: nje prind me overflow e fsheh
     daljen dhe faqja duket e paster edhe kur nje buton rri 180px jashte
     kornizes. Prandaj maten vete elementet, nje nga nje. */
  const dalin = await faqe.evaluate((gj) => {
    const jashte = [];
    for (const e of document.querySelectorAll('body *')) {
      const r = e.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;       // te fshehurat nuk numerojne
      if (r.right > gj + 1 || r.left < -1) {
        jashte.push(`${e.className || e.tagName} del ${Math.round(Math.max(r.right - gj, -r.left))}px`);
      }
    }
    return jashte.slice(0, 4);                             // sa per ta treguar burimin
  }, GJERESIA);
  dalin.forEach(d => vuajtjet.push(d));

  if (vuajtjet.length) { gabime++; console.log(`     ✕ ${p.emri}`); vuajtjet.forEach(v => console.log(`        ${v}`)); }
  else console.log(`     ${p.emri} ok`);
  await faqe.close();
}

await shfletuesi.close();
server.close();
process.exit(gabime ? 1 : 0);
