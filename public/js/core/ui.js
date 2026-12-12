/* Copeza te vogla nderfaqeje qe perdoren kudo. */

export function el(sel) { return document.querySelector(sel); }

export function setBusy(button, busy, label) {
  button.disabled = busy;
  // Ndertohet me nyje, jo me innerHTML: etiketa mund te vije nje dite nga
  // te dhenat, dhe atehere nje emer me <b> do te ishte vrime e hapur.
  button.textContent = '';
  if (busy) {
    const sp = document.createElement('span');
    sp.className = 'spinner';
    sp.setAttribute('aria-hidden', 'true');
    button.appendChild(sp);
  }
  button.appendChild(document.createTextNode(label));
}

export function showAlert(node, message, kind) {
  node.textContent = message;
  node.className = 'alert' + (kind === 'ok' ? ' alert--ok' : '');
  node.hidden = false;
}

export function hideAlert(node) { node.hidden = true; }

export function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

/* ---------------------------------------------------------------- datat
   Nuk mbeshtetemi te Intl me 'sq-AL': shumica e shfletuesve nuk e kane ate
   locale dhe bien ne anglisht. Emrat i shkruajme vete, qe çdo pajisje te
   tregoje te njejten gje ne shqip. */
const MUAJT = ['janar','shkurt','mars','prill','maj','qershor',
               'korrik','gusht','shtator','tetor','nëntor','dhjetor'];
const MUAJT_SHK = ['jan','shk','mar','pri','maj','qer','kor','gsh','sht','tet','nën','dhj'];
export const DITET = ['e hënë','e martë','e mërkurë','e enjte','e premte','e shtunë','e diel'];

const dy = (n) => String(n).padStart(2, '0');

/** E hënë, e martë… për një Date (0 = e hënë). */
export function ditaJavës(d) { return DITET[(d.getDay() + 6) % 7]; }

/** 11 dhjetor 2026 */
export function dataGjatë(d) { return d.getDate() + ' ' + MUAJT[d.getMonth()] + ' ' + d.getFullYear(); }

/** 11 dhjetor */
export function dataPaVit(d) { return d.getDate() + ' ' + MUAJT[d.getMonth()]; }

/** 11 dhj */
export function dataShkurt(d) { return d.getDate() + ' ' + MUAJT_SHK[d.getMonth()]; }

/** 10:43 — gjithmonë 24-orësh, si në Kosovë. */
export function ora(d) { return dy(d.getHours()) + ':' + dy(d.getMinutes()); }
