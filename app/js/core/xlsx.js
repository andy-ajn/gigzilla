// Writes a small .xlsx file: sheets of text, numbers and dates, with hidden columns and hidden sheets. Nothing else.
// An .xlsx is a zip of XML files. See docs/decisions/0002-spreadsheet-files.md.

const enc = new TextEncoder();
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ c >>> 1 : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ c >>> 8; return (c ^ 0xFFFFFFFF) >>> 0; };

async function deflate(bytes) {
  try {
    const out = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(out).arrayBuffer());
  } catch { return null; }                 // older browsers: store the file uncompressed
}

export async function zip(files) {
  const parts = [], central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBytes = enc.encode(name), raw = enc.encode(content), packed = await deflate(raw), data = packed || raw;
    const head = new DataView(new ArrayBuffer(26));
    [[0, 20], [2, 0x0800], [4, packed ? 8 : 0], [6, 0], [8, 0x21]].forEach(([at, v]) => head.setUint16(at, v, true));
    head.setUint32(10, crc32(raw), true); head.setUint32(14, data.length, true); head.setUint32(18, raw.length, true);
    head.setUint16(22, nameBytes.length, true); head.setUint16(24, 0, true);
    const h = new Uint8Array(head.buffer);
    parts.push(new Uint8Array([0x50, 0x4B, 3, 4]), h, nameBytes, data);
    const tail = new DataView(new ArrayBuffer(14)); tail.setUint32(10, offset, true);
    central.push(new Uint8Array([0x50, 0x4B, 1, 2, 20, 0]), h, new Uint8Array(tail.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0), count = Object.keys(files).length;
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054B50, true); end.setUint16(8, count, true); end.setUint16(10, count, true); end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// Characters XML can't hold are dropped.
const xml = s => String(s).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const colName = i => (i >= 26 ? colName(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const DAY0 = Date.UTC(1899, 11, 30);

export const dateCell = iso => ({ date: iso });
export const moneyCell = n => ({ money: n });       // shown with two decimal places

// sheets: [{ name, rows: [[cell]], widths?: [], hiddenColumns?: [index], hidden?: true, header?: true }]
// A cell is text, a number, dateCell("YYYY-MM-DD"), moneyCell(89.9) or blank.
export function writeXlsx(sheets) {
  const strings = new Map(), shared = s => { if (!strings.has(s)) strings.set(s, strings.size); return strings.get(s); };
  const cell = (v, ref, bold) => {
    if (v == null || v === '') return '';
    if (typeof v === 'number') return `<c r="${ref}"><v>${v}</v></c>`;
    if (v.money != null) return `<c r="${ref}" s="4"><v>${v.money}</v></c>`;
    // Excel has no real dates before March 1900, so those stay as text.
    if (v.date) { if (v.date >= '1900-03-01') return `<c r="${ref}" s="1"><v>${Math.round((Date.parse(v.date) - DAY0) / 864e5)}</v></c>`; v = v.date.split('-').reverse().join('/'); }
    // Style 3 tells Excel the cell is text even though it starts like a formula.
    const style = bold ? ' s="2"' : /^[=+\-@']/.test(v) ? ' s="3"' : '';
    return `<c r="${ref}"${style} t="s"><v>${shared(v)}</v></c>`;
  };
  const files = {}, names = [];
  sheets.forEach((s, i) => {
    const wide = Math.max(1, ...s.rows.map(r => r.length));
    const cols = Array.from({ length: wide }, (_, c) => `<col min="${c + 1}" max="${c + 1}" width="${s.widths?.[c] || 14}" customWidth="1"${s.hiddenColumns?.includes(c) ? ' hidden="1"' : ''}/>`).join('');
    const range = `A1:${colName(wide - 1)}${Math.max(1, s.rows.length)}`;
    files[`xl/worksheets/sheet${i + 1}.xml`] = `${HEAD}<worksheet ${NS}><dimension ref="${range}"/><sheetViews><sheetView workbookViewId="0"${i === 0 ? ' tabSelected="1"' : ''}>${s.header ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ''}</sheetView></sheetViews><cols>${cols}</cols><sheetData>${
      s.rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => cell(v, colName(x) + (y + 1), s.header && y === 0)).join('')}</row>`).join('')}</sheetData>${s.header ? `<autoFilter ref="${range}"/>` : ''}</worksheet>`;
    if (s.header) names.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${xml(s.name)}'!${range.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>`);
  });
  files['[Content_Types].xml'] = `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${
    sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`;
  files['_rels/.rels'] = `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const rel = (id, type, target) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`;
  files['xl/_rels/workbook.xml.rels'] = `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${
    sheets.map((_, i) => rel(`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`)).join('')}${rel('rIdStyles', 'styles', 'styles.xml')}${rel('rIdStrings', 'sharedStrings', 'sharedStrings.xml')}</Relationships>`;
  files['xl/workbook.xml'] = `${HEAD}<workbook ${NS} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${
    sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets>${names.length ? `<definedNames>${names.join('')}</definedNames>` : ''}</workbook>`;
  files['xl/styles.xml'] = `${HEAD}<styleSheet ${NS}><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" quotePrefix="1" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  files['xl/sharedStrings.xml'] = `${HEAD}<sst ${NS} uniqueCount="${strings.size}">${[...strings.keys()].map(s => `<si><t xml:space="preserve">${xml(s)}</t></si>`).join('')}</sst>`;
  return zip(files);
}
