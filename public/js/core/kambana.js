/* =====================================================================
   Kambana e njoftimeve
   ---------------------------------------------------------------------
   Njoftimi qe shkon ne telefon si push mberrin vetem nese perdoruesi e ka
   dhene lejen, nese telefoni ka internet ne ate çast, dhe nese sistemi i
   tij nuk e ka hequr. Asnje nga keto nuk eshte e sigurt. Kambana eshte
   vendi ku njoftimi rri gjithsesi: ajo lexon te njejten tabele qe ushqen
   push-in, pra nje njoftim i humbur ne telefon gjendet ketu.

   Filtrim i detyrueshem sipas vetes: politika e tabeles i lejon
   administratores te lexoje njoftimet e te gjitheve — gje e dobishme per
   raporte, por e gabuar per kambanen. Pa `eq('profile_id', ...)`, Njomza
   do te shihte çdo njoftim te çdo agjenti dhe numri do te ishte i
   pakuptimte. Filtri rri ketu, jo diku tjeter.
   ===================================================================== */
import { sb } from './sb.js';
import { el, escapeHtml, fletë, dataPaVit, ora } from './ui.js';

let imi = null, kanali = null, sa = 0;

const KOHA = (d) => {
  const t = new Date(d), tani = new Date();
  const sot = t.toDateString() === tani.toDateString();
  return sot ? ora(t) : dataPaVit(t) + ', ' + ora(t);
};

function vizatoNumrin() {
  const b = el('#kambana'), n = el('#kambanaN');
  if (!b || !n) return;
  b.hidden = false;
  if (sa > 0) {
    n.textContent = sa > 9 ? '9+' : String(sa);
    n.hidden = false;
    b.setAttribute('aria-label', `Njoftimet — ${sa} të palexuara`);
  } else {
    n.hidden = true;
    b.setAttribute('aria-label', 'Njoftimet');
  }
}

async function numero() {
  const { count, error } = await sb.from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', imi).is('read_at', null);
  if (error) return;
  sa = count || 0;
  vizatoNumrin();
}

export async function nis(profileId) {
  imi = profileId;
  const b = el('#kambana');
  if (!b || !imi) return;
  b.hidden = false;
  b.addEventListener('click', hap);
  await numero();

  /* Realtime ishte tashme i lidhur me kete tabele qysh ne fillim. Ketu
     degjohet vetem rreshti qe i perket ketij perdoruesi: pa filtrin,
     telefoni i nje agjenti do te zgjohej per çdo njoftim te sistemit. */
  try {
    kanali = sb.channel('kambana-' + imi)
      .on('postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'notifications',
            filter: `profile_id=eq.${imi}` },
          () => { sa += 1; vizatoNumrin(); })
      .subscribe();
  } catch { /* pa realtime: numri rifreskohet kur hapet kambana */ }
}

export function ndal() {
  if (kanali) { try { sb.removeChannel(kanali); } catch { /* */ } kanali = null; }
}

async function hap() {
  const wrap = fletë(`
    <div class="sheet__h">Njoftimet</div>
    <div class="sheet__sub" id="kSub">Po ngarkohen…</div>
    <div id="kLista"><div class="skel" role="status" aria-label="Po ngarkohet"><i></i><i></i></div></div>
    <div class="sheet__btns">
      <button class="btn btn--ghost2" data-x type="button">Mbyll</button>
    </div>`);

  const lista = wrap.querySelector('#kLista');
  const sub   = wrap.querySelector('#kSub');

  /* Renditja: te palexuarat lart, pastaj te tjerat — dhe brenda secilit
     grup, me e reja e para. Nje liste e renditur vetem sipas kohes e
     fsheh nje njoftim te palexuar te djeshem nen tre te lexuar te sotem. */
  const { data, error } = await sb.from('notifications')
    .select('id, title, body, link, kind, read_at, created_at')
    .eq('profile_id', imi)
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) {
    sub.textContent = 'Njoftimet nuk u hapën.';
    lista.innerHTML = '';
    return;
  }

  const rr = data || [];
  const paLexuara = rr.filter(x => !x.read_at);
  const teLexuara = rr.filter(x =>  x.read_at);
  const renditur  = paLexuara.concat(teLexuara);

  sub.textContent = paLexuara.length
    ? `${paLexuara.length} të palexuara`
    : (rr.length ? 'Të gjitha të lexuara' : '');

  lista.innerHTML = renditur.length === 0
    ? '<p class="udhezim">Asnjë njoftim ende.</p>'
    : `<ul class="kmb">${renditur.map(n => `
        <li class="kmb__it${n.read_at ? '' : ' kmb__it--re'}">
          <div class="kmb__t">${escapeHtml(n.title || '')}</div>
          ${n.body ? `<div class="kmb__b">${escapeHtml(n.body)}</div>` : ''}
          <div class="kmb__k">${escapeHtml(KOHA(n.created_at))}</div>
        </li>`).join('')}</ul>`;

  /* Shenohen te lexuara kur mbyllet fleta, jo kur hapet. Keshtu ato qe
     ishin te reja mbeten te shenuara ndersa lexohen — perndryshe lista
     behet e njetrajtshme pikerisht ne çastin qe hapet, dhe perdoruesi nuk
     dallon dot se cilat sapo erdhen. */
  if (paLexuara.length) {
    const idt = paLexuara.map(x => x.id);
    const veshtroj = new MutationObserver(async () => {
      if (document.body.contains(wrap)) return;
      veshtroj.disconnect();
      const { error: e2 } = await sb.from('notifications')
        .update({ read_at: new Date().toISOString() })
        .in('id', idt).eq('profile_id', imi);
      if (!e2) { sa = Math.max(0, sa - idt.length); vizatoNumrin(); }
    });
    veshtroj.observe(document.body, { childList: true });
  }
}
