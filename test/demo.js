'use strict';
// Records the README's demo GIF from the real app, with made-up data only. Run with:
//   npx electron test/demo.js <output folder>
// It sets up a throwaway tracker, brings in a sample month off camera, then films the startup
// animation, the dashboard, adding an entry, switching the main currency and changing themes.
// The frames go to <output folder>/frames with a list for ffmpeg. To make the GIF:
//   cd <output folder> && ffmpeg -f concat -safe 0 -i frames.txt -vf "fps=12,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" -loop 0 demo.gif

const path = require('path');
const fs = require('fs');
const os = require('os');
const { app } = require('electron');
const ExcelJS = require('exceljs');

const OUT = path.resolve(process.argv[process.argv.length - 1].endsWith('.js') ? 'demo-out' : process.argv[process.argv.length - 1]);
const FRAMES = path.join(OUT, 'frames');
fs.rmSync(FRAMES, { recursive: true, force: true });
fs.mkdirSync(FRAMES, { recursive: true });
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'ft-demo-')));
const { dialog, safeStorage } = require('electron');
safeStorage.isEncryptionAvailable = () => true;
safeStorage.getSelectedStorageBackend = () => 'test';
safeStorage.encryptString = t => Buffer.from('TEST:' + t);
safeStorage.decryptString = b => Buffer.from(b).toString().slice(5);
dialog.showSaveDialog = async () => ({ canceled: false, filePath: path.join(os.tmpdir(), 'ft-demo-key.txt') });
require('../src/main');

const wait = ms => new Promise(r => setTimeout(r, ms));

// A made-up month and a bit, in the tracker's own layout.
async function sampleBook() {
  const { Store } = require('../src/store');
  const Layout = require('../app/xlsx-layout.js');
  const plain = { available: () => true, encrypt: b => b, decrypt: b => b };
  const st = new Store({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'ft-demo-b-')), protect: plain });
  st.setup(); const p = st.createProfile('Sample'); const c = (o, i) => st.call(p.id, o, i);
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  const day = (mo, d) => Math.round((Date.UTC(y, m + mo, d) - Date.UTC(1899, 11, 30)) / 864e5);
  const upto = Math.max(1, now.getDate() - 1);
  c('update_values', { range: 'Accounts!A5:C7', values: [['Main savings', 42000, ''], ['Cash', 3000, ''], ['Travel dollars', 400, '']] });
  c('update_values', { range: 'Accounts!N5:N7', values: [['INR'], ['INR'], ['USD']] });
  const iso = d => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  c('update_values', { range: 'Accounts!K5:L7', values: [[96500, iso(upto)], [4200, iso(upto)], [315, iso(upto)]] });
  c('update_values', { range: "'Credit card'!B4:B9", values: [['Sample card'], [100000], [19], [8], [6000], ['INR']] });
  c('update_values', { range: 'Categories!B2:B16', values: [[18000], [6000], [7000], [4000], [2500], [1200], [1000], [5000], [2000], [1500], [3000], [2000], [1500], [''], [2000]] });
  const spend = [], income = [], inv = [], bills = [];
  for (const mo of [-1, 0]) {
    const last = mo ? 28 : upto, ok = d => d <= last;
    const add = (d, desc, cat, amt, pm, acct = 'Main savings', cur = 'INR') => { if (ok(d)) spend.push([day(mo, d), desc, cat, amt, pm, '', pm === 'Credit card' ? '' : acct, cur]); };
    add(1, 'Rent', 'Rent and housing', 18000, 'Net banking');
    add(2, 'Weekly groceries', 'Groceries', 1450, 'UPI'); add(9, 'Weekly groceries', 'Groceries', 1280, 'UPI'); add(16, 'Weekly groceries', 'Groceries', 1620, 'UPI'); add(23, 'Weekly groceries', 'Groceries', 1390, 'UPI');
    add(3, 'Dinner with friends', 'Eating out and delivery', 1850, 'Credit card'); add(7, 'Lunch delivery', 'Eating out and delivery', 420, 'UPI'); add(11, 'Coffee', 'Eating out and delivery', 260, 'UPI'); add(19, 'Pizza night', 'Eating out and delivery', 980, 'Credit card'); add(26, 'Lunch delivery', 'Eating out and delivery', 390, 'UPI');
    add(4, 'Metro card top-up', 'Transport and fuel', 800, 'UPI'); add(12, 'Cab to airport', 'Transport and fuel', 950, 'UPI'); add(21, 'Fuel', 'Transport and fuel', 2100, 'Debit card');
    add(5, 'Electricity bill', 'Utilities', 1680, 'Net banking'); add(6, 'Phone and broadband', 'Mobile and internet', 1099, 'UPI');
    add(8, 'Music streaming', 'Subscriptions', 119, 'Credit card'); add(8, 'Cloud storage', 'Subscriptions', 219, 'Credit card');
    add(10, 'Running shoes', 'Shopping', 3400, 'Credit card'); add(14, 'Gym membership', 'Health and fitness', 1500, 'UPI'); add(17, 'Online course', 'Learning and certifications', 1299, 'Credit card');
    add(13, 'Snacks at the market', 'Groceries', 180, 'Cash', 'Cash'); add(20, 'Birthday gift', 'Family and gifts', 1500, 'UPI');
    add(15, 'Hotel booking', 'Travel', 85, 'Debit card', 'Travel dollars', 'USD');
    if (ok(1)) income.push([day(mo, 1), 'Salary', 85000, '', 'Main savings', 'INR']);
    if (ok(18)) income.push([day(mo, 18), 'Freelance or consulting', 12000, 'Design project', 'Main savings', 'INR']);
    if (ok(5)) inv.push([day(mo, 5), 'Index fund', 'SIP', 5000, '', 'Main savings', 'INR']);
    if (ok(5)) inv.push([day(mo, 5), 'Liquid fund', 'Mutual fund', 3000, '', 'Main savings', 'INR']);
    if (ok(8)) bills.push([day(mo, 8), 6000, 'Main savings', '', 'Main savings']);
  }
  c('append_values', { range: 'Spending!A1:H1', values: spend });
  c('append_values', { range: 'Income!A1:F1', values: income });
  c('append_values', { range: 'Investments!A1:G1', values: inv });
  c('append_values', { range: "'Credit card'!E3:I3", values: bills });
  c('append_values', { range: 'Accounts!A13:E13', values: [[day(0, 2), 'Main savings', 'Cash', 2000, 'Cash for the week']] });
  const wb = Layout.build(ExcelJS, c('export', {}), { today: new Date() });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

app.on('browser-window-created', (_e, win) => {
  win.webContents.once('did-finish-load', () => run(win).then(() => app.exit(0), e => { console.error('demo failed:', e && e.stack || e); app.exit(1); }));
});

async function run(win) {
  const wc = win.webContents;
  const js = code => wc.executeJavaScript(code, true);
  const until = async (code, ms = 15000, what = code) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(code)) return; await wait(100); } throw new Error('timed out waiting for ' + what); };
  const val = (id, v) => `document.getElementById('${id}').value=${JSON.stringify(String(v))};`;
  const list = []; let n = 0;
  const frame = async ms => { const img = await wc.capturePage(); const f = `f${String(n++).padStart(4, '0')}.png`; fs.writeFileSync(path.join(FRAMES, f), img.toPNG()); list.push([f, ms]); };
  // Films for a while, one frame about every `step` ms, each frame shown as long as it really lasted.
  const film = async (ms, step = 90) => { const end = Date.now() + ms; let t = Date.now(); while (Date.now() < end) { const img = await wc.capturePage(); const now = Date.now(); const f = `f${String(n++).padStart(4, '0')}.png`; fs.writeFileSync(path.join(FRAMES, f), img.toPNG()); list.push([f, Math.max(step, now - t)]); t = now; await wait(Math.max(0, step - (Date.now() - now))); } };
  const toastOff = () => js(`document.getElementById('toast').classList.remove('on');true`);
  const setFile = (sel, name, buf) => js(`(()=>{const b=Uint8Array.from(atob(${JSON.stringify(buf.toString('base64'))}),c=>c.charCodeAt(0));const dt=new DataTransfer();dt.items.add(new File([b],${JSON.stringify(name)}));const x=document.querySelector(${JSON.stringify(sel)});x.files=dt.files;x.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  const saved = () => until(`document.getElementById('sync').textContent.includes('Saved on this computer')`, 10000, 'saved');
  const go = async v => { await js(`location.hash='${v}';document.querySelectorAll('main,#main').forEach(m=>m.scrollTop=0);scrollTo(0,0);true`); await wait(350); };

  win.setSize(1240, 780);
  // Off camera: set up a tracker and bring in the sample month.
  await until(`!document.getElementById('splash')`, 8000, 'splash');
  await until(`!!document.getElementById('sform')`, 5000, 'setup');
  await js(`document.getElementById('sname').value='Personal';document.getElementById('sform').requestSubmit();true`);
  await until(`!!document.getElementById('rkey')`, 15000, 'key');
  await js(`document.getElementById('ksave').click();true`); await wait(600);
  await js(`{const k=document.getElementById('kok');k.checked=true;k.dispatchEvent(new Event('change'));document.getElementById('kgo').click()}true`);
  await until(`!!document.getElementById('fskip')||!!document.getElementById('fgo')`, 5000, 'folder');
  await js(`(document.getElementById('fskip')||document.querySelector('#acard [data-skip]')||document.querySelector('#acard .btn:not(.pri)')).click();true`);
  await until(`!document.getElementById('app').hidden`, 20000, 'app');
  await saved();
  await js(`location.hash='preferences';true`); await wait(300);
  await setFile('#xfile', 'sample.xlsx', await sampleBook());
  await until(`!!document.getElementById('xgo')`, 20000, 'import dialog');
  await js(`document.getElementById('xgo').click();true`);
  await until(`!document.getElementById('dlg').open`, 20000, 'import done');
  await saved();
  await js(`document.getElementById('lockbtn').click();true`); await wait(500);

  // On camera. 1: opening the app.
  wc.reload();
  await new Promise(r => wc.once('did-finish-load', r));
  await film(2300, 70);
  await until(`!!document.querySelector('.prow')`, 8000, 'account list');
  await frame(1200);
  await js(`document.querySelector('.prow').click();true`);
  await until(`!document.getElementById('app').hidden`, 8000, 'open');
  await saved(); await toastOff(); await wait(400);
  // 2: the dashboard.
  await go('dashboard'); await frame(2600);
  for (let i = 1; i <= 8; i++) { await js(`scrollTo(0,${i * 70});document.querySelectorAll('main,#main,.content').forEach(m=>m.scrollTop=${i * 70});true`); await frame(110); }
  await frame(1800);
  // 3: adding an entry.
  await go('add'); await js(`document.querySelector('#form .seg button[data-t=spend]').click();true`); await frame(900);
  for (const ch of '640') { await js(`{const a=document.getElementById('amt');a.value+='${ch}';a.dispatchEvent(new Event('input',{bubbles:true}))}true`); await frame(160); }
  const desc = 'Movie night';
  for (let i = 1; i <= desc.length; i++) { await js(val('desc', desc.slice(0, i)) + `document.getElementById('desc').dispatchEvent(new Event('input',{bubbles:true}));true`); await frame(90); }
  await js(`{const c=[...document.querySelectorAll('#chips .chip')].find(b=>/Eating out/.test(b.dataset.c))||document.querySelector('#chips .chip');c&&c.click()}true`); await frame(500);
  await js(`{const p=document.getElementById('pm');p.value='Credit card';p.dispatchEvent(new Event('change'))}true`); await frame(900);
  await js(`document.getElementById('form').requestSubmit();true`);
  await wait(250); await frame(1400);
  await toastOff(); await go('dashboard'); await frame(2000);
  // 4: switching the main currency to US dollars.
  await go('preferences');
  await js(`document.getElementById('cursum').scrollIntoView({block:'center'});true`); await frame(1200);
  await js(`document.getElementById('c-edit').click();true`);
  await until(`!!document.getElementById('cmain')`, 5000, 'currency dialog'); await frame(1300);
  await js(`{const c=document.getElementById('cmain');c.value='USD';c.dispatchEvent(new Event('change'));c.focus()}true`); await wait(400); await frame(1500);
  await js(`document.getElementById('dlgok').click();true`);
  await until(`!document.getElementById('dlg').open`, 8000, 'currency saved'); await saved(); await toastOff();
  await go('dashboard'); await frame(2600);
  await go('preferences'); await js(`document.getElementById('c-edit').click();true`);
  await until(`!!document.getElementById('cmain')`, 5000, 'currency dialog');
  await js(`{const c=document.getElementById('cmain');c.value='INR';c.dispatchEvent(new Event('change'));document.getElementById('dlgok').click()}true`);
  await until(`!document.getElementById('dlg').open`, 8000, 'currency back'); await saved(); await toastOff();
  // 5: themes: dark mode, a colour theme and a festival theme.
  await js(`document.getElementById('th-col').scrollIntoView({block:'center'});true`); await frame(1200);
  await js(`document.querySelector('#modeseg button[data-m=dark]').click();true`); await wait(900); await frame(1300);
  const pick = async sel => { await js(`{const b=document.querySelector(${JSON.stringify(sel)});b&&b.click()}true`); await wait(800); await frame(1200); };
  await pick('#th-col .th:nth-child(3)');
  await pick('#th-fest .th:nth-child(1)');
  await go('dashboard'); await frame(2400);
  await js(`document.querySelector('#modeseg button[data-m=light]').click();true`);
  await pick('#th-col .th:nth-child(1)');
  await go('dashboard'); await frame(2200);

  fs.writeFileSync(path.join(OUT, 'frames.txt'), list.map(([f, ms]) => `file 'frames/${f}'\nduration ${(ms / 1000).toFixed(3)}`).join('\n') + `\nfile 'frames/${list[list.length - 1][0]}'\n`);
  console.log('frames:', list.length);
}
setTimeout(() => { console.error('demo timed out'); app.exit(1); }, 240000);
