'use strict';
// A stand-in for src/google.js used by the smoke test: it keeps sheets in memory and answers the
// same calls with values formatted the way Google Sheets returns them. All data here is made up.

const { template } = require('../src/tracker-template');
const { CLIENT_ID_RE, CLIENT_SECRET_RE } = require('../src/google');

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fdate = d => `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
const fromSerial = n => { const d = new Date(Date.UTC(1899, 11, 30) + n * 864e5); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const rupees = n => '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const colNum = s => s.split('').reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;

function parseRange(range) {
  const m = String(range).match(/^(?:(?:'([^']+)'|([^!]+))!)?([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/);
  if (!m) throw Object.assign(new Error('bad range ' + range), { code: 'bad_input' });
  return { tab: m[1] || m[2] || null, c0: colNum(m[3]), r0: +m[4] - 1, c1: m[5] ? colNum(m[5]) : colNum(m[3]), r1: m[6] ? +m[6] - 1 : +m[4] - 1 };
}

class FakeGoogle {
  constructor() {
    this.client = null; this.user = null; this.files = new Map(); this.n = 0; this.calls = [];
    this.today = new Date(); this.today.setHours(0, 0, 0, 0);
  }
  status() { return { configured: !!this.client, builtIn: false, custom: !!this.client, signedIn: !!this.user, user: this.user }; }
  setClient({ id, secret }) {
    if (!CLIENT_ID_RE.test(String(id).trim())) throw Object.assign(new Error('bad id'), { code: 'bad_client_id' });
    if (!CLIENT_SECRET_RE.test(String(secret).trim())) throw Object.assign(new Error('bad secret'), { code: 'bad_client_secret' });
    this.client = { id }; return true;
  }
  clearClient() { this.client = null; return true; }
  async signIn() { await new Promise(r => setTimeout(r, 300)); this.user = { email: 'sample.user@example.com', name: 'Sample User' }; return this.user; }
  cancelSignIn() { return true; }
  signOut() { this.user = null; return true; }

  newFile(title, tabs) { const id = 'fake' + String(++this.n).padStart(3, '0') + 'xxxxxxxxxxxxxxxxxxxxxxxxxxxx'; this.files.set(id, { title, tabs, trashed: false, modifiedTime: new Date().toISOString() }); return id; }
  grid(id, tab) {
    const f = this.files.get(id);
    if (!f || f.trashed) throw Object.assign(new Error('File not found'), { code: 'not_found' });
    const name = tab || Object.keys(f.tabs)[0];
    if (!f.tabs[name]) throw Object.assign(new Error('Unable to parse range: ' + tab), { code: 'tool_error' });
    return f.tabs[name];
  }
  write(g, r0, c0, rows) { rows.forEach((row, i) => { g[r0 + i] = g[r0 + i] || []; row.forEach((v, j) => { g[r0 + i][c0 + j] = v; }); }); }

  async call(server, tool, i) {
    this.calls.push(`${server}/${tool}`);
    await new Promise(r => setTimeout(r, 40));
    const key = `${server}/${tool}`;
    if (key === 'Google Drive/search_files') {
      const t = (String(i.query).match(/title = '([^']+)'/) || [])[1];
      return { files: [...this.files.entries()].filter(([, f]) => !f.trashed && (!t || f.title === t)).map(([id, f]) => ({ id, title: f.title, owner: this.user.email, ownerName: this.user.name, modifiedTime: f.modifiedTime })) };
    }
    if (key === 'Google Drive/create_file') {
      const head = String(i.textContent).trim().split(',').map(s => s.replace(/^"|"$/g, ''));
      return { id: this.newFile(i.title, { Sheet1: [head] }), title: i.title };
    }
    if (key === 'Google Drive/trash_file') { this.files.get(i.fileId).trashed = true; return { trashed: true }; }
    if (key === 'Google Drive/get_file_metadata') { const f = this.files.get(i.fileId); return { id: i.fileId, title: f.title, owner: this.user.email, ownerName: this.user.name, modifiedTime: f.modifiedTime }; }
    if (key === 'Google Sheets/get_spreadsheet') { const f = this.files.get(i.spreadsheetId); return { properties: { title: f.title }, sheets: Object.keys(f.tabs).map(title => ({ properties: { title } })) }; }
    if (key === 'Google Sheets/get_values') {
      const r = parseRange(i.range), g = this.grid(i.spreadsheetId, r.tab);
      const out = [];
      for (let y = r.r0; y <= Math.min(r.r1, g.length - 1); y++) out.push((g[y] || []).slice(r.c0, r.c1 + 1).map(v => (v == null ? '' : String(v))));
      while (out.length && !out[out.length - 1].some(v => v !== '')) out.pop();
      return { values: out };
    }
    if (key === 'Google Sheets/update_values') { const r = parseRange(i.range); this.write(this.grid(i.spreadsheetId, r.tab), r.r0, r.c0, i.values); return {}; }
    if (key === 'Google Sheets/append_values') {
      const r = parseRange(i.range), g = this.grid(i.spreadsheetId, r.tab);
      let y = 1; while (g[y] && g[y].some(v => v !== '' && v != null)) y++;
      const fmt = this.formats[r.tab] || {};
      this.write(g, y, 0, i.values.map(row => row.map((v, j) => (fmt[j] === 'date' && typeof v === 'number' ? fdate(fromSerial(v)) : fmt[j] === 'money' && typeof v === 'number' ? rupees(v) : v))));
      this.recalc(i.spreadsheetId);
      return { updates: { updatedRows: i.values.length } };
    }
    if (key === 'Finance Tracker/create_tracker') {
      const t = template({ title: i.title, timeZone: 'Asia/Kolkata' });
      const tabs = Object.fromEntries(t.create.sheets.map(s => [s.properties.title, []]));
      const id = this.newFile(i.title, tabs);
      for (const v of t.values) { const r = parseRange(v.range); this.write(tabs[r.tab], r.r0, r.c0, v.values); }
      this.sample(id);
      return { id, title: i.title };
    }
    throw Object.assign(new Error('not allowed ' + key), { code: 'not_allowed' });
  }

  get formats() { return { Spending: { 0: 'date', 3: 'money' }, Income: { 0: 'date', 2: 'money' }, Investments: { 0: 'date', 3: 'money' } }; }

  // Made-up sample entries for the screenshots, spread over the last two months.
  sample(id) {
    const T = this.files.get(id).tabs, t = this.today;
    const day = (back) => { const d = new Date(t); d.setDate(d.getDate() - back); return fdate(d); };
    const spend = [
      [40, 'Rent', 'Rent and housing', 18000, 'Net banking', '', 'Main savings'],
      [38, 'Weekly vegetables and milk', 'Groceries', 1240, 'UPI', '', 'Main savings'],
      [36, 'Dinner with friends', 'Eating out and delivery', 2150, 'Credit card', '', ''],
      [33, 'Metro card top-up', 'Transport and fuel', 800, 'UPI', '', 'Main savings'],
      [30, 'Electricity bill', 'Utilities', 1460, 'Net banking', '', 'Main savings'],
      [27, 'Running shoes', 'Shopping', 3999, 'Credit card', '', ''],
      [25, 'Phone recharge', 'Mobile and internet', 299, 'UPI', '', 'Main savings'],
      [12, 'Rent', 'Rent and housing', 18000, 'Net banking', '', 'Main savings'],
      [11, 'Supermarket', 'Groceries', 2310, 'Debit card', '', 'Main savings'],
      [10, 'Food delivery', 'Eating out and delivery', 486, 'UPI', '', 'Main savings'],
      [9, 'Cab to airport', 'Transport and fuel', 720, 'UPI', '', 'Main savings'],
      [8, 'Train tickets', 'Travel', 1890, 'Credit card', '', ''],
      [7, 'Music streaming', 'Subscriptions', 119, 'Credit card', '', ''],
      [6, 'Online course', 'Learning and certifications', 1499, 'Credit card', '', ''],
      [5, 'Pharmacy', 'Health and fitness', 640, 'UPI', '', 'Main savings'],
      [4, 'Coffee and snacks', 'Eating out and delivery', 380, 'Cash', '', 'Cash'],
      [3, 'Broadband', 'Mobile and internet', 799, 'Net banking', '', 'Main savings'],
      [2, 'Birthday gift', 'Family and gifts', 1500, 'UPI', '', 'Main savings'],
      [1, 'Fuel', 'Transport and fuel', 1200, 'Credit card', '', ''],
    ];
    T.Spending.push(...spend.map(([b, d, c, a, pm, n, ac]) => [day(b), d, c, rupees(a), pm, n, ac]));
    T.Income.push([day(42), 'Salary', rupees(65000), '', 'Main savings'], [day(12), 'Salary', rupees(65000), '', 'Main savings'], [day(6), 'Interest and dividends', rupees(412), 'Savings interest', 'Main savings']);
    T.Investments.push([day(41), 'Index fund SIP', 'SIP', rupees(5000), '', 'Main savings'], [day(11), 'Index fund SIP', 'SIP', rupees(5000), '', 'Main savings']);
    const cc = T['Credit card'];
    cc[3][1] = 'Everyday card'; cc[4][1] = rupees(100000); cc[5][1] = '18'; cc[6][1] = '7'; cc[7][1] = rupees(0);
    this.write(cc, 3, 4, [[day(20), rupees(6149), 'Main savings', '', 'Main savings']]);
    const A = T.Accounts;
    this.write(A, 4, 0, [['Main savings', rupees(40000), day(45)], ['Cash', rupees(3000), day(45)]]);
    A[4][10] = rupees(104500); A[4][11] = day(1);
    const K = T.Categories;
    const budgets = { 'Rent and housing': 18000, Groceries: 6000, 'Eating out and delivery': 4000, 'Transport and fuel': 4000, Utilities: 2000, 'Mobile and internet': 1200, Subscriptions: 500, Shopping: 5000, 'Health and fitness': 1500, Travel: 3000 };
    K.forEach(r => { if (budgets[r[0]]) r[1] = rupees(budgets[r[0]]); });
    this.recalc(id);
  }

  // Stands in for the sheet's formulas on the Credit card and Accounts tabs.
  recalc(id) {
    const T = this.files.get(id).tabs, t = this.today;
    const num = v => Number(String(v || '').replace(/[₹,\s]/g, '')) || 0;
    const MONI = s => MON.indexOf(s);
    const pd = s => { const m = String(s || '').match(/^(\d+) (\w{3}) (\d{4})$/); return m ? new Date(+m[3], MONI(m[2]), +m[1]) : null; };
    const cc = T['Credit card'];
    const spent = T.Spending.slice(1).filter(r => r[4] === 'Credit card').reduce((a, r) => a + num(r[3]), 0);
    const paid = cc.slice(3).reduce((a, r) => a + num(r && r[5]), 0);
    const owed = num(cc[7][1]) + spent - paid, limit = num(cc[4][1]);
    cc[10][1] = rupees(spent); cc[11][1] = rupees(paid); cc[12][1] = rupees(owed); cc[13][1] = rupees(limit - owed); cc[14][1] = (owed / limit * 100).toFixed(1) + '%';
    const dueDay = +cc[6][1]; const due = t.getDate() <= dueDay ? new Date(t.getFullYear(), t.getMonth(), dueDay) : new Date(t.getFullYear(), t.getMonth() + 1, dueDay);
    cc[15][1] = fdate(due);
    const A = T.Accounts;
    let tot = [0, 0, 0, 0, 0, 0];
    for (let r = 4; r < 9; r++) {
      const row = A[r]; if (!row || !row[0]) continue;
      const name = row[0], since = pd(row[2]) || new Date(2000, 0, 1);
      const sum = (rows, ci, ai, di) => rows.slice(1).filter(x => x[ai] === name && (pd(x[di]) || 0) >= since).reduce((a, x) => a + num(x[ci]), 0);
      const inc = sum(T.Income, 2, 4, 0), out = sum(T.Spending, 3, 6, 0), inv = sum(T.Investments.filter((x, i) => !i || pd(x[0]) <= t), 3, 5, 0);
      const bills = cc.slice(3).filter(x => x && x[8] === name).reduce((a, x) => a + num(x[5]), 0);
      const exp = num(row[1]) + inc - out - inv - bills;
      row[3] = rupees(inc); row[4] = rupees(out); row[5] = rupees(inv); row[6] = rupees(bills); row[7] = rupees(0); row[8] = rupees(0); row[9] = rupees(exp);
      row[12] = row[10] ? rupees(num(row[10]) - exp) : '';
      tot = [tot[0] + inc, tot[1] + out, tot[2] + inv, tot[3] + bills, tot[4] + exp, tot[5] + num(row[10])];
    }
  }
}

module.exports = { FakeGoogle };
