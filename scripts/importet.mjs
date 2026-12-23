/* Kontrollon qe çdo import i emertuar te ekzistoje vertet te moduli qe
   e jep. ESLint nuk e ben kete: `no-undef` sheh vetem emra te
   papercaktuar brenda nje dosjeje, dhe nje import i gabuar PERCAKTON
   nje emer — thjesht nje emer qe nuk mberrin kurre.
   Shfletuesi e kap, por vetem ne kohen e ekzekutimit, dhe atehere bie i
   gjithe moduli: paneli nuk hapet fare. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';

const rrenja = 'public/js';
const dosjet = [];
(function zbrit(d) {
  for (const e of readdirSync(d)) {
    const p = join(d, e);
    if (statSync(p).isDirectory()) zbrit(p);
    else if (e.endsWith('.js')) dosjet.push(p);
  }
})(rrenja);

/* Emrat qe nxjerr nje dosje: `export function x`, `export const x`,
   `export let x`, `export class x`, dhe `export { a, b as c }`. */
function nxjerrjet(tekst) {
  const em = new Set();
  /* \p{L} dhe flamuri u: pa to, "ditaJavës" dhe "fletë" nuk njihen fare
     si emra — dhe nje kontroll qe nuk i sheh emrat shqip do te
     shenonte si te prishur gjysmen e nje kodi qe punon. */
  for (const m of tekst.matchAll(/^\s*export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\p{L}_$][\p{L}\p{N}_$]*)/gmu))
    em.add(m[1]);
  for (const m of tekst.matchAll(/^\s*export\s*\{([^}]*)\}/gm))
    for (const pjesa of m[1].split(','))
      em.add((pjesa.includes(' as ') ? pjesa.split(' as ')[1] : pjesa).trim());
  if (/^\s*export\s+\*/m.test(tekst)) em.add('*');
  return em;
}

const nxjerr = new Map();
for (const f of dosjet) nxjerr.set(resolve(f), nxjerrjet(readFileSync(f, 'utf8')));

let gabime = 0;
for (const f of dosjet) {
  const tekst = readFileSync(f, 'utf8');
  for (const m of tekst.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    const burimi = m[2];
    if (!burimi.startsWith('.')) continue;        // paketa te jashtme
    const shtegu = resolve(dirname(f), burimi);
    const em = nxjerr.get(shtegu);
    if (!em) { console.log(`✗ ${f}: moduli ${burimi} nuk u gjet`); gabime++; continue; }
    if (em.has('*')) continue;
    for (const pjesa of m[1].split(',')) {
      const emri = (pjesa.includes(' as ') ? pjesa.split(' as ')[0] : pjesa).trim();
      if (!emri) continue;
      if (!em.has(emri)) {
        console.log(`✗ ${f}: "${emri}" nuk nxirret nga ${burimi}`);
        gabime++;
      }
    }
  }
}
console.log(gabime === 0
  ? `✓ të gjithë importet e ${dosjet.length} moduleve zgjidhen`
  : `✗ ${gabime} importe të prishura`);
process.exit(gabime ? 1 : 0);
