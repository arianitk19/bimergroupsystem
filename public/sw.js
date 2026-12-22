/* Service worker.
   Guacka ruhet ne cache, por faqet dhe skriptet merren gjithmone nga rrjeti
   kur ka lidhje — ndryshe nje version i vjeter do te ngelte i ngujuar ne
   telefonat e agjenteve pas çdo publikimi te ri.
   Te dhenat e Supabase-s nuk ruhen kurre. */
const CACHE = 'bimer-shell-v42';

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
