/* =====================================================================
   Kalendar shqip.

   Pse ekziston: fusha `<input type="date">` e hap kalendarin e sistemit,
   dhe ai vjen ne gjuhen e telefonit. Ne nje iPhone te vendosur anglisht —
   si ai ku u pa — administratorja lexonte "December 2026" dhe "MON TUE
   WED" brenda nje paneli krejt shqip. Gjuha e pajisjes nuk kontrollohet
   dot nga faqja, prandaj kalendari ndertohet ketu.

   Hapet si flete e poshtme, si çdo gje tjeter ne aplikacion, keshtu qe
   trashegon te njejten levizje, te njejten teme te erret dhe te njejtat
   permasa prekjeje.
   ===================================================================== */

const MUAJT = ['janar','shkurt','mars','prill','maj','qershor',
               'korrik','gusht','shtator','tetor','nëntor','dhjetor'];
const DITET = ['Hë','Ma','Më','En','Pr','Sh','Di'];   // java nis te hena

const iso = (d) => d.getFullYear() + '-'
  + String(d.getMonth() + 1).padStart(2, '0') + '-'
  + String(d.getDate()).padStart(2, '0');

/** "10 dhjetor 2026" — per tekstin e butonit. */
export function dataShqip(v) {
  const d = v instanceof Date ? v : nga_iso(v);
  return d ? d.getDate() + ' ' + MUAJT[d.getMonth()] + ' ' + d.getFullYear() : '';
}

function nga_iso(s) {
  if (!s) return null;
  const [v, m, d] = String(s).split('-').map(Number);
  if (!v || !m || !d) return null;
  const dt = new Date(v, m - 1, d);
  return isNaN(dt) ? null : dt;
}

/**
 * Hap kalendarin dhe kthen daten e zgjedhur si "VVVV-MM-DD",
 * ose null nese perdoruesi e mbyll pa zgjedhur.
 */
export function zgjidhDaten({ vlera = '', titull = 'Zgjidh datën' } = {}) {
  return new Promise((zgjidh) => {
    const sot = new Date(); sot.setHours(0, 0, 0, 0);
    let zgjedhur = nga_iso(vlera) || new Date(sot);
    let muaji = new Date(zgjedhur.getFullYear(), zgjedhur.getMonth(), 1);

    const wrap = document.createElement('div');
    wrap.className = 'sheet';
    wrap.innerHTML = `
      <div class="sheet__veil" data-mbyll></div>
      <div class="sheet__box" role="dialog" aria-modal="true" aria-label="${titull}">
        <div class="sheet__h">${titull}</div>
        <div class="kal__krye">
          <button class="kal__nav" type="button" data-muaj="-1" aria-label="Muaji i kaluar">‹</button>
          <span class="kal__muaj" aria-live="polite"></span>
          <button class="kal__nav" type="button" data-muaj="1" aria-label="Muaji tjetër">›</button>
        </div>
        <div class="kal__javë" aria-hidden="true">
          ${DITET.map(d => `<span>${d}</span>`).join('')}
        </div>
        <div class="kal__rrjetë" role="grid"></div>
        <div class="sheet__btns">
          <button class="btn btn--ghost2" type="button" data-mbyll>Anulo</button>
          <button class="btn" type="button" data-sot>Sot</button>
        </div>
      </div>`;

    const rrjeta = wrap.querySelector('.kal__rrjetë');
    const etiketa = wrap.querySelector('.kal__muaj');

    function vizato() {
      etiketa.textContent = MUAJT[muaji.getMonth()] + ' ' + muaji.getFullYear();
      const parë = new Date(muaji);
      // getDay(): 0 = e diel. Java jone nis te hena, prandaj zhvendosja.
      const zhv = (parë.getDay() + 6) % 7;
      const ditëtNëMuaj = new Date(muaji.getFullYear(), muaji.getMonth() + 1, 0).getDate();

      let html = '';
      for (let i = 0; i < zhv; i++) html += '<span class="kal__bosh"></span>';
      for (let d = 1; d <= ditëtNëMuaj; d++) {
        const dt = new Date(muaji.getFullYear(), muaji.getMonth(), d);
        const kl = ['kal__ditë'];
        if (dt.getTime() === sot.getTime()) kl.push('kal__ditë--sot');
        if (zgjedhur && dt.getTime() === zgjedhur.getTime()) kl.push('kal__ditë--zgjedhur');
        html += `<button type="button" class="${kl.join(' ')}" data-d="${iso(dt)}"
                   aria-label="${dataShqip(dt)}"
                   aria-pressed="${dt.getTime() === (zgjedhur && zgjedhur.getTime()) ? 'true' : 'false'}"
                 >${d}</button>`;
      }
      rrjeta.innerHTML = html;
    }

    function mbyll(rezultat) {
      document.removeEventListener('keydown', tastet);
      wrap.remove();
      zgjidh(rezultat);
    }
    function tastet(e) {
      if (e.key === 'Escape') { e.preventDefault(); mbyll(null); }
    }

    wrap.addEventListener('click', (e) => {
      const nav = e.target.closest('[data-muaj]');
      if (nav) {
        muaji = new Date(muaji.getFullYear(), muaji.getMonth() + Number(nav.dataset.muaj), 1);
        return vizato();
      }
      if (e.target.closest('[data-sot]')) return mbyll(iso(sot));
      if (e.target.closest('[data-mbyll]')) return mbyll(null);
      const ditë = e.target.closest('[data-d]');
      if (ditë) return mbyll(ditë.dataset.d);
    });

    document.addEventListener('keydown', tastet);
    document.body.appendChild(wrap);
    vizato();
    const i_pari = wrap.querySelector('.kal__ditë--zgjedhur') || wrap.querySelector('.kal__ditë');
    if (i_pari) i_pari.focus();
  });
}
