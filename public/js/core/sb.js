/* Klienti i Supabase-s dhe perkthimi username -> identitet i brendshem. */

const cfg = window.BIMER_CONFIG;

if (!cfg || cfg.SUPABASE_URL.includes('PROJEKTI')) {
  document.documentElement.innerHTML =
    '<body style="font:16px system-ui;padding:40px;max-width:40ch;margin:auto">' +
    '<h1 style="font-size:20px">Konfigurimi mungon</h1>' +
    '<p>Kopjo <code>js/core/config.example.js</code> si <code>js/core/config.js</code> ' +
    'dhe vendos adresën e projektit dhe anon key-n.</p></body>';
  throw new Error('config mungon');
}

export const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});

/* Perdoruesi shkruan emrin dhe mbiemrin. Shkronjat shqipe kthehen ne
   formen pa thek, qe te mos duhet tastiere e veçante. */
export function normalizeUsername(raw) {
  return (raw || '')
    .trim().toLowerCase()
    .replace(/ë/g, 'e').replace(/ç/g, 'c')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '');
}

export function usernameToEmail(username) {
  return normalizeUsername(username) + '@' + cfg.AUTH_EMAIL_DOMAIN;
}

/* Paneli qe i takon secilit rol. */
export const PANEL = {
  agjent:      '/app.html#/agjent',
  menaxher:    '/app.html#/menaxher',
  distributor: '/app.html#/distributor',
  super_admin: '/app.html#/admin'
};
