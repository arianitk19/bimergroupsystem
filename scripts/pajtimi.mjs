/* =========================================================================
   Dy burime qe duhet te pajtohen
   -------------------------------------------------------------------------
   Gabimi me i rende i ketij projekti ishte i kesaj familjeje: serveri e
   zgjidhte planin e dites sipas route_plans.workday, frontend-i rikthente
   planin e fundit te hapur, dhe te dy flisnin ndryshe per te njejten dite.
   Askush nuk e kishte prishur asgje — thjesht e njejta njohuri rrinte ne dy
   vende dhe ato u larguan nga njeri-tjetri.

   Kjo prove kerkon te tjera te tilla, pa pasur nevoje as per baze te dhenash
   as per rrjet: lexon burimet dhe krahason.
   ========================================================================= */

import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const R = new URL('..', import.meta.url).pathname;
const lexo = (p) => readFileSync(join(R, p), 'utf8');

let keq = 0;
const pohim = (emri, kushti, pa) => {
  if (kushti) { console.log(`     ${emri} ok`); return; }
  console.log(`     ✕ ${emri}`);
  (Array.isArray(pa) ? pa : [pa]).forEach(x => console.log(`        ${x}`));
  keq++;
};
const njejte = (a, b) => a.length === b.length && a.every(x => b.includes(x));

/* ---- P1/P2: lista e cache-it dhe skedaret e vertete ------------------- */
const sw = lexo('public/sw.js');
const shell = [...sw.match(/const SHELL\s*=\s*\[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)]
  .map(m => m[1]);

/* '/' eshte rrenja: serveri jep index.html. Pa kete perkthim prova do te
   kerkonte nje skedar me emrin '/' dhe do te bertiste per asgje. */
const neDisk = (p) => {
  const q = p.split('?')[0];
  return q === '/' || q.endsWith('/') ? q + 'index.html' : q;
};
const mungojne = shell.filter(p => {
  try { readFileSync(join(R, 'public', neDisk(p))); return false; } catch { return true; }
});
pohim(`P1 të ${shell.length} skedarët e cache-it ekzistojnë`, mungojne.length === 0,
      mungojne.map(p => 'mungon: ' + p));

/* Nje modul qe ekziston por nuk eshte ne cache nuk hapet pa internet, dhe
   deshton vetem ate veçori — nje gabim qe nuk bie ne sy derisa dikush mbetet
   pa sinjal. */
const gjejJs = (d) => readdirSync(join(R, d), { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? gjejJs(join(d, e.name))
                  : (e.name.endsWith('.js') ? [join(d, e.name)] : []));
const moduler = gjejJs('public/js')
  .map(p => '/' + relative(join(R, 'public'), p).split('\\').join('/'))
  .filter(p => !p.includes('.example.'));
const jashte = moduler.filter(p => !shell.includes(p));
pohim(`P2 të ${moduler.length} modulet janë në cache`, jashte.length === 0,
      jashte.map(p => 'jashtë cache-it: ' + p));

/* ---- P3: kategorite e problemit, ekran kundrejt baze ------------------ */
const probJs = lexo('public/js/core/problemet.js');
const kodetJs = [...probJs.match(/export const KATEGORITE = \[([\s\S]*?)\];/)[1]
  .matchAll(/kod:\s*'([^']+)'/g)].map(m => m[1]);

const migr = lexo('supabase/migrations/20261223130000_45_problemet.sql');
const kodetDb = [...migr.match(/problems_category_known check \(category in\s*\(([^)]*)\)/)[1]
  .matchAll(/'([^']+)'/g)].map(m => m[1]);

pohim('P3 kategoritë e problemit pajtohen me bazën', njejte(kodetJs, kodetDb),
      [`ekrani: ${kodetJs.join(', ')}`, `baza:   ${kodetDb.join(', ')}`]);

/* ---- P4: kodet e diteve, ekran kundrejt ores se serverit -------------- */
/* Pikerisht ketu lindi gabimi i rende: serveri prodhon keto kode, frontend-i
   duhet t'i njohe te gjitha. Nje kod qe serveri e nxjerr dhe ekrani s'e njeh
   do te thote plan i pazgjedhur, pra zbrazeti ne vend te rruges se dites. */
const uiJs = lexo('public/js/core/ui.js');
const kodetUi = [...uiJs.match(/const DITE_KODI = \{([^}]*)\}/)[1]
  .matchAll(/'([^']+)'/g)].map(m => m[1]);

const ora = lexo('supabase/migrations/20261223030000_43_njoftimet_me_orar.sql');
const kodetOra = [...ora.match(/extract\(isodow[\s\S]*?else null end/)[0]
  .matchAll(/then '([^']+)'/g)].map(m => m[1]);

pohim('P4 kodet e ditëve pajtohen me orën e serverit', njejte(kodetUi, kodetOra),
      [`ekrani: ${kodetUi.join(', ')}`, `serveri: ${kodetOra.join(', ')}`]);

process.exit(keq ? 1 : 0);
