'use strict';
// The Excel copy: the tracker's layout with live formulas, and the Dashboard charts. Made-up data only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const ExcelJS = require('exceljs');
const JSZip = require('jszip');
const { Store } = require('../../src/store');
const Layout = require('../../app/xlsx-layout.js');
const Charts = require('../../app/xlsx-charts.js');

const plain = { available: () => true, encrypt: b => b, decrypt: b => b };

function sampleTabs() {
  const s = new Store({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'ftx-')), protect: plain, today: () => new Date(2026, 11, 13) });
  s.setup();
  const p = s.createProfile('Sample');
  const c = (op, input) => s.call(p.id, op, input);
  c('update_values', { range: 'Accounts!A5:C5', values: [['Sample savings', 1000, '2026-12-01']] });
  c('append_values', { range: 'Spending!A1:H1', values: [[46357, 'Sample shop', 'Groceries', 250, 'UPI', '', 'Sample savings', 'INR'], [46358, 'Sample cafe', 'Eating out and delivery', 4, 'Debit card', '', '', 'USD']] });
  c('append_values', { range: 'Income!A1:F1', values: [[46357, 'Salary', 5000, '', 'Sample savings', 'INR']] });
  return c('export', {});
}

test('the Excel copy has the tracker tabs in order, with formulas and a currency column', async () => {
  const wb = Layout.build(ExcelJS, sampleTabs(), { today: new Date(2026, 11, 13) });
  assert.deepStrictEqual(wb.worksheets.map(w => w.name), ['Dashboard', 'Monthly summary', 'Spending', 'Income', 'Credit card', 'Investments', 'Accounts', 'Categories', 'How to use']);
  const sp = wb.getWorksheet('Spending');
  assert.strictEqual(sp.getCell('H1').value, 'Currency');
  assert.strictEqual(sp.getCell('H3').value, 'USD');
  assert.ok(sp.getCell('I2').formula, 'amount in the main currency is a formula');
  assert.ok(wb.getWorksheet('Dashboard').getCell('B6').formula, 'dashboard tiles are formulas');
  assert.strictEqual(wb.calcProperties.fullCalcOnLoad, true);
});

test('the Dashboard gets four charts that read its own cells', async () => {
  const wb = Layout.build(ExcelJS, sampleTabs(), { today: new Date(2026, 11, 13) });
  const out = await Charts.addCharts(JSZip, await wb.xlsx.writeBuffer(), wb.ftChartRows, { money: wb.ftMoney });
  const zip = await JSZip.loadAsync(out);
  const charts = Object.keys(zip.files).filter(n => /^xl\/charts\/chart\d+\.xml$/.test(n));
  assert.strictEqual(charts.length, 4);
  const sheet = await zip.file('xl/worksheets/sheet1.xml').async('string');
  assert.match(sheet, /<pageMargins[^>]*\/>(<pageSetup[^>]*\/>)?<drawing r:id="rIdFtDrawing"\/>/);
  for (const n of charts) assert.match(await zip.file(n).async('string'), /<c:f>Dashboard!\$[A-Z]\$\d+:\$[A-Z]\$\d+<\/c:f>/);
  const types = await zip.file('[Content_Types].xml').async('string');
  assert.match(types, /drawingml\.chart\+xml/);
  // ExcelJS can still open the file.
  await new ExcelJS.Workbook().xlsx.load(out);
});
