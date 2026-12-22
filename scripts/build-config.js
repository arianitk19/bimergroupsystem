/* Krijon public/js/core/config.js nga variablat e mjedisit.
   Perdoret si buildCommand ne Vercel, qe çelesat te mos rrine ne git. */
const fs = require('fs');
const path = require('path');

const url  = process.env.SUPABASE_URL;
const key  = process.env.SUPABASE_ANON_KEY;
const dom  = process.env.AUTH_EMAIL_DOMAIN || 'bimergroup.local';

/* Çelesi publik VAPID. Eshte publik nga natyra — telefoni ia tregon
   sherbimit te push-it ne çdo abonim — prandaj rri ketu, jo ne sekrete.
   ÇIFTEZIMI: ky çeles ka nje privat qe rri si sekret ne Supabase. Nese
   njeri nderrohet, duhet nderruar edhe tjetri, perndryshe abonimet e
   vjetra vazhdojne te duken te vlefshme dhe asnje njoftim nuk mberrin —
   pa asnje gabim qe ta tregoje. */
const vapid = process.env.VAPID_PUBLIC_KEY
  || 'BEylvZM3951tx5DYWcdX39g4277ttGJb4S0yn_xuIE9nTus9l9cBGNxaFficZpktH-_M1M-jDRp4cOG-pXGfurA';

if (!url || !key) {
  console.error('Mungon SUPABASE_URL ose SUPABASE_ANON_KEY ne variablat e mjedisit.');
  process.exit(1);
}

const out = 'window.BIMER_CONFIG = ' + JSON.stringify({
  SUPABASE_URL: url, SUPABASE_ANON_KEY: key, AUTH_EMAIL_DOMAIN: dom,
  VAPID_PUBLIC_KEY: vapid
}, null, 2) + ';\n';

const file = path.join(__dirname, '..', 'public', 'js', 'core', 'config.js');
fs.writeFileSync(file, out);
console.log('config.js u krijua për', url);
