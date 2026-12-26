/* Service worker.
   Guacka ruhet ne cache, por faqet dhe skriptet merren gjithmone nga rrjeti
   kur ka lidhje — ndryshe nje version i vjeter do te ngelte i ngujuar ne
   telefonat e agjenteve pas çdo publikimi te ri.
   Te dhenat e Supabase-s nuk ruhen kurre. */
const CACHE = 'bimer-shell-v69';

const SHELL = [
  '/', '/index.html', '/app.html',
  '/css/app.css',
  '/vendor/supabase.js',
  '/js/core/config.js',
  '/js/core/sb.js', '/js/core/auth.js', '/js/core/ui.js', '/js/core/pwa.js',
  '/js/core/tema.js',
  '/js/core/pdf.js',
  '/js/core/radha.js',
  '/js/core/kalendar.js',
  /* Keto tri hyne me vone dhe mbetën jashte listes. app.js i importon dy
     prej tyre drejtperdrejt, pra pa to nje hapje e pare pa internet pas nje
     perditesimi nuk deshton bukur: importi bie dhe ekrani mbetet bosh. */
  '/js/core/njoftimet.js', '/js/core/instalo.js', '/js/core/raportet.js',
  '/js/core/problemet.js', '/js/core/kambana.js', '/js/core/ndihma.js',
  '/js/login.js', '/js/app.js', '/js/agjent.js', '/js/menaxher.js', '/js/distributor.js', '/js/admin.js', '/js/core/xlsx.js',
  '/assets/logo.png', '/assets/logo-light.png',
  '/assets/icon-192.png', '/assets/icon-512.png',
  '/fonts/ibm-plex-sans-latin-400-normal.woff2',
  '/fonts/ibm-plex-sans-latin-ext-400-normal.woff2',
  '/fonts/ibm-plex-sans-latin-500-normal.woff2',
  '/fonts/ibm-plex-sans-latin-ext-500-normal.woff2',
  '/fonts/ibm-plex-sans-latin-600-normal.woff2',
  '/fonts/ibm-plex-sans-latin-ext-600-normal.woff2'
];

self.addEventListener('install', (e) => {
  // Nje skedar qe mungon nuk e rrezon instalimin e gjithe guackes.
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function freshFirst(req, fallback) {
  return fetch(req)
    .then(res => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    })
    .catch(() => caches.match(req).then(hit => hit || caches.match(fallback)));
}

function cacheFirst(req) {
  return caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok && res.type === 'basic') {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
    }
    return res;
  }));
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;        // Supabase: kurre nga cache

  // Faqet: rrjeti i pari, me kthim te sakte te asaj faqeje kur s'ka internet.
  if (e.request.mode === 'navigate') {
    // Mbulon edhe '/app' edhe '/app.html', ne rast se nje dite ndizet cleanUrls.
    const brenda = url.pathname === '/app' || url.pathname.startsWith('/app.html');
    const fallback = brenda ? '/app.html' : '/index.html';
    e.respondWith(freshFirst(e.request, fallback));
    return;
  }

  // Kodi dhe konfigurimi: rrjeti i pari, qe perditesimet te arrijne menjehere,
  // por me kopje ne cache — pa te, pa internet nuk ngarkohet dot
  // `config.js` dhe i gjithe aplikacioni ndalet me "Konfigurimi mungon".
  if (url.pathname.endsWith('.js') || url.pathname.endsWith('.css')) {
    e.respondWith(freshFirst(e.request, url.pathname));
    return;
  }

  // Fontet, logot, ikonat: nuk ndryshojne, merren nga cache.
  e.respondWith(cacheFirst(e.request));
});

/* ------------------------------------------------------------------ push
   Njoftimi vjen i fshehur: sherbimi i push-it e sjell te enkriptuar dhe
   vetem ky sherbyes e hap. Teksti nuk kalon ne asnje log dhe nuk ruhet
   ketu — shfaqet dhe mbaron.

   data.json() mund te deshtoje nese njoftimi vjen bosh ose i prishur, dhe
   nje gabim brenda push-it e ben Chrome-in te shfaqe nje njoftim te vetin
   "Kjo faqe u perditesua ne sfond" — gje qe agjenti do ta shihte si mesazh
   te çuditshem nga sistemi. Prandaj kapet dhe shfaqet diçka e kuptueshme. */
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = {}; }
  const titulli = d.title || 'Bimer Group';
  const trupi   = d.body  || 'Ke një njoftim të ri.';
  e.waitUntil(self.registration.showNotification(titulli, {
    body: trupi,
    icon: '/assets/icon-192.png',
    badge: '/assets/icon-192.png',
    lang: 'sq',
    /* tag-u i bashkon njoftimet e te njejtit lloj: tri kujtesa per vizita
       te hapura brenda nje ore duhet te jene nje rresht ne ekran, jo tre.
       Pa te, agjenti meson t'i fshije pa i lexuar. */
    tag: d.kind || 'bimer',
    renotify: false,
    data: { url: d.url || '/app.html' }
  }));
});

/* Prekja e njoftimit: nese aplikacioni eshte tashme i hapur, sillet ne
   plan te pare ne vend qe te hapet nje dritare e dyte. Nje agjent me dy
   kopje te hapura do te shihte dy lista qe nuk dine per njera-tjetren. */
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const dest = (e.notification.data && e.notification.data.url) || '/app.html';
  e.waitUntil((async () => {
    const dritaret = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of dritaret) {
      if (c.url.includes('/app.html')) {
        await c.focus();
        if ('navigate' in c && dest !== '/app.html') { try { await c.navigate(dest); } catch (_) { /* e hapur mjafton */ } }
        return;
      }
    }
    await self.clients.openWindow(dest);
  })());
});

/* Sherbimi i push-it i nderron çelesat e pajisjes here pas here. Pa kete,
   abonimi vdes ne heshtje dhe agjenti nuk merr me asgje pa e ditur pse. */
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil((async () => {
    const dritaret = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of dritaret) c.postMessage({ lloji: 'ripërtëri-abonimin' });
  })());
});
