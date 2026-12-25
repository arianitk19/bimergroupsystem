/* ===================================================================
   Inventari i ekraneve dhe kontrolleve
   -------------------------------------------------------------------
   Matrica e QA-se shkruhet nga kodi, jo nga kujtesa. Nje liste e shkruar
   me dore harron pikerisht ate qe nuk e kemi ne mend — dhe ajo qe nuk e
   kemi ne mend eshte ajo qe nuk e kemi provuar.
   =================================================================== */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DIR = 'public/js';
const skedaret = [...readdirSync(DIR).filter(f => f.endsWith('.js')),
                  ...readdirSync(join(DIR, 'core')).filter(f => f.endsWith('.js')).map(f => 'core/' + f)]
  .filter(f => !/config(\.example)?\.js$/.test(f)).sort();

/* Nje "pamje" eshte çdo funksion qe vizaton nje ekran, me çdo emer qe perdoret
   realisht ne keto dosje: view*, vizato*, hap*, shfaq*. */
const PAMJA = /(?:^|\n)\s*(?:export\s+)?(?:async\s+)?function\s+(view[A-Z]\w*|vizato\w*|hap[A-Z]\w*|shfaq[A-Z]\w*)/g;
/* Kontrollet nxirren nga shabllonet: butona, fusha, zgjedhje. */
const BUTONI = /<button[^>]*>([^<]{1,40})/g;
const FUSHA  = /<(input|select|textarea)[^>]*?(?:placeholder|name|id)="([^"]{1,40})"/g;

const rreshta = [];
for (const f of skedaret) {
  const s = readFileSync(join(DIR, f), 'utf8');
  const pamje = [...s.matchAll(PAMJA)].map(m => m[1]);
  const butona = [...new Set([...s.matchAll(BUTONI)].map(m => m[1].replace(/\s+/g, ' ').trim()).filter(Boolean))];
  const fusha = [...new Set([...s.matchAll(FUSHA)].map(m => m[2]))];
  if (pamje.length || butona.length || fusha.length) rreshta.push({ f, pamje, butona, fusha });
}

const sa = (x) => x.reduce((n, r) => n + r, 0);
console.log('| skedari | pamje | butona | fusha |');
console.log('|---|---|---|---|');
for (const r of rreshta)
  console.log(`| \`${r.f}\` | ${r.pamje.length} | ${r.butona.length} | ${r.fusha.length} |`);
console.log(`| **gjithsej** | **${sa(rreshta.map(r => r.pamje.length))}** | **${sa(rreshta.map(r => r.butona.length))}** | **${sa(rreshta.map(r => r.fusha.length))}** |`);
console.log('\n<!-- hollesite -->');
for (const r of rreshta) {
  console.log(`\n### ${r.f}`);
  if (r.pamje.length)  console.log('- pamje: ' + r.pamje.join(', '));
  if (r.butona.length) console.log('- butona: ' + r.butona.join(' · '));
  if (r.fusha.length)  console.log('- fusha: ' + r.fusha.join(', '));
}
