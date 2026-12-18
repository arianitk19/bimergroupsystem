/* ===================================================================
   PDF-ja e raporteve, e ndërtuar nga vetë aplikacioni
   ------------------------------------------------------------------
   Më parë raporti dilte me window.print(). Shfletuesi i vendos vetë
   koka-këmbët e tij në fletë: adresën e plotë të faqes poshtë majtas
   dhe "Page 1 of 2" poshtë djathtas. Asnjë rregull CSS nuk i heq —
   janë të shfletuesit, jo të faqes. E vetmja mënyrë për një fletë të
   pastër, me "Faqja 1/2" në shqip, është ta shkruajmë vetë dosjen.

   Pa bibliotekë të jashtme, si edhe Excel-i që aplikacioni e bën vetë.
   Helvetica me WinAnsiEncoding i mban ë-të dhe ç-të pa asnjë shtesë.
   =================================================================== */

/* Gjerësitë e shkronjave të Helvetica-s, në të mijtat e madhësisë. Pa to
   kolonat do të ishin hamendje dhe teksti do të dilte mbi njëri-tjetrin. */
const W_N = {}, W_B = {};
(() => {
  const vendos = (t, shk, gj) => { for (const c of shk) t[c] = gj; };
  vendos(W_N, ' ', 278); vendos(W_N, '0123456789', 556);
  vendos(W_N, '.,:;!|', 278); vendos(W_N, "'", 191); vendos(W_N, '"', 355);
  vendos(W_N, '-', 333); vendos(W_N, '/\\', 278); vendos(W_N, '()', 333);
  vendos(W_N, '+<=>~', 584); vendos(W_N, '*', 389); vendos(W_N, '?', 556);
  vendos(W_N, '%', 889); vendos(W_N, '&', 667); vendos(W_N, '#$', 556);
  vendos(W_N, 'EBAHKPRSUVXY', 667); vendos(W_N, 'CDGNOQT', 740);
  vendos(W_N, 'FLZ', 590); vendos(W_N, 'IJ', 390); vendos(W_N, 'MW', 889);
  vendos(W_N, 'abdeghnopquvxyzü', 545); vendos(W_N, 'cçsk', 500);
  vendos(W_N, 'ëéè', 556); vendos(W_N, 'frt', 300); vendos(W_N, 'ij', 222);
  vendos(W_N, 'l', 222); vendos(W_N, 'mw', 790);
  for (const k in W_N) W_B[k] = Math.round(W_N[k] * 1.06);
  vendos(W_B, '0123456789', 556); vendos(W_B, ' ', 278);
})();

function gjeresia(teksti, madhesia, trashe) {
  const t = trashe ? W_B : W_N;
  let n = 0;
  for (const c of teksti) n += (t[c] ?? (trashe ? 600 : 556));
  return n * madhesia / 1000;
}

/* Pret tekstin me tri pika kur nuk hyn, që asnjë kolonë të mos dalë mbi tjetrën. */
function shkurto(teksti, maksimumi, madhesia, trashe) {
  if (gjeresia(teksti, madhesia, trashe) <= maksimumi) return teksti;
  let t = teksti;
  while (t.length > 1 && gjeresia(t + '…', madhesia, trashe) > maksimumi) t = t.slice(0, -1);
  return t + '…';
}

/* WinAnsi: Latin-1 për pjesën që na duhet, plus disa shenja tipografike që
   ndryshe do të dilnin si kuti bosh — viza e gjatë e datave është nga ato. */
const SHENJA = { '\u2013': 0x96, '\u2014': 0x97, '\u2018': 0x91, '\u2019': 0x92,
                 '\u201c': 0x93, '\u201d': 0x94, '\u2022': 0x95, '\u2026': 0x85 };

function teksti(t) {
  let o = '';
  for (const c of String(t)) {
    let k = SHENJA[c] ?? c.codePointAt(0);
    if (k > 255) k = 63;                       // '?' për çdo gjë tjetër
    if (k === 40 || k === 41 || k === 92) o += '\\';   // ( ) \
    o += String.fromCharCode(k);
  }
  return o;
}

const NUM = (n) => (Math.round(n * 100) / 100).toString();

/**
 * Ndërton një PDF me një tabelë të vetme.
 * @param {{titull:string, nentitull:string, krye:string[],
 *          rreshtat:string[][], ngaNumri:number}} def
 *        ngaNumri — indeksi nga i cili kolonat janë numra (rreshtohen djathtas).
 * @returns {Blob}
 */
export function pdfTabele(def) {
  const { titull, nentitull = '', krye, rreshtat, ngaNumri = krye.length } = def;

  /* Shumë kolona nuk hyjnë në gjerësinë e fletës; atëherë fleta kthehet. */
  const gjate = krye.length > 5;
  const FG = gjate ? 841.89 : 595.28, FL = gjate ? 595.28 : 841.89;
  const ANA = 42, LART = 52, POSHTE = 46;
  const BRENDA = FG - ANA * 2;

  const MH = 7.6, MR = 8.8;                    // madhësia e kokës dhe e rreshtave
  const LR = 17, LK = 19;                      // lartësia e rreshtit dhe e kokës

  /* Kolonat marrin aq sa u duhet, pastaj shtrihen a ngushtohen bashkë. */
  let kerkesa = krye.map((h, i) => {
    let m = gjeresia(h.toUpperCase(), MH, true);
    for (const r of rreshtat) m = Math.max(m, gjeresia(String(r[i] ?? ''), MR, false));
    return m + 14;
  });
  const shuma = kerkesa.reduce((a, b) => a + b, 0);
  kerkesa = kerkesa.map(w => w * BRENDA / shuma);

  const xs = []; let x = ANA;
  for (const w of kerkesa) { xs.push(x); x += w; }

  /* Sa rreshta hyjnë në një fletë, dhe sa fletë dalin gjithsej. */
  const hapesira = FL - LART - POSHTE - 46 - LK;
  const perFlete = Math.max(1, Math.floor(hapesira / LR));
  const flete = Math.max(1, Math.ceil(rreshtat.length / perFlete));

  const rrjedhat = [];
  for (let f = 0; f < flete; f++) {
    const pjesa = rreshtat.slice(f * perFlete, (f + 1) * perFlete);
    let c = '';
    const shkruaj = (t, px, py, m, trashe, gri) =>
      c += `BT /${trashe ? 'FB' : 'FN'} ${m} Tf ${gri ? '0.45 0.45 0.42' : '0.14 0.14 0.12'} rg `
         + `1 0 0 1 ${NUM(px)} ${NUM(py)} Tm (${teksti(t)}) Tj ET\n`;
    const vije = (x1, y1, x2, gri) =>
      c += `${gri} w ${gri === 0.8 ? '0.14 0.14 0.12' : '0.80 0.80 0.76'} RG `
         + `${NUM(x1)} ${NUM(y1)} m ${NUM(x2)} ${NUM(y1)} l S\n`;

    let y = FL - LART;
    shkruaj('BIMER GROUP', ANA, y, 7.4, true, true);
    y -= 17;
    shkruaj(titull, ANA, y, 13.5, true, false);
    if (nentitull) { y -= 13; shkruaj(nentitull, ANA, y, 9, false, true); }
    y -= 13;
    vije(ANA, y, FG - ANA, 0.8);

    y -= LK;
    krye.forEach((h, i) => {
      const t = shkurto(h.toUpperCase(), kerkesa[i] - 12, MH, true);
      const px = i >= ngaNumri ? xs[i] + kerkesa[i] - 10 - gjeresia(t, MH, true) : xs[i] + 2;
      shkruaj(t, px, y, MH, true, true);
    });
    y -= 7;
    vije(ANA, y, FG - ANA, 0.5);

    for (const r of pjesa) {
      y -= LR;
      r.forEach((v, i) => {
        const t = shkurto(String(v ?? ''), kerkesa[i] - 12, MR, false);
        const px = i >= ngaNumri ? xs[i] + kerkesa[i] - 10 - gjeresia(t, MR, false) : xs[i] + 2;
        shkruaj(t, px, y, MR, false, false);
      });
      vije(ANA, y - 5.5, FG - ANA, 0.5);
    }

    const fq = `Faqja ${f + 1}/${flete}`;
    shkruaj(fq, (FG - gjeresia(fq, 8, false)) / 2, POSHTE - 16, 8, false, true);
    rrjedhat.push(c);
  }

  /* ---- dosja ---- */
  const o = [null];
  const shto = (t) => { o.push(t); return o.length - 1; };
  const idFaqeve = 2;
  o.push(`<< /Type /Catalog /Pages ${idFaqeve} 0 R >>`);
  o.push('');                                   // vendi i Pages, mbushet më poshtë
  const fn = shto('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fb = shto('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const idet = [];
  for (const c of rrjedhat) {
    const idC = shto(`<< /Length ${c.length} >>\nstream\n${c}endstream`);
    idet.push(shto(
      `<< /Type /Page /Parent ${idFaqeve} 0 R /MediaBox [0 0 ${NUM(FG)} ${NUM(FL)}] `
      + `/Resources << /Font << /FN ${fn} 0 R /FB ${fb} 0 R >> >> /Contents ${idC} 0 R >>`));
  }
  o[idFaqeve] = `<< /Type /Pages /Count ${idet.length} /Kids [${
    idet.map(i => `${i} 0 R`).join(' ')}] >>`;

  let d = '%PDF-1.4\n';
  const vendet = [0];
  for (let i = 1; i < o.length; i++) {
    vendet.push(d.length);
    d += `${i} 0 obj\n${o[i]}\nendobj\n`;
  }
  const xref = d.length;
  d += `xref\n0 ${o.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < o.length; i++) {
    d += String(vendet[i]).padStart(10, '0') + ' 00000 n \n';
  }
  d += `trailer\n<< /Size ${o.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  /* Bajt për bajt: një varg i kthyer drejtpërdrejt në Blob do të kodohej si
     UTF-8 dhe çdo ë do të bëhej dy bajtë — dosja do të prishej. */
  const b = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i++) b[i] = d.charCodeAt(i) & 0xff;
  return new Blob([b], { type: 'application/pdf' });
}
