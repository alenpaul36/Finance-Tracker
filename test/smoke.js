'use strict';
// Smoke test: runs the real app window against the in-memory FakeGoogle, walks through sign-up,
// the dashboard, Excel import and a statement, and saves screenshots. Run with:
//   npx electron test/smoke.js <output folder>
// Exits with code 1 if the page logs an error or a step fails.

const path = require('path');
const fs = require('fs');
const { app, BrowserWindow } = require('electron');
const ExcelJS = require('exceljs');
const googleModule = require('../src/google');
const { FakeGoogle } = require('./fake-google');

const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('.js') ? 'smoke-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', fs.mkdtempSync(path.join(require('os').tmpdir(), 'ft-smoke-')));

let fake = null;
googleModule.Google = class extends FakeGoogle { constructor() { super(); fake = this; } };
require('../src/main');

const problems = [];
const wait = ms => new Promise(r => setTimeout(r, ms));

async function xlsxFixture() {
  const wb = new ExcelJS.Workbook();
  const d = n => { const x = new Date(); x.setDate(x.getDate() - n); return new Date(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())); };
  const a = wb.addWorksheet('Expenses');
  a.addRow(['My old expense log']);
  a.addRow([]);
  a.addRow(['Date', 'Item', 'Category', 'Amount', 'Paid with', 'Remarks']);
  a.addRow([d(70), 'Groceries at the market', 'Groceries', 950, 'UPI', '']);
  a.addRow([d(68), 'Movie tickets', 'Entertainment', 600, 'Credit card', 'Weekend']);
  a.addRow([d(66), 'Auto rickshaw', 'Transport and fuel', { formula: '120+30', result: 150 }, 'Cash', '']);
  a.addRow([d(12), 'Rent', 'Rent and housing', 18000, 'Net banking', '']); // already in the sheet as sample data? different desc, kept
  const b = wb.addWorksheet('Income');
  b.addRow(['Date', 'Source', 'Amount', 'Notes']);
  b.addRow([d(71), 'Salary', 65000, 'October']);
  b.addRow([d(12), 'Salary', 65000, 'Already logged']);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function pdfFixture() {
  const lines = ['Sample Bank statement', 'Date  Narration  Withdrawal  Deposit  Balance',
    '02/12/2026  UPI-SAMPLE GROCER  845.00    10,000.00', '05/12/2026  NEFT SALARY SAMPLE CO    50,000.00  59,155.00', '07/12/2026  UPI-CAFE EXAMPLE  210.00    58,945.00'];
  const content = 'BT /F1 10 Tf 40 780 Td 14 TL ' + lines.map(l => `(${l}) '`).join(' ') + ' ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let pdf = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

const csvFixture = () => Buffer.from('Txn Date,Description,Debit,Credit,Balance\n03/12/2026,UPI-SAMPLE BAKERY,320.00,,9680.00\n04/12/2026,UPI-SAMPLE PHARMACY,540.00,,9140.00\n06/12/2026,REFUND SAMPLE STORE,,799.00,9939.00\n');

app.on('browser-window-created', (_e, win) => {
  const wc = win.webContents;
  wc.on('console-message', (e) => {
    const { level, message } = e;
    if (level === 'error' || level === 3 || /Refused|Content Security Policy|Uncaught/i.test(message)) problems.push(`console: ${message}`);
  });
  wc.on('render-process-gone', (_e2, d) => problems.push('renderer gone: ' + d.reason));
  wc.once('did-finish-load', () => run(win).catch(async e => { problems.push('step failed: ' + (e && e.stack || e)); try { problems.push('screen: ' + (await wc.executeJavaScript(`(document.querySelector('#dlg[open]')||document.getElementById('acard')||document.body).innerText`)).replace(/\s+/g, ' ').slice(0, 600)); } catch { /* ignore */ } finish(); }));
});

async function run(win) {
  const wc = win.webContents;
  const js = code => wc.executeJavaScript(code, true);
  const shot = async name => { await js(`document.getElementById('toast').classList.remove('on');true`); await wait(500); const img = await wc.capturePage(); fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG()); console.log('shot', name); };
  const until = async (code, ms = 15000, what = code) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(code)) return; await wait(150); } throw new Error('timed out waiting for ' + what); };
  const setFile = (sel, name, buf, type) => js(`(()=>{const b=Uint8Array.from(atob(${JSON.stringify(buf.toString('base64'))}),c=>c.charCodeAt(0));const dt=new DataTransfer();dt.items.add(new File([b],${JSON.stringify(name)},{type:${JSON.stringify(type)}}));const x=document.querySelector(${JSON.stringify(sel)});x.files=dt.files;x.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);

  await js(`addEventListener('securitypolicyviolation',e=>console.error('CSP violation: '+e.violatedDirective+' '+e.blockedURI));true`);
  win.setSize(1320, 860);
  await until(`!document.getElementById('splash')`, 8000, 'splash');
  await shot('01-setup');
  // Bad client ID first: the form must refuse it.
  await js(`document.getElementById('cid').value='not-a-client';document.getElementById('csec').value='abc';document.getElementById('cform').requestSubmit();true`);
  await until(`document.getElementById('aerr').textContent.length>0`, 3000, 'client error');
  await js(`document.getElementById('cid').value='123456789012-abcdefghijklmnop0123456789abcdef.apps.googleusercontent.com';document.getElementById('csec').value='GOCSPX-sample-not-real-0000';document.getElementById('cform').requestSubmit();true`);
  await until(`!!document.getElementById('gin')`, 5000, 'welcome');
  await shot('02-welcome');
  await js(`document.getElementById('gin').click();true`);
  await until(`!!document.getElementById('sform')`, 8000, 'sign-up');
  await shot('03-signup');
  await js(`document.getElementById('sname').value='Personal';document.getElementById('spw').value='Sample-pass-for-tests-2026';document.getElementById('spw2').value='Sample-pass-for-tests-2026';document.getElementById('sform').requestSubmit();true`);
  await until(`!document.getElementById('app').hidden && document.getElementById('sync').textContent.includes('Synced')`, 30000, 'dashboard');
  if (!fake.calls.includes('Finance Tracker/create_tracker')) problems.push('tracker sheet was not created');
  await shot('04-dashboard');
  for (const v of ['transactions', 'budgets', 'accounts', 'add', 'statements', 'preferences']) { await js(`location.hash='${v}';true`); await shot('05-' + v); }

  // Excel import from Settings
  await setFile('#xfile', 'old-expense-log.xlsx', await xlsxFixture(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await until(`!!document.getElementById('xgo')||/Nothing to bring in/.test(document.getElementById('dlgb').textContent)`, 20000, 'import dialog');
  await shot('06-import');
  const dlg = await js(`document.getElementById('dlgb').innerText`);
  console.log('import dialog:', dlg.replace(/\s+/g, ' '));
  if (!/Expenses/.test(dlg) || !/Income/.test(dlg)) problems.push('import dialog did not list both tabs');
  if (!/1 already in your sheet/.test(dlg)) problems.push('import did not spot the salary that is already logged');
  const before = fake.calls.filter(c => c.endsWith('append_values')).length;
  await js(`document.getElementById('xgo').click();true`);
  await until(`!document.getElementById('dlg').open`, 15000, 'import done');
  const after = fake.calls.filter(c => c.endsWith('append_values')).length;
  if (after - before !== 2) problems.push(`import made ${after - before} append calls, expected 2`);
  const sheet = [...fake.files.values()].find(f => f.tabs.Spending);
  const imported = sheet.tabs.Spending.filter(r => /Movie tickets/.test(r[1] || ''));
  console.log('imported row:', JSON.stringify(imported[0]));
  if (!imported.length || !/Category: Entertainment/.test(imported[0][5]) || imported[0][2] !== 'Other') problems.push('imported row not mapped as expected');
  const auto = sheet.tabs.Spending.find(r => /Auto rickshaw/.test(r[1] || ''));
  if (!auto || auto[3] !== '₹150.00') problems.push('formula result not imported: ' + JSON.stringify(auto));

  // Bank statements: CSV and PDF go through the review screen.
  await js(`location.hash='statements';true`);
  await setFile('#sfile', 'sample-statement.csv', csvFixture(), 'text/csv');
  await until(`!document.getElementById('review').hidden`, 15000, 'csv review');
  await shot('07-statement-review');
  await js(`document.getElementById('rv-cancel').click();true`);
  await wait(300);
  await setFile('#sfile', 'sample-statement.pdf', pdfFixture(), 'application/pdf');
  await until(`!document.getElementById('review').hidden||/No transactions|couldn't/.test(document.getElementById('sstatus').textContent)`, 30000, 'pdf review');
  const pdfState = await js(`document.getElementById('review').hidden?document.getElementById('sstatus').textContent:document.getElementById('rv-tbl').innerText`);
  console.log('pdf result:', pdfState.replace(/\s+/g, ' ').slice(0, 300));
  if (!/GROCER/i.test(pdfState)) problems.push('PDF statement was not read: ' + pdfState.slice(0, 200));
  if (!/GROCER/i.test(pdfState)) console.log('worker says:', await js(`new Promise(r=>{const w=new Worker('parser-worker.js');w.onmessage=e=>{if(typeof e.data.ok==="boolean")r(JSON.stringify(e.data).slice(0,400))};w.onerror=e=>r('onerror '+e.message);const b=Uint8Array.from(atob(${JSON.stringify(pdfFixture().toString('base64'))}),c=>c.charCodeAt(0));w.postMessage({kind:'pdf',buf:b.buffer},[b.buffer])})`));
  await js(`document.getElementById('rv-cancel')&&document.getElementById('rv-cancel').click();true`);

  // Dark mode screenshot of the dashboard
  await js(`location.hash='dashboard';document.documentElement.dataset.mode='dark';scrollTo(0,0);document.querySelectorAll('main,#main').forEach(m=>m.scrollTop=0);true`);
  await shot('08-dashboard-dark');

  // The page must not reach the internet by itself.
  const net = await js(`fetch('https://example.com/').then(()=>'reached',()=> 'blocked')`);
  if (net !== 'blocked') problems.push('page could reach the internet');
  problems.splice(0, problems.length, ...problems.filter(p => !/net::ERR_BLOCKED_BY_CLIENT|example\.com|Failed to fetch/.test(p)));
  finish();
}

function finish() {
  console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'SMOKE OK');
  app.exit(problems.length ? 1 : 0);
}
setTimeout(() => { problems.push('smoke test timed out'); finish(); }, 180000);
