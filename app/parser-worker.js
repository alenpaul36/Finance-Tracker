'use strict';
// Reads Excel and PDF files away from the page, with the libraries bundled in vendor/.
// It gets the file's bytes and sends back plain rows or lines of text, or builds the Excel copy. Nothing leaves the computer.

const cellValue = v => {
  if (v == null) return '';
  if (v instanceof Date) return new Date(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate());
  if (typeof v === 'object') {
    if ('result' in v) return cellValue(v.result); // formula: keep the saved result only
    if (Array.isArray(v.richText)) return v.richText.map(t => t.text || '').join('');
    if ('text' in v) return String(v.text || '');
    if ('error' in v) return '';
    return '';
  }
  return v;
};

async function readXlsx(buf) {
  importScripts('vendor/exceljs.min.js');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const sheets = [];
  wb.eachSheet(ws => {
    if (sheets.length >= 20) return;
    const rows = [];
    const width = Math.min(ws.columnCount || 0, 40);
    ws.eachRow({ includeEmpty: true }, (row, n) => {
      if (n > 20000) return;
      const r = [];
      for (let c = 1; c <= width; c++) r.push(cellValue(row.getCell(c).value));
      rows[n - 1] = r;
    });
    for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
    sheets.push({ name: String(ws.name || ''), rows });
  });
  return sheets;
}

async function readPdf(buf, password) {
  // Loading the worker script first lets pdf.js run in this same worker instead of starting another one.
  importScripts('vendor/pdf.worker.min.js', 'vendor/pdf.min.js');
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf), password, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, disableAutoFetch: true, disableStream: true }).promise;
  const lines = [];
  for (let n = 1; n <= Math.min(doc.numPages, 40); n++) {
    const pg = await doc.getPage(n);
    const tc = await pg.getTextContent();
    const items = tc.items.filter(i => i.str && i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0 }));
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    let cur = [], y = null;
    const flush = () => {
      if (cur.length) {
        cur.sort((a, b) => a.x - b.x);
        let s = '', end = null;
        for (const it of cur) {
          s += (end != null && it.x - end > 2 ? '  ' : (s && !/\s$/.test(s) && end != null && it.x - end > 0.5 ? ' ' : '')) + it.s;
          end = it.x + it.w;
        }
        lines.push(s.slice(0, 600));
      }
      cur = [];
    };
    for (const it of items) { if (y == null || Math.abs(it.y - y) > 2.5) { flush(); y = it.y; } cur.push(it); }
    flush();
    if (lines.length > 20000) break;
  }
  doc.destroy();
  return lines;
}


// Builds the Excel copy from the tracker's tabs. Dates and amounts come as {d:[y,m,d]} and {n}.
const HEAD_ROW = { Spending: 1, Income: 1, Investments: 1, 'Credit card': 3, Accounts: 4, Categories: 1, 'How to use': 1 };
async function writeXlsx(tabs) {
  importScripts('vendor/exceljs.min.js');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Finance Tracker';
  wb.created = new Date();
  for (const name of Object.keys(tabs)) {
    const ws = wb.addWorksheet(String(name).slice(0, 31));
    const rows = tabs[name] || [];
    const widths = [];
    rows.forEach((row, r) => {
      const xr = ws.getRow(r + 1);
      (row || []).forEach((v, c) => {
        const cl = xr.getCell(c + 1);
        let len = 10;
        if (v && typeof v === 'object' && Array.isArray(v.d)) { cl.value = new Date(Date.UTC(v.d[0], v.d[1] - 1, v.d[2])); cl.numFmt = 'd mmm yyyy'; len = 12; }
        else if (v && typeof v === 'object' && typeof v.n === 'number') { cl.value = v.n; cl.numFmt = '\u20b9#,##0.00;-\u20b9#,##0.00'; len = 14; }
        else if (v !== '' && v != null) { const t = String(v); cl.value = t; /* stored as text, which Excel never runs as a formula */ len = Math.min(48, t.length + 2); }
        widths[c] = Math.max(widths[c] || 8, len);
      });
    });
    widths.forEach((w, c) => { ws.getColumn(c + 1).width = w; });
    const h = HEAD_ROW[name];
    if (h && rows[h - 1]) { const hr = ws.getRow(h); hr.font = { bold: true }; hr.eachCell(cl => { cl.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDEFEC' } }; }); if (h === 1) ws.views = [{ state: 'frozen', ySplit: 1 }]; }
    if (rows[0] && h !== 1) ws.getRow(1).font = { bold: true, size: 14 };
  }
  return wb.xlsx.writeBuffer();
}

self.onmessage = async e => {
  const m = e.data || {};
  try {
    if (m.kind === 'xlsx') { postMessage({ ok: true, sheets: await readXlsx(m.buf) }); return; }
    if (m.kind === 'export') { const buf = await writeXlsx(m.rows || {}); const ab = buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength); postMessage({ ok: true, buf: ab }, [ab]); return; }
    if (m.kind === 'pdf') { postMessage({ ok: true, lines: await readPdf(m.buf, m.password) }); return; }
    postMessage({ ok: false, message: 'unknown' });
  } catch (err) {
    postMessage({ ok: false, name: String((err && err.name) || ''), code: err && err.code, message: String((err && err.message) || err).slice(0, 200) });
  }
};
