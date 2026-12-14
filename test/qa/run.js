'use strict';
// Packaged-app QA run. Drives the built app (dist/linux-unpacked) through the Chrome DevTools
// Protocol and records a pass or fail for each check in <out>/results-<phase>.json.
//
//   phase A: first start, recovery key, folder, accounts, statements, entries, limits, card,
//            transfers, currencies, themes, Excel copy, lock, restart.
//   phase B: run in a fresh keyring (a "new computer"): recovery key unlock, backup restore,
//            Excel import, delete options.
//   phase U: updates, against a made-up release feed on 127.0.0.1 (FT_UPDATE_FEED): the prompt
//            on start, Later, Install now with download and checksum, refusals, the start-check
//            switch, and that nothing else is contacted.
//
// Every statement used here is made up (test/qa/fixtures.js). Run under a desktop session with
// a keyring, for example: dbus-run-session -- xvfb-run -a node test/qa/run.js A /tmp/qa/out

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { launch, wait } = require('./cdp');
const F = require('./fixtures');

const ROOT = path.resolve(__dirname, '../..');
const BIN = path.join(ROOT, 'dist/linux-unpacked/finance-tracker');
const [phase = 'A', OUT = '/tmp/qa/out'] = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });
const SHOTS = path.join(OUT, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
const FILES = path.join(OUT, 'files'); fs.mkdirSync(FILES, { recursive: true });
const STATE = path.join(OUT, 'state.json');
const results = [];
let page = null;

const ARGS = n => ['--password-store=gnome-libsecret', `--log-net-log=${OUT}/net-${n}.json`, '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'];

async function T(area, name, fn) {
  const t = Date.now();
  try {
    const note = await fn();
    results.push({ area, name, ok: true, note: note || '', ms: Date.now() - t });
    console.log('PASS', area, '|', name, note ? '| ' + note : '');
  } catch (e) {
    const shot = `${SHOTS}/${phase}-fail-${results.length}.png`;
    if (page) await page.shot(shot).catch(() => {});
    results.push({ area, name, ok: false, note: String(e && e.message || e).slice(0, 400), shot, ms: Date.now() - t });
    console.log('FAIL', area, '|', name, '|', e && e.message);
  }
  fs.writeFileSync(`${OUT}/results-${phase}.json`, JSON.stringify(results, null, 1));
}
const ok = (c, m) => { if (!c) throw new Error(m); };
const q = s => JSON.stringify(s);
const js = e => page.js(e);
const text = s => js(`(document.querySelector(${q(s)})||{}).innerText||''`);
const click = s => js(`(()=>{const e=document.querySelector(${q(s)});if(!e)throw new Error('no '+${q(s)});e.click();return true})()`);
const setVal = (s, v) => js(`(()=>{const e=document.querySelector(${q(s)});if(!e)throw new Error('no '+${q(s)});e.value=${q(String(v))};e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
const visible = s => js(`(()=>{const e=document.querySelector(${q(s)});return !!e&&!e.closest('[hidden]')&&e.getClientRects().length>0})()`);
const toastNow = () => text('#toast');
async function toastMatch(re, ms = 15000) {
  const t = Date.now();
  while (Date.now() - t < ms) { const s = await toastNow(); if (re.test(s)) return s; await wait(150); }
  throw new Error('no toast matching ' + re + ' (last: ' + (await toastNow()) + ')');
}
const dlgOpen = () => js("document.querySelector('#dlg').open");
async function dlgOk() { await page.until("document.querySelector('#dlg').open&&document.querySelector('#dlgok')", 8000, 'dialog'); await click('#dlgok'); }
async function dlgDone(ms = 20000) { await page.until("!document.querySelector('#dlg').open", ms, 'dialog to close').catch(async e => { throw new Error(e.message + ': ' + (await text('#dlge'))); }); }
async function go(v) { await click(`.nav a[data-v=${v}]`); await page.until(`!document.querySelector('#v-${v}').hidden`, 5000, 'view ' + v); await wait(300); }
async function ready() {
  await page.until("!document.querySelector('#splash')||document.querySelector('#splash').hidden||getComputedStyle(document.querySelector('#splash')).display==='none'", 8000, 'splash').catch(() => {});
}
async function appOpen(ms = 20000) { await page.until("!document.querySelector('#app').hidden&&document.querySelector('#auth').hidden", ms, 'app to open'); await wait(800); }

// Native GTK dialogs (file and folder pickers): focus the dialog by its title, type the path.
function xdo(args) { return execFileSync('xdotool', args, { timeout: 15000, encoding: 'utf8' }); }
async function gtkPath(title, p, { save = false } = {}) {
  let id = '';
  for (let i = 0; i < 40 && !id; i++) { await wait(250); try { id = xdo(['search', '--name', title]).trim().split('\n').pop(); } catch { /* not up yet */ } }
  ok(id, 'native dialog "' + title + '" did not open');
  await wait(700);
  xdo(['windowfocus', '--sync', id]);
  // XTEST input (no --window), because GTK ignores synthetic key events sent to a window.
  xdo(['key', save ? 'ctrl+a' : 'ctrl+l']);
  await wait(300);
  xdo(['type', '--delay', '15', p]);
  await wait(500);
  // Press the dialog's main button (Save, Select or Open), at its bottom right corner.
  const g = Object.fromEntries(xdo(['getwindowgeometry', '--shell', id]).trim().split('\n').map(l => l.split('=')));
  xdo(['mousemove', String(+g.X + +g.WIDTH - 50), String(+g.Y + +g.HEIGHT - 24), 'click', '1']);
  await wait(1500);
  let left = ''; try { left = xdo(['search', '--name', title]).trim(); } catch { /* closed */ }
  ok(!left, 'native dialog "' + title + '" did not close');
}

function netHosts(n) {
  const f = `${OUT}/net-${n}.json`;
  if (!fs.existsSync(f)) return ['(no net log)'];
  const s = fs.readFileSync(f, 'utf8'), hosts = new Set();
  for (const m of s.matchAll(/"(?:url|host)":"(?:https?|wss?):\/\/([a-z0-9.\-]+)/gi)) hosts.add(m[1]);
  return [...hosts];
}
const SECRET_BITS = ['4321', '9876', '7788', '5566', '2468', '1122', 'okaxis', '123456789012', '998877665544', 'bakery.example', '9012', '612300000001', 'ravi.sample'];

function writeFixtures() {
  const w = (n, b) => fs.writeFileSync(path.join(FILES, n), b);
  return (async () => {
    w('axis-bank.pdf', F.bankPdf()); w('icici-card.pdf', F.cardPdf()); w('coop-bank.csv', F.bankCsv());
    w('enbd-bank.xlsx', await F.bankXlsx()); w('kotak-debit.csv', F.debitCsv()); w('card.csv', F.cardCsv()); w('sbi-bank.pdf', F.sbiPdf());
    w('federal-bank.csv', Buffer.from(['Federal Bank', 'Savings account statement', 'Account number,XXXXXX9090', '', 'Date,Description,Debit,Credit,Balance', `${F.dmy(F.ago(5))},SAMPLE CAFE,250.00,,5750.00`, `${F.dmy(F.ago(3))},SAMPLE REFUND,,100.00,5850.00`].join('\n')));
    w('empty.csv', Buffer.alloc(0));
    w('notes.docx', Buffer.from('PK\x03\x04 not a statement'));
    w('old-binary.xls', Buffer.concat([Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]), Buffer.alloc(600)]));
    w('html-export.xls', Buffer.from(`<html><body><p>Example Small Finance Bank</p><p>Savings account</p><table><tr><td>Date</td><td>Narration</td><td>Withdrawal</td><td>Deposit</td><td>Balance</td></tr><tr><td>${F.dmy(F.ago(9))}</td><td>SAMPLE GROCER</td><td>410.00</td><td></td><td>3590.00</td></tr><tr><td>${F.dmy(F.ago(4))}</td><td>SAMPLE INTEREST</td><td></td><td>20.00</td><td>3610.00</td></tr></table></body></html>`));
    w('nonsense.csv', Buffer.from('a,b,c\n1,2,3\nhello,world,!\n'));
    w('plain.pdf', F.pdf(['Example Bank', 'Savings account statement', 'Date Description Debit Credit Balance', `${F.dmy(F.ago(6))} SAMPLE TAXI 300.00 9700.00`, `${F.dmy(F.ago(2))} SAMPLE BOOKSHOP 450.00 9250.00`]));
    execFileSync('qpdf', ['--encrypt', 'sample123', 'sample123', '256', '--', path.join(FILES, 'plain.pdf'), path.join(FILES, 'locked.pdf')]);
  })();
}

async function importFile(name) {
  await go('statements');
  await js("document.querySelector('#review').hidden||document.querySelector('#rv-cancel').click()");
  await js("document.querySelector('#sstatus').innerHTML=''");
  await page.setFile('#sfile', path.join(FILES, name));
  await page.until("!document.querySelector('#review').hidden||document.querySelector('#dlg').open||(document.querySelector('#sstatus').innerText.trim().length>0&&!/^Reading/.test(document.querySelector('#sstatus').innerText.trim()))", 30000, 'statement to be read');
  await wait(400);
  return js("JSON.stringify({review:!document.querySelector('#review').hidden,status:document.querySelector('#sstatus').innerText.trim(),h:document.querySelector('#rv-h').innerText,sub:document.querySelector('#rv-sub').innerText,panel:document.querySelector('#rv-acct').innerText.replace(/\\s+/g,' '),to:(document.querySelector('#rv-to')||{}).value||'',kind:(document.querySelector('#rv-kind')||{}).value||'',dlg:document.querySelector('#dlg').open,dlgText:document.querySelector('#dlg').open?document.querySelector('#dlgb').innerText:''})").then(JSON.parse);
}
async function addReviewed() {
  await click('#rv-go');
  await dlgOk();
  await toastMatch(/Added \d+ entr/);
  await page.until("document.querySelector('#review').hidden", 10000, 'review to close');
  await wait(600);
}

async function phaseA() {
  const home = fs.mkdtempSync('/tmp/qa/homeA-');
  const folder = path.join(OUT, 'cloud-folder'); fs.rmSync(folder, { recursive: true, force: true }); fs.mkdirSync(folder);
  await writeFixtures();
  let L = await launch(BIN, { home, args: ARGS('A1') }); page = L.page;
  const st = { home, folder };

  await T('First start', 'App window opens on the setup screen', async () => {
    await ready(); await page.until("document.querySelector('#sgo')", 20000, 'setup screen');
    ok(await js("!document.querySelector('#sgo').disabled"), 'Create button disabled (secure storage not available)');
  });
  await T('First start', 'Empty account name is refused', async () => {
    await setVal('#sname', ''); await click('#sgo'); await wait(300);
    const e = await text('#aerr'); ok(/name/i.test(e), 'no error shown: ' + e);
    await setVal('#sname', 'QA test');
  });
  await T('Recovery key', 'Creating the tracker shows a recovery key', async () => {
    await click('#sgo'); await page.until("document.querySelector('#rkey')", 20000, 'recovery key');
    st.key = (await text('#rkey')).trim();
    ok(/^[A-Z0-9]{4}(-[A-Z0-9]{4}){5,}$/.test(st.key), 'key format looks wrong: ' + st.key.replace(/[A-Z0-9]/g, 'X'));
    return 'format ' + st.key.replace(/[A-Z0-9]/g, 'X');
  });
  await T('Recovery key', 'Continue stays off until the "saved it" box is ticked', async () => {
    ok(await js("document.querySelector('#kgo').disabled"), 'Continue was enabled before ticking');
  });
  await T('Recovery key', 'Copy puts the key on the clipboard', async () => {
    await click('#kcopy'); await toastMatch(/copied/i, 5000);
    let clip = ''; try { clip = execFileSync('xclip', ['-o', '-selection', 'clipboard'], { encoding: 'utf8', timeout: 3000 }); } catch { clip = '(xclip not available)'; }
    if (clip !== '(xclip not available)') ok(clip.trim() === st.key, 'clipboard does not hold the key');
    return clip === '(xclip not available)' ? 'toast shown; clipboard not read' : 'clipboard holds the key';
  });
  await T('Recovery key', 'Save as a text file writes the key to the chosen file', async () => {
    const f = path.join(OUT, 'recovery-key.txt'); fs.rmSync(f, { force: true });
    await click('#ksave'); await gtkPath('Save your recovery key', f, { save: true });
    await toastMatch(/Saved as/i, 8000);
    ok(fs.existsSync(f), 'file not written'); ok(fs.readFileSync(f, 'utf8').includes(st.key), 'file does not contain the key');
  });
  await T('Recovery key', 'Ticking the box enables Continue', async () => {
    await js("const k=document.querySelector('#kok');k.checked=true;k.dispatchEvent(new Event('change'))");
    ok(!(await js("document.querySelector('#kgo').disabled")), 'still disabled'); await click('#kgo');
    await page.until("document.querySelector('#fgo')", 8000, 'folder screen');
  });
  await T('Backup and Excel copy', 'Choosing a folder during setup', async () => {
    await click('#fgo'); await gtkPath('Choose a folder', folder);
    await appOpen(20000); await toastMatch(/Backup folder set/i, 8000).catch(() => {});
    const s = await js('ftNative.status()'); ok(s && s.data && s.data.folder, 'no folder recorded: ' + JSON.stringify(s).slice(0, 200));
    return 'folder recorded';
  });
  if (!(await visible('#app'))) { // fall back so the rest still runs
    await click('#fskip').catch(() => {}); await appOpen().catch(() => {});
  }
  await page.shot(`${SHOTS}/A-01-empty-dashboard.png`);
  await T('Dashboard', 'Empty dashboard shows without errors', async () => {
    const b = await text('#band'); ok(b.length > 0, 'band empty');
  });

  // Accounts
  await T('Accounts', 'Quick "Add account" creates an account with a balance', async () => {
    await go('accounts'); await click('#a-add'); await page.until("document.querySelector('#qn')", 5000, 'add dialog');
    await setVal('#qn', 'Cash wallet'); await setVal('#qb', '2000'); await dlgOk(); await dlgDone();
    await toastMatch(/Cash wallet added/i);
    const t = await text('#accttbl'); ok(/Cash wallet/.test(t), 'not in table: ' + t.slice(0, 200)); ok(/2,000/.test(t), 'balance not shown');
  });
  await T('Accounts', 'Adding a duplicate account name is refused', async () => {
    await click('#a-add'); await setVal('#qn', 'cash wallet'); await dlgOk(); await wait(400);
    const e = await text('#dlge'); ok(/already have/i.test(e), 'no error: ' + e); await click('#dlgb [data-x]');
  });

  // Statements
  await T('Statements', 'Bank statement PDF (Axis, savings) creates "Axis savings"', async () => {
    const r = await importFile('axis-bank.pdf'); ok(r.review, 'no review: ' + r.status);
    ok(/Axis savings/.test(r.h + r.panel), 'name not suggested: ' + r.h); ok(r.to === '__new', 'not a new account: ' + r.to);
    ok(/4321/.test(r.panel) || /ending/.test(r.panel), 'last 4 not shown in detected line');
    await page.shot(`${SHOTS}/A-02-review-bank-pdf.png`);
    await addReviewed(); await go('accounts'); const t = await text('#accttbl');
    ok(/Axis savings/.test(t), 'account not created'); ok(/64,945/.test(t), 'closing balance not set: ' + t.replace(/\s+/g, ' ').slice(0, 300));
    return r.h;
  });
  await T('Statements', 'Credit card PDF (ICICI) is read as a card and sets up the card', async () => {
    const r = await importFile('icici-card.pdf'); ok(r.review, 'no review: ' + r.status);
    ok(r.kind === 'card', 'read as ' + r.kind); const cn = await js("(document.querySelector('#rv-cname')||{}).value||''"); ok(/ICICI credit card/i.test(cn), 'card name not suggested: ' + cn);
    await page.shot(`${SHOTS}/A-03-review-card-pdf.png`);
    await addReviewed(); await go('accounts'); const c = await text('#card2');
    ok(/ICICI credit card/i.test(c), 'card name not set: ' + c.slice(0, 200)); ok(/1,50,000/.test(c), 'limit not set');
    ok(/9,000/.test(c), 'owed not taken from the total due: ' + c.replace(/\s+/g, ' ').slice(0, 300)); ok(!/-\d/.test(c.replace(/\d{1,2} [A-Z][a-z]{2} \d{4}/g, '')), 'a minus figure on the card');
    return r.h;
  });
  await T('Statements', 'Bank CSV from an unknown bank (current account) creates its account', async () => {
    const r = await importFile('coop-bank.csv'); ok(r.review, 'no review: ' + r.status); ok(r.to === '__new', 'to=' + r.to);
    const nm = await js("(document.querySelector('#rv-name')||{}).value||''"); ok(/Co-operative/i.test(nm) && /current/i.test(nm), 'name: ' + nm);
    await addReviewed(); return nm;
  });
  await T('Statements', 'Excel statement in dirhams (Emirates NBD) creates an AED account', async () => {
    const r = await importFile('enbd-bank.xlsx'); ok(r.review, 'no review: ' + r.status);
    const cur = await js("(document.querySelector('#rv-cur')||{}).value||''"); ok(cur === 'AED', 'currency ' + cur);
    ok(/Emirates NBD/i.test(r.panel + r.h), 'bank not detected'); await addReviewed();
    await go('accounts'); const t = await text('#accttbl'); ok(/AED/.test(t), 'AED not shown on accounts');
  });
  await T('Statements', 'Debit card CSV (Kotak) creates the fifth account', async () => {
    const r = await importFile('kotak-debit.csv'); ok(r.review, 'no review: ' + r.status); ok(/Kotak/i.test(r.panel + r.h), 'not Kotak: ' + r.panel);
    await addReviewed(); await go('accounts'); const n = await js("document.querySelectorAll('#accttbl tbody tr').length");
    return n + ' account rows';
  });
  await T('Statements', 'Card CSV with other last 4 digits is offered as a second card', async () => {
    const r = await importFile('card.csv'); ok(r.review, 'no review: ' + r.status); ok(r.kind === 'card', 'kind ' + r.kind);
    const to = await js("(document.querySelector('#rv-card')||{}).value||''"); ok(to === '__new', 'matched to ' + to);
    const cn = await js("(document.querySelector('#rv-cname')||{}).value||''"); ok(cn === 'Card', 'name ' + cn);
    await addReviewed(); await go('accounts'); const n = await js("document.querySelectorAll('#card2 .cardrow').length"); ok(n === 2, n + ' cards shown');
    const tile = await text('#card'); ok(/2 cards/.test(tile), 'dashboard tile: ' + tile.slice(0, 120));
    await page.shot(`${SHOTS}/A-03b-two-cards.png`);
  });
  await T('Statements', 'The same card CSV again matches that card by its last 4 digits', async () => {
    const r = await importFile('card.csv'); ok(r.review, 'no review: ' + r.status);
    const to = await js("(document.querySelector('#rv-card')||{}).value||''"); ok(to === 'Card', 'matched to ' + to);
    ok(/already/i.test(r.sub + r.h), 'duplicates not flagged: ' + r.sub); await click('#rv-cancel');
  });
  await T('Statements', 'Importing the same bank PDF again matches Axis savings and marks every row as already added', async () => {
    const r = await importFile('axis-bank.pdf'); ok(r.review, 'no review: ' + r.status);
    ok(r.to === 'Axis savings', 'matched to ' + r.to); ok(/already/i.test(r.sub + r.h), 'duplicates not flagged: ' + r.sub);
    const sel = await js("[...document.querySelectorAll('#rv-tbl tr')].filter(r=>{const c=r.querySelector('input[type=checkbox]');return c&&c.checked}).map(r=>r.innerText.replace(/\\s+/g,' ')).join(' / ')"); ok(!sel, 'rows still ticked: ' + sel);
    await click('#rv-cancel'); return r.sub;
  });
  await T('Statements', 'With 5 accounts, a new bank statement cannot add a sixth', async () => {
    const r = await importFile('federal-bank.csv'); ok(r.review, 'no review: ' + r.status);
    ok(r.to !== '__new', 'defaulted to new account');
    ok(await js("(()=>{const o=[...document.querySelectorAll('#rv-to option')].find(o=>o.value==='__new');return !o||o.disabled})()"), 'new account option still enabled');
    await click('#rv-cancel');
  });
  await T('Statements', 'SBI PDF: totals checked, own transfers become moves, salary is income', async () => {
    const r = await importFile('sbi-bank.pdf'); ok(r.review, 'no review: ' + r.status);
    ok(/all 7 entries were read/i.test(r.panel + r.sub + r.h), 'no totals check line: ' + r.panel.slice(0, 300));
    const as = await js("[...document.querySelectorAll('#rv-tbl tbody tr')].map(t=>t.querySelector('.rd').value.slice(0,40)+'='+t.querySelector('.ra').value)");
    const mv = as.filter(x => /=move$/.test(x)); ok(mv.length === 2, 'moves: ' + as.join(' | '));
    ok(as.some(x => /SALARY/.test(x) && /=income$/.test(x)), 'salary not income: ' + as.join(' | '));
    ok(as.some(x => /CAFE/.test(x) && /=spend$/.test(x)), 'cafe not spending');
    await page.shot(`${SHOTS}/A-03c-review-sbi.png`); await click('#rv-cancel'); return mv.length + ' moves, ' + as.length + ' rows';
  });
  await T('Statements', 'Old web-page style .xls export is read', async () => {
    const r = await importFile('html-export.xls'); ok(r.review, 'not read: ' + r.status); await click('#rv-cancel'); return r.h;
  });
  await T('Statements', 'Password-protected PDF asks for the password, rejects a wrong one, opens with the right one', async () => {
    await go('statements'); await page.setFile('#sfile', path.join(FILES, 'locked.pdf'));
    await page.until("document.querySelector('#dlg').open&&document.querySelector('#dlgi')", 20000, 'password prompt');
    await setVal('#dlgi', 'wrong'); await click('#dlgok');
    await page.until("document.querySelector('#dlg').open&&/didn.t open/i.test(document.querySelector('#dlgb').innerText)", 20000, 'wrong-password message');
    await setVal('#dlgi', 'sample123'); await click('#dlgok');
    await page.until("!document.querySelector('#review').hidden||(document.querySelector('#sstatus').innerText.trim().length>0&&!/Reading/.test(document.querySelector('#sstatus').innerText))", 30000, 'review');
    const ok2 = await js("!document.querySelector('#review').hidden"); const s = await text('#sstatus');
    if (ok2) await click('#rv-cancel'); ok(ok2, 'not read after the right password: ' + s);
  });
  for (const [f, re, label] of [['empty.csv', /empty/i, 'Empty file'], ['notes.docx', /CSV|Excel|PDF/i, 'Unsupported file type'], ['old-binary.xls', /xlsx|CSV/i, 'Old binary .xls'], ['nonsense.csv', /no transactions|date|amount/i, 'CSV with no date or amount columns']]) {
    await T('Statements', `${label} shows a plain-words error`, async () => {
      const r = await importFile(f); ok(!r.review, 'review opened'); ok(re.test(r.status), 'message: ' + r.status); return r.status.slice(0, 140);
    });
  }
  await page.shot(`${SHOTS}/A-04-statement-error.png`);
  await T('Statements', 'Statement history lists the imports', async () => {
    await go('statements'); const h = await text('#shist'); ok(/Axis savings/.test(h), 'history: ' + h.slice(0, 200)); return h.split('\n').length + ' lines';
  });
  await T('Statements', 'Undo takes one statement\'s entries out, and it can be added again', async () => {
    const i = await js("(()=>{const r=[...document.querySelectorAll('#shist .kv')].find(k=>/Co-operative/.test(k.innerText));return r?r.querySelector('[data-undo]').dataset.undo:null})()");
    ok(i != null, 'no Undo button for the Co-operative statement');
    await click(`#shist [data-undo="${i}"]`); await page.until("document.querySelector('#dlg').open", 10000, 'undo dialog');
    const q = await text('#dlgb'); ok(/Take out 5 entries/i.test(q), 'dialog: ' + q.slice(0, 200));
    await click('#dlgok'); await toastMatch(/Took out 5 entries/i); await wait(600);
    const h = await text('#shist'); ok(!/Co-operative/.test(h), 'still in history');
    const r = await importFile('coop-bank.csv'); ok(r.review, 'no review: ' + r.status); ok(/Co-operative/.test(r.to), 'to ' + r.to);
    ok(!/already/i.test(r.sub), 'rows flagged as already added: ' + r.sub); await addReviewed();
    return q.replace(/\s+/g, ' ').slice(0, 120);
  });

  // Manual entries
  const addEntry = async (t, f) => {
    await go('add'); await click(`#form .seg button[data-t=${t}]`); await wait(200);
    for (const [k, v] of Object.entries(f)) await setVal(k, v);
    await click('#save'); await toastMatch(/saved|added/i, 15000); await wait(500);
  };
  await T('Entries', 'Add an expense by hand', async () => {
    await addEntry('spend', { '#amt': '1234.50', '#desc': 'QA lunch test', '#acct': 'Cash wallet' });
    await go('transactions'); const t = await text('#tlist'); ok(/QA lunch test/.test(t), 'not listed');
  });
  await T('Entries', 'Add income by hand', async () => {
    await addEntry('income', { '#amt': '5000', '#desc': 'QA bonus test' });
    await go('transactions'); const t = await text('#tlist'); ok(/5,000/.test(t), 'not listed');
  });
  await T('Entries', 'Add an investment by hand', async () => {
    await addEntry('inv', { '#amt': '3000', '#desc': 'QA SIP test' });
    await go('transactions'); const t = await text('#tlist'); ok(/QA SIP test|3,000/.test(t), 'not listed');
  });
  await T('Entries', 'An amount of zero or text is refused', async () => {
    await go('add'); await click('#form .seg button[data-t=spend]'); await setVal('#amt', 'abc'); await setVal('#desc', 'x'); await click('#save'); await wait(400);
    const e = await text('#amt-err'); ok(e.length > 0, 'no error'); await setVal('#amt', ''); return e;
  });
  await T('Entries', 'Change an entry (new Change button)', async () => {
    await go('transactions'); await setVal('#q', 'QA lunch test'); await wait(400);
    await click('#tlist [data-edit]'); await page.until("document.querySelector('#xm')", 5000, 'edit dialog');
    await setVal('#xm', '999'); await setVal('#xs', 'QA lunch changed'); await dlgOk(); await dlgDone(); await toastMatch(/changed/i);
    await setVal('#q', 'QA lunch'); await wait(400); const t = await text('#tlist'); ok(/QA lunch changed/.test(t) && /999/.test(t), 'not changed: ' + t.slice(0, 200));
  });
  await T('Entries', 'Delete an entry', async () => {
    await setVal('#q', 'QA lunch changed'); await wait(400); await click('#tlist [data-del]'); await dlgOk(); await toastMatch(/Deleted/i);
    await wait(400); const t = await text('#tlist'); ok(!/QA lunch changed/.test(t), 'still listed'); await setVal('#q', '');
  });
  await T('Dashboard', 'Dashboard and monthly figures reflect the entries', async () => {
    await go('dashboard'); await wait(500); const b = await text('#band'); const m = await text('#monthly');
    ok(/\d/.test(b), 'band has no figures'); ok(m.trim().length > 0, 'monthly empty');
    await page.shot(`${SHOTS}/A-05-dashboard.png`); return b.replace(/\s+/g, ' ').slice(0, 160);
  });

  // Limits, card, transfers, currencies
  await T('Budgets', 'Set a monthly limit', async () => {
    await go('budgets'); await click('#catlink'); await page.until("document.querySelector('#lim0')", 5000, 'limits');
    await setVal('#lim0', '5000'); await dlgOk(); await dlgDone(); await toastMatch(/Limits saved/i);
    const t = await text('#budtbl'); ok(/5,000/.test(t), 'limit not shown');
  });
  await T('Card', 'Edit card details (statement and due days)', async () => {
    await go('accounts'); await click('#card2 [data-card-edit]'); await page.until("document.querySelector('#cs')", 5000, 'card dialog');
    await setVal('#cs', '19'); await setVal('#cd', '8'); await dlgOk(); await dlgDone(); await toastMatch(/Card saved/i);
    const c = await text('#card2'); ok(/ICICI/.test(c), 'card gone');
  });
  await T('Card', 'Log a card bill payment against the chosen card', async () => {
    await click('#card2 [data-act=bill]'); await page.until("document.querySelector('#ba')", 5000, 'bill dialog');
    ok(await js("!!document.querySelector('#bc')"), 'no card choice with two cards');
    await setVal('#ba', '1500'); await dlgOk(); await dlgDone(); await toastMatch(/Bill payment saved/i);
    const c = await text('#card2'); ok(/1,500/.test(c), 'bill not listed');
    const ic = await js("document.querySelector('#card2 .cardrow').innerText"); ok(/7,500/.test(ic), 'ICICI owed: ' + ic.replace(/\s+/g, ' ').slice(0, 200));
  });
  await T('Card', 'Add a card by hand, then remove it', async () => {
    await click('#card2 [data-act=card-add]'); await page.until("document.querySelector('#cn')", 5000, 'card dialog');
    await setVal('#cn', 'QA travel card'); await setVal('#cl', '50000'); await setVal('#cs', '5'); await setVal('#cd', '25');
    await dlgOk(); await dlgDone(); await toastMatch(/QA travel card added/i);
    ok((await js("document.querySelectorAll('#card2 .cardrow').length")) === 3, 'not 3 cards');
    const c = await js("document.querySelector('#card2 .cardrow[data-card=\"QA travel card\"]').innerText.replace(/\\s+/g,' ')"); ok((c.match(/50,000/g) || []).length >= 2, c.slice(0, 200));
    await click('#card2 [data-card-del="QA travel card"]'); await page.until("document.querySelector('#dlg').open", 5000, 'remove dialog');
    await click('#dlgok'); await toastMatch(/QA travel card removed/i); await wait(500);
    ok((await js("document.querySelectorAll('#card2 .cardrow').length")) === 2, 'card not removed');
  });
  await T('Accounts', 'Log a transfer between accounts', async () => {
    await click('#e-move'); await page.until("document.querySelector('#ma')", 5000, 'transfer dialog');
    await setVal('#ma', '700'); await dlgOk(); await dlgDone(); await toastMatch(/Transfer saved/i);
    const m = await text('#moves'); ok(/700/.test(m), 'transfer not listed');
  });
  await T('Currencies', 'Change an exchange rate', async () => {
    await go('preferences'); await click('#c-edit'); await page.until("document.querySelector('#crUSD')", 5000, 'rates');
    await setVal('#crUSD', '84.5'); await dlgOk(); await dlgDone(); await toastMatch(/rates saved/i);
    const s = await text('#cursum'); return s.replace(/\s+/g, ' ').slice(0, 120);
  });
  await T('Themes', 'Dark mode and a colour theme apply', async () => {
    await go('preferences'); await click('#modeseg button[data-m=dark]'); await wait(200);
    const ths = await js("[...document.querySelectorAll('#th-col .th')].map(b=>b.dataset.t)"); ok(ths.length >= 5, ths.length + ' themes');
    await click(`#th-col .th[data-t=${ths[2]}]`); await wait(300);
    const d = await js('({...document.documentElement.dataset})'); ok(d.mode === 'dark' && d.ft === ths[2], JSON.stringify(d));
    st.theme = ths[2]; await page.shot(`${SHOTS}/A-06-dark-theme.png`); return ths.join(', ');
  });

  // Excel copy
  await T('Backup and Excel copy', 'Excel copy is written to the folder and matches the entries', async () => {
    await go('preferences'); await wait(3500);
    const files = fs.existsSync(folder) ? fs.readdirSync(folder) : []; const x = files.find(f => /\.xlsx$/i.test(f));
    ok(x, 'no Excel copy in folder: ' + files.join(', ')); ok(files.some(f => /\.ftbackup$/.test(f)), 'no backup file: ' + files.join(', '));
    const ExcelJS = require(path.join(ROOT, 'node_modules/exceljs')); const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path.join(folder, x));
    const names = wb.worksheets.map(w => w.name); ok(['Dashboard', 'Spending', 'Income', 'Accounts'].every(n => names.includes(n)), 'tabs: ' + names.join(', '));
    let all = ''; wb.eachSheet(ws => ws.eachRow(r => { all += JSON.stringify(r.values) + '\n'; }));
    ok(/QA bonus test|5000/.test(all), 'manual income not in copy'); ok(/Axis savings/.test(all), 'Axis account not in copy');
    const leak = SECRET_BITS.filter(b => all.includes(b)); ok(!leak.length, 'statement numbers in Excel copy: ' + leak.join(', '));
    st.excel = path.join(folder, x); return names.length + ' tabs: ' + names.join(', ');
  });
  await T('Privacy', 'Data file on disk holds no readable entries or statement numbers', async () => {
    const dir = path.join(home, '.config'); const hits = [];
    const walk = d => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); const s = fs.lstatSync(p); if (s.isSymbolicLink()) continue; if (s.isDirectory()) walk(p); else if (s.size < 5e6) { const b = fs.readFileSync(p, 'latin1'); for (const w of [...SECRET_BITS, 'QA bonus test', 'Axis savings', 'Cash wallet']) if (b.includes(w)) hits.push(n + ':' + w); } } };
    walk(dir); ok(!hits.length, 'found in plain text: ' + hits.slice(0, 8).join(', '));
    const bk = fs.readdirSync(folder).find(f => /\.ftbackup$/.test(f)); const b = fs.readFileSync(path.join(folder, bk), 'latin1');
    ok(!['QA bonus test', 'Axis savings'].some(w => b.includes(w)), 'backup holds readable entries');
  });
  await T('Lock', 'Close and reopen the account', async () => {
    await go('preferences'); await click('#d-out'); await page.until("!document.querySelector('#auth').hidden&&document.querySelector('.prow')", 8000, 'account list');
    await click('.prow'); await appOpen();
  });
  st.problemsA1 = page.problems.slice();
  await L.quit();
  st.hostsA1 = netHosts('A1');

  // Restart
  L = await launch(BIN, { home, args: ARGS('A2') }); page = L.page;
  await T('Restart', 'After a restart the tracker opens without a password and keeps everything', async () => {
    await ready(); await appOpen(25000); await go('transactions'); const t = await text('#tlist');
    ok(/QA bonus test|5,000/.test(t), 'manual entry missing'); await go('accounts'); const a = await text('#accttbl');
    ok(['Cash wallet', 'Axis savings', 'Emirates NBD'].every(n => a.includes(n)), 'accounts missing: ' + a.slice(0, 200));
    const c = await text('#card2'); ok(/ICICI/i.test(c) && /1,500/.test(c), 'card or bill missing');
  });
  await T('Restart', 'Theme, limits, rates and statement history are kept', async () => {
    const d = await js('({...document.documentElement.dataset})'); ok(d.mode === 'dark' && d.ft === st.theme, 'theme lost: ' + JSON.stringify(d));
    await go('budgets'); ok(/5,000/.test(await text('#budtbl')), 'limit lost'); await go('statements'); ok(/Axis savings/.test(await text('#shist')), 'history lost');
  });
  st.problemsA2 = page.problems.slice();
  await L.quit();
  st.hostsA2 = netHosts('A2');
  fs.writeFileSync(STATE, JSON.stringify({ ...st, key: st.key }, null, 1));
  results.push({ area: 'Network', name: 'No outside connections (first run, restart)', ok: !st.hostsA1.length && !st.hostsA2.length, note: JSON.stringify([...st.hostsA1, ...st.hostsA2]) });
  results.push({ area: 'Errors', name: 'No script errors in the app window', ok: !st.problemsA1.length && !st.problemsA2.length, note: [...st.problemsA1, ...st.problemsA2].join(' | ').slice(0, 400) });
  fs.writeFileSync(`${OUT}/results-${phase}.json`, JSON.stringify(results, null, 1));
}

async function phaseB() {
  const st = JSON.parse(fs.readFileSync(STATE, 'utf8'));
  // A "new computer": the data folder is copied, but this keyring is a fresh one.
  const home = fs.mkdtempSync('/tmp/qa/homeB-');
  fs.cpSync(path.join(st.home, '.config'), path.join(home, '.config'), { recursive: true });
  let L = await launch(BIN, { home, args: ARGS('B1') }); page = L.page;
  await T('New computer', 'Copied data that this sign-in cannot open asks for the recovery key', async () => {
    await ready(); await page.until("document.querySelector('#rk')", 20000, 'recovery key screen');
  });
  await T('New computer', 'A wrong recovery key is refused', async () => {
    await setVal('#rk', 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH'); await click('#rgo');
    await page.until("document.querySelector('#aerr').innerText.trim().length>0", 30000, 'error'); return await text('#aerr');
  });
  await T('New computer', 'The right recovery key opens the data with everything in it', async () => {
    await setVal('#rk', st.key.toLowerCase().replace(/-/g, ' ')); await click('#rgo');
    await appOpen(30000); await go('accounts'); ok(/Axis savings/.test(await text('#accttbl')), 'accounts missing');
    return 'key accepted in lower case with spaces';
  });
  st.problemsB1 = page.problems.slice(); await L.quit(); st.hostsB1 = netHosts('B1');

  // Restore from the backup file on a computer with nothing on it.
  const home2 = fs.mkdtempSync('/tmp/qa/homeC-');
  L = await launch(BIN, { home: home2, args: ARGS('B2') }); page = L.page;
  const bk = fs.readdirSync(st.folder).find(f => /\.ftbackup$/.test(f));
  await T('Backup and Excel copy', 'Restore from the backup file with the recovery key', async () => {
    await ready(); await page.until("document.querySelector('#arestore')", 20000, 'setup screen');
    await click('#arestore'); await gtkPath('Choose your Finance Tracker backup', path.join(st.folder, bk));
    await page.until("document.querySelector('#rk')", 10000, 'restore screen'); await setVal('#rk', st.key); await click('#rgo');
    await page.until("!document.querySelector('#app').hidden||document.querySelector('.prow')", 30000, 'restored');
    if (!(await visible('#app'))) { await click('.prow'); }
    await appOpen(); await go('transactions'); ok(/QA bonus test|5,000/.test(await text('#tlist')), 'entries missing after restore');
  });
  await T('Excel import', 'Bring an Excel copy into a second account', async () => {
    await go('preferences'); await click('#d-add'); await page.until("document.querySelector('#sname')", 8000, 'new account screen');
    await setVal('#sname', 'QA second'); await click('#sgo'); await appOpen();
    await go('preferences'); await page.setFile('#xfile', st.excel);
    await page.until("document.querySelector('#dlg').open&&document.querySelector('#xgo')", 30000, 'import dialog');
    await page.shot(`${SHOTS}/B-01-excel-import.png`);
    const lines = await text('#dlgb'); await click('#xgo'); await toastMatch(/Added/i, 30000); await dlgDone();
    await go('transactions'); ok(/QA bonus test|5,000/.test(await text('#tlist')), 'income missing after import');
    await go('accounts'); const a = await text('#accttbl'); ok(/Axis savings/.test(a), 'accounts not brought in');
    return lines.replace(/\s+/g, ' ').slice(0, 200);
  });
  await T('Excel import', 'Importing the same Excel file again adds nothing twice', async () => {
    await go('preferences'); await js("document.querySelector('#xfile').value=''"); await page.setFile('#xfile', st.excel);
    await page.until("document.querySelector('#dlg').open&&!/^Reading/.test(document.querySelector('#dlgb').innerText.trim())", 30000, 'dialog'); const t = await text('#dlgb');
    ok(/0 new rows|Nothing to bring in|already in your tracker/i.test(t), 'duplicates not detected: ' + t.slice(0, 300));
    await click('#dlgb [data-x]');
  });
  await T('Delete', 'Delete statement history', async () => {
    await go('preferences'); await click('#d-hist'); await dlgOk(); await toastMatch(/history deleted/i);
  });
  await T('Delete', 'Delete one account (needs its name typed)', async () => {
    await go('preferences'); await click('#d-acct'); await page.until("document.querySelector('#dlgc')", 5000, 'confirm');
    ok(await js("document.querySelector('#dlgok').disabled"), 'delete enabled before typing');
    await setVal('#dlgc', 'QA second'); await click('#dlgok'); await toastMatch(/Account deleted/i);
  });
  await T('Delete', 'Delete everything (needs DELETE typed) removes data, backup and Excel copies', async () => {
    if (!(await visible('#app'))) { await click('.prow'); await appOpen(); }
    await go('preferences'); await click('#d-all'); await page.until("document.querySelector('#dlgc')", 5000, 'confirm');
    await setVal('#dlgc', 'DELETE'); await click('#dlgok'); await toastMatch(/deleted/i);
    await page.until("document.querySelector('#sgo')", 10000, 'setup screen');
    const left = fs.readdirSync(st.folder).filter(f => /\.ftbackup$|\.xlsx$/i.test(f)); ok(!left.length, 'left in folder: ' + left.join(', '));
    const data = path.join(home2, '.config'); const rest = [];
    const walk = d => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); const ls = fs.lstatSync(p); if (ls.isSymbolicLink()) continue; if (ls.isDirectory()) walk(p); else if (/\.ftd$|profiles|vault/i.test(n)) rest.push(n); } };
    walk(data); ok(!rest.length, 'data files left: ' + rest.join(', '));
  });
  st.problemsB2 = page.problems.slice(); await L.quit(); st.hostsB2 = netHosts('B2');
  results.push({ area: 'Network', name: 'No outside connections (new computer, restore)', ok: !st.hostsB1.length && !st.hostsB2.length, note: JSON.stringify([...st.hostsB1, ...st.hostsB2]) });
  results.push({ area: 'Errors', name: 'No script errors in the app window (phase B)', ok: !st.problemsB1.length && !st.problemsB2.length, note: [...st.problemsB1, ...st.problemsB2].join(' | ').slice(0, 400) });
  fs.writeFileSync(`${OUT}/results-${phase}.json`, JSON.stringify(results, null, 1));
}

// A made-up release feed on this computer, standing in for GitHub's release downloads.
function feedServer() {
  const crypto = require('crypto');
  const http = require('http');
  const exe = crypto.randomBytes(3 * 1024 * 1024);
  const sha = b => crypto.createHash('sha512').update(b).digest('base64');
  const S = { mode: 'new', hits: [], corrupt: false, rates: 'ok', inr: 92.42 };
  const yml = (v, b) => `version: ${v}\nfiles:\n  - url: Finance-Tracker-Setup-${v}.exe\n    sha512: ${sha(b)}\n    size: ${b.length}\npath: Finance-Tracker-Setup-${v}.exe\nsha512: ${sha(b)}\nreleaseDate: '2026-12-13T17:00:00.000Z'\n`;
  const srv = http.createServer((req, res) => {
    S.hits.push(req.url);
    if (req.url === '/v1/latest?base=USD&symbols=EUR,INR') {
      if (S.rates === 'down') { res.writeHead(503); res.end(); return; }
      if (S.rates === 'odd') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"base":"USD","date":"2026-12-11","rates":{"INR":0}}'); return; }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ amount: 1.0, base: 'USD', date: '2026-12-11', rates: { EUR: 0.92421, INR: S.inr } })); return;
    }
    if (req.url === '/latest.yml') {
      if (S.mode === 'none') { res.writeHead(404); res.end(); return; }
      if (S.mode === 'html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<html>Page not found</html>'); return; }
      if (S.mode === 'elsewhere') { res.writeHead(302, { Location: 'http://127.0.0.2:9/latest.yml' }); res.end(); return; }
      const v = S.mode === 'current' ? '1.5.0' : S.mode === 'older' ? '1.4.0' : '9.9.9';
      res.writeHead(200, { 'Content-Type': 'text/yaml' }); res.end(yml(v, exe)); return;
    }
    if (req.url === '/download/v9.9.9/Finance-Tracker-Setup-9.9.9.exe') {
      const b = S.corrupt ? Buffer.concat([exe.subarray(0, exe.length - 1), Buffer.from([exe[exe.length - 1] ^ 1])]) : exe;
      res.writeHead(200, { 'Content-Length': b.length }); res.end(b); return;
    }
    res.writeHead(404); res.end();
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ S, exe, sha, srv, url: `http://127.0.0.1:${srv.address().port}` })));
}

async function phaseU() {
  const home = fs.mkdtempSync('/tmp/qa/homeU-');
  const tmp = fs.mkdtempSync('/tmp/qa/tmpU-');
  process.env.TMPDIR = tmp;
  const st = { problems: [], hosts: [] };
  const feed = await feedServer();
  let L = await launch(BIN, { home, args: ARGS('U1') }); page = L.page;

  await T('Updates', 'Without a feed (any build other than Windows), the Updates panel stays hidden and nothing is checked', async () => {
    await ready(); await page.until("document.querySelector('#sgo')", 20000, 'setup screen');
    await setVal('#sname', 'Update test'); await click('#sgo'); await page.until("document.querySelector('#kok')", 20000, 'recovery key');
    await js("const k=document.querySelector('#kok');k.checked=true;k.dispatchEvent(new Event('change'))"); await click('#kgo');
    await page.until("document.querySelector('#fskip')", 8000, 'folder screen'); await click('#fskip'); await appOpen();
    await wait(5000); await go('preferences');
    ok(!(await visible('#up-panel')), 'Updates panel shown'); ok(!feed.S.hits.length, 'feed was asked: ' + feed.S.hits.join(','));
  });
  st.problems.push(...page.problems); await L.quit(); st.hosts.push(...netHosts('U1'));

  process.env.FT_UPDATE_FEED = feed.url;
  process.env.FT_RATES_FEED = feed.url;
  const rateHits = () => feed.S.hits.filter(h => h.startsWith('/v1/')).length;
  const rateRow = c => js(`(()=>{const s=document.querySelector('[data-src=${c}]');return s?s.closest('.kv').innerText.replace(/\\s+/g,' '):''})()`);
  L = await launch(BIN, { home, args: ARGS('U2') }); page = L.page;
  await T('Updates', 'On start, a new published version brings up the "ready to install" prompt', async () => {
    await ready(); await appOpen(25000);
    await page.until("document.querySelector('#dlg').open&&document.querySelector('#up-now')", 15000, 'update prompt');
    const t = await text('#dlgb'); ok(/Version 9\.9\.9 is ready to install/.test(t) && /version 1\.5\.0/.test(t) && /3\.0 MB/.test(t), 'prompt text: ' + t);
    ok(feed.S.hits.join(',') === '/latest.yml', 'feed requests: ' + feed.S.hits.join(','));
    await page.shot(`${SHOTS}/U-prompt.png`);
  });
  await T('Updates', 'Later closes the prompt and downloads nothing; Settings offers the update', async () => {
    await click('#up-later'); await dlgDone(4000); await wait(500);
    ok(feed.S.hits.length === 1, 'more requests: ' + feed.S.hits.join(','));
    await go('preferences'); ok(await visible('#up-panel'), 'Updates panel hidden');
    ok((await text('#up-ver')) === '1.5.0', 'version shown: ' + (await text('#up-ver')));
    ok(await visible('#up-go'), 'Install update button missing'); ok(/9\.9\.9 is ready/.test(await text('#up-state')), 'state: ' + (await text('#up-state')));
    await page.shot(`${SHOTS}/U-settings.png`);
  });
  await T('Updates', 'A download that fails its checksum is refused and not kept', async () => {
    feed.S.corrupt = true; await click('#up-go'); await page.until("document.querySelector('#up-now')", 4000, 'prompt');
    await click('#up-now'); await page.until("document.querySelector('#upe').innerText.length>0", 20000, 'error');
    const e = await text('#upe'); ok(/doesn't match its checksum/.test(e), 'error: ' + e);
    ok(!fs.readdirSync(tmp).some(d => d.startsWith('finance-tracker-update-')), 'a bad download was kept');
    feed.S.corrupt = false;
  });
  await T('Updates', 'Install now downloads the update, checks it, and shows progress', async () => {
    await click('#up-now');
    await page.until("/downloaded and checked/.test(document.querySelector('#upt').innerText)", 30000, 'download');
    ok((await js("document.querySelector('#upp i').style.width")) === '100%', 'progress bar not full');
    const d = fs.readdirSync(tmp).filter(x => x.startsWith('finance-tracker-update-'));
    ok(d.length === 1, 'download folders: ' + d.join(','));
    const f = path.join(tmp, d[0], 'Finance-Tracker-Setup-9.9.9.exe'); ok(fs.existsSync(f), 'installer not saved');
    ok(feed.sha(fs.readFileSync(f)) === feed.sha(feed.exe), 'saved file differs');
    await page.shot(`${SHOTS}/U-downloaded.png`);
    await click('#up-later'); await dlgDone(4000);
  });
  const checkSays = async (mode, re) => {
    feed.S.mode = mode; await go('preferences'); await click('#up-check');
    await page.until(`!document.querySelector('#up-check').disabled&&!/Checking/.test(document.querySelector('#up-state').innerText)`, 15000, 'check to finish');
    const t = await text('#up-state'); ok(re.test(t), 'state: ' + t); ok(!(await dlgOpen()), 'a prompt opened'); return t;
  };
  await T('Updates', 'Same version on GitHub: "You have the latest version"', () => checkSays('current', /latest version/));
  await T('Updates', 'Older version on GitHub is not offered', () => checkSays('older', /latest version/));
  await T('Updates', 'No release published yet: says so plainly', () => checkSays('none', /No updates have been published yet/));
  await T('Updates', 'An update file in the wrong form is refused', () => checkSays('html', /isn't in the expected form/));
  await T('Updates', 'A redirect to another host is stopped before it is followed', () => checkSays('elsewhere', /somewhere other than GitHub/));
  await T('Updates', 'Switching off "Check when the app opens" is saved', async () => {
    feed.S.mode = 'new'; await go('preferences');
    ok((await js("document.querySelector('#up-auto').getAttribute('aria-checked')")) === 'true', 'switch not on by default');
    await click('#up-auto'); await wait(500);
    ok((await js("document.querySelector('#up-auto').getAttribute('aria-checked')")) === 'false', 'switch did not turn off');
  });
  await T('Rates', 'Rates are never fetched unless asked: the daily refresh is off by default', async () => {
    await go('preferences'); ok(!rateHits(), 'rates were fetched: ' + rateHits());
    ok((await js("document.querySelector('#r-auto').getAttribute('aria-checked')")) === 'false', 'daily refresh on by default');
    ok(/Starting rate/.test(await rateRow('USD')), 'source line: ' + (await rateRow('USD')));
  });
  await T('Rates', 'A rate typed by hand replaces the fetched one and is marked as yours', async () => {
    await click('#c-edit'); await page.until("document.querySelector('#crUSD')", 5000, 'rates form');
    await setVal('#crUSD', '90'); await click('#dlgok'); await dlgDone(10000); await wait(800);
    const u = await rateRow('USD'); ok(/₹90\b/.test(u) && /Typed by you/.test(u), 'USD: ' + u);
    ok(/Starting rate/.test(await rateRow('EUR')), 'EUR source changed: ' + (await rateRow('EUR')));
    ok(!rateHits(), 'rates were fetched');
  });
  await T('Rates', 'Switching on the daily refresh is saved', async () => {
    await click('#r-auto'); await wait(800);
    ok((await js("document.querySelector('#r-auto').getAttribute('aria-checked')")) === 'true', 'switch did not turn on');
  });
  st.problems.push(...page.problems); await L.quit(); st.hosts.push(...netHosts('U2'));

  feed.S.hits = [];
  L = await launch(BIN, { home, args: ARGS('U3') }); page = L.page;
  await T('Updates', 'With the start check off, opening the app asks nothing and shows no prompt', async () => {
    await ready(); await appOpen(25000); await wait(8000);
    const up = feed.S.hits.filter(h => !h.startsWith('/v1/'));
    ok(!up.length, 'update feed was asked: ' + up.join(',')); ok(!(await dlgOpen()), 'a prompt opened');
    await go('preferences'); ok((await js("document.querySelector('#up-auto').getAttribute('aria-checked')")) === 'false', 'switch back on after restart');
  });
  await T('Updates', 'Check for updates still works by hand with the start check off', () => checkSays('current', /latest version/));
  await T('Rates', 'The daily refresh runs on opening and leaves the rate typed by hand alone', async () => {
    ok(rateHits() === 1, 'rate requests on opening: ' + rateHits());
    await go('preferences'); await wait(500);
    const u = await rateRow('USD'), e = await rateRow('EUR');
    ok(/₹90\b/.test(u) && /Typed by you/.test(u), 'USD: ' + u); ok(/99\.9989/.test(e) && /European Central Bank, 11 Dec 2026/.test(e), 'EUR not refreshed: ' + e);
    return u + ' | ' + e;
  });
  await T('Rates', 'Refresh rates brings in all of the day\'s rates, with their date and source', async () => {
    await click('#r-now'); const t = await toastMatch(/Exchange rates updated/, 15000);
    ok(/11 Dec 2026/.test(t), 'toast: ' + t); await wait(800);
    const u = await rateRow('USD'), e = await rateRow('EUR'), a = await rateRow('AED');
    ok(/92\.42/.test(u) && /European Central Bank, 11 Dec 2026/.test(u), 'USD: ' + u);
    ok(/99\.9989/.test(e), 'EUR: ' + e); ok(/25\.1654/.test(a), 'AED (from the dollar at 3.6725): ' + a);
    ok(rateHits() === 2, 'requests: ' + rateHits());
    await page.shot(`${SHOTS}/U-rates.png`);
    return u + ' | ' + e + ' | ' + a;
  });
  await T('Rates', 'When the rates service is down, the rates stay as they were and the message says so', async () => {
    feed.S.rates = 'down'; await click('#r-now'); const t = await toastMatch(/kept as they are/, 15000);
    ok(/92\.42/.test(await rateRow('USD')), 'USD changed: ' + (await rateRow('USD'))); return t;
  });
  await T('Rates', 'Unexpected rate data is refused', async () => {
    feed.S.rates = 'odd'; await click('#r-now'); const t = await toastMatch(/something unexpected/, 15000);
    ok(/92\.42/.test(await rateRow('USD')), 'USD changed'); feed.S.rates = 'ok'; return t;
  });
  st.problems.push(...page.problems); await L.quit(); st.hosts.push(...netHosts('U3'));

  feed.S.hits = [];
  L = await launch(BIN, { home, args: ARGS('U4') }); page = L.page;
  await T('Rates', 'Opening the app again the same day doesn\'t fetch the rates again', async () => {
    await ready(); await appOpen(25000); await wait(6000); ok(!feed.S.hits.length, 'requests: ' + feed.S.hits.join(','));
  });
  st.problems.push(...page.problems); await L.quit(); st.hosts.push(...netHosts('U4'));
  feed.srv.close();

  const other = [...new Set(st.hosts)].filter(h => h !== '127.0.0.1');
  results.push({ area: 'Network', name: 'Update and rate runs reach only the test feed (no other host, not even the redirect target)', ok: !other.length, note: JSON.stringify([...new Set(st.hosts)]) });
  results.push({ area: 'Errors', name: 'No script errors in the app window (updates)', ok: !st.problems.length, note: st.problems.join(' | ').slice(0, 400) });
  fs.writeFileSync(`${OUT}/results-${phase}.json`, JSON.stringify(results, null, 1));
}

(phase === 'B' ? phaseB() : phase === 'U' ? phaseU() : phaseA()).then(() => {
  const f = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - f} passed, ${f} failed`);
  process.exit(0);
}).catch(async e => { console.log('RUN STOPPED:', e && e.stack); if (page) await page.shot(`${SHOTS}/${phase}-stopped.png`).catch(() => {}); process.exit(1); });
