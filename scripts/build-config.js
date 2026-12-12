/* Krijon public/js/core/config.js nga variablat e mjedisit.
   Perdoret si buildCommand ne Vercel, qe çelesat te mos rrine ne git. */
const fs = require('fs');
const path = require('path');

const url  = process.env.SUPABASE_URL;
const key  = process.env.SUPABASE_ANON_KEY;
const dom  = process.env.AUTH_EMAIL_DOMAIN || 'bimergroup.local';

if (!url || !key) {
  console.error('Mungon SUPABASE_URL ose SUPABASE_ANON_KEY ne variablat e mjedisit.');
  process.exit(1);
}

const out = 'window.BIMER_CONFIG = ' + JSON.stringify({
  SUPABASE_URL: url, SUPABASE_ANON_KEY: key, AUTH_EMAIL_DOMAIN: dom
}, null, 2) + ';\n';

const file = path.join(__dirname, '..', 'public', 'js', 'core', 'config.js');
fs.writeFileSync(file, out);
console.log('config.js u krijua për', url);
