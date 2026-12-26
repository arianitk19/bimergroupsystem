/* ===================================================================
   rrjedhat-baza.mjs — i njejti aplikacion, por mbi SQL-ne e vertete
   -------------------------------------------------------------------
   rrjedhat.mjs e zevendeson Supabase-n me nje dyshe: shpejt, por nje
   politike RLS e gabuar do te kalonte e paverejtur, sepse dyshja nuk ka
   politika fare. Ketu aplikacioni ngarkon supabase-js-in e vertete dhe
   flet HTTP me PostgREST mbi nje Postgres me te 55 migrimet, 2572 klientet
   dhe 57 planet. Çfare sheh secili e vendos RLS-ja, jo prova.
   Asnje lidhje me bazen reale: adresa eshte 127.0.0.1 dhe prova ndalet
   nese ne te shfaqet ndonjehere projekti i prodhimit.
   =================================================================== */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';
import { hapPortalin } from './qa/portali.mjs';

let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); }
catch { console.log('     (Playwright mungon — rrjedhat mbi baze u kaperceyen)'); process.exit(0); }

const PORTA = 8746, PORTALI = 3012;
const ADRESA = `http://127.0.0.1:${PORTALI}`;

/* Mbrojtja: asnje prove nuk guxon te prekë prodhimin. */
if (ADRESA.includes('tszailnukiegljvefhzg')) {
  console.error('     ✗ NDALESE: adresa tregon te prodhimi.'); process.exit(1);
}

const gatiPgrst = await fetch(`http://127.0.0.1:3011/`).then(() => true).catch(() => false);
if (!gatiPgrst) {
  /* Ne nje laptop pa PostgREST kapercimi eshte i drejte. Ne CI jo: atje ky
     rresht do te thoshte qe i gjithe niveli mbi SQL-ne e vertete nuk u prek
     fare, dhe suita do te dilte jeshile pa e ditur askush. */
  if (process.env.CI) {
    console.error('     ✗ PostgREST nuk po punon ne CI: niveli mbi bazen e vertete do te kapercehej.');
    process.exit(1);
  }
  console.log('     (PostgREST nuk po punon — rrjedhat mbi baze u kaperceyen)');
  console.log('     nis me: bash scripts/qa/baza-prove.sh && /opt/pgrst/postgrest /tmp/pgrst.conf &');
  process.exit(0);
}

await hapPortalin({ porta: PORTALI, pgrst: 3011, llogarite: {
  'nerxhivanekasumi@bimergroup.local': { id: '11111111-1111-4111-8111-111111111111', password: 'prove.123' },
  'njomzajusaj@bimergroup.local':      { id: '55555555-5555-4555-8555-555555555555', password: 'prove.123' },
  'ali@bimergroup.local':              { id: '33333333-3333-4333-8333-333333333333', password: 'prove.123' },
  'lumnijepantina@bimergroup.local':   { id: '44444444-4444-4444-8444-444444444444', password: 'prove.123' }
}});

const LLOJI = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml',
  '.png':'image/png', '.webmanifest':'application/manifest+json' };
const KONFIGU = `<script>window.BIMER_CONFIG={SUPABASE_URL:'${ADRESA}',`
  + `SUPABASE_ANON_KEY:'prove-anon',AUTH_EMAIL_DOMAIN:'bimergroup.local'}</script>`;

const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    if (p === '/') p = '/index.html';
    const shtegu = join('public', normalize(p).replace(/^(\.\.[/\\])+/, ''));
    let t = await readFile(shtegu);
    if (extname(shtegu) === '.html')
      t = Buffer.from(String(t).replace('<script src="/js/core/config.js"></script>', KONFIGU));
    res.writeHead(200, { 'content-type': LLOJI[extname(shtegu)] || 'text/plain' });
    res.end(t);
  } catch { res.writeHead(404); res.end('nuk u gjet'); }
});
await new Promise(r => server.listen(PORTA, '127.0.0.1', r));

const PROVAT = [];
const prove = (emri, f) => PROVAT.push({ emri, f });

/* Disa prova duan nje gjendje te caktuar ne baze (p.sh. fjalekalimi i
   perkohshem i ndezur ose i fikur). Vendoset ketu, ne bazen e proves, dhe
   kurre askund tjeter. */
import { execFile } from 'node:child_process';
const BAZA = process.env.QA_BAZA || 'prova2';
const psql = (sql) => new Promise((res, rej) =>
  execFile('psql', ['-d', BAZA, '-q', '-c', sql],
    { env: { ...process.env, PGHOST: '/tmp/pgsock', PGUSER: 'pgtest', PGPORT: '5433',
             PATH: '/usr/lib/postgresql/16/bin:' + process.env.PATH } },
    (e) => e ? rej(e) : res()));

async function kycu(faqe, perdoruesi, fjalekalimi = 'prove.123') {
  await faqe.goto(`http://127.0.0.1:${PORTA}/`);
  await faqe.waitForSelector('input', { timeout: 15000 });
  const fushat = faqe.locator('input:not([type=checkbox])');
  await fushat.nth(0).fill(perdoruesi);
  await fushat.nth(1).fill(fjalekalimi);
  await faqe.locator('button:has-text("Kyçu")').first().click();
}

prove('hyrja me fjalëkalim të gabuar nuk kalon', async (faqe) => {
  await kycu(faqe, 'nerxhivanekasumi', 'gabim-fare');
  await faqe.waitForTimeout(2500);
  if (faqe.url().includes('app.html')) throw new Error('hyri me fjalëkalim të gabuar');
  const t = (await faqe.innerText('body')).replace(/\s+/g, ' ');
  if (!/gabuar|pasakt|sakt|provo|kontrollo/i.test(t))
    throw new Error('nuk u tha asgjë për gabimin: ' + t.slice(0, 150));
});

prove('llogaria e re detyrohet të ndërrojë fjalëkalimin', async (faqe) => {
  await psql("update profiles set must_change_password = true where username = 'nerxhivanekasumi'");
  await kycu(faqe, 'nerxhivanekasumi');
  await faqe.waitForFunction(
    () => /fjalëkalim të ri|përkohsh/i.test(document.body.innerText), null, { timeout: 25000 });
});

prove('agjenti kyçet dhe merr planet e veta nga baza', async (faqe) => {
  await psql("update profiles set must_change_password = false where username = 'nerxhivanekasumi'");
  await kycu(faqe, 'nerxhivanekasumi');
  /* Kalimi behet me zevendesim adrese; waitForURL e kap here si navigim e
     here si korniza e shkeputur. Pritja mbi permbajtjen eshte e qendrueshme
     dhe pyet ate qe na intereson: a u vizatua paneli. */
  await faqe.waitForFunction(
    () => /plan|pika|vizit/i.test(document.body.innerText), null, { timeout: 25000 });
  const t = await faqe.innerText('body');
  if (/Konfigurimi mungon/.test(t)) throw new Error('konfigurimi nuk mbërriti te faqja');
  if (!/plan|pika|vizit/i.test(t)) throw new Error('paneli i agjentit nuk u vizatua: ' + t.slice(0, 80));
});

prove('agjenti nuk e sheh historikun e kompanisë (RLS e vërtetë)', async (faqe) => {
  await psql("update profiles set must_change_password = false where username = 'nerxhivanekasumi'");
  /* Kjo prove dikur dilte heret kur mungonte nje dalje e brendshme dhe
     numerohej si e kaluar — nje prove qe nuk provon asgje dhe e thote
     "ok". Tani pyet portalin me token-in e agjentit: nese ndonje dite
     politika hapet, kjo bie. */
  await kycu(faqe, 'nerxhivanekasumi');
  await faqe.waitForFunction(
    () => /plan|pika|vizit/i.test(document.body.innerText), null, { timeout: 25000 });
  const sa = await faqe.evaluate(async (adresa) => {
    const ruajtur = Object.keys(localStorage).find(k => /auth-token|supabase/.test(k));
    const tok = ruajtur && JSON.parse(localStorage.getItem(ruajtur) || '{}').access_token;
    if (!tok) return -1;
    const p = await fetch(adresa + '/rest/v1/rpc/historiku', {
      method: 'POST', headers: { 'content-type': 'application/json',
        apikey: 'prove-anon', Authorization: 'Bearer ' + tok },
      body: JSON.stringify({ p_limit: 20 }) });
    const d = await p.json().catch(() => []);
    return Array.isArray(d) ? d.length : -2;
  }, ADRESA);
  if (sa === -1) throw new Error('token-i i sesionit nuk u gjet — prova nuk provoi dot asgjë');
  if (sa === -2) throw new Error('përgjigje e papritur nga historiku');
  if (sa > 0) throw new Error(`agjenti sheh ${sa} rreshta historiku`);
});

let gabime = 0;
const shfletuesi = await chromium.launch();
for (const p of PROVAT) {
  const kontekst = await shfletuesi.newContext({ viewport: { width: 390, height: 844 } });
  const faqe = await kontekst.newPage();
  const neKonsole = [];
  faqe.on('pageerror', e => neKonsole.push('uncaught: ' + String(e.message).slice(0, 120)));
  try {
    await p.f(faqe);
    console.log(`     bazë: ${p.emri} ok`);
  } catch (e) {
    gabime++; console.log(`     ✕ bazë: ${p.emri}`);
    console.log(`        ${String(e.message).split('\n')[0].slice(0, 150)}`);
    try { console.log(`        faqja: "${(await faqe.innerText('body')).replace(/\s+/g,' ').slice(0,110)}"`); } catch {}
    if (neKonsole.length) console.log(`        konsola: ${neKonsole[0]}`);
  }
  await kontekst.close();
}
await shfletuesi.close();
server.close();
process.exit(gabime ? 1 : 0);
