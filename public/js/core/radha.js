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
/* Jo vetem numri, por vete veprimet: fleta e punes se paruajtur duhet te
   tregoje ÇFARE pret, jo sa. Nje numer pa permbajtje nuk i jep agjentes
   asnje rruge perpara. */
export function radhaIPlote() { return lexo(ÇELESI); }
export function sadeshtuara() { return lexo(DESHTUARA).length; }
export function deshtuarat()  { return lexo(DESHTUARA); }
export function pastroDeshtuarat() { shkruaj(DESHTUARA, []); njofto(); }

/* Nje veprim i deshtuar kthehet ne radhe per nje prove te dyte.
   -------------------------------------------------------------------
   Deri tani ai rrinte i shenuar dhe asgje nuk mund te behej me te. Por
   shumica e refuzimeve te verteta jane te perkohshme: nje seance qe
   skadoi, nje leje qe sapo u ndryshua, nje rresht qe u bllokua per nje
   çast. Pa nje prove te dyte, agjenti e humbte viziten dhe duhej ta
   rifuste nga kujtesa — ose ta humbte fare. */
export function riprovo(id) {
  const d = lexo(DESHTUARA);
  const op = d.find(x => x.id === id);
  if (!op) return false;
  shkruaj(DESHTUARA, d.filter(x => x.id !== id));
  const r = lexo(ÇELESI);
  /* Id-ja mbetet e njejta: serveri e njeh dhe nuk krijon dublikate nese
     veprimi i pare kishte kaluar pjeserisht. */
  r.push({ id: op.id, veprimi: op.veprimi, args: op.args, kur: op.kur });
  shkruaj(ÇELESI, r);
  njofto();
  derdh();
  return true;
}

/* Çfare eshte ky veprim, me fjale qe i kupton agjentja.
   Pa kete, lista do te tregonte "check_out" dhe nje varg id-sh — gje qe
   nuk i thote asgje atij qe duhet te vendose çfare te beje. */
export function pershkrimi(op) {
  const a = op.args || {};
  switch (op.veprimi) {
    case 'check_in':        return 'Fillimi i një vizite';
    case 'check_out':       return 'Mbyllja e një vizite'
      + (a.p_has_order ? ', me porosi' : '');
    case 'shto_problem':    return 'Një problem i shënuar';
    case 'ndrysho_komentin':return 'Ndryshimi i një komenti';
    case 'add_plan_client': return 'Një pikë e re: ' + (a.p_name || '');
    case 'reorder_plan_clients': return 'Renditja e pikave';
    case 'ruaj_lokacionin': return 'Ruajtja e një lokacioni';
    case 'prano_lokacionin':return 'Pranimi i lokacionit';
    default:                return op.veprimi;
  }
}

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
