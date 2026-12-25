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
/* Pese gjeresi, jo nje. 360 eshte Android-i i lire qe e ka shumica e
   agjenteve, 375 iPhone-i i vogel, 390 iPhone-i i zakonshem, 768 tableti,
   1440 ekrani i administratores. Nje faqe mund te jete e paster ne 375 dhe
   e thyer ne 360: dallimi eshte 15px, por nje emer i gjate ben pikerisht
   aty dallimin mes "Nerxhivane" dhe "Nerxhiva...".
   Te dyja temat, sepse ngjyrat e kontrastit ndryshojne me data-tema. */
const GJERESITE = [360, 375, 390, 768, 1440];
const TEMAT = ['drite', 'erret'];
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

/* Koka dhe shiriti ngjites. Keto dy u thyen ne prodhim pa u kapur nga asgje:
   emri dilte "N..." sepse koka s'kishte media query, dhe shiriti nuk e mbulonte
   anen e djathte sepse nje max-width:100% e kufizonte ne 335px nga 375 qe i
   duheshin. Te dyja duken vetem kur dikush i mat. Tani maten vete. */
{ emri: 'Koka dhe shiriti — emri më i gjatë', markup: `
  <div class="app">
    <header class="top">
      <img class="top__logo" src="/assets/logo.png" alt="Bimer Group">
      <div class="top__who"><div class="top__name">Nerxhivane Kasumi</div>
        <div class="top__role">Administratore</div></div>
      <button class="top__ndh" aria-label="Ndihma"></button>
      <button class="top__kmb" aria-label="Njoftimet"></button>
      <button class="top__tema" aria-label="Tema"></button>
      <button class="top__out" aria-label="Dil"></button>
    </header>
    <main class="page"><div class="page__inner">
      <div class="bar">
        <div class="bar__row"><span class="bar__plan">Mbikëqyrja</span></div>
        <div class="bar__meta">e enjte, 24 dhjetor</div>
        <div class="tabs" role="tablist">
          <button type="button">Sot</button><button type="button">Terreni</button>
          <button type="button">Porositë</button><button type="button">Problemet</button>
          <button type="button">Përdoruesit</button><button type="button">Raporte</button>
          <button type="button">Cilësia</button>
        </div>
      </div>
      <div class="panel-note">Përmbajtje nën shiritin ngjitës.</div>
    </div></main>
  </div>` },

/* Karta e porosise. Ekrani kryesor i distributorit, dhe i vetmi qe nuk eshte
   pare kurre ne telefon me te dhena: ne prodhim nuk ka asnje porosi ende.
   Prandaj vizatohet ketu me nje emer te gjate, nje porosi me shume rreshta,
   nje adrese te gjate dhe te tre butonat — rastet qe thyejne nje karte. */
{ emri: 'Karta e porosisë — rasti më i rëndë', markup: `
  <div class="app"><main class="page"><div class="page__inner">
    <ul class="lst">
      <li class="ord ord--urgjente">
        <div class="ord__top">
          <span class="ord__name">Ndërmarrja Tregtare Bashkimi</span>
          <span class="flamur">urgjente</span>
        </div>
        <div class="ord__porosi">10 arka Serenata Triplo, 4 arka ujë 1.5L, 2 arka lëng portokalli</div>
        <div class="ord__vend">
          <span class="ord__adr">Rr. Lidhja e Prizrenit, afër shkollës fillore</span>
          <a class="ord__harte" href="#"><svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\"><path d=\"M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z\"/><circle cx=\"12\" cy=\"10\" r=\"2.6\"/></svg><span>Google Maps</span></a>
          <a class="ord__harte" href="#"><svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\"><path d=\"M21 3 10.5 21l-2-8.5L0 10.5 21 3Z\"/></svg><span>Apple Maps</span></a>
        </div>
        <div class="ord__arsye">Dyqani ishte i mbyllur kur shkova</div>
        <div class="ord__meta">Prishtina · Qendra I · 24 dhjetor, 14:20</div>
        <div class="ord__act">
          <button class="act act--quiet">Nuk u dorëzua</button>
          <button class="act act--ok">Dorëzova</button>
        </div>
      </li>
      <li class="ord">
        <div class="ord__top"><span class="ord__name">Pr 01</span></div>
        <div class="ord__meta">Prishtina · 24 dhjetor, 09:05</div>
        <div class="ord__act"><button class="act">Merr</button></div>
      </li>
    </ul>
  </div></main></div>` },

/* Dy ekranet e para qe prek çdo punetor, dhe te vetmit qe askush nuk mund
   t'i shmange: ruteri e detyron fjalekalimin para çdo paneli, dhe pelqimin
   pas tij. Nese njeri prej tyre nuk hyn ne nje ekran telefoni, dita e pare
   ndalet aty per te gjithe — prandaj maten ketu. */
{ emri: 'Fjalëkalimi i parë', markup: `
  <div class="app"><main class="page"><div class="page__inner">
    <section class="pw">
      <h2>Vendos një fjalëkalim të ri</h2>
      <p>Fjalëkalimi i parë është i përkohshëm. Vendos një që e di vetëm ti para se të vazhdosh.</p>
      <div class="field field--pw">
        <label class="field__label" for="pw1">Fjalëkalimi i ri</label>
        <div class="field__box"><input id="pw1" type="password">
          <button type="button" class="field__peek" aria-label="Shfaq fjalëkalimin"></button></div>
        <div class="meter"><span class="on"></span><span class="on"></span><span></span><span></span></div>
        <p class="field__hint">Të paktën 8 shkronja ose numra.</p>
      </div>
      <div class="field field--pw">
        <label class="field__label" for="pw2">Përsërite</label>
        <div class="field__box"><input id="pw2" type="password">
          <button type="button" class="field__peek" aria-label="Shfaq fjalëkalimin"></button></div>
      </div>
      <button class="btn" type="button">Ruaj dhe vazhdo</button>
    </section>
  </div></main></div>` },

{ emri: 'Pëlqimi i lokacionit', markup: `
  <div class="app"><main class="page"><div class="page__inner">
    <div class="panel-note pelq">
      <h2>Si e përdor sistemi vendndodhjen tuaj</h2>
      <p>Sistemi e ruan vendndodhjen tuaj vetëm kur ju prekni diçka vetë:</p>
      <ul class="pelq__lst">
        <li>kur bëni <b>check-in</b> te një pikë</li>
        <li>kur bëni <b>check-out</b></li>
        <li>kur <b>shtoni një pikë të re</b></li>
        <li>kur <b>ruani me dorë</b> lokacionin e një pike</li>
      </ul>
      <p>Kjo shërben për dy gjëra: të vërtetojë se vizita u bë te vendi i duhur,
         dhe ta mbushë vetë lokacionin e pikës.</p>
      <h3 class="pelq__h">Çfarë nuk bën sistemi</h3>
      <p>Nuk ju ndjek gjatë ditës. Nuk e ruan rrugën tuaj mes dy pikave.</p>
      <button class="btn" type="button">Pranoj dhe vazhdoj</button>
    </div>
  </div></main></div>` },

/* Historiku. Nje liste ngjarjesh ne telefon: emrat e gjate dhe fjalet e
   gjata jane rasti qe e thyen. */
{ emri: 'Historiku — emra dhe fjalë të gjata', markup: `
  <div class="app"><main class="page"><div class="page__inner">
    <p class="udhezim">Kush e ndryshoi çfarë, dhe kur.</p>
    <ul class="hist">
      <li class="hist__dite">e premte, 25 dhjetor</li>
      <li class="hist__it">
        <div class="hist__kr"><span class="hist__kush">nerxhivanekasumi</span>
          <span class="hist__ora">14:05</span></div>
        <div class="hist__cka">ndryshoi llogari <b>lorentmjekiqi</b></div>
        <div class="hist__det">ndryshoi: is_active, must_change_password, region_id, role</div>
      </li>
      <li class="hist__it">
        <div class="hist__kr"><span class="hist__kush">njomzajusaj</span>
          <span class="hist__ora">09:12</span></div>
        <div class="hist__cka">shtoi plan <b>Merkure II B.Diellit -Matiqan</b></div>
      </li>
      <li class="hist__dite">e enjte, 24 dhjetor</li>
      <li class="hist__it">
        <div class="hist__kr"><span class="hist__kush">sistemi</span>
          <span class="hist__ora">19:00</span></div>
        <div class="hist__cka">fshiu llogari <b>provaagjent</b></div>
      </li>
    </ul>
  </div></main></div>` },
];

const faqja = (p, tema = 'drite') => `<!DOCTYPE html><html lang="sq" data-tema="${tema}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/css/app.css"></head><body>
${p.markup || `<div class="app"><header class="top"><div class="top__who">
<div class="top__name">Provë</div><div class="top__role">Provë</div></div></header>
<main class="page"><div class="page__inner"></div></main></div>`}
<script type="module">
${p.moduli ? `import * as m from '${p.moduli}'; ${p.thirrja};` : ''}
window.__gati = true;
</script></body></html>`;

const server = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/__pamje/')) {
    const p = PAMJET[Number(u.pathname.split('/')[2])];
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(faqja(p, u.searchParams.get('tema') || 'drite'));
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

for (const gjeresia of GJERESITE) {
 for (const tema of TEMAT) {
  const vargu = [];
  for (const [i, p] of PAMJET.entries()) {
  const faqe = await shfletuesi.newPage({ viewport: { width: gjeresia, height: 820 } });
  const vuajtjet = [];
  faqe.on('pageerror', e => vuajtjet.push('gabim: ' + (e.message || e)));
  faqe.on('console', m => m.type() === 'error' && vuajtjet.push('konsola: ' + m.text()));

  await faqe.goto(`http://127.0.0.1:${PORTA}/__pamje/${i}?tema=${tema}`);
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
    /* Nje element brenda nje shiriti qe rreshqet anash (skedat, p.sh.) e ka
       per detyre te dale jashte pamjes: aty rreshqitja eshte zgjidhja, jo
       gabimi. Pa kete perjashtim prova bertiste per çdo skede dhe do te
       mesohej te shperfillej — e meta me e rrezikshme qe mund te kete nje
       prove. */
    const brendaRreshqitesit = (e) => {
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === 'auto' || ox === 'scroll') return true;
      }
      return false;
    };
    for (const e of document.querySelectorAll('body *')) {
      const r = e.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;       // te fshehurat nuk numerojne
      if (brendaRreshqitesit(e)) continue;
      if (r.right > gj + 1 || r.left < -1) {
        jashte.push(`${e.className || e.tagName} del ${Math.round(Math.max(r.right - gj, -r.left))}px`);
      }
    }
    return jashte.slice(0, 4);                             // sa per ta treguar burimin
  }, gjeresia);
  dalin.forEach(d => vuajtjet.push(d));

  /* Teksti i prere. Nje emer qe del "N..." nuk e zgjeron faqen dhe nuk del
     jashte ekranit — pra kontrolli i mesiperm nuk e sheh. Shihet vetem duke
     krahasuar sa i duhet elementit me sa i eshte dhene. */
  const prere = await faqe.evaluate(() => {
    const t = [];
    const nenRreshqites = (e) => {
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === 'auto' || ox === 'scroll') return true;
      }
      return false;
    };
    for (const e of document.querySelectorAll('body *')) {
      if (e.children.length) continue;
      if (nenRreshqites(e)) continue;
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0)
        t.push(`${e.className || e.tagName} pritet: "${(e.textContent||'').trim().slice(0,24)}"`);
    }
    /* Shiriti ngjites duhet te shkoje buze me buze — por buze me çfare?
       Pohimi i pare ishte "deri ne buzet e ekranit". Ne telefon dilte, ne
       1440px jo: aty shtylla eshte 600px ne mes dhe nje shirit i shtrire ne
       1440 do te ishte i prishur, jo i sakte. Pra prova ishte e gabuar, jo
       faqja.
       Rregulli i vertete: shiriti anulon mbushjen anesore te shtylles dhe
       shkon buze me buze me TE. Ne telefon kjo prodhon pikerisht 0→375,
       pra gabimi i vjeter (i kufizuar ne 335px) kapet njesoj. */
    const bar = document.querySelector('.bar');
    const shtylla = document.querySelector('.page__inner');
    const faqja = document.querySelector('.page');
    if (bar && shtylla && faqja) {
      const b = bar.getBoundingClientRect(), c = shtylla.getBoundingClientRect();
      /* Mbushja lexohet nga .page, sepse aty rri --pad qe shiriti e anulon
         me margjine negative. E lexuar, jo e ngurtesuar: nese nje dite --pad
         behet 24px, prova ndjek vetvetiu dizajnin dhe nuk gabon. */
      const st = getComputedStyle(faqja);
      const pm = parseFloat(st.paddingLeft) || 0, pd = parseFloat(st.paddingRight) || 0;
      const duhet = [c.left - pm, c.right + pd];
      if (Math.abs(b.left - duhet[0]) > 1 || Math.abs(b.right - duhet[1]) > 1)
        t.push(`shiriti nuk perputhet me shtyllen: ${Math.round(b.left)}→${Math.round(b.right)}, pritej ${Math.round(duhet[0])}→${Math.round(duhet[1])}`);
    }
    return t.slice(0, 5);
  });
  prere.forEach(x => vuajtjet.push(x));

  if (vuajtjet.length) { gabime++; vargu.push({ emri: p.emri, vuajtjet }); }
  await faqe.close();
  }
  /* Nje rresht per konfigurim. Nenta pamje x pese gjeresi x dy tema jane 90
     rreshta "ok" qe askush nuk i lexon; nje liste e gjate "ok" i fsheh ato
     pak qe nuk jane. Prandaj del vetem permbledhja, dhe hollesite vetem aty
     ku diçka prishet. */
  if (!vargu.length) console.log(`     ${gjeresia}px ${tema === 'drite' ? 'e ndritshme' : 'e errët'} — ${PAMJET.length}/${PAMJET.length} ok`);
  else {
    console.log(`     ✕ ${gjeresia}px ${tema === 'drite' ? 'e ndritshme' : 'e errët'} — ${vargu.length} pamje me probleme`);
    for (const v of vargu) {
      console.log(`        ${v.emri}`);
      v.vuajtjet.forEach(x => console.log(`           ${x}`));
    }
  }
 }
}

await shfletuesi.close();
server.close();
process.exit(gabime ? 1 : 0);
