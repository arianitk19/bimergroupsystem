/* =====================================================================
   Shkrues minimal .xlsx, pa asnje varesi.
   Nje skedar Excel eshte nje ZIP me pak XML brenda. Nje bibioteke e gatshme
   do te shtonte qindra kilobajt per nje gje qe ketu zihet me njeqind rreshta,
   dhe ne terren çdo kilobajt i kushton agjentit.
   Hyrjet shkruhen te pangjeshura (stored): nuk kemi nevoje per deflate.
   ===================================================================== */

/* CRC32, i nevojshem per çdo hyrje te ZIP-it. */
const TAB = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = TAB[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

const te = new TextEncoder();

function zip(files) {
  const pjeset = [], dir = [];
  let offset = 0;

  for (const f of files) {
    const emri = te.encode(f.name);
    const perm = te.encode(f.data);
    const c = crc32(perm);

    const lokal = new DataView(new ArrayBuffer(30));
    lokal.setUint32(0, 0x04034b50, true);
    lokal.setUint16(4, 20, true);          // version
    lokal.setUint16(6, 0x0800, true);      // emra ne UTF-8
    lokal.setUint16(8, 0, true);           // pa ngjeshje
    lokal.setUint32(14, c, true);
    lokal.setUint32(18, perm.length, true);
    lokal.setUint32(22, perm.length, true);
    lokal.setUint16(26, emri.length, true);
    pjeset.push(new Uint8Array(lokal.buffer), emri, perm);

    const qendror = new DataView(new ArrayBuffer(46));
    qendror.setUint32(0, 0x02014b50, true);
    qendror.setUint16(4, 20, true);
    qendror.setUint16(6, 20, true);
    qendror.setUint16(8, 0x0800, true);
    qendror.setUint16(10, 0, true);
    qendror.setUint32(16, c, true);
    qendror.setUint32(20, perm.length, true);
    qendror.setUint32(24, perm.length, true);
    qendror.setUint16(28, emri.length, true);
    qendror.setUint32(42, offset, true);
    dir.push(new Uint8Array(qendror.buffer), emri);

    offset += 30 + emri.length + perm.length;
  }

  let dirLen = 0;
  for (const d of dir) dirLen += d.length;

  const fund = new DataView(new ArrayBuffer(22));
  fund.setUint32(0, 0x06054b50, true);
  fund.setUint16(8, files.length, true);
  fund.setUint16(10, files.length, true);
  fund.setUint32(12, dirLen, true);
  fund.setUint32(16, offset, true);

  return new Blob([...pjeset, ...dir, new Uint8Array(fund.buffer)],
                  { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

const xml = (s) => String(s == null ? '' : s)
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
  .replace(/"/g,'&quot;').replace(/'/g,'&apos;')
  // Excel i refuzon karakteret e kontrollit; i heqim ne heshtje.
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

/** Shkronja e kolonës: 1 -> A, 27 -> AA */
function kolona(n) {
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - m - 1) / 26; }
  return s;
}

/**
 * Ndërton një skedar .xlsx me një fletë.
 * @param {string[]} krye     titujt e kolonave
 * @param {Array<Array>} rreshtat  vlerat; numrat shkruhen si numra
 * @param {string} emriFletes
 */
export function bejXlsx(krye, rreshtat, emriFletes = 'Fleta') {
  const gjithe = [krye, ...rreshtat];
  let sheet = '';

  gjithe.forEach((rr, i) => {
    const nr = i + 1;
    let qeliza = '';
    rr.forEach((v, j) => {
      const ref = kolona(j + 1) + nr;
      if (typeof v === 'number' && Number.isFinite(v)) {
        qeliza += `<c r="${ref}"><v>${v}</v></c>`;
      } else {
        qeliza += `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
      }
    });
    sheet += `<row r="${nr}">${qeliza}</row>`;
  });

  const gjeresite = krye.map((h, j) =>
    `<col min="${j+1}" max="${j+1}" width="${Math.min(46, Math.max(12, String(h).length + 6))}" customWidth="1"/>`
  ).join('');

  const files = [
    { name: '[Content_Types].xml', data:
`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>` },
    { name: '_rels/.rels', data:
`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>` },
    { name: 'xl/_rels/workbook.xml.rels', data:
`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>` },
    { name: 'xl/workbook.xml', data:
`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${xml(emriFletes).slice(0,31)}" sheetId="1" r:id="rId1"/></sheets>
</workbook>` },
    { name: 'xl/worksheets/sheet1.xml', data:
`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<cols>${gjeresite}</cols>
<sheetData>${sheet}</sheetData>
</worksheet>` }
  ];

  return zip(files);
}

/** Shkarkon një Blob me emrin e dhënë. */
export function shkarko(blob, emri) {
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u; a.download = emri;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
