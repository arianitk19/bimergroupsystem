/* =====================================================================
   Problemet ne terren
   ---------------------------------------------------------------------
   Nje agjente gjen nje dyqan te mbyllur. Deri tani e vetmja gje qe mund
   te bente ishte nje koment, i cili shkon te distributori dhe humbet ne
   histori. Askush nuk i numeron dot, dhe asgje nuk thote nese u zgjidh.

   Fotoja ngjishet KETU, ne telefon, para se te niset. Nje foto e sotme
   telefoni eshte 3–5 MB; kova e lejon deri ne 2 MB dhe plani falas i
   Supabase-it mban 1 GB gjithsej. Pa ngjeshje, njemije probleme me foto
   e mbushin planin — dhe mbi te gjitha, nje agjente ne nje zone me
   sinjal te dobet do te priste nje minute per çdo foto. 1280 piksel dhe
   cilesi 0.72 jane rreth 200 KB: mjaft per te pare nje gril te ulur ose
   nje paketim te demtuar, dhe mjaft e vogel per t'u nisur me EDGE.
   ===================================================================== */
import { sb } from './sb.js';
import { escapeHtml, fletë, setBusy, showAlert, hideAlert, gabim } from './ui.js';
import { provoOseVendos } from './radha.js';

export const KATEGORITE = [
  { kod: 'mbyllur',        etiketa: 'Dyqani ishte i mbyllur' },
  { kod: 'pronari_mungon', etiketa: 'Pronari mungonte' },
  { kod: 'nuk_pranon',     etiketa: 'Nuk pranon të bashkëpunojë' },
  { kod: 'mall_i_prishur', etiketa: 'Mall i prishur ose problem cilësie' },
  { kod: 'tjeter',         etiketa: 'Diçka tjetër' }
];

export function etiketaEKategorise(kod) {
  return (KATEGORITE.find(k => k.kod === kod) || {}).etiketa || 'Problem';
}

const KOVA = 'problemet';
const ANE_MAX = 1280;
const CILESIA = 0.72;

/* Ngjeshja. createImageBitmap me imageOrientation:'from-image' e kthen
   vete foton sipas EXIF-it — pa te, fotot e bera me telefonin vertikal
   dalin te kthyera ne anë, dhe administratorja sheh nje dyqan te shtrire. */
/* Eksportohet qe te provohet: nje foto telefoni eshte 3–5 MB dhe kova lejon
   2. Ngjeshja eshte ajo qe mban tere rrugen e fotos ne kembe, pra duhet
   matur me nje foto te vertete, jo besuar. */
export async function ngjesh(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;                 // shfletues i vjeter: niset si eshte
  }
  const { width: w, height: h } = bitmap;
  const shkalla = Math.min(1, ANE_MAX / Math.max(w, h));
  const gw = Math.round(w * shkalla), gh = Math.round(h * shkalla);

  const c = document.createElement('canvas');
  c.width = gw; c.height = gh;
  c.getContext('2d').drawImage(bitmap, 0, 0, gw, gh);
  bitmap.close?.();

  const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', CILESIA));
  /* Nese ngjeshja doli me e madhe se origjinali (ndodh me foto shume te
     vogla ose tashme te ngjeshura mire), mbahet origjinali. */
  return (blob && blob.size < file.size) ? blob : file;
}

async function ngarkoFoton(clientId, problemId, file) {
  const blob = await ngjesh(file);
  const emri = `${clientId}/${problemId}.jpg`;
  const { error } = await sb.storage.from(KOVA).upload(emri, blob, {
    contentType: 'image/jpeg', upsert: true
  });
  if (error) throw error;
  return emri;
}

/* Kova eshte private, pra fotoja hapet vetem me nje lidhje te
   perkohshme. Nje ore mjafton per ta pare; pas saj lidhja vdes dhe nuk
   mund te percillet me tutje. */
export async function lidhjaEFotos(path, sekonda = 3600) {
  if (!path) return null;
  const { data, error } = await sb.storage.from(KOVA)
    .createSignedUrl(path, sekonda);
  if (error) return null;
  return data?.signedUrl || null;
}

/* =========================================================== fleta
   Hapet nga fleta e pikes dhe nga check-out-i. Kthen nje premtim qe
   zgjidhet me problemin e ruajtur, ose me null nese fleta u mbyll. */
export function fletaEProblemit({ clientId, visitId = null, emri = '' }) {
  return new Promise(resolve => {
    let kategoria = null, foto = null, punon = false, mbaroi = false;

    const wrap = fletë(`
      <div class="sheet__h">Shëno problem</div>
      <div class="sheet__sub">${emri
        ? escapeHtml(emri) : 'Çfarë ndodhi në këtë pikë?'}</div>
      <div class="alert" id="pAl" role="alert" hidden></div>

      <div class="prob__lista" role="radiogroup" aria-label="Çfarë ndodhi">
        ${KATEGORITE.map(k => `
          <button type="button" class="prob__zgj" role="radio"
                  aria-checked="false" data-k="${k.kod}">
            <span class="prob__zgjt">${escapeHtml(k.etiketa)}</span>
            <span class="prob__zgjc" aria-hidden="true"></span>
          </button>`).join('')}
      </div>

      <div class="field" id="tekstiBox">
        <label class="field__label" for="pTxt">Shkruaj më shumë</label>
        <textarea id="pTxt" placeholder="Jo i detyrueshëm"></textarea>
      </div>

      <div class="prob__foto">
        <input type="file" id="pFile" accept="image/*" hidden>
        <button type="button" class="act" id="pShtoF">Shto një foto</button>
        <span class="prob__foton" id="pFotoN">Nga kamera ose galeria. Jo e detyrueshme.</span>
        <div id="pParje" hidden><img alt="Fotoja e zgjedhur" id="pImg"></div>
      </div>

      <div class="sheet__btns">
        <button class="btn btn--ghost2" data-x type="button">Anulo</button>
        <button class="btn" id="pRuaj" type="button">Dërgo</button>
      </div>`);

    const pAl   = wrap.querySelector('#pAl');
    const txt   = wrap.querySelector('#pTxt');
    const eti   = wrap.querySelector('.field__label[for="pTxt"]');
    const ruaj  = wrap.querySelector('#pRuaj');
    const fileI = wrap.querySelector('#pFile');
    const fotoN = wrap.querySelector('#pFotoN');
    const parje = wrap.querySelector('#pParje');
    const img   = wrap.querySelector('#pImg');

    /* Fleta mund te mbyllet me veil, me Escape ose me Anulo. Ne te gjitha
       rastet premtimi duhet te zgjidhet, perndryshe thirresi rri duke
       pritur pergjithmone nje pergjigje qe nuk vjen kurre. */
    const vrojtues = new MutationObserver(() => {
      if (!document.body.contains(wrap) && !mbaroi) { mbaroi = true; resolve(null); }
    });
    vrojtues.observe(document.body, { childList: true });

    wrap.querySelectorAll('.prob__zgj').forEach(b => {
      b.addEventListener('click', () => {
        kategoria = b.dataset.k;
        wrap.querySelectorAll('.prob__zgj').forEach(x =>
          x.setAttribute('aria-checked', String(x === b)));
        hideAlert(pAl);
        /* "Diçka tjeter" ekziston pikerisht per ato qe lista nuk i mbulon,
           prandaj aty teksti behet i detyrueshem — dhe etiketa e thote. */
        const lire = kategoria === 'tjeter';
        eti.textContent = lire ? 'Shkruaj çfarë ndodhi' : 'Shkruaj më shumë';
        txt.placeholder = lire ? 'E detyrueshme' : 'Jo i detyrueshëm';
        if (lire) setTimeout(() => txt.focus(), 250);
      });
    });

    wrap.querySelector('#pShtoF').addEventListener('click', () => fileI.click());
    fileI.addEventListener('change', () => {
      foto = fileI.files?.[0] || null;
      if (!foto) return;
      fotoN.textContent = 'Fotoja do të ngjishet para se të niset.';
      img.src = URL.createObjectURL(foto);
      parje.hidden = false;
    });

    ruaj.addEventListener('click', async () => {
      hideAlert(pAl);
      if (!kategoria) return showAlert(pAl, 'Zgjidh së pari çfarë ndodhi.');
      const teksti = txt.value.trim();
      if (kategoria === 'tjeter' && !teksti) {
        txt.focus();
        return showAlert(pAl, 'Shkruaj çfarë ndodhi, ose zgjidh një nga arsyet.');
      }
      if (punon) return;
      punon = true;
      setBusy(ruaj, true, 'Po dërgoj…');

      const id = crypto.randomUUID();
      try {
        let path = null;
        if (foto) {
          /* Fotoja niset e para. Nese deshton, problemi shkon gjithsesi:
             nje dyqan i mbyllur mbetet nje dyqan i mbyllur edhe pa foto,
             dhe humbja e raportit per shkak te nje fotoje qe nuk u ngjit
             do te ishte shkembim i keq. */
          try {
            setBusy(ruaj, true, 'Po dërgoj foton…');
            path = await ngarkoFoton(clientId, id, foto);
          } catch {
            path = null;
          }
          setBusy(ruaj, true, 'Po dërgoj…');
        }

        const r = await provoOseVendos('shto_problem', {
          p_id: id, p_client_id: clientId, p_category: kategoria,
          p_note: teksti || null, p_visit_id: visitId, p_photo_path: path
        });

        setBusy(ruaj, false, r.offline ? 'U ruajt' : 'U dërgua');
        ruaj.classList.add('btn--kryer');
        await new Promise(res => setTimeout(res, 420));

        mbaroi = true;
        vrojtues.disconnect();
        wrap.querySelector('[data-x]').click();
        resolve({ id, kategoria, teksti, foto: path,
                  offline: !!r.offline, pafoto: !!foto && !path });
      } catch (e) {
        setBusy(ruaj, false, 'Dërgo');
        showAlert(pAl, gabim(e));
        punon = false;
      }
    });
  });
}
