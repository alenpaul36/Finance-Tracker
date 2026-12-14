'use strict';
// The local store: encryption with a Windows-protected key, the recovery key, backup and restore.
// Windows data protection is stood in for by a fake that only "this computer" can undo.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const { Store, decodeKey, encodeKey, BACKUP_NAME } = require('../../src/store');

const fakeProtect = secret => ({
  available: () => true,
  encrypt: b => Buffer.concat([Buffer.from(secret), b]),
  decrypt: b => { if (!b.subarray(0, secret.length).equals(Buffer.from(secret))) throw new Error('not this computer'); return b.subarray(secret.length); },
});
const tmp = p => fs.mkdtempSync(path.join(os.tmpdir(), p));
const day = () => new Date(2026, 11, 13);
const WRONG = 'AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA';

test('a new store asks for setup and gives a readable recovery key', () => {
  const s = new Store({ dir: tmp('ft-'), protect: fakeProtect('pcA'), today: day });
  assert.strictEqual(s.status().state, 'new');
  const { recoveryKey } = s.setup();
  assert.match(recoveryKey, /^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);
  assert.strictEqual(decodeKey(recoveryKey).length, 20);
  assert.strictEqual(encodeKey(decodeKey(recoveryKey)), recoveryKey);
  assert.strictEqual(s.status().state, 'ready');
});

test('the data file holds no readable entries', () => {
  const dir = tmp('ft-');
  const s = new Store({ dir, protect: fakeProtect('pcA'), today: day });
  s.setup();
  const p = s.createProfile('Personal');
  s.call(p.id, 'append_values', { range: 'Spending!A1:G1', values: [[46368, 'Very secret lunch', 'Eating out and delivery', 450, 'UPI', '', '']] });
  s.flush();
  for (const f of fs.readdirSync(dir)) assert.ok(!fs.readFileSync(path.join(dir, f)).toString('latin1').includes('Very secret lunch'), f);
});

test('figures are worked out as the sheet version did', () => {
  const s = new Store({ dir: tmp('ft-'), protect: fakeProtect('pcA'), today: day });
  s.setup();
  const p = s.createProfile('Personal');
  const c = (op, input) => s.call(p.id, op, input);
  c('append_values', { range: 'Spending!A1:G1', values: [[46368, 'Lunch', 'Eating out and delivery', 450, 'Credit card', '', 'My card']] });
  c('update_values', { range: "'Credit card'!A5:E5", values: [['My card', 100000, 19, 8, 20050]] });
  c('update_values', { range: 'Accounts!A5:C5', values: [['Sample savings', 10000, '2026-12-01']] });
  c('append_values', { range: 'Income!A1:E1', values: [[46367, 'Salary', 60000, '', 'Sample savings']] });
  c('append_values', { range: "'Credit card'!A16:F16", values: [[46369, 2000, 'Sample savings', '', 'Sample savings', 'My card']] });
  const card = c('get_values', { range: "'Credit card'!A5:N5" }).values[0];
  assert.strictEqual(card[10], '₹18,500.00');
  assert.strictEqual(card[11], '₹81,500.00');
  assert.strictEqual(card[12], '18.5%');
  assert.strictEqual(card[13], '8 Jan 2027');
  const acct = c('get_values', { range: 'Accounts!A5:J5' }).values[0];
  assert.strictEqual(acct[9], '₹68,000.00');
});

test('each card keeps its own balance, and a bill paid before the start date is not counted', () => {
  const s = new Store({ dir: tmp('ft-'), protect: fakeProtect('pcA'), today: day });
  s.setup();
  const p = s.createProfile('Personal');
  const c = (op, input) => s.call(p.id, op, input);
  c('update_values', { range: "'Credit card'!A5:H6", values: [['Card A', 90000, 19, 8, 15000, '2026-11-30', 'INR', '1111'], ['Card B', 1000, 5, 25, 0, '', 'USD', '']] });
  c('append_values', { range: 'Spending!A1:H1', values: [[46358, 'Shop', 'Shopping', 2000, 'Credit card', '', 'Card A', 'INR'], [46359, 'App', 'Subscriptions', 20, 'Credit card', '', 'Card B', 'USD']] });
  // Paid on 26 Nov, before Card A's start date, against a balance from before tracking.
  c('append_values', { range: "'Credit card'!A16:F16", values: [['2026-11-26', 55000, 'Bank', '', '', 'Card A']] });
  let rows = c('get_values', { range: "'Credit card'!A5:N6" }).values;
  assert.strictEqual(rows[0][10], '₹17,000.00');
  assert.strictEqual(rows[0][11], '₹73,000.00');
  assert.strictEqual(rows[0][12], '18.9%');
  assert.strictEqual(rows[1][10], '$20.00');
  assert.strictEqual(rows[1][12], '2.0%');
  // Without a start date the bill counts, the card shows a credit balance, and use never goes below 0%.
  c('update_values', { range: "'Credit card'!F5", values: [['']] });
  rows = c('get_values', { range: "'Credit card'!A5:N5" }).values;
  assert.strictEqual(rows[0][10], '-₹38,000.00');
  assert.strictEqual(rows[0][11], '₹90,000.00');
  assert.strictEqual(rows[0][12], '0.0%');
  // Renaming a card carries its purchases and bills with it.
  c('rename_card', { from: 'Card A', to: 'Gold' });
  assert.strictEqual(c('get_values', { range: 'Spending!G2' }).values[0][0], 'Gold');
  assert.strictEqual(c('get_values', { range: "'Credit card'!F17" }).values[0][0], 'Gold');
  c('remove_card', { name: 'Gold' });
  assert.strictEqual(c('get_values', { range: "'Credit card'!A5" }).values[0][0], 'Card B');
});

test('a statement can be taken back out, by its id or by the note an older version left', () => {
  const s = new Store({ dir: tmp('ft-'), protect: fakeProtect('pcA'), today: day });
  s.setup();
  const p = s.createProfile('Personal');
  const c = (op, input) => s.call(p.id, op, input);
  c('update_values', { range: 'Accounts!A5:C5', values: [['Bank', 1000, '2026-11-01']] });
  c('append_values', { range: 'Spending!A1:I1', values: [[46358, 'Shop', 'Shopping', 200, 'UPI', 'From Bank statement', 'Bank', 'INR', 'st1'], [46359, 'Kept', 'Shopping', 300, 'UPI', '', 'Bank', 'INR', '']] });
  c('append_values', { range: 'Income!A1:G1', values: [[46358, 'Other', 900, 'x', 'Bank', 'INR', 'st1']] });
  c('append_values', { range: 'Accounts!A14:F14', values: [[46358, 'Bank', 'Other', 50, 'From Bank statement', 'st1']] });
  assert.deepStrictEqual(c('preview_import', { id: 'st1' }), { total: 3, count: { Spending: 1, Income: 1, Accounts: 1 } });
  assert.strictEqual(c('undo_import', { id: 'st1' }).removed, 3);
  assert.deepStrictEqual(c('get_values', { range: 'Spending!B2:B3' }).values, [['Kept']]);
  assert.deepStrictEqual(c('get_values', { range: 'Accounts!A14:F14' }).values, []);
  // Older imports: found by their note and dates.
  c('append_values', { range: 'Spending!A1:H1', values: [[46360, 'Old', 'Shopping', 10, 'UPI', 'From Bank statement', 'Bank', 'INR']] });
  const at = d => +new Date(2026, 11, d);
  assert.strictEqual(c('preview_import', { acct: 'Bank', from: at(1), to: at(31) }).total, 1);
  assert.strictEqual(c('undo_import', { acct: 'Bank', from: at(1), to: at(31) }).removed, 1);
});

test('a tracker from an older version moves its one card into the cards table', () => {
  const { Book } = require('../../src/book');
  const old = Book.create({ today: () => new Date(2026, 11, 13) });
  const cc = old.tabs['Credit card'];
  const v1 = [['Credit card'], ['note'], ['Card details', '', '', '', '', '', '', '', ''], ['Card name', 'Old card'], ['Credit limit', '₹50,000.00'], ['Statement date (day of month)', '19'], ['Payment due date (day of month)', '8'], ['Owed before you started logging', '₹1,000.00'], ['Card currency', 'INR']];
  cc.length = 0; v1.forEach(r => cc.push(r));
  cc[2][4] = 'Date'; cc[3][4] = '1 Dec 2026'; cc[3][5] = '₹500.00'; cc[3][6] = 'Bank'; cc[3][8] = 'Bank';
  old.tabs.Spending.push(['2 Dec 2026', 'Shop', 'Shopping', '₹2,000.00', 'Credit card', '', '', 'INR']);
  const b = new Book(JSON.parse(JSON.stringify(old.tabs)), { today: () => new Date(2026, 11, 13) });
  b.tidy(); b.recalc();
  assert.deepStrictEqual(b.get("'Credit card'!A5:B5")[0], ['Old card', '₹50,000.00']);
  assert.strictEqual(b.get("'Credit card'!K5")[0][0], '₹2,500.00');
  assert.deepStrictEqual(b.get("'Credit card'!A17:F17")[0], ['1 Dec 2026', '₹500.00', 'Bank', '', 'Bank', 'Old card']);
  assert.strictEqual(b.get('Spending!G2')[0][0], 'Old card');
});

test('a row is deleted only if it still matches what the app showed', () => {
  const s = new Store({ dir: tmp('ft-'), protect: fakeProtect('pcA'), today: day });
  s.setup();
  const p = s.createProfile('Personal');
  s.call(p.id, 'append_values', { range: 'Spending!A1:G1', values: [[46368, 'Lunch', 'Eating out and delivery', 450, 'UPI', '', '']] });
  assert.throws(() => s.call(p.id, 'delete_row', { tab: 'Spending', row: 2, values: ['wrong'] }), e => e.code === 'conflict');
  const row = s.call(p.id, 'get_values', { range: 'Spending!A2:G2' }).values[0];
  s.call(p.id, 'delete_row', { tab: 'Spending', row: 2, values: row });
  assert.deepStrictEqual(s.call(p.id, 'get_values', { range: 'Spending!A2:G2' }).values, []);
  assert.throws(() => s.call(p.id, 'delete_row', { tab: 'Categories', row: 2, values: ['x'] }));
});

test('another Windows sign-in needs the recovery key, and a wrong key opens nothing', () => {
  const dir = tmp('ft-');
  const a = new Store({ dir, protect: fakeProtect('pcA'), today: day });
  const { recoveryKey } = a.setup();
  a.createProfile('Personal');
  a.flush();
  assert.strictEqual(new Store({ dir, protect: fakeProtect('pcA'), today: day }).status().state, 'ready');
  const b = new Store({ dir, protect: fakeProtect('pcB'), today: day });
  assert.strictEqual(b.status().state, 'locked');
  assert.throws(() => b.unlockWithRecovery(WRONG), e => e.code === 'wrong_key');
  b.unlockWithRecovery(recoveryKey.toLowerCase().replace(/-/g, ' '));
  assert.strictEqual(new Store({ dir, protect: fakeProtect('pcB'), today: day }).status().state, 'ready');
});

test('the backup restores on a new computer with the recovery key only', () => {
  const a = new Store({ dir: tmp('ft-'), protect: fakeProtect('pcA'), today: day });
  const { recoveryKey } = a.setup();
  const p = a.createProfile('Personal');
  a.call(p.id, 'append_values', { range: 'Income!A1:E1', values: [[46367, 'Salary', 60000, '', '']] });
  const folder = tmp('ftbk-');
  a.setFolder(folder);
  a.flush();
  assert.ok(fs.existsSync(path.join(folder, BACKUP_NAME)));
  assert.ok(!fs.readFileSync(path.join(folder, BACKUP_NAME), 'utf8').includes('Salary'));
  const b = new Store({ dir: tmp('ft-'), protect: fakeProtect('pcC'), today: day });
  b.readBackupFile(path.join(folder, BACKUP_NAME));
  assert.throws(() => b.restore(WRONG), e => e.code === 'wrong_key');
  b.restore(recoveryKey);
  assert.deepStrictEqual(b.status().profiles.map(x => x.name), ['Personal']);
  assert.strictEqual(b.call(p.id, 'get_values', { range: 'Income!A2:C2' }).values[0][2], '₹60,000.00');
});

test('a new recovery key stops the old one working', () => {
  const dir = tmp('ft-');
  const a = new Store({ dir, protect: fakeProtect('pcA'), today: day });
  const old = a.setup().recoveryKey;
  const fresh = a.newRecovery().recoveryKey;
  assert.notStrictEqual(old, fresh);
  a.flush();
  const b = new Store({ dir, protect: fakeProtect('pcB'), today: day });
  assert.throws(() => b.unlockWithRecovery(old), e => e.code === 'wrong_key');
  b.unlockWithRecovery(fresh);
  assert.strictEqual(b.status().state, 'ready');
});

test('delete everything removes the data, the backup and the Excel copy', () => {
  const dir = tmp('ft-'), folder = tmp('ftbk-');
  const s = new Store({ dir, protect: fakeProtect('pcA'), today: day });
  s.setup();
  const p = s.createProfile('Personal');
  s.setFolder(folder);
  s.saveExcel(p.id, Buffer.from([0x50, 0x4b, 3, 4, 1, 2]));
  s.flush();
  assert.strictEqual(fs.readdirSync(folder).length, 2);
  s.deleteAll();
  assert.deepStrictEqual(fs.readdirSync(folder), []);
  assert.strictEqual(new Store({ dir, protect: fakeProtect('pcA'), today: day }).status().state, 'new');
});

test('an Excel copy must really be an Excel file', () => {
  const s = new Store({ dir: tmp('ft-'), protect: fakeProtect('pcA'), today: day });
  s.setup();
  const p = s.createProfile('Personal');
  s.setFolder(tmp('ftbk-'));
  assert.throws(() => s.saveExcel(p.id, Buffer.from('not a zip')));
});

test('entries in other currencies keep their own symbol and add up in each account currency', () => {
  const s = new Store({ dir: tmp('ft-'), protect: fakeProtect('pcA'), today: day });
  s.setup();
  const p = s.createProfile('Personal');
  const c = (op, input) => s.call(p.id, op, input);
  const rates = c('get_values', { range: 'Categories!K1:L7' }).values;
  assert.strictEqual(rates[0][0], 'Currency');
  assert.strictEqual(rates[6][1], 'INR');
  c('update_values', { range: 'Categories!L2:L5', values: [[1], [90], [100], [25]] });
  c('update_values', { range: 'Accounts!A5:C6', values: [['Sample rupee savings', 10000, '2026-12-01'], ['Sample dollar account', 1000, '2026-12-01']] });
  c('update_values', { range: 'Accounts!N5:N6', values: [['INR'], ['USD']] });
  c('append_values', { range: 'Spending!A1:H1', values: [[46368, 'Coffee', 'Eating out and delivery', 10, 'UPI', '', 'Sample dollar account', 'USD']] });
  c('append_values', { range: 'Spending!A1:H1', values: [[46368, 'Snacks', 'Eating out and delivery', 900, 'UPI', '', 'Sample dollar account', 'INR']] });
  c('append_values', { range: 'Income!A1:F1', values: [[46367, 'Other', 100, '', 'Sample rupee savings', 'EUR']] });
  const sp = c('get_values', { range: 'Spending!D2:D3' }).values;
  assert.strictEqual(sp[0][0], '$10.00');
  assert.strictEqual(sp[1][0], '₹900.00');
  const acct = c('get_values', { range: 'Accounts!A5:J6' }).values;
  assert.strictEqual(acct[0][9], '₹20,000.00'); // 10,000 + 100 euros at 100
  assert.strictEqual(acct[1][9], '$980.00'); // 1,000 - 10 - 900 rupees at 90
  assert.throws(() => c('update_values', { range: 'Categories!L3', values: [[-5]] }), e => e.code === 'bad_input');
  c('update_values', { range: 'Categories!L7', values: [['usd']] });
  assert.strictEqual(c('get_values', { range: 'Categories!L7' }).values[0][0], 'USD');
});
