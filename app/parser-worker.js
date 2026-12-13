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


// Builds the Excel copy in the tracker's own layout (Dashboard, Monthly summary, logs, Accounts,
// Categories, How to use) with live formulas, then adds the Dashboard charts.
async function writeXlsx(tabs) {
  importScripts('vendor/exceljs.min.js', 'vendor/jszip.min.js', 'xlsx-layout.js', 'xlsx-charts.js');
  const wb = self.FTLayout.build(ExcelJS, tabs, { today: new Date() });
  const buf = await wb.xlsx.writeBuffer();
  try { return await self.FTCharts.addCharts(JSZip, buf, wb.ftChartRows, { money: wb.ftMoney }); }
  catch (_) { return buf; } // charts are extra: the file is complete without them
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
