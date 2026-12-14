'use strict';
// Smoke test: runs the real app window with a throwaway data folder and walks through setup, the
// recovery key, the backup folder, entries, editing, Excel import, statements and the Excel copy,
// saving screenshots as it goes. Run with:
//   npx electron test/smoke.js <output folder>
// Exits with code 1 if the page logs an error or a step fails.

const path = require('path');
const fs = require('fs');
const { app, BrowserWindow } = require('electron');
const ExcelJS = require('exceljs');

const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('.js') ? 'smoke-out' : process.argv[process.argv.length - 1]);
fs.mkdirSync(OUT, { recursive: true });
const USER = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ft-smoke-'));
const FOLDER = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ft-smoke-folder-'));
app.setPath('userData', USER);
// Test machines have no keyring, so stand in for Windows data protection with a reversible wrap.
const { dialog, safeStorage } = require('electron');
safeStorage.isEncryptionAvailable = () => true;
safeStorage.getSelectedStorageBackend = () => 'test';
safeStorage.encryptString = t => Buffer.from('TEST:' + t);
safeStorage.decryptString = b => { const t = Buffer.from(b).toString(); if (!t.startsWith('TEST:')) throw new Error('not this computer'); return t.slice(5); };
// Stand in for the folder picker and the save dialog, which a test can't click.
dialog.showOpenDialog = async (_w, o) => ((o && o.properties || []).includes('openDirectory') ? { canceled: false, filePaths: [FOLDER] } : { canceled: true, filePaths: [] });
dialog.showSaveDialog = async () => ({ canceled: false, filePath: path.join(FOLDER, 'recovery-key-test.txt') });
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
  a.addRow([d(12), 'Rent', 'Rent and housing', 18000, 'Net banking', '']);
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

const bankCsvFixture = () => Buffer.from('Date,Narration,Withdrawal,Deposit,Balance\n' +
  '08/12/2026,UPI/123456789012/BAKERY EXAMPLE/bakery.example@okaxis/Payment,320.00,,19680.00\n' +
  '09/12/2026,SIP EXAMPLE INDEX FUND,3000.00,,16680.00\n' +
  '10/12/2026,CREDIT CARD PAYMENT EXAMPLE BANK,1500.00,,15180.00\n' +
  '11/12/2026,ATM CASH WDL 4111XXXXXXXX1234,700.00,,14480.00\n' +
  '12/12/2026,NEFT SALARY EXAMPLE CO REF 998877665544,,50000.00,64480.00\n');

// An Excel file in the tracker's own layout, made with the app's layout code and made-up data.
async function layoutFixture() {
  const { Store } = require('../src/store');
  const Layout = require('../app/xlsx-layout.js');
  const plain = { available: () => true, encrypt: b => b, decrypt: b => b };
  const st = new Store({ dir: fs.mkdtempSync(path.join(require('os').tmpdir(), 'ft-smoke-l-')), protect: plain });
  st.setup(); const p = st.createProfile('Layout'); const c = (o, i) => st.call(p.id, o, i);
  const d = n => { const x = new Date(); x.setDate(x.getDate() - n); return Math.round((Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) - Date.UTC(1899, 11, 30)) / 864e5); };
  c('update_values', { range: 'Accounts!A5:C6', values: [['Sample savings', 20000, ''], ['Dubai wallet', 300, '']] });
  c('update_values', { range: 'Accounts!N5:N6', values: [['INR'], ['AED']] });
  c('append_values', { range: 'Spending!A1:H1', values: [[d(20), 'Dubai taxi', 'Travel', 45, 'Cash', '', 'Dubai wallet', 'AED']] });
  c('append_values', { range: 'Accounts!A13:E13', values: [[d(21), 'Sample savings', 'Dubai wallet', 5000, 'Trip money']] });
  c('update_values', { range: 'Categories!L3:L3', values: [[91]] });
  const wb = Layout.build(ExcelJS, c('export', {}), { today: new Date() });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const csvFixture = () => Buffer.from('Txn Date,Description,Debit,Credit,Balance\n03/12/2026,UPI-SAMPLE BAKERY,320.00,,9680.00\n04/12/2026,UPI-SAMPLE PHARMACY,540.00,,9140.00\n06/12/2026,REFUND SAMPLE STORE,,799.00,9939.00\n');

app.on('browser-window-created', (_e, win) => {
  const wc = win.webContents;
  wc.on('console-message', (e) => {
    const { level, message } = e;
    if (level === 'error' || level === 3 || /Refused|Content Security Policy|Uncaught/i.test(message)) problems.push(`console: ${message}`);
  });
  wc.on('render-process-gone', (_e2, d) => problems.push('renderer gone: ' + d.reason));
  wc.once('did-finish-load', () => run(win).catch(async e => { problems.push('step failed: ' + (e && e.stack || e)); try { problems.push('status: ' + (await wc.executeJavaScript(`(document.getElementById('sstatus')||{}).textContent||''`)));problems.push('screen: ' + (await wc.executeJavaScript(`(document.querySelector('#dlg[open]')||document.getElementById('acard')||document.body).innerText`)).replace(/\s+/g, ' ').slice(0, 600)); } catch { /* ignore */ } finish(); }));
});

async function run(win) {
  const wc = win.webContents;
  const js = code => wc.executeJavaScript(code, true);
  const shot = async name => { await js(`document.getElementById('toast').classList.remove('on');true`); await wait(500); const img = await wc.capturePage(); fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG()); console.log('shot', name); };
  const until = async (code, ms = 15000, what = code) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(code)) return; await wait(150); } throw new Error('timed out waiting for ' + what); };
  const setFile = (sel, name, buf, type) => js(`(()=>{const b=Uint8Array.from(atob(${JSON.stringify(buf.toString('base64'))}),c=>c.charCodeAt(0));const dt=new DataTransfer();dt.items.add(new File([b],${JSON.stringify(name)},{type:${JSON.stringify(type)}}));const x=document.querySelector(${JSON.stringify(sel)});x.files=dt.files;x.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  const val = (id, v) => `document.getElementById('${id}').value=${JSON.stringify(String(v))};`;
  const saved = what => until(`document.getElementById('sync').textContent.includes('Saved on this computer')`, 8000, what);
  const okDlg = async what => { await js(`document.getElementById('dlgok').click();true`); await until(`!document.getElementById('dlg').open`, 8000, what); await saved(what + ' reload'); await wait(200); };
  const isoAgo = n => { const x = new Date(); x.setDate(x.getDate() - n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const flat = s => String(s).replace(/\s+/g, ' ');

  await js(`addEventListener('securitypolicyviolation',e=>console.error('CSP violation: '+e.violatedDirective+' '+e.blockedURI));true`);
  win.setSize(1320, 860);
  await until(`!document.getElementById('splash')`, 8000, 'splash');
  await until(`!!document.getElementById('sform')`, 5000, 'setup screen');
  await shot('01-setup');
  await js(`document.getElementById('sname').value='Personal';document.getElementById('sform').requestSubmit();true`);
  await until(`!!document.getElementById('rkey')`, 15000, 'recovery key');
  const key = await js(`document.getElementById('rkey').textContent`);
  if (!/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/.test(key)) problems.push('recovery key looks wrong: ' + key);
  await shot('02-recovery-key');
  await js(`document.getElementById('ksave').click();true`);
  await wait(800);
  const keyFile = path.join(FOLDER, 'recovery-key-test.txt');
  if (!fs.existsSync(keyFile) || !fs.readFileSync(keyFile, 'utf8').includes(key)) problems.push('recovery key file was not saved');
  else fs.unlinkSync(keyFile);
  if (!(await js(`document.getElementById('kgo').disabled`))) problems.push('Continue was allowed before the key was saved');
  await js(`const k=document.getElementById('kok');k.checked=true;k.dispatchEvent(new Event('change'));document.getElementById('kgo').click();true`);
  await until(`!!document.getElementById('fgo')`, 5000, 'folder screen');
  await shot('03-folder');
  await js(`document.getElementById('fgo').click();true`);
  await until(`!document.getElementById('app').hidden && document.getElementById('sync').textContent.includes('Saved on this computer')`, 20000, 'dashboard');
  await shot('04-dashboard-empty');

  // Accounts, card and limits, set in the app.
  await js(`location.hash='accounts';document.getElementById('e-acct').click();true`);
  await until(`!!document.getElementById('an0')`, 5000, 'accounts dialog');
  await js(val('an0', 'Sample savings') + val('ao0', '20000') + val('ad0', isoAgo(80)) + val('ab0', '120000') + val('abd0', isoAgo(0)) + val('an1', 'Cash') + val('ao1', '2000') + val('ad1', isoAgo(80)) + val('an2', 'Travel dollars') + val('ac2', 'USD') + val('ao2', '1500') + val('ad2', isoAgo(80)) + 'true');
  await shot('05-edit-accounts');
  await okDlg('accounts');
  await js(`document.querySelector('[data-act=card-add]').click();true`);
  await until(`!!document.getElementById('cn')`, 5000, 'card dialog');
  await js(val('cn', 'Sample card') + val('cl', '90000') + val('cs', '19') + val('cd', '8') + val('cb', '5000') + 'true');
  await okDlg('card');
  await js(`location.hash='budgets';document.getElementById('catlink').click();true`);
  await until(`!!document.getElementById('lim0')`, 5000, 'limits dialog');
  await js(val('lim0', '15000') + val('lim1', '4000') + val('lim2', '6000') + 'true');
  await okDlg('limits');

  // Entries through the form: spending, income and an investment.
  const add = async (t, f) => {
    await js(`location.hash='add';document.querySelector('#form .seg button[data-t=${t}]').click();true`); await wait(150);
    await js(f + `document.getElementById('form').requestSubmit();true`);
    await until(`document.getElementById('save').textContent==='Save entry'&&document.getElementById('amt').value===''`, 8000, 'save ' + t); await wait(300);
  };
  await add('spend', val('date', isoAgo(3)) + val('amt', '450') + val('desc', 'Lunch with team') + `document.getElementById('cat').value='Eating out and delivery';document.getElementById('pm').value='Credit card';document.getElementById('pm').dispatchEvent(new Event('change'));`);
  await add('spend', val('date', isoAgo(2)) + val('amt', '1200') + val('desc', 'Groceries') + `document.getElementById('cat').value='Groceries';document.getElementById('pm').value='UPI';document.getElementById('pm').dispatchEvent(new Event('change'));`);
  await add('income', val('date', isoAgo(12)) + val('amt', '65000') + `document.getElementById('src').value='Salary';`);
  await add('inv', val('date', isoAgo(5)) + val('amt', '5000') + val('desc', 'Monthly SIP'));
  // A card bill and a transfer.
  await js(`location.hash='accounts';document.querySelector('[data-act=bill]').click();true`);
  await until(`!!document.getElementById('ba')`, 5000, 'bill dialog');
  await js(val('ba', '2000') + 'true');
  await okDlg('bill');
  await js(`document.getElementById('e-move').click();true`);
  await until(`!!document.getElementById('ma')`, 5000, 'transfer dialog');
  await js(val('ma', '500') + 'true');
  await okDlg('transfer');
  const card = flat(await js(`document.getElementById('card2').innerText`));
  if (!/3,450/.test(card)) problems.push('card owed should be 3,450 (5,000 + 450 - 2,000): ' + card.slice(0, 200));
  console.log('accounts:', flat(await js(`document.getElementById('accttbl').innerText`)).slice(0, 300));
  await shot('06-accounts');
  for (const v of ['dashboard', 'transactions', 'budgets', 'add', 'statements', 'preferences']) { await js(`location.hash='${v}';true`); await shot('07-' + v); }
  await js(`location.hash='preferences';document.getElementById('c-edit').click();true`);
  await until(`!!document.getElementById('cmain')`, 5000, 'currency dialog');
  await js(val('crUSD', '90') + val('cmain', 'USD') + 'true');
  await okDlg('currency to USD');
  await js(`location.hash='dashboard';true`); await wait(300);
  const usd = flat(await js(`document.getElementById('main').innerText`));
  if (!/\$[0-9]/.test(usd)) problems.push('dashboard is not in US dollars after the switch: ' + usd.slice(0, 200));
  await shot('07b-dashboard-usd');
  await js(`location.hash='preferences';document.getElementById('c-edit').click();true`);
  await until(`!!document.getElementById('cmain')`, 5000, 'currency dialog again');
  await js(val('cmain', 'INR') + 'true');
  await okDlg('currency back to INR');
  await js(`location.hash='budgets';document.getElementById('catlink').click();true`);
  await until(`!!document.getElementById('lim0')`, 5000, 'limits dialog again');
  const lim = parseFloat(String(await js(`document.getElementById('lim0').value`)).replace(/[^0-9.]/g, ''));
  await js(`document.getElementById('dlg').close();true`); await wait(200);
  if (Math.abs(lim - 15000) > 1) problems.push('limit did not convert back to rupees: ' + lim);

  // Delete the groceries entry from Transactions.
  await js(`location.hash='transactions';true`);
  await wait(300);
  const rows0 = await js(`document.querySelectorAll('#tlist [data-del]').length`);
  await js(`[...document.querySelectorAll('#tlist tr')].find(r=>/Groceries/.test(r.innerText)).querySelector('[data-del]').click();true`);
  await until(`document.getElementById('dlg').open`, 3000, 'delete question');
  await js(`document.getElementById('dlgok').click();true`);
  await until(`document.querySelectorAll('#tlist [data-del]').length===${rows0 - 1}`, 8000, 'row deleted');

  // A made-up account id gets no answer.
  const other = await js(`window.ftNative.call('AAAAAAAAAAAA','get_values',{range:'Spending!A1:G5'}).then(r=>JSON.stringify(r))`);
  if (!/"ok":false/.test(other)) problems.push('a made-up account id was answered: ' + other.slice(0, 120));

  // Excel import from Settings: the salary already logged must be spotted.
  await js(`location.hash='preferences';true`);
  await setFile('#xfile', 'old-expense-log.xlsx', await xlsxFixture(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await until(`!!document.getElementById('xgo')||/Nothing to bring in/.test(document.getElementById('dlgb').textContent)`, 20000, 'import dialog');
  await shot('08-import');
  const dlg = flat(await js(`document.getElementById('dlgb').innerText`));
  if (!/Expenses/.test(dlg) || !/Income/.test(dlg)) problems.push('import dialog did not list both tabs');
  if (!/1 already in your tracker/.test(dlg)) problems.push('import did not spot the salary that is already logged: ' + dlg);
  await js(`document.getElementById('xgo').click();true`);
  await until(`!document.getElementById('dlg').open`, 15000, 'import done');
  await saved('reload after import');

  // Bank statements: CSV and PDF go through the review screen.
  await js(`location.hash='statements';true`);
  await setFile('#sfile', 'sample-statement.csv', csvFixture(), 'text/csv');
  await until(`!document.getElementById('review').hidden`, 15000, 'csv review'); /*dbg*/
  await shot('09-statement-review');
  await js(`document.getElementById('rv-cancel').click();true`);
  await wait(300);
  await setFile('#sfile', 'bank-statement.csv', bankCsvFixture(), 'text/csv');
  await until(`!document.getElementById('review').hidden`, 15000, 'bank review');
  // The file names no bank, so a new account is offered; attach it to the existing one instead.
  if (await js(`document.getElementById('rv-to').value`) !== '__new') problems.push('a statement with no bank name was matched to an account');
  await js(`{const t=document.getElementById('rv-to');t.value='Sample savings';t.dispatchEvent(new Event('change',{bubbles:true}))}true`);
  await until(`/Sample savings/.test(document.getElementById('rv-h').textContent)`, 5000, 'attach to existing account');
  await shot('09b-bank-review');
  const kinds = await js(`JSON.stringify([...document.querySelectorAll('#rv-tbl select.ra')].map(s=>s.value))`);
  if (kinds !== JSON.stringify(['spend', 'inv', 'bill', 'move', 'income'])) problems.push('bank statement lines were sorted wrongly: ' + kinds);
  await js(`document.getElementById('rv-go').click();true`);
  await until(`document.getElementById('dlg').open`, 5000, 'bank statement question');
  await shot('09c-bank-confirm');
  await js(`document.getElementById('dlgok').click();true`);
  await until(`document.getElementById('review').hidden`, 15000, 'bank statement added');
  await saved('reload after bank statement');
  await setFile('#sfile', 'sample-statement.pdf', pdfFixture(), 'application/pdf');
  await until(`!document.getElementById('review').hidden||/No transactions|couldn't/.test(document.getElementById('sstatus').textContent)`, 30000, 'pdf review');
  const pdfState = await js(`document.getElementById('review').hidden?document.getElementById('sstatus').textContent:document.getElementById('rv-tbl').innerText`);
  if (!/GROCER/i.test(pdfState)) problems.push('PDF statement was not read: ' + pdfState.slice(0, 200));
  await js(`document.getElementById('rv-cancel')&&document.getElementById('rv-cancel').click();true`);

  // The Excel copy and the encrypted backup in the chosen folder.
  const xl = path.join(FOLDER, 'Finance Tracker - Personal.xlsx');
  if (fs.existsSync(xl)) fs.unlinkSync(xl);
  await js(`location.hash='preferences';document.getElementById('b-excel').click();true`);
  const t0 = Date.now(); while (!fs.existsSync(xl) && Date.now() - t0 < 20000) await wait(300);
  await wait(1500);
  if (!fs.existsSync(xl)) problems.push('Excel copy was not saved: ' + fs.readdirSync(FOLDER).join(', '));
  else {
    const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(xl);
    const ws = wb.getWorksheet('Spending'); const names = []; ws.eachRow((r, n) => { if (n > 1) names.push(String(r.getCell(2).value)); });
    console.log('Excel copy, Spending:', names.filter(n => n !== 'null').join(' | '));
    if (!names.includes('Lunch with team') || names.includes('Groceries') || !names.includes('Movie tickets')) problems.push('Excel copy does not match the tracker');
    const tabs = wb.worksheets.map(w => w.name).join(',');
    if (tabs !== 'Dashboard,Monthly summary,Spending,Income,Credit card,Investments,Accounts,Categories,How to use') problems.push('Excel copy tabs: ' + tabs);
    const zip = await require('jszip').loadAsync(fs.readFileSync(xl));
    if (Object.keys(zip.files).filter(n => /^xl\/charts\/chart\d+\.xml$/.test(n)).length !== 4) problems.push('Excel copy has no Dashboard charts');
    fs.copyFileSync(xl, path.join(OUT, 'excel-copy-sample.xlsx'));
    const all = []; wb.eachSheet(w => w.eachRow(r => r.eachCell(c => { if (typeof c.value === 'string') all.push(c.value); })));
    if (/okaxis|123456789012|4111|998877665544/.test(all.join(' '))) problems.push('statement numbers or UPI ids were saved: ' + all.filter(t => /okaxis|1234|4111|9988/.test(t)).join(' | '));
    const col = (tab, c, from) => { const out = []; wb.getWorksheet(tab).eachRow((r, n) => { if (n >= from) out.push(r.getCell(c).value); }); return out; };
    if (!col('Spending', 2, 2).some(v => /BAKERY EXAMPLE/.test(String(v)))) problems.push('bank statement spending missing from Spending');
    if (!col('Investments', 4, 2).includes(3000)) problems.push('SIP from the bank statement missing from Investments');
    if (!col('Credit card', 2, 17).includes(1500)) problems.push('card bill from the bank statement missing from Credit card');
    if (!col('Income', 3, 2).includes(50000)) problems.push('salary from the bank statement missing from Income');
    if (!col('Accounts', 4, 15).includes(700)) problems.push('cash withdrawal missing from transfers on Accounts');
    const d = ws.getRow(2).getCell(1).value, a = ws.getRow(2).getCell(4).value;
    if (!(d instanceof Date) || typeof a !== 'number') problems.push('Excel copy dates or amounts are not real dates and numbers');
  }
  await setFile('#xfile', 'layout.xlsx', await layoutFixture(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await until(`!!document.getElementById('xgo')`, 20000, 'layout import dialog');
  await shot('08b-import-layout');
  const ld = flat(await js(`document.getElementById('dlgb').innerText`));
  if (!/Bank accounts/.test(ld) || !/Dubai wallet/.test(ld) || !/Transfers between your accounts/.test(ld)) problems.push('layout import did not offer the accounts and transfers: ' + ld.slice(0, 400));
  if (/Dashboard|Monthly summary/.test(ld)) problems.push('layout import offered the dashboard tabs as entries');
  await js(`document.getElementById('xgo').click();true`);
  await until(`!document.getElementById('dlg').open`, 20000, 'layout import done');
  await saved('reload after layout import');
  {
    const m0 = fs.statSync(xl).mtimeMs;
    await js(`location.hash='preferences';document.getElementById('b-excel').click();true`);
    const t1 = Date.now(); while (fs.statSync(xl).mtimeMs === m0 && Date.now() - t1 < 20000) await wait(300);
    await wait(1500);
    const wb2 = new ExcelJS.Workbook(); await wb2.xlsx.readFile(xl);
    const acc = []; wb2.getWorksheet('Accounts').eachRow(r => acc.push([r.getCell(1).value, r.getCell(14).value]));
    const sp = []; wb2.getWorksheet('Spending').eachRow(r => sp.push([r.getCell(2).value, r.getCell(8).value]));
    if (!acc.some(r => r[0] === 'Dubai wallet' && r[1] === 'AED')) problems.push('layout import did not add the AED wallet: ' + JSON.stringify(acc.slice(0, 12)));
    if (!acc.some(r => r[0] && r[0] instanceof Date) && !acc.some(r => String(r[0]).includes('Sample savings'))) problems.push('accounts tab looks empty');
    if (!sp.some(r => r[0] === 'Dubai taxi' && r[1] === 'AED')) problems.push('layout import did not add the taxi in AED');
    if (wb2.getWorksheet('Categories').getCell('L3').value !== 90) problems.push('layout import changed the USD rate although limits were set: ' + wb2.getWorksheet('Categories').getCell('L3').value);
    const tr = flat(await js(`document.getElementById('moves')?document.getElementById('moves').innerText:''`));
    if (!/Dubai wallet/.test(tr)) problems.push('transfer to the wallet not shown on Accounts');
  }
  const bk = path.join(FOLDER, 'Finance Tracker backup.ftbackup');
  if (!fs.existsSync(bk)) problems.push('backup file was not saved');
  else if (/Lunch with team|Sample savings/.test(fs.readFileSync(bk, 'utf8'))) problems.push('backup file is readable');
  for (const f of fs.readdirSync(path.join(USER, 'data'))) if (/Lunch with team|Sample savings/.test(fs.readFileSync(path.join(USER, 'data', f), 'latin1'))) problems.push('data file is readable: ' + f);
  await js(`document.getElementById('bsum').scrollIntoView({block:'center'});true`);
  await shot('10-settings-backup');

  // Close the account, then open it again from the list.
  await js(`document.getElementById('lockbtn').click();true`);
  await until(`!document.getElementById('auth').hidden && !!document.querySelector('.prow')`, 5000, 'account list');
  await shot('11-account-list');
  await js(`document.querySelector('.prow').click();true`);
  await until(`!document.getElementById('app').hidden && document.getElementById('sync').textContent.includes('Saved on this computer')`, 8000, 'reopen');

  // Dark mode screenshot of the dashboard
  await js(`location.hash='dashboard';document.documentElement.dataset.mode='dark';scrollTo(0,0);document.querySelectorAll('main,#main').forEach(m=>m.scrollTop=0);true`);
  await shot('12-dashboard-dark');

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
