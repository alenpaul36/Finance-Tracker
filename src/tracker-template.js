'use strict';
// The blank tracker: tabs, headings, category lists and the formulas the app's figures follow.
// It holds no personal data: only headers, category lists and formulas.

const TEAL = { red: 0.04, green: 0.29, blue: 0.27 };
const WHITE = { red: 1, green: 1, blue: 1 };
const PEACH = { red: 1, green: 0.95, blue: 0.91 };
const MINT = { red: 0.91, green: 0.98, blue: 0.97 };

const CATEGORIES = [
  ['Rent and housing', 'Rent, maintenance, repairs'],
  ['Groceries', 'Supermarket, vegetables, milk, household items'],
  ['Eating out and delivery', 'Restaurants, cafes, Swiggy, Zomato'],
  ['Transport and fuel', 'Fuel, cabs, autos, metro, parking, vehicle service'],
  ['Utilities', 'Electricity, water, gas cylinder'],
  ['Mobile and internet', 'Phone recharge, broadband'],
  ['Subscriptions', 'Streaming, apps, cloud storage'],
  ['Shopping', 'Clothes, electronics, home items'],
  ['Health and fitness', 'Doctor, medicines, gym'],
  ['Learning and certifications', 'Courses, exam vouchers, books'],
  ['Travel', 'Flights, trains, hotels, trips'],
  ['Family and gifts', 'Money sent to family, gifts, occasions'],
  ['Insurance', 'Health, life, vehicle premiums'],
  ['Loan EMI', 'Loan EMIs. Credit card EMIs are part of the card bill, so log them on the Credit card tab'],
  ['Other', "Anything that doesn't fit above"],
];
const METHODS = ['UPI', 'Credit card', 'Debit card', 'Cash', 'Net banking', 'Wallet'];
const SOURCES = ['Salary', 'Freelance or consulting', 'Interest and dividends', 'Refunds and cashback', 'Other'];
const INVEST_TYPES = ['SIP', 'Mutual fund', 'Fixed deposit', 'Recurring deposit', 'Stocks', 'PPF or EPF', 'NPS', 'Gold', 'Other'];

const TABS = [
  { id: 101, title: 'Spending', cols: 7, color: { red: 0.94, green: 0.44, blue: 0.35 } },
  { id: 102, title: 'Income', cols: 5, color: { red: 0.12, green: 0.64, blue: 0.61 } },
  { id: 103, title: 'Investments', cols: 6, color: { red: 0.36, green: 0.42, blue: 0.75 } },
  { id: 104, title: 'Credit card', cols: 14, color: { red: 0.95, green: 0.65, blue: 0.2 } },
  { id: 105, title: 'Accounts', cols: 13, color: { red: 0.3, green: 0.6, blue: 0.4 } },
  { id: 106, title: 'Categories', cols: 7, color: { red: 0.5, green: 0.5, blue: 0.5 } },
  { id: 107, title: 'How to use', cols: 2, color: { red: 0.5, green: 0.5, blue: 0.5 } },
];
// The Credit card tab: a table of cards (rows 5 to 12) and the bill payments (from row 17).
const CARD_HEAD = ['Card name', 'Credit limit', 'Statement day', 'Payment due day', 'Owed on the start date', 'Start date', 'Currency', 'Ends in', 'Spent since then', 'Paid since then', 'Owed now', 'Available credit', 'Credit used', 'Next payment due'];
const BILL_HEAD = ['Date', 'Amount paid', 'Paid from', 'Notes', 'Bank account', 'Card', 'Statement'];
const SID = Object.fromEntries(TABS.map(t => [t.title, t.id]));

function accountsRows() {
  const rows = [];
  for (let r = 5; r <= 9; r++) {
    rows.push([
      '', '', '',
      `=IF($A${r}="","",SUMIFS(Income!$C:$C,Income!$E:$E,$A${r},Income!$A:$A,">="&N($C${r})))`,
      `=IF($A${r}="","",SUMIFS(Spending!$D:$D,Spending!$G:$G,$A${r},Spending!$A:$A,">="&N($C${r})))`,
      `=IF($A${r}="","",SUMIFS(Investments!$D:$D,Investments!$F:$F,$A${r},Investments!$A:$A,">="&N($C${r}),Investments!$A:$A,"<="&TODAY()))`,
      `=IF($A${r}="","",SUMIFS('Credit card'!$B$17:$B,'Credit card'!$E$17:$E,$A${r},'Credit card'!$A$17:$A,">="&N($C${r})))`,
      `=IF($A${r}="","",SUMIFS($D$14:$D$200,$C$14:$C$200,$A${r},$A$14:$A$200,">="&N($C${r})))`,
      `=IF($A${r}="","",SUMIFS($D$14:$D$200,$B$14:$B$200,$A${r},$A$14:$A$200,">="&N($C${r})))`,
      `=IF($A${r}="","",IF($B${r}="","Add opening balance",$B${r}+$D${r}-$E${r}-$F${r}-$G${r}+$H${r}-$I${r}))`,
      '', '',
      `=IF(OR($A${r}="",$K${r}="",NOT(ISNUMBER($J${r}))),"",$K${r}-$J${r})`,
    ]);
  }
  return rows;
}

function values() {
  const v = [];
  const put = (range, rows) => v.push({ range, values: rows });
  put('Spending!A1:G1', [['Date', 'Description', 'Category', 'Amount (₹)', 'Payment method', 'Notes', 'Bank account']]);
  put('Income!A1:E1', [['Date', 'Source', 'Amount (₹)', 'Notes', 'Bank account']]);
  put('Investments!A1:F1', [['Date', 'Investment', 'Type', 'Amount (₹)', 'Notes', 'Paid from']]);
  // Credit cards: one row per card (up to 8), then the bill payments below.
  const cardRows = [];
  for (let r = 5; r <= 12; r++) {
    const since = `">"&N($F${r})`;
    cardRows.push(['', '', '', '', '', '', '', '',
      `=IF($A${r}="","",SUMIFS(Spending!$D:$D,Spending!$E:$E,"Credit card",Spending!$G:$G,$A${r},Spending!$A:$A,${since}))`,
      `=IF($A${r}="","",SUMIFS($B$17:$B,$F$17:$F,$A${r},$A$17:$A,${since}))`,
      `=IF($A${r}="","",N($E${r})+$I${r}-$J${r})`,
      `=IF(OR($A${r}="",N($B${r})=0),"",$B${r}-MAX($K${r},0))`,
      `=IF(OR($A${r}="",N($B${r})=0),"",MAX($K${r},0)/$B${r})`,
      `=IF(OR($A${r}="",$D${r}=""),"",IF(DAY(TODAY())<=$D${r},DATE(YEAR(TODAY()),MONTH(TODAY()),$D${r}),DATE(YEAR(EDATE(TODAY(),1)),MONTH(EDATE(TODAY(),1)),$D${r})))`]);
  }
  put("'Credit card'!A1:N4", [
    ['Credit cards', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['Add each card once. Card purchases go on Spending with payment method Credit card and the card name as the account. Bill payments go below.', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    CARD_HEAD,
  ]);
  put("'Credit card'!A5:N12", cardRows);
  put("'Credit card'!A15:G16", [['Bill payments', '', '', '', '', '', ''], BILL_HEAD]);
  put('Accounts!A1:M4', [
    ['Bank accounts', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['Add each account once with its opening balance. Enter the balance your bank shows now in column K to see any gap.', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['Account', 'Opening balance (₹)', 'Opening date', 'Income in', 'Spending out', 'Invested out', 'Card bills paid', 'Moved in', 'Moved out', 'Expected balance', 'Balance per bank (₹)', 'Balance date', 'Gap (bank minus expected)'],
  ]);
  put('Accounts!A5:M9', accountsRows());
  put('Accounts!A10:M10', [['Total', '=SUM(B5:B9)', '', '=SUM(D5:D9)', '=SUM(E5:E9)', '=SUM(F5:F9)', '=SUM(G5:G9)', '=SUM(H5:H9)', '=SUM(I5:I9)', '=SUM(J5:J9)', '=SUM(K5:K9)', '', '=SUM(M5:M9)']]);
  put('Accounts!A12:G13', [
    ['Money moved between your own accounts', '', '', '', '', '', 'Logged without a bank account'],
    ['Date', 'From', 'To', 'Amount (₹)', 'Notes', '', "Where it's logged"],
  ]);
  put('Accounts!G14:H16', [
    ['Spending', '=COUNTIFS(Spending!$A$2:$A,"<>",Spending!$G$2:$G,"")'],
    ['Income', '=COUNTIFS(Income!$A$2:$A,"<>",Income!$E$2:$E,"")'],
    ['Card bills', "=COUNTIFS('Credit card'!$A$17:$A,\"<>\",'Credit card'!$E$17:$E,\"\")"],
  ]);
  const cat = [['Spending category', 'Monthly budget (₹)', 'What goes here', '', 'Payment method', '', 'Income source']];
  const n = Math.max(CATEGORIES.length, METHODS.length, SOURCES.length);
  for (let i = 0; i < n; i++) {
    const c = CATEGORIES[i] || ['', ''];
    cat.push([c[0], '', c[1], '', METHODS[i] || '', '', SOURCES[i] || '']);
  }
  put(`Categories!A1:G${cat.length}`, cat);
  put('Categories!I1:I' + (INVEST_TYPES.length + 1), [['Investment type'], ...INVEST_TYPES.map(t => [t])]);
  put('How to use!A1:B12'.replace('How to use', "'How to use'"), [
    ['How to use this tracker', ''],
    ['1', 'Finance Tracker created this sheet for you. The app reads and adds rows here, and you can also edit it directly.'],
    ['2', 'Add your bank accounts on the Accounts tab with an opening balance and date.'],
    ['3', 'Set a monthly budget for each category on the Categories tab (column B). Leave blank for no limit.'],
    ['4', 'Log every purchase on Spending. Card purchases use payment method Credit card.'],
    ['5', 'Log money that comes in on Income.'],
    ['6', 'Log SIPs, FDs and other investments on Investments, so they count as savings, not spending.'],
    ['7', 'Add each credit card on the Credit card tab and log each bill payment below the cards.'],
    ['8', 'Log transfers between your own accounts at the bottom of the Accounts tab, so they are not counted as spending.'],
    ['9', 'Dates use the calendar picker: double-click a date cell.'],
    ['10', 'Amounts are in rupees. Type numbers only, without the ₹ sign.'],
    ['', 'Keep this sheet private. Anyone you share it with can see your finances.'],
  ]);
  return v;
}

const grid = (sid, r0, r1, c0, c1) => ({ sheetId: sid, startRowIndex: r0, endRowIndex: r1, startColumnIndex: c0, endColumnIndex: c1 });
const headerFmt = range => ({
  repeatCell: {
    range,
    cell: { userEnteredFormat: { backgroundColor: TEAL, textFormat: { foregroundColor: WHITE, bold: true }, wrapStrategy: 'WRAP', verticalAlignment: 'MIDDLE' } },
    fields: 'userEnteredFormat(backgroundColor,textFormat,wrapStrategy,verticalAlignment)',
  },
});
const numFmt = (range, type, pattern) => ({
  repeatCell: { range, cell: { userEnteredFormat: { numberFormat: { type, pattern } } }, fields: 'userEnteredFormat.numberFormat' },
});
const fill = (range, color) => ({ repeatCell: { range, cell: { userEnteredFormat: { backgroundColor: color } }, fields: 'userEnteredFormat.backgroundColor' } });
const bold = range => ({ repeatCell: { range, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } });
const listRule = (range, src) => ({
  setDataValidation: { range, rule: { condition: { type: 'ONE_OF_RANGE', values: [{ userEnteredValue: src }] }, strict: false, showCustomUi: true } },
});
const dateRule = range => ({
  setDataValidation: { range, rule: { condition: { type: 'DATE_IS_VALID' }, strict: false, inputMessage: 'Double-click to pick a date' } },
});
const widths = (sid, list) => list.map((px, i) => ({
  updateDimensionProperties: { range: { sheetId: sid, dimension: 'COLUMNS', startIndex: i, endIndex: i + 1 }, properties: { pixelSize: px }, fields: 'pixelSize' },
}));
const freeze = (sid, rows) => ({ updateSheetProperties: { properties: { sheetId: sid, gridProperties: { frozenRowCount: rows } }, fields: 'gridProperties.frozenRowCount' } });

const RUPEE = '₹#,##0.00';
const DATE = 'd mmm yyyy';
const LOG_ROWS = 5000;

function format() {
  const r = [];
  const S = SID.Spending, I = SID.Income, V = SID.Investments, C = SID['Credit card'], A = SID.Accounts, K = SID.Categories, H = SID['How to use'];
  const catEnd = CATEGORIES.length + 1;
  // Logs
  r.push(headerFmt(grid(S, 0, 1, 0, 7)), freeze(S, 1), ...widths(S, [110, 260, 190, 110, 130, 220, 160]));
  r.push(numFmt(grid(S, 1, LOG_ROWS, 0, 1), 'DATE', DATE), numFmt(grid(S, 1, LOG_ROWS, 3, 4), 'CURRENCY', RUPEE), dateRule(grid(S, 1, LOG_ROWS, 0, 1)));
  r.push(listRule(grid(S, 1, LOG_ROWS, 2, 3), `=Categories!$A$2:$A$${catEnd}`), listRule(grid(S, 1, LOG_ROWS, 4, 5), '=Categories!$E$2:$E$20'), listRule(grid(S, 1, LOG_ROWS, 6, 7), '=Accounts!$A$5:$A$9'));
  r.push(headerFmt(grid(I, 0, 1, 0, 5)), freeze(I, 1), ...widths(I, [110, 200, 120, 240, 160]));
  r.push(numFmt(grid(I, 1, LOG_ROWS, 0, 1), 'DATE', DATE), numFmt(grid(I, 1, LOG_ROWS, 2, 3), 'CURRENCY', RUPEE), dateRule(grid(I, 1, LOG_ROWS, 0, 1)));
  r.push(listRule(grid(I, 1, LOG_ROWS, 1, 2), '=Categories!$G$2:$G$20'), listRule(grid(I, 1, LOG_ROWS, 4, 5), '=Accounts!$A$5:$A$9'));
  r.push(headerFmt(grid(V, 0, 1, 0, 6)), freeze(V, 1), ...widths(V, [110, 240, 150, 120, 220, 160]));
  r.push(numFmt(grid(V, 1, LOG_ROWS, 0, 1), 'DATE', DATE), numFmt(grid(V, 1, LOG_ROWS, 3, 4), 'CURRENCY', RUPEE), dateRule(grid(V, 1, LOG_ROWS, 0, 1)));
  r.push(listRule(grid(V, 1, LOG_ROWS, 2, 3), `=Categories!$I$2:$I$${INVEST_TYPES.length + 1}`), listRule(grid(V, 1, LOG_ROWS, 5, 6), '=Accounts!$A$5:$A$9'));
  // Credit card
  r.push(headerFmt(grid(C, 0, 1, 0, 14)), headerFmt(grid(C, 3, 4, 0, 14)), headerFmt(grid(C, 14, 16, 0, 7)), ...widths(C, [180, 120, 100, 110, 130, 110, 90, 80, 120, 120, 120, 120, 100, 130]));
  r.push(fill(grid(C, 4, 12, 0, 8), PEACH), numFmt(grid(C, 4, 12, 1, 2), 'CURRENCY', RUPEE), numFmt(grid(C, 4, 12, 4, 5), 'CURRENCY', RUPEE), numFmt(grid(C, 4, 12, 5, 6), 'DATE', DATE));
  r.push(numFmt(grid(C, 4, 12, 8, 12), 'CURRENCY', RUPEE), numFmt(grid(C, 4, 12, 12, 13), 'PERCENT', '0.0%'), numFmt(grid(C, 4, 12, 13, 14), 'DATE', DATE));
  r.push(numFmt(grid(C, 16, 1000, 0, 1), 'DATE', DATE), numFmt(grid(C, 16, 1000, 1, 2), 'CURRENCY', RUPEE), dateRule(grid(C, 16, 1000, 0, 1)), listRule(grid(C, 16, 1000, 4, 5), '=Accounts!$A$5:$A$9'), listRule(grid(C, 16, 1000, 5, 6), "='Credit card'!$A$5:$A$12"));
  // Accounts
  r.push(headerFmt(grid(A, 0, 1, 0, 13)), headerFmt(grid(A, 3, 4, 0, 13)), headerFmt(grid(A, 11, 12, 0, 5)), headerFmt(grid(A, 12, 13, 0, 5)), headerFmt(grid(A, 11, 13, 6, 8)));
  r.push(freeze(A, 4), ...widths(A, [160, 130, 110, 110, 110, 110, 120, 110, 110, 130, 130, 110, 150]));
  r.push(fill(grid(A, 4, 9, 0, 3), PEACH), fill(grid(A, 4, 9, 10, 12), PEACH), bold(grid(A, 9, 10, 0, 13)), fill(grid(A, 9, 10, 0, 13), MINT));
  r.push(numFmt(grid(A, 4, 10, 1, 2), 'CURRENCY', RUPEE), numFmt(grid(A, 4, 10, 3, 11), 'CURRENCY', RUPEE), numFmt(grid(A, 4, 10, 12, 13), 'CURRENCY', RUPEE));
  r.push(numFmt(grid(A, 4, 9, 2, 3), 'DATE', DATE), numFmt(grid(A, 4, 9, 11, 12), 'DATE', DATE), dateRule(grid(A, 4, 9, 2, 3)), dateRule(grid(A, 4, 9, 11, 12)));
  r.push(numFmt(grid(A, 13, 200, 0, 1), 'DATE', DATE), numFmt(grid(A, 13, 200, 3, 4), 'CURRENCY', RUPEE), dateRule(grid(A, 13, 200, 0, 1)));
  r.push(listRule(grid(A, 13, 200, 1, 2), '=$A$5:$A$9'), listRule(grid(A, 13, 200, 2, 3), '=$A$5:$A$9'));
  // Categories
  r.push(headerFmt(grid(K, 0, 1, 0, 3)), headerFmt(grid(K, 0, 1, 4, 5)), headerFmt(grid(K, 0, 1, 6, 7)), headerFmt(grid(K, 0, 1, 8, 9)), freeze(K, 1));
  r.push(...widths(K, [220, 150, 360, 30, 150, 30, 200, 30, 170]), fill(grid(K, 1, catEnd, 1, 2), PEACH));
  r.push(numFmt(grid(K, 1, catEnd, 1, 2), 'CURRENCY', RUPEE));
  // How to use
  r.push(headerFmt(grid(H, 0, 1, 0, 2)), ...widths(H, [50, 720]));
  r.push({ repeatCell: { range: grid(H, 1, 12, 1, 2), cell: { userEnteredFormat: { wrapStrategy: 'WRAP' } }, fields: 'userEnteredFormat.wrapStrategy' } });
  return r;
}

function template({ title, timeZone }) {
  return {
    create: {
      properties: { title, locale: 'en_IN', timeZone: timeZone || 'Asia/Kolkata' },
      sheets: TABS.map((t, i) => ({ properties: { sheetId: t.id, title: t.title, index: i, tabColor: t.color, gridProperties: { rowCount: t.title === 'How to use' ? 40 : (['Spending', 'Income', 'Investments'].includes(t.title) ? LOG_ROWS : 1000), columnCount: Math.max(t.cols, t.title === 'Categories' ? 9 : t.cols) } } })),
    },
    values: values(),
    format: format(),
  };
}

module.exports = { template, CATEGORIES, METHODS, SOURCES, INVEST_TYPES, TABS, CARD_HEAD, BILL_HEAD };
