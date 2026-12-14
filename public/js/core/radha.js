/* =====================================================================
   Radha e punes pa internet
   ---------------------------------------------------------------------
   Dukagjini dhe Anamorava kane zona pa sinjal. Pa kete radhe, nje
   check-in aty deshton dhe agjenti duhet ta rifuse viziten me vone nga
   kujtesa — pra ora, kohezgjatja dhe shpesh edhe vete vizita humbasin.

   Si punon:
   - Telefoni e cakton vete ID-ne e vizites dhe oren e sakte. Prandaj
     check-out-i e di cilen vizite po mbyll edhe pa pare kurre serverin.
   - Veprimi provohet menjehere. Nese deshton per shkak te rrjetit, hyn
     ne radhe dhe ekrani vazhdon sikur te kishte kaluar.
   - Radha derdhet me rend, nje nga nje. Nje deshtim rrjeti e ndal
     derdhjen dhe e ruan radhen; nje gabim i vertete i serverit e nxjerr
     veprimin nga radha dhe e shenon si te deshtuar, qe agjenti ta dije.
   - Risjellja eshte e sigurt: serveri e njeh te njejten ID dhe kthen
     viziten ekzistuese ne vend qe te krijoje nje te dyte.

   Ruhet ne localStorage: veprimet jane te vogla dhe te pakta (nje dite
   pune eshte disa dhjetera), dhe nje agjent qe mbetet jashte linje disa
   ore nuk e mbush dot.
   ===================================================================== */
import { sb } from './sb.js';

const ÇELESI    = 'bimer.radha';
const DESHTUARA = 'bimer.radha.deshtuara';

const degjuesit = new Set();
let duke_derdhur = false;

function lexo(k) {
  try { return JSON.parse(localStorage.getItem(k)) || []; }
  catch { return []; }
}
function shkruaj(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* plot */ }
}

/* A eshte ky nje problem rrjeti, apo nje refuzim i vertete i serverit?
   Dallimi vendos nese veprimi ruhet apo braktiset. */
export function problemRrjeti(e) {
  if (!navigator.onLine) return true;
  const m = String(e?.message || e || '').toLowerCase();
  return m.includes('failed to fetch')
      || m.includes('networkerror')
      || m.includes('load failed')
      || m.includes('timeout')
      || m.includes('fetch');
}

export function sa()          { return lexo(ÇELESI).length; }
export function sadeshtuara() { return lexo(DESHTUARA).length; }
export function deshtuarat()  { return lexo(DESHTUARA); }
export function pastroDeshtuarat() { shkruaj(DESHTUARA, []); njofto(); }

export function degjo(fn) { degjuesit.add(fn); return () => degjuesit.delete(fn); }
function njofto() { for (const fn of degjuesit) { try { fn(); } catch { /* */ } } }

/* Vendos nje veprim ne radhe dhe provo ta derdhesh menjehere. */
export function vendos(veprimi, args) {
  const r = lexo(ÇELESI);
  r.push({ id: crypto.randomUUID(), veprimi, args, kur: new Date().toISOString() });
  shkruaj(ÇELESI, r);
  njofto();
  derdh();
}

/* Derdh radhen me rend. Nuk nis dy here njeheresh. */
export async function derdh() {
  if (duke_derdhur || !navigator.onLine) return;
  duke_derdhur = true;
  try {
    let r = lexo(ÇELESI);
    while (r.length) {
      const op = r[0];
      const { error } = await sb.rpc(op.veprimi, op.args);

      if (error) {
        if (problemRrjeti(error)) break;      // ende jashte linje — ruaje radhen
        // Refuzim i vertete: nxirre nga radha dhe shenoje, qe te mos ngece pas tij.
        const d = lexo(DESHTUARA);
        d.push({ ...op, arsyeja: error.message || 'Gabim i panjohur' });
        shkruaj(DESHTUARA, d.slice(-50));
      }

      r = lexo(ÇELESI).filter(x => x.id !== op.id);
      shkruaj(ÇELESI, r);
      njofto();
    }
  } finally {
    duke_derdhur = false;
  }
}

/* Provo tani; nese rrjeti e pengon, vendose ne radhe dhe vazhdo.
   Kthen { offline:true } kur veprimi mbeti per me vone. */
export async function provoOseVendos(veprimi, args) {
  if (!navigator.onLine) { vendos(veprimi, args); return { offline: true }; }
  try {
    const { data, error } = await sb.rpc(veprimi, args);
    if (error) {
      if (problemRrjeti(error)) { vendos(veprimi, args); return { offline: true }; }
      throw error;
    }
    return { data };
  } catch (e) {
    if (problemRrjeti(e)) { vendos(veprimi, args); return { offline: true }; }
    throw e;
  }
}

window.addEventListener('online', derdh);
setInterval(derdh, 30000);
derdh();
