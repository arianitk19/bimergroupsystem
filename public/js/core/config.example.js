/* Kopjoje si `config.js` dhe mbushe. `config.js` nuk hyn kurrë në git.
   Në Vercel krijohet vetë nga variablat e mjedisit (scripts/build-config.js).

   Çelësin e gjen te Supabase → Settings → API Keys → "Publishable key".
   Ky çelës është publik nga natyra: ai vetëm lejon kyçjen. Çfarë sheh secili
   e vendos RLS-ja — roli `anon` nuk ka asnjë privilegj mbi asnjë tabelë.
   Çelësin "Secret" mos e vendos kurrë këtu. */
window.BIMER_CONFIG = {
  SUPABASE_URL:      'https://PROJEKTI.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_...',
  AUTH_EMAIL_DOMAIN: 'bimergroup.local'
};
