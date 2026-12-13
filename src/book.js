'use strict';
// The tracker "book": the same tabs and columns as the Google Sheet version, kept on this computer.
// Cells are stored as the text a spreadsheet would show ("1 Dec 2026", "₹2,000.00"), and the
// figures that were formulas in the sheet (card owed, account balances) are worked out in recalc().
// Nothing here is ever evaluated as a formula.

const { template } = require('./tracker-template');

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TAB_NAMES = ['Spending', 'Income', 'Investments', 'Credit card', 'Accounts', 'Categories', 'How to use'];
const MAX_ROWS = 20000, MAX_COLS = 16, MAX_CELL = 500, MAX_BATCH = 2000;

const fdate = d => `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
const fromSerial = n => { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
// Currencies the tracker can hold. Rates are rupees for one unit, editable on the Categories tab.
const CURRENCIES = {
  INR: { sym: '₹', loc: 'en-IN', name: 'Indian rupee', rate: 1 },
  USD: { sym: '$', loc: 'en-US', name: 'US dollar', rate: 93 },
  EUR: { sym: '€', loc: 'en-IE', name: 'Euro', rate: 100 },
  AED: { sym: 'AED ', loc: 'en-AE', name: 'UAE dirham', rate: 25.3 },
};
const CODES = Object.keys(CURRENCIES);
const curOf = v => { const c = String(v == null ? '' : v).trim().toUpperCase(); return CURRENCIES[c] ? c : 'INR'; };
const fmtMoney = (n, cur = 'INR') => { const c = CURRENCIES[curOf(cur)]; return (n < 0 ? '-' : '') + c.sym + Math.abs(Number(n)).toLocaleString(c.loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
const rupees = n => fmtMoney(n, 'INR');
const MONEY_TEXT = /^-?(₹|\$|€|AED ?)?[\d,]+(\.\d+)?$/;
// Where each entry tab keeps its amount and its currency.
const ENTRY = { Spending: { amt: 3, cur: 7 }, Income: { amt: 2, cur: 5 }, Investments: { amt: 3, cur: 6 } };
const colNum = s => s.split('').reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
const err = (code, message) => Object.assign(new Error(message), { code });

function num(v) {
  if (typeof v === 'number') return v;
  const s = String(v == null ? '' : v).trim();
  if (!s) return 0;
  const n = parseFloat(s.replace(/[^0-9.]/g, ''));
  return isNaN(n) ? 0 : (/^-|^\(/.test(s) ? -n : n);
}
function pdate(v) {
  const s = String(v == null ? '' : v).trim();
  let m = s.match(/^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/);
  if (m) { const mi = MON.indexOf(m[2][0].toUpperCase() + m[2].slice(1).toLowerCase()); if (mi >= 0) return new Date(+m[3], mi, +m[1]); }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  return null;
}
const blank = v => v == null || String(v).trim() === '';

function parseRange(range) {
  const m = String(range).match(/^(?:(?:'([^']+)'|([^!']+))!)([A-Z]{1,2})(\d{1,6})(?::([A-Z]{1,2})(\d{1,6}))?$/);
  if (!m) throw err('bad_input', 'Bad range');
  const r = { tab: m[1] || m[2], c0: colNum(m[3]), r0: +m[4] - 1, c1: m[5] ? colNum(m[5]) : colNum(m[3]), r1: m[6] ? +m[6] - 1 : +m[4] - 1 };
  if (!TAB_NAMES.includes(r.tab)) throw err('bad_input', 'Unknown tab');
  if (r.c1 < r.c0 || r.r1 < r.r0 || r.c1 >= MAX_COLS || r.r0 < 0 || r.r1 > MAX_ROWS + 50) throw err('bad_input', 'Bad range');
  return r;
}

// Which cells hold a date or an amount, so numbers written there are shown the same way a sheet would.
function kindOf(tab, r, c) {
  if (ENTRY[tab] && r >= 1 && c === ENTRY[tab].cur) return 'cur';
  if (tab === 'Credit card' && r === 8 && c === 1) return 'cur';
  if (tab === 'Accounts' && r >= 4 && r <= 8 && c === 13) return 'cur';
  if (tab === 'Categories' && r >= 1 && r <= 4 && c === 11) return 'rate';
  if (tab === 'Categories' && r === 6 && c === 11) return 'cur';
  if (tab === 'Spending' && r >= 1) return c === 0 ? 'date' : c === 3 ? 'money' : '';
  if (tab === 'Income' && r >= 1) return c === 0 ? 'date' : c === 2 ? 'money' : '';
  if (tab === 'Investments' && r >= 1) return c === 0 ? 'date' : c === 3 ? 'money' : '';
  if (tab === 'Credit card') {
    if (c === 1 && (r === 4 || r === 7)) return 'money';
    if (r >= 3 && c === 4) return 'date';
    if (r >= 3 && c === 5) return 'money';
  }
  if (tab === 'Accounts') {
    if (r >= 4 && r <= 8) return c === 1 || c === 10 ? 'money' : c === 2 || c === 11 ? 'date' : '';
    if (r >= 13 && c <= 4) return c === 0 ? 'date' : c === 3 ? 'money' : '';
  }
  if (tab === 'Categories' && r >= 1 && c === 1) return 'money';
  return '';
}

function show(tab, r, c, v) {
  if (v == null) return '';
  const k = kindOf(tab, r, c);
  if (typeof v === 'number') {
    if (!isFinite(v)) throw err('bad_input', 'Bad number');
    if (k === 'date') return fdate(fromSerial(v));
    if (k === 'money') return rupees(Math.round(v * 100) / 100);
    if (k === 'rate') { if (!(v > 0) || v > 1e7) throw err('bad_input', 'Exchange rates must be above zero'); return String(Math.round(v * 1e4) / 1e4); }
    return String(v);
  }
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (k === 'rate') return show(tab, r, c, num(v));
  let s = String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, MAX_CELL);
  if (k === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(s)) { const d = pdate(s); if (d) s = fdate(d); }
  if (k === 'money' && /^-?[\d,]+(\.\d+)?$/.test(s.trim())) s = rupees(num(s));
  if (k === 'cur') s = blank(s) ? '' : curOf(s);
  return s;
}

const HOW_TO = [
  ['How to use this tracker', ''],
  ['1', 'Finance Tracker keeps this data encrypted on your computer. This Excel file is a copy that it saves for you.'],
  ['2', 'Changes you make in this copy are not read back by the app. To bring rows in, use Bring in an Excel or CSV file in the app\'s Settings.'],
  ['3', 'Add your bank accounts, card details and monthly limits in the app, on the Accounts and card and Budgets pages.'],
  ['4', 'Card purchases count as spending on the day you buy, so card bill payments are logged separately and not counted again.'],
  ['5', 'SIPs, FDs and other investments go on Investments, so they count as savings, not spending.'],
  ['6', 'Transfers between your own accounts are logged under Accounts, so they are not counted as spending.'],
  ['7', 'Each entry, account and the card has its own currency (INR, USD, EUR or AED). Totals are shown in your main currency, using the exchange rates on the Categories tab.'],
  ['', 'This copy is not encrypted. Anyone who can open the folder it is saved in can read it.'],
];

class Book {
  constructor(tabs, opts = {}) {
    this.tabs = tabs;
    this.today = opts.today || (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); });
  }

  static create(opts = {}) {
    const t = template({ title: 'Finance Tracker', timeZone: 'Asia/Kolkata' });
    const tabs = Object.fromEntries(TAB_NAMES.map(n => [n, []]));
    for (const v of t.values) {
      const r = parseRange(v.range);
      v.values.forEach((row, i) => row.forEach((x, j) => {
        const g = tabs[r.tab];
        g[r.r0 + i] = g[r.r0 + i] || [];
        g[r.r0 + i][r.c0 + j] = typeof x === 'string' && x.startsWith('=') ? '' : x;
      }));
    }
    tabs['Credit card'][1][0] = 'Fill in the card details once in the app. Card purchases go on Spending with payment method Credit card, and bill payments on the right.';
    tabs.Accounts[1][0] = 'Add each account once with its opening balance. Enter the balance your bank shows now to see any gap.';
    tabs['How to use'] = HOW_TO.map(r => r.slice());
    const b = new Book(tabs, opts);
    b.tidy(); b.recalc();
    return b;
  }

  tidy() {
    for (const n of TAB_NAMES) {
      const g = this.tabs[n] = Array.isArray(this.tabs[n]) ? this.tabs[n] : [];
      for (let i = 0; i < g.length; i++) g[i] = Array.isArray(g[i]) ? g[i].map(v => (v == null ? '' : String(v))) : [];
    }
  }

  grid(tab) { const g = this.tabs[tab]; if (!g) throw err('not_found', 'Unknown tab'); return g; }
  at(g, r, c) { return (g[r] && g[r][c] != null) ? g[r][c] : ''; }
  put(g, r, c, v) { while (g.length <= r) g.push([]); g[r][c] = v; }

  get(range) {
    const r = parseRange(range), g = this.grid(r.tab), out = [];
    for (let y = r.r0; y <= Math.min(r.r1, g.length - 1); y++) {
      const row = [];
      for (let x = r.c0; x <= r.c1; x++) row.push(this.at(g, y, x));
      while (row.length && row[row.length - 1] === '') row.pop();
      out.push(row);
    }
    while (out.length && !out[out.length - 1].length) out.pop();
    return out;
  }

  checkValues(values, width) {
    if (!Array.isArray(values) || values.length > MAX_BATCH || !values.every(Array.isArray)) throw err('bad_input', 'Bad values');
    if (values.some(row => row.length > width)) throw err('bad_input', 'Too many columns for the range');
  }

  update(range, values) {
    const r = parseRange(range), g = this.grid(r.tab);
    this.checkValues(values, r.c1 - r.c0 + 1);
    if (values.length > r.r1 - r.r0 + 1) throw err('bad_input', 'Too many rows for the range');
    values.forEach((row, i) => row.forEach((v, j) => this.put(g, r.r0 + i, r.c0 + j, show(r.tab, r.r0 + i, r.c0 + j, v))));
    this.recalc();
    return { updatedRows: values.length };
  }

  // Adds rows under the last filled row of the range's columns, as a spreadsheet's append does.
  append(range, values) {
    const r = parseRange(range), g = this.grid(r.tab);
    this.checkValues(values, r.c1 - r.c0 + 1);
    let y = r.r0;
    for (let i = g.length - 1; i > r.r0; i--) { let used = false; for (let x = r.c0; x <= r.c1; x++) if (!blank(this.at(g, i, x))) used = true; if (used) { y = i; break; } }
    const start = y + 1;
    if (start + values.length > MAX_ROWS) throw err('too_big', 'The tracker is full for this tab');
    values.forEach((row, i) => row.forEach((v, j) => this.put(g, start + i, r.c0 + j, show(r.tab, start + i, r.c0 + j, v))));
    this.recalc();
    return { updates: { updatedRange: `${r.tab}!${start + 1}:${start + values.length}`, updatedRows: values.length } };
  }

  // Removes one logged row. "expect" is the row as the app showed it, so a row that moved is not removed.
  deleteRow(tab, row, expect) {
    const g = this.grid(tab), y = Number(row) - 1;
    let c0 = 0, c1 = MAX_COLS - 1, first = 1;
    if (tab === 'Credit card') { c0 = 4; c1 = 8; first = 3; }
    else if (tab === 'Accounts') { c0 = 0; c1 = 4; first = 13; }
    else if (!['Spending', 'Income', 'Investments'].includes(tab)) throw err('bad_input', 'Rows on that tab can\'t be deleted');
    if (!Number.isInteger(y) || y < first || y >= g.length) throw err('not_found', 'That row is not there any more');
    const cur = []; for (let x = c0; x <= c1; x++) cur.push(this.at(g, y, x));
    const want = (Array.isArray(expect) ? expect : []).map(v => String(v == null ? '' : v));
    if (!want.length || want.some((v, i) => v !== (cur[i] || ''))) throw err('conflict', 'That row changed. Refresh and try again.');
    if (c0 === 0 && c1 === MAX_COLS - 1) g.splice(y, 1);
    else {
      for (let i = y; i < g.length; i++) for (let x = c0; x <= c1; x++) {
        const v = this.at(g, i + 1, x);
        if (g[i]) g[i][x] = v;
      }
    }
    this.recalc();
    return { deleted: 1 };
  }

  info() { return { properties: { title: 'Finance Tracker' }, sheets: TAB_NAMES.map(title => ({ properties: { title } })) }; }

  // The figures that were formulas in the sheet version.
  // Adds the currency columns and rates to a tracker made before they existed. Safe to run every time.
  migrate() {
    const T = this.tabs, set = (g, r, c, v) => { if (blank(this.at(g, r, c))) this.put(g, r, c, v); };
    set(T.Spending, 0, 7, 'Currency'); set(T.Income, 0, 5, 'Currency'); set(T.Investments, 0, 6, 'Currency');
    set(T['Credit card'], 8, 0, 'Card currency'); set(T.Accounts, 3, 13, 'Currency');
    const C = T.Categories;
    set(C, 0, 10, 'Currency'); set(C, 0, 11, 'Rupees for 1 unit');
    CODES.forEach((code, i) => { set(C, i + 1, 10, code); set(C, i + 1, 11, String(CURRENCIES[code].rate)); });
    set(C, 6, 10, 'Main currency'); set(C, 6, 11, 'INR');
    for (const [tab, rmax] of [['Spending', 0], ['Income', 0], ['Investments', 0], ['Credit card', 7], ['Accounts', 12], ['Categories', 0]]) {
      const g = T[tab];
      for (let r = 0; r <= rmax; r++) (g[r] || []).forEach((v, c) => { if (typeof v === 'string' && v.includes(' (₹)')) g[r][c] = v.replace(' (₹)', ''); });
    }
  }

  // Rupees for one unit of each currency, from the Categories tab, and the main currency.
  rates() {
    const C = this.tabs.Categories, out = {};
    for (const code of CODES) {
      let v = CURRENCIES[code].rate;
      for (let r = 1; r <= 4; r++) if (this.at(C, r, 10) === code) { const n = num(this.at(C, r, 11)); if (n > 0) v = n; }
      out[code] = code === 'INR' ? 1 : v;
    }
    return { rate: out, main: curOf(this.at(C, 6, 11)) };
  }

  recalc() {
    this.migrate();
    const T = this.tabs, today = this.today(), A = T.Accounts, cc = T['Credit card'];
    const rows = (g, from) => g.slice(from).filter(Boolean);
    const set = (g, r, c, v) => this.put(g, r, c, v);
    const { rate, main } = this.rates();
    const conv = (n, from, to) => n * rate[curOf(from)] / rate[curOf(to)];
    // Each amount is shown in its own currency.
    for (const [tab, e] of Object.entries(ENTRY)) T[tab].forEach((row, r) => {
      if (r < 1 || !row || blank(row[e.amt]) || !MONEY_TEXT.test(String(row[e.amt]).trim())) return;
      row[e.amt] = fmtMoney(num(row[e.amt]), row[e.cur]);
    });
    const ccCur = curOf(this.at(cc, 8, 1));
    const restyle = (g, r, c, cur) => { const v = this.at(g, r, c); if (!blank(v) && MONEY_TEXT.test(String(v).trim())) set(g, r, c, fmtMoney(num(v), cur)); };
    restyle(cc, 4, 1, ccCur); restyle(cc, 7, 1, ccCur);
    cc.forEach((row, r) => { if (r >= 3) restyle(cc, r, 5, ccCur); });
    T.Categories.forEach((row, r) => { if (r >= 1) restyle(T.Categories, r, 1, main); });
    const entryCur = (tab, x) => x[ENTRY[tab].cur];
    // Credit card, in the card's currency
    const spent = rows(T.Spending, 1).filter(r => r[4] === 'Credit card').reduce((a, r) => a + conv(num(r[3]), r[7], ccCur), 0);
    const paid = rows(cc, 3).reduce((a, r) => a + num(r[5]), 0);
    const money = n => fmtMoney(n, ccCur);
    const owed = num(this.at(cc, 7, 1)) + spent - paid, limitTxt = this.at(cc, 4, 1), limit = num(limitTxt);
    set(cc, 10, 1, money(spent)); set(cc, 11, 1, money(paid)); set(cc, 12, 1, money(owed));
    set(cc, 13, 1, blank(limitTxt) ? '' : money(limit - owed));
    set(cc, 14, 1, limit ? (owed / limit * 100).toFixed(1) + '%' : '');
    const dueDay = Math.round(num(this.at(cc, 6, 1)));
    if (blank(this.at(cc, 6, 1)) || dueDay < 1) set(cc, 15, 1, '');
    else {
      const due = today.getDate() <= dueDay ? new Date(today.getFullYear(), today.getMonth(), dueDay) : new Date(today.getFullYear(), today.getMonth() + 1, dueDay);
      set(cc, 15, 1, fdate(due));
    }
    // Accounts
    // Accounts, each in its own currency. A transfer's amount is in the currency of the account it leaves;
    // a card bill is in the card's currency.
    const moves = rows(A, 13);
    const acctCur = {};
    for (let r = 4; r <= 8; r++) if (!blank(this.at(A, r, 0))) acctCur[this.at(A, r, 0)] = curOf(this.at(A, r, 13));
    const tot = { b: 0, d: 0, e: 0, f: 0, g: 0, h: 0, i: 0, j: 0, k: 0, m: 0 };
    for (let r = 4; r <= 8; r++) {
      const name = this.at(A, r, 0);
      if (blank(name)) { for (const c of [3, 4, 5, 6, 7, 8, 9, 12]) set(A, r, c, ''); continue; }
      const cur = acctCur[name], fm = n => fmtMoney(n, cur), toMain = n => conv(n, cur, main);
      for (const c of [1, 10]) restyle(A, r, c, cur);
      const sinceD = pdate(this.at(A, r, 2)), since = sinceD ? +sinceD : -Infinity;
      const ok = d => d && +d >= since;
      const sum = (list, nameCol, dateCol, amtCol, curFn, extra) => list.filter(x => x[nameCol] === name && ok(pdate(x[dateCol])) && (!extra || extra(x))).reduce((a, x) => a + conv(num(x[amtCol]), curFn(x), cur), 0);
      const d = sum(rows(T.Income, 1), 4, 0, 2, x => entryCur('Income', x));
      const e = sum(rows(T.Spending, 1), 6, 0, 3, x => entryCur('Spending', x));
      const f = sum(rows(T.Investments, 1), 5, 0, 3, x => entryCur('Investments', x), x => +pdate(x[0]) <= +today);
      const gg = sum(rows(cc, 3), 8, 4, 5, () => ccCur);
      const h = sum(moves, 2, 0, 3, x => acctCur[x[1]] || cur), i = sum(moves, 1, 0, 3, () => cur);
      set(A, r, 3, fm(d)); set(A, r, 4, fm(e)); set(A, r, 5, fm(f)); set(A, r, 6, fm(gg)); set(A, r, 7, fm(h)); set(A, r, 8, fm(i));
      const bTxt = this.at(A, r, 1);
      let j = null;
      if (blank(bTxt)) set(A, r, 9, 'Add opening balance');
      else { j = num(bTxt) + d - e - f - gg + h - i; set(A, r, 9, fm(j)); }
      const kTxt = this.at(A, r, 10);
      set(A, r, 12, blank(kTxt) || j == null ? '' : fm(num(kTxt) - j));
      const gap = blank(kTxt) || j == null ? 0 : num(kTxt) - j;
      Object.assign(tot, { b: tot.b + toMain(num(bTxt)), d: tot.d + toMain(d), e: tot.e + toMain(e), f: tot.f + toMain(f), g: tot.g + toMain(gg), h: tot.h + toMain(h), i: tot.i + toMain(i), j: tot.j + toMain(j || 0), k: tot.k + toMain(num(kTxt)), m: tot.m + toMain(gap) });
    }
    // Transfer amounts follow the account they leave.
    moves.forEach(x => { if (x && !blank(x[3]) && MONEY_TEXT.test(String(x[3]).trim())) x[3] = fmtMoney(num(x[3]), acctCur[x[1]] || main); });
    const tm = n => fmtMoney(n, main);
    const totRow = ['Total (' + main + ')', tm(tot.b), '', tm(tot.d), tm(tot.e), tm(tot.f), tm(tot.g), tm(tot.h), tm(tot.i), tm(tot.j), tm(tot.k), '', tm(tot.m)];
    totRow.forEach((v, c) => set(A, 9, c, v));
    const noAcct = (g, from, dateCol, acctCol) => rows(g, from).filter(x => !blank(x[dateCol]) && blank(x[acctCol])).length;
    set(A, 13, 7, String(noAcct(T.Spending, 1, 0, 6)));
    set(A, 14, 7, String(noAcct(T.Income, 1, 0, 4)));
    set(A, 15, 7, String(noAcct(cc, 3, 4, 8)));
  }

  // Plain values for the Excel copy: dates as dates and amounts as numbers.
  exportRows() {
    const out = {};
    for (const n of TAB_NAMES) {
      out[n] = this.grid(n).map((row, r) => (row || []).map((v, c) => {
        const k = kindOf(n, r, c);
        if (k === 'date') { const d = pdate(v); if (d) return { d: [d.getFullYear(), d.getMonth() + 1, d.getDate()] }; }
        if (k === 'money' || (n === 'Accounts' && r >= 4 && r <= 9 && c >= 3 && c <= 12 && c !== 11) || (n === 'Credit card' && c === 1 && r >= 10 && r <= 13)) {
          const t = String(v).trim(), m = t.match(MONEY_TEXT);
          if (m) return { n: num(v), c: m[1] === '$' ? 'USD' : m[1] === '€' ? 'EUR' : m[1] && m[1].startsWith('AED') ? 'AED' : 'INR' };
        }
        return v;
      }));
    }
    return out;
  }
}

module.exports = { Book, TAB_NAMES, parseRange, rupees, fmtMoney, CURRENCIES, fdate, fromSerial, pdate, num };
