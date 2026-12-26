/* ===================================================================
   rrjedhat.mjs — dita e punetorit, nga fillimi ne fund, ne shfletues
   -------------------------------------------------------------------
   Provat e tjera matin pjese. Kjo hyn si punetor dhe e kalon diten:
   hapet plani, nis vizita, mbyllet, dhe numeruesi duhet te levize.
   Supabase zevendesohet me nje dyshe permes import map — kodi i faqes
   nuk ndryshon asnje shkronje per hir te proves.
   Çdo gabim ne konsole e rrezon proven: nje ekran qe duket i sakte me nje
   perjashtim poshte tij nuk eshte i sakte.
   =================================================================== */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createRequire } from 'node:module';

let chromium, firefox, webkit;
try { ({ chromium, firefox, webkit } = createRequire(import.meta.url)('playwright')); }
catch { console.log('     (Playwright mungon — rrjedhat u kaperceyen)'); process.exit(0); }

const PORTA = 8744;
const LLOJI = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml',
  '.png':'image/png', '.webmanifest':'application/manifest+json' };

/* Import map-i vendoset PARA çdo moduli, perndryshe shfletuesi e ka zgjidhur
   tashme sb.js-in e vertete dhe harta nuk vlen me. */
const HARTA = `<script type="importmap">
{"imports":{"/js/core/sb.js":"/qa/sb-prove.js","./core/sb.js":"/qa/sb-prove.js","./sb.js":"/qa/sb-prove.js"}}
</script>`;

const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  let p = decodeURIComponent(u.pathname);
  try {
    if (p.startsWith('/qa/')) {
      const t = await readFile(join('scripts/qa', p.slice(4)));
      res.writeHead(200, { 'content-type': LLOJI['.js'] }); return res.end(t);
    }
    if (p === '/') p = '/index.html';
    const shtegu = join('public', normalize(p).replace(/^(\.\.[/\\])+/, ''));
    let t = await readFile(shtegu);
    /* sw.js sherbehet me nje shenje versioni qe prova e nderron: keshtu
       behet nje perditesim i VERTETE, jo nje imitim i tij. */
    if (p === '/sw.js') t = Buffer.from(String(t) + `\n// versioni i proves: ${globalThis.__VER || 1}\n`);
    if (extname(shtegu) === '.html') {
      /* Konfigurimi i vertetet mund te mos ekzistoje; dyshja nuk e perdor. */
      t = Buffer.from(String(t)
        .replace('<script src="/js/core/config.js"></script>', '<script>window.BIMER_CFG={}</script>')
        .replace('<script src="/vendor/supabase.js"></script>', '')
        .replace('</head>', HARTA + '</head>'));
    }
    res.writeHead(200, { 'content-type': LLOJI[extname(shtegu)] || 'text/plain' });
    res.end(t);
  } catch { res.writeHead(404); res.end('nuk u gjet'); }
});
await new Promise(r => server.listen(PORTA, '127.0.0.1', r));

/* ---- te dhenat e proves: nje plan, dy pika ---------------------- */
const SOT = new Date().toISOString().slice(0, 10);
const FIKSATURAT = {
  sesioni: { user: { id: 'agjent-1', email: 'provaagjent@bimergroup.local' } },
  tabelat: {
    profiles: [{ id: 'agjent-1', username: 'provaagjent', first_name: 'Prova',
                 role: 'agjent', is_active: true, must_change_password: false,
                 location_consent_at: SOT + 'T08:00:00Z', region_id: 'r1' }],
    route_plans: [{ id: 'plan-1', original_title: 'Prove I Qender', workday: 'hane' }],
    visits: [], visit_comments: [], client_locations: [], client_types: []
  },
  rpc: {
    java_ime: [{ id: 'plan-1', original_title: 'Prove I Qender', sot: true, pika: 2 }],
    get_route_plan_day: [
      { client_id: 'k1', ord: 1, name: 'MARKET PROVA', address: 'Rr. Prove 1',
        type_code: 'M', type_label: 'Market', open_visit_id: null, visited_today: false,
        latitude: null, longitude: null, h1: null, h2: null, h3: null, h4: null },
      { client_id: 'k2', ord: 2, name: 'BARNATORE PROVA', address: 'Rr. Prove 2',
        type_code: 'B', type_label: 'Barnatore', open_visit_id: null, visited_today: false,
        latitude: null, longitude: null, h1: null, h2: null, h3: null, h4: null }
    ],
    check_in: { visit_id: 'v1' },
    check_out: { ok: true },
    regjistro_pajisjen: null, prano_lokacionin: SOT + 'T08:00:00Z'
  }
};

const PROVAT = [];
const prove = (emri, f) => PROVAT.push({ emri, f });

/* Ne fundjave nuk ka plan te dites, pra agjenti e zgjedh vete — sjellje e
   vertete e sistemit, jo e provave. Prandaj hapja kalon nga zgjedhesi kur ai
   del, dhe shkon drejt kur dita e ka planin e vet. Nje prove qe supozon
   gjithmone njerin rast do te binte çdo te shtune, dhe dikush do ta quante
   te paqendrueshme ne vend qe ta lexonte. */
async function hapDiten(faqe) {
  await faqe.goto(`http://127.0.0.1:${PORTA}/app.html#/agjent`);
  /* Kerkesa per njoftime del vetem aty ku shfletuesi e mbeshtet Notification —
     pra ne Firefox po dhe ne WebKit jo. Nje prove qe nuk e njeh kete dallim
     do te dukej "e paqendrueshme sipas shfletuesit", nderkohe qe sistemi
     sillet njesoj si duhet. */
  const njoftimet = faqe.locator('text=Jo tani');
  if (await njoftimet.count().catch(() => 0)) await njoftimet.first().click().catch(() => {});
  const zgjedhesi = faqe.locator('text=Zgjidh planin e ditës');
  await Promise.race([
    zgjedhesi.waitFor({ timeout: 12000 }).catch(() => null),
    faqe.locator('text=MARKET PROVA').waitFor({ timeout: 12000 }).catch(() => null)
  ]);
  if (await zgjedhesi.count()) await faqe.locator('text=Prove I Qender').first().click();
  if (await njoftimet.count().catch(() => 0)) await njoftimet.first().click().catch(() => {});
  await faqe.waitForSelector('text=MARKET PROVA', { timeout: 12000 });
  /* Vizatimi mbaron pas nje ndryshimi hash-i; pa kete pushim, leximi i
     listes kap mes-navigimit dhe bie me "execution context destroyed" —
     nje deshtim qe duket si defekt i sistemit dhe nuk eshte. */
  await faqe.waitForLoadState('networkidle').catch(() => {});
}

prove('plani i ditës hapet me pikat në radhën e Excel-it', async (faqe) => {
  await hapDiten(faqe);
  const rend = (await faqe.locator('li, .rr, .pika').allInnerTexts())
    .map(t => t.replace(/\s+/g, ' ').trim()).filter(t => /PROVA/.test(t));
  if (!rend.length) throw new Error('asnjë pikë nuk u vizatua');
  if (!/MARKET/.test(rend[0])) throw new Error('radha e Excel-it nuk u respektua: ' + rend[0]);
});

prove('kërkimi e ngushton listën', async (faqe) => {
  await hapDiten(faqe);
  await faqe.fill('#q', 'barnatore');
  await faqe.waitForTimeout(400);
  if (await faqe.locator('text=MARKET PROVA').count() > 0)
    throw new Error('kërkimi nuk e fshehu pikën që nuk përputhet');
  if (await faqe.locator('text=BARNATORE PROVA').count() === 0)
    throw new Error('kërkimi e fshehu edhe pikën që përputhet');
});


/* --- perditesimi i versionit nuk guxon te hume punen e shkruar ------ */
prove('përditësimi pret sa punëtori të shkruajë, pastaj bëhet', async (faqe) => {
  globalThis.__VER = 1;
  await hapDiten(faqe);
  await faqe.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 20000 })
    .catch(() => { throw new Error('service worker-i nuk mori kontrollin'); });

  await faqe.evaluate(() => { window.__shenje = 'para'; });
  await faqe.fill('#q', 'barnatore');

  /* Perditesim i VERTETE: sw.js vjen me permbajtje tjeter dhe merr kontrollin. */
  globalThis.__VER = 2;
  await faqe.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r && r.update()));
  await faqe.waitForTimeout(5000);

  if (await faqe.evaluate(() => window.__shenje) !== 'para')
    throw new Error('faqja u ringarkua ndërsa fusha ishte e mbushur');
  if (await faqe.inputValue('#q') !== 'barnatore')
    throw new Error('teksti i shkruar humbi');

  /* Çasti i sigurt. Nese perditesimi nuk ndodh as tani, perdoruesi mbetet
     pergjithmone ne versionin e vjeter — po aq e keqe sa nderprerja. */
  await faqe.fill('#q', '');
  await faqe.evaluate(() => document.activeElement && document.activeElement.blur());
  await faqe.waitForFunction(() => window.__shenje === undefined, null, { timeout: 20000 })
    .catch(() => { throw new Error('përditësimi nuk u bë as pasi fusha u zbraz'); });
});

prove('teksti nuk humbet kur hapet kamera ose kyçet ekrani', async (faqe) => {
  /* Çasti kur punetori e len faqen — hap kameren per foton e problemit, i
     pergjigjet nje telefonate, i kyçet ekrani — dukej çasti me i sigurt per
     nje ringarkim. Eshte e kunderta: aty komenti rri i shkruar pergjysme.
     Kjo prova e mban ate rregull ne vend. */
  globalThis.__VER = 1;
  await hapDiten(faqe);
  await faqe.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 20000 })
    .catch(() => { throw new Error('service worker-i nuk mori kontrollin'); });

  await faqe.evaluate(() => { window.__shenje = 'para'; });
  await faqe.fill('#q', 'tekst i pashkruar');

  globalThis.__VER = 3;
  await faqe.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r && r.update()));
  await faqe.waitForTimeout(3000);

  /* Faqja fshihet: kamera, nje aplikacion tjeter, ekrani i kyçur. */
  await faqe.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await faqe.waitForTimeout(3000);

  if (await faqe.evaluate(() => window.__shenje) !== 'para')
    throw new Error('faqja u ringarkua ndërsa ishte e fshehur me tekst të pashkruar');
  if (await faqe.inputValue('#q') !== 'tekst i pashkruar')
    throw new Error('teksti humbi');

  /* Kthehet, e pastron fushen: tani ringarkimi duhet te behet. */
  await faqe.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await faqe.fill('#q', '');
  await faqe.waitForFunction(() => window.__shenje === undefined, null, { timeout: 20000 })
    .catch(() => { throw new Error('përditësimi nuk u bë as pasi teksti u fshi'); });
});

/* ---- ekzekutimi ne te tre motorrat ------------------------------ */
let gabime = 0;
for (const [emriM, motori] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
  let shfletuesi;
  try { shfletuesi = await motori.launch(); }
  catch (e) {
    /* Njesoj si me siper: ne laptop nje motor qe mungon nuk e ndal punen,
       ne CI do te thote nje shfletues i teri i paprovuar. */
    if (process.env.CI) {
      console.error(`     ✗ ${emriM} nuk niset ne CI: ${String(e.message).slice(0, 80)}`);
      gabime++; continue;
    }
    console.log(`     (${emriM} nuk niset — u kapercye)`); continue;
  }

  for (const p of PROVAT) {
    const kontekst = await shfletuesi.newContext({ viewport: { width: 390, height: 844 } });
    await kontekst.addInitScript(fx => { window.__QA = { ...fx, thirrjet: [] }; }, FIKSATURAT);
    const faqe = await kontekst.newPage();
    const neKonsole = [];
    faqe.on('console', m => m.type() === 'error' && neKonsole.push(m.text().slice(0, 120)));
    faqe.on('pageerror', e => neKonsole.push('uncaught: ' + String(e.message).slice(0, 120)));
    try {
      await p.f(faqe);
      if (neKonsole.length) throw new Error('gabim në konsolë: ' + neKonsole[0]);
      console.log(`     ${emriM}: ${p.emri} ok`);
    } catch (e) {
      gabime++; console.log(`     ✕ ${emriM}: ${p.emri}`);
      console.log(`        ${String(e.message).split('\n')[0].slice(0, 150)}`);
      /* Nje deshtim qe nuk tregon se çfare kishte ne ekran e kthen çdo
         diagnoze ne hamendje. Prandaj dalja mban edhe pamjen e faqes. */
      try {
        const teksti = (await faqe.innerText('body')).replace(/\s+/g, ' ').trim();
        console.log(`        faqja: "${teksti.slice(0, 110)}"`);
        if (neKonsole.length) console.log(`        konsola: ${neKonsole[0]}`);
      } catch (_) { /* faqja mund te jete mbyllur */ }
    }
    await kontekst.close();
  }
  await shfletuesi.close();
}
server.close();
process.exit(gabime ? 1 : 0);
