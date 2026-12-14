'use strict';
// Builds the Excel copy in the tracker's own layout: Dashboard, Monthly summary, the logs,
// Credit card, Accounts, Categories and How to use. Totals are live Excel formulas, so the copy
// keeps working when it is opened on its own. Each amount keeps its currency, and a helper column
// converts it to the main currency with the rates on the Categories tab.
// It runs in the parser worker (with ExcelJS loaded) and in Node for the tests.
(function (root) {
  const TEAL = 'FF0A4A45', TEAL2 = 'FF12807A', CORAL = 'FFE8684F', PEACH = 'FFFFF1E6', MINT = 'FFE8F8F5', GREY = 'FF8A9A98', LINE = 'FFD9E2E0', WHITE = 'FFFFFFFF', RED = 'FFC0392B';
  const SYM = { INR: '₹', USD: '$', EUR: '€', AED: 'AED ' };
  const CODES = ['INR', 'USD', 'EUR', 'AED'];
  const DEF_RATE = { INR: 1, USD: 93, EUR: 100, AED: 25.3 };
  const CAT_SLOTS = 20, MONTHS = 13;
  const curOf = v => { const c = String(v == null ? '' : v).trim().toUpperCase(); return SYM[c] ? c : 'INR'; };
  const fmt = (c, dec) => { const s = '"' + SYM[curOf(c)] + '"', n = dec === 0 ? '#,##0' : '#,##0.00'; return `${s}${n};-${s}${n}`; };
  const isObj = v => v && typeof v === 'object';
  const numOf = v => { if (isObj(v) && typeof v.n === 'number') return v.n; if (typeof v === 'number') return v; const t = String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''); const n = parseFloat(t); return t && isFinite(n) ? n : null; };
  const dateOf = v => isObj(v) && Array.isArray(v.d) ? new Date(Date.UTC(v.d[0], v.d[1] - 1, v.d[2])) : null;
  const textOf = v => (v == null || isObj(v)) ? '' : String(v);
  const blank = row => !row || row.every(v => v === '' || v == null);
  const col = n => { let s = ''; n += 1; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const RATE_OF = ref => `IFERROR(INDEX(Categories!$L$2:$L$5,MATCH(IF(${ref}="","INR",${ref}),Categories!$K$2:$K$5,0)),1)`;
  const MAINRATE = 'Categories!$L$8';
  const CARD0 = 5, CARD1 = 12, CTOT = 13, BILL0 = 17; // sheet rows on the Credit card tab

  function build(ExcelJS, tabs, opts) {
    opts = opts || {};
    const now = opts.today ? new Date(opts.today) : new Date();
    const G = n => tabs[n] || [];
    const cat = G('Categories');
    const rates = { ...DEF_RATE };
    for (let r = 1; r <= 4; r++) { const k = curOf((cat[r] || [])[10]); const v = numOf((cat[r] || [])[11]); if ((cat[r] || [])[10] && v > 0) rates[k] = k === 'INR' ? 1 : v; }
    const main = curOf((cat[6] || [])[11]);
    const cc = G('Credit card');
    const MF = fmt(main), MF0 = fmt(main, 0), MS = SYM[main];

    // ---- read the inputs
    const logs = (name, width, dateCol) => G(name).slice(1).filter(r => !blank(r) && dateOf(r[dateCol])).map(r => Array.from({ length: width }, (_, i) => r[i]));
    const spend = logs('Spending', 8, 0), income = logs('Income', 6, 0), invest = logs('Investments', 7, 0);
    // Cards on rows 5 to 12 of the app's Credit card tab, bill payments from row 17.
    const cards = cc.slice(4, 12).filter(r => r && textOf(r[0]).trim()).map(r => r.slice(0, 8));
    const bills = cc.slice(16).filter(r => r && dateOf(r[0])).map(r => [r[0], r[1], r[2], r[3], r[4], r[5]]);
    const ac = G('Accounts');
    const accts = []; for (let r = 4; r <= 8; r++) { const x = ac[r] || []; accts.push(x); }
    const moves = ac.slice(13).filter(r => r && dateOf(r[0])).map(r => [r[0], r[1], r[2], r[3], r[4]]);
    const cats = [], methods = [], sources = [], itypes = [];
    cat.slice(1).forEach(r => { r = r || []; if (textOf(r[0]).trim()) cats.push([textOf(r[0]), numOf(r[1]), textOf(r[2])]); if (textOf(r[4]).trim()) methods.push(textOf(r[4])); if (textOf(r[6]).trim()) sources.push(textOf(r[6])); if (textOf(r[8]).trim()) itypes.push(textOf(r[8])); });
    cats.splice(CAT_SLOTS);

    // The 13-month period starts at the first entry, unless that would leave this month out.
    const allDates = [...spend, ...income, ...invest].map(r => dateOf(r[0])).concat(bills.map(r => dateOf(r[0]))).filter(Boolean);
    const thisM = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
    let first = allDates.length ? new Date(Math.min(...allDates)) : thisM;
    first = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1));
    const latest = new Date(Date.UTC(thisM.getUTCFullYear(), thisM.getUTCMonth() - (MONTHS - 1), 1));
    if (first < latest) first = latest;
    if (first > thisM) first = thisM;

    const RS = Math.max(500, spend.length + 300), RI = Math.max(300, income.length + 200), RV = Math.max(300, invest.length + 200), RB = Math.max(200, bills.length + 100) + BILL0 - 1, RT = Math.max(200, moves.length + 100) + 13;
    const rng = (tab, c, last, from = 2) => `${tab}!$${c}$${from}:$${c}$${last}`;
    const SP = c => rng('Spending', c, RS), IN = c => rng('Income', c, RI), IV = c => rng('Investments', c, RV), CB = c => rng("'Credit card'", c, RB, BILL0);
    const inMonth = (tab, dcol, m) => `${tab(dcol)},">="&${m},${tab(dcol)},"<"&EDATE(${m},1)`;

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Finance Tracker';
    wb.created = now;
    wb.calcProperties = { fullCalcOnLoad: true };
    const order = ['Dashboard', 'Monthly summary', 'Spending', 'Income', 'Credit card', 'Investments', 'Accounts', 'Categories', 'How to use'];
    const color = { Dashboard: TEAL, 'Monthly summary': TEAL2, Spending: CORAL, Income: 'FF1FA39C', 'Credit card': 'FFF2A633', Investments: 'FF5C6BC0', Accounts: 'FF4D9966', Categories: GREY, 'How to use': GREY };
    const ws = {}; order.forEach(n => { ws[n] = wb.addWorksheet(n, { properties: { tabColor: { argb: color[n] } } }); });

    // ---- small style helpers
    const thin = { style: 'thin', color: { argb: LINE } };
    const box = { top: thin, left: thin, bottom: thin, right: thin };
    const put = (sh, addr, v, st) => { const c = sh.getCell(addr); c.value = v; if (st) Object.assign(c, st); return c; };
    const F = f => ({ formula: f });
    const head = (sh, row, c0, c1) => { for (let c = c0; c <= c1; c++) { const x = sh.getRow(row).getCell(c + 1); x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL } }; x.font = { bold: true, color: { argb: WHITE } }; x.alignment = { vertical: 'middle', wrapText: true }; x.border = box; } };
    const fillR = (sh, ref, argb) => { const [a, b] = ref.split(':'); const s = sh.getCell(a), e = sh.getCell(b || a); for (let r = s.row; r <= e.row; r++) for (let c = s.col; c <= e.col; c++) sh.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } }; };
    const fmtR = (sh, ref, nf) => { const [a, b] = ref.split(':'); const s = sh.getCell(a), e = sh.getCell(b || a); for (let r = s.row; r <= e.row; r++) for (let c = s.col; c <= e.col; c++) sh.getCell(r, c).numFmt = nf; };
    const boxR = (sh, ref) => { const [a, b] = ref.split(':'); const s = sh.getCell(a), e = sh.getCell(b || a); for (let r = s.row; r <= e.row; r++) for (let c = s.col; c <= e.col; c++) sh.getCell(r, c).border = box; };
    const widths = (sh, list) => list.forEach((w, i) => { if (w) sh.getColumn(i + 1).width = w; });
    const title = (sh, addr, t, size) => put(sh, addr, t, { font: { bold: true, size: size || 16, color: { argb: TEAL } } });
    const list = (sh, ref, src) => sh.dataValidations.add(ref, { type: 'list', allowBlank: true, showErrorMessage: false, formulae: [src] });
    const dateCheck = (sh, ref) => sh.dataValidations.add(ref, { type: 'date', operator: 'greaterThan', allowBlank: true, showErrorMessage: true, errorTitle: 'Date', error: 'Type a date, such as 13 Dec 2026.', formulae: [new Date(Date.UTC(2000, 0, 1))] });
    const DATE = 'd mmm yyyy', MON = 'mmm yyyy', PCT = '0.0%';

    // ---- logs
    function logTab(name, headers, rows, opt) {
      const sh = ws[name], last = opt.last;
      sh.getRow(1).values = headers; head(sh, 1, 0, headers.length - 1); sh.getRow(1).height = 30;
      rows.forEach((r, i) => {
        const x = sh.getRow(i + 2);
        r.forEach((v, c) => {
          if (c === opt.date) { x.getCell(c + 1).value = dateOf(v); return; }
          if (c === opt.amt) { const n = numOf(v); x.getCell(c + 1).value = n == null ? null : n; return; }
          if (c === opt.cur) { x.getCell(c + 1).value = curOf(v); return; }
          const t = textOf(v); x.getCell(c + 1).value = t === '' ? null : t;
        });
        x.getCell(opt.amt + 1).numFmt = fmt(curOf(r[opt.cur]));
      });
      const A = col(opt.amt), C = col(opt.cur), D = col(opt.date), H = col(opt.conv);
      for (let r = 2; r <= last; r++) {
        sh.getCell(`${H}${r}`).value = F(`IF(OR(${D}${r}="",${A}${r}=""),"",${A}${r}*${RATE_OF(C + r)}/${MAINRATE})`);
        sh.getCell(`${H}${r}`).numFmt = MF; sh.getCell(`${H}${r}`).font = { color: { argb: GREY } };
        sh.getCell(`${D}${r}`).numFmt = DATE;
        if (r > rows.length + 1) sh.getCell(`${A}${r}`).numFmt = '#,##0.00';
      }
      dateCheck(sh, `${D}2:${D}${last}`);
      list(sh, `${C}2:${C}${last}`, 'Categories!$K$2:$K$5');
      (opt.lists || []).forEach(([c, src]) => list(sh, `${c}2:${c}${last}`, src));
      widths(sh, opt.widths);
      sh.views = [{ state: 'frozen', ySplit: 1 }];
      sh.autoFilter = { from: 'A1', to: `${H}1` };
    }
    const ACCTS = 'Accounts!$A$5:$A$9';
    logTab('Spending', ['Date', 'Description', 'Category', 'Amount', 'Payment method', 'Notes', 'Bank account', 'Currency', `Amount in ${main}`], spend,
      { date: 0, amt: 3, cur: 7, conv: 8, last: RS, widths: [13, 34, 24, 14, 16, 28, 18, 10, 16], lists: [['C', `Categories!$A$2:$A$${CAT_SLOTS + 1}`], ['E', 'Categories!$E$2:$E$21'], ['G', ACCTS]] });
    logTab('Income', ['Date', 'Source', 'Amount', 'Notes', 'Bank account', 'Currency', `Amount in ${main}`], income,
      { date: 0, amt: 2, cur: 5, conv: 6, last: RI, widths: [13, 24, 14, 34, 18, 10, 16], lists: [['B', 'Categories!$G$2:$G$21'], ['E', ACCTS]] });
    logTab('Investments', ['Date', 'Investment', 'Type', 'Amount', 'Notes', 'Paid from', 'Currency', `Amount in ${main}`], invest,
      { date: 0, amt: 3, cur: 6, conv: 7, last: RV, widths: [13, 28, 18, 14, 30, 18, 10, 16], lists: [['C', 'Categories!$I$2:$I$21'], ['F', ACCTS]] });

    // ---- Categories (rates first, because every conversion reads them)
    {
      const sh = ws.Categories;
      sh.getRow(1).values = ['Spending category', `Monthly limit (${main})`, 'What goes here', null, 'Payment method', null, 'Income source', null, 'Investment type', null, 'Currency', 'Rupees for 1'];
      [[0, 2], [4, 4], [6, 6], [8, 8], [10, 11]].forEach(([a, b]) => head(sh, 1, a, b));
      for (let i = 0; i < CAT_SLOTS; i++) {
        const r = i + 2, c = cats[i];
        if (c) { put(sh, `A${r}`, c[0]); put(sh, `B${r}`, c[1] == null || c[1] === 0 ? null : c[1]); put(sh, `C${r}`, c[2] || null); }
        sh.getCell(`B${r}`).numFmt = MF;
      }
      fillR(sh, `B2:B${CAT_SLOTS + 1}`, PEACH);
      methods.forEach((m, i) => put(sh, `E${i + 2}`, m));
      sources.forEach((m, i) => put(sh, `G${i + 2}`, m));
      itypes.forEach((m, i) => put(sh, `I${i + 2}`, m));
      CODES.forEach((c, i) => { put(sh, `K${i + 2}`, c); put(sh, `L${i + 2}`, rates[c], { numFmt: '0.####' }); });
      fillR(sh, 'L3:L5', PEACH); boxR(sh, 'K2:L5');
      put(sh, 'K7', 'Main currency', { font: { bold: true } }); put(sh, 'L7', main); fillR(sh, 'L7', PEACH); list(sh, 'L7', '$K$2:$K$5');
      put(sh, 'K8', 'Rupees for 1 unit of the main currency', { font: { color: { argb: GREY } } }); put(sh, 'L8', F('INDEX($L$2:$L$5,MATCH($L$7,$K$2:$K$5,0))'), { numFmt: '0.####' });
      put(sh, 'K11', 'Rates are the ones you set in Finance Tracker. It never fetches them from the internet.', { font: { italic: true, color: { argb: GREY } } });
      widths(sh, [26, 18, 46, 3, 16, 3, 24, 3, 18, 3, 12, 14]);
      sh.views = [{ state: 'frozen', ySplit: 1 }];
    }

    // ---- Credit card
    {
      const sh = ws['Credit card'];
      title(sh, 'A1', 'Credit cards');
      put(sh, 'A2', 'Card purchases are logged on Spending with payment method Credit card and the card in the Account column. Bill payments are listed below, so nothing counts twice. Only purchases and payments after a card\'s start date change what it owes.', { font: { color: { argb: GREY } } });
      const H = ['Card', 'Credit limit', 'Statement day', 'Payment due day', 'Owed on the start date', 'Start date', 'Currency', 'Last 4 (kept in the app only)', 'Spent since then', 'Paid since then', 'Owed now', 'Available credit', 'Credit used', 'Next payment due', 'Rupees for 1', `Limit in ${main}`, `Owed in ${main}`, `Owed (if any) in ${main}`, 'Due, if owed'];
      sh.getRow(4).values = H; head(sh, 4, 0, 18); sh.getRow(4).height = 32;
      const NAMES = `$A$${CARD0}:$A$${CARD1}`;
      // A purchase or payment whose card isn't in the list counts toward the first card.
      const other = (amt, cardCol, dcol, r) => r === CARD0 ? `+SUMPRODUCT(ISNA(MATCH(${cardCol},${NAMES},0))*(${dcol}>N($F${r})),${amt})` : '';
      const spendOther = r => r === CARD0 ? `+SUMPRODUCT((${SP('E')}="Credit card")*ISNA(MATCH(${SP('G')},${NAMES},0))*(${SP('A')}>N($F${r})),${SP('I')})` : '';
      for (let r = CARD0; r <= CARD1; r++) {
        const k = cards[r - CARD0];
        if (k) { put(sh, `A${r}`, textOf(k[0])); put(sh, `B${r}`, numOf(k[1])); put(sh, `C${r}`, numOf(k[2])); put(sh, `D${r}`, numOf(k[3])); put(sh, `E${r}`, numOf(k[4])); put(sh, `F${r}`, dateOf(k[5])); put(sh, `G${r}`, textOf(k[6]) ? curOf(k[6]) : null); }
        const on = `$A${r}=""`;
        put(sh, `O${r}`, F(`IF(${on},"",IF($G${r}="",${MAINRATE},${RATE_OF('$G' + r)}))`), { numFmt: '0.####', font: { color: { argb: GREY } } });
        put(sh, `I${r}`, F(`IF(${on},"",(SUMIFS(${SP('I')},${SP('E')},"Credit card",${SP('G')},$A${r},${SP('A')},">"&N($F${r}))${spendOther(r)})*${MAINRATE}/$O${r})`));
        put(sh, `J${r}`, F(`IF(${on},"",SUMIFS(${CB('B')},${CB('F')},$A${r},${CB('A')},">"&N($F${r}))${other(CB('B'), CB('F'), CB('A'), r)})`));
        put(sh, `K${r}`, F(`IF(${on},"",N($E${r})+$I${r}-$J${r})`));
        put(sh, `L${r}`, F(`IF(OR(${on},N($B${r})=0),"",$B${r}-MAX($K${r},0))`));
        put(sh, `M${r}`, F(`IF(OR(${on},N($B${r})=0),"",MAX($K${r},0)/$B${r})`), { numFmt: PCT });
        put(sh, `N${r}`, F(`IF(OR(${on},N($D${r})=0),"",IF(DAY(TODAY())<=$D${r},DATE(YEAR(TODAY()),MONTH(TODAY()),$D${r}),DATE(YEAR(EDATE(TODAY(),1)),MONTH(EDATE(TODAY(),1)),$D${r})))`), { numFmt: DATE });
        put(sh, `P${r}`, F(`IF(${on},0,N($B${r})*$O${r}/${MAINRATE})`), { numFmt: MF, font: { color: { argb: GREY } } });
        put(sh, `Q${r}`, F(`IF(${on},0,$K${r}*$O${r}/${MAINRATE})`), { numFmt: MF, font: { color: { argb: GREY } } });
        put(sh, `R${r}`, F(`IF(${on},0,MAX($K${r},0)*$O${r}/${MAINRATE})`), { numFmt: MF, font: { color: { argb: GREY } } });
        put(sh, `S${r}`, F(`IF(AND(N($R${r})>0,ISNUMBER($N${r})),$N${r},"")`), { numFmt: DATE, font: { color: { argb: GREY } } });
        ['B', 'E', 'I', 'J', 'K', 'L'].forEach(c => { sh.getCell(`${c}${r}`).numFmt = '#,##0.00'; });
        sh.getCell(`F${r}`).numFmt = DATE;
      }
      fillR(sh, `A${CARD0}:H${CARD1}`, PEACH); boxR(sh, `A${CARD0}:S${CTOT}`);
      dateCheck(sh, `F${CARD0}:F${CARD1}`); list(sh, `G${CARD0}:G${CARD1}`, 'Categories!$K$2:$K$5');
      put(sh, `A${CTOT}`, `All cards (${main})`);
      put(sh, `B${CTOT}`, F(`SUM(P${CARD0}:P${CARD1})`), { numFmt: MF });
      put(sh, `K${CTOT}`, F(`SUM(R${CARD0}:R${CARD1})`), { numFmt: MF });
      put(sh, `L${CTOT}`, F(`IF(B${CTOT}=0,"",B${CTOT}-SUM(R${CARD0}:R${CARD1}))`), { numFmt: MF });
      put(sh, `M${CTOT}`, F(`IF(B${CTOT}=0,"",SUM(R${CARD0}:R${CARD1})/B${CTOT})`), { numFmt: PCT });
      put(sh, `N${CTOT}`, F(`IF(COUNT(S${CARD0}:S${CARD1})=0,"",MIN(S${CARD0}:S${CARD1}))`), { numFmt: DATE });
      fillR(sh, `A${CTOT}:S${CTOT}`, MINT); sh.getRow(CTOT).font = { bold: true };
      put(sh, `A${BILL0 - 2}`, 'Bill payments'); head(sh, BILL0 - 2, 0, 6);
      sh.getRow(BILL0 - 1).values = ['Date', 'Amount paid (card currency)', 'Paid from', 'Notes', 'Bank account', 'Card', `Amount in ${main}`]; head(sh, BILL0 - 1, 0, 6); sh.getRow(BILL0 - 1).height = 30;
      bills.forEach((b, i) => { const r = i + BILL0; put(sh, `A${r}`, dateOf(b[0])); put(sh, `B${r}`, numOf(b[1])); put(sh, `C${r}`, textOf(b[2]) || null); put(sh, `D${r}`, textOf(b[3]) || null); put(sh, `E${r}`, textOf(b[4]) || null); put(sh, `F${r}`, textOf(b[5]) || null); });
      for (let r = BILL0; r <= RB; r++) {
        sh.getCell(`A${r}`).numFmt = DATE; sh.getCell(`B${r}`).numFmt = '#,##0.00';
        put(sh, `G${r}`, F(`IF(OR(A${r}="",B${r}=""),"",IFERROR(B${r}*IFERROR(INDEX($O$${CARD0}:$O$${CARD1},MATCH(F${r},${NAMES},0)),$O$${CARD0})/${MAINRATE},B${r}))`), { numFmt: MF, font: { color: { argb: GREY } } });
      }
      dateCheck(sh, `A${BILL0}:A${RB}`); list(sh, `C${BILL0}:C${RB}`, ACCTS); list(sh, `E${BILL0}:E${RB}`, ACCTS); list(sh, `F${BILL0}:F${RB}`, NAMES);
      widths(sh, [22, 15, 11, 11, 15, 13, 10, 9, 15, 15, 15, 15, 11, 15, 11, 14, 14, 14, 13]);
      sh.views = [{ state: 'frozen', ySplit: 4 }];
    }

    // ---- Accounts
    {
      const sh = ws.Accounts;
      title(sh, 'A1', 'Bank accounts');
      put(sh, 'A2', "Each account's figures are in its own currency. Expected balance adds up the logs for that account since its opening date. Gap is what the bank shows minus what's expected.", { font: { color: { argb: GREY } } });
      sh.getRow(4).values = ['Account', 'Opening balance', 'Opening date', 'Income in', 'Spending out', 'Invested out', 'Card bills paid', 'Moved in', 'Moved out', 'Expected balance', 'Balance per bank', 'Balance date', 'Gap (bank minus expected)', 'Currency', 'Rupees for 1'];
      head(sh, 4, 0, 14); sh.getRow(4).height = 32;
      const RT0 = 14;
      for (let r = 5; r <= 9; r++) {
        const x = accts[r - 5], name = textOf(x[0]).trim();
        if (name) { put(sh, `A${r}`, name); put(sh, `B${r}`, numOf(x[1])); put(sh, `C${r}`, dateOf(x[2])); put(sh, `K${r}`, numOf(x[10])); put(sh, `L${r}`, dateOf(x[11])); put(sh, `N${r}`, curOf(x[13])); }
        const on = `N($C${r})`, conv = `*${MAINRATE}/$O${r}`;
        put(sh, `D${r}`, F(`IF($A${r}="","",SUMIFS(${IN('G')},${IN('E')},$A${r},${IN('A')},">="&${on})${conv})`));
        put(sh, `E${r}`, F(`IF($A${r}="","",SUMIFS(${SP('I')},${SP('G')},$A${r},${SP('A')},">="&${on})${conv})`));
        put(sh, `F${r}`, F(`IF($A${r}="","",SUMIFS(${IV('H')},${IV('F')},$A${r},${IV('A')},">="&${on},${IV('A')},"<="&TODAY())${conv})`));
        put(sh, `G${r}`, F(`IF($A${r}="","",SUMIFS(${CB('G')},${CB('E')},$A${r},${CB('A')},">="&${on})${conv})`));
        put(sh, `H${r}`, F(`IF($A${r}="","",SUMIFS($F$${RT0}:$F$${RT},$C$${RT0}:$C$${RT},$A${r},$A$${RT0}:$A$${RT},">="&${on})${conv})`));
        put(sh, `I${r}`, F(`IF($A${r}="","",SUMIFS($D$${RT0}:$D$${RT},$B$${RT0}:$B$${RT},$A${r},$A$${RT0}:$A$${RT},">="&${on}))`));
        put(sh, `J${r}`, F(`IF($A${r}="","",IF($B${r}="","Add opening balance",$B${r}+$D${r}-$E${r}-$F${r}-$G${r}+$H${r}-$I${r}))`));
        put(sh, `M${r}`, F(`IF(OR($A${r}="",$K${r}="",NOT(ISNUMBER($J${r}))),"",$K${r}-$J${r})`));
        put(sh, `O${r}`, F(`IF($A${r}="","",${RATE_OF('$N' + r)})`), { numFmt: '0.####', font: { color: { argb: GREY } } });
        ['B', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'M'].forEach(c => { sh.getCell(`${c}${r}`).numFmt = '#,##0.00'; });
        sh.getCell(`C${r}`).numFmt = DATE; sh.getCell(`L${r}`).numFmt = DATE;
      }
      fillR(sh, 'A5:C9', PEACH); fillR(sh, 'K5:L9', PEACH); fillR(sh, 'N5:N9', PEACH); boxR(sh, 'A5:O10');
      dateCheck(sh, 'C5:C9'); dateCheck(sh, 'L5:L9'); list(sh, 'N5:N9', 'Categories!$K$2:$K$5');
      put(sh, 'A10', `Total (${main})`);
      ['B', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'M'].forEach(c => put(sh, `${c}10`, F(`SUMPRODUCT(${c}5:${c}9,$O$5:$O$9)/${MAINRATE}`), { numFmt: MF }));
      fillR(sh, 'A10:O10', MINT); sh.getRow(10).font = { bold: true };
      put(sh, 'A12', 'Money moved between your own accounts'); head(sh, 12, 0, 5);
      sh.getRow(13).values = ['Date', 'From', 'To', 'Amount (in the From account currency)', 'Notes', `Amount in ${main}`]; head(sh, 13, 0, 5); sh.getRow(13).height = 30;
      moves.forEach((m, i) => { const r = i + RT0; put(sh, `A${r}`, dateOf(m[0])); put(sh, `B${r}`, textOf(m[1]) || null); put(sh, `C${r}`, textOf(m[2]) || null); put(sh, `D${r}`, numOf(m[3])); put(sh, `E${r}`, textOf(m[4]) || null); });
      for (let r = RT0; r <= RT; r++) {
        sh.getCell(`A${r}`).numFmt = DATE; sh.getCell(`D${r}`).numFmt = '#,##0.00';
        put(sh, `F${r}`, F(`IF(OR(A${r}="",D${r}=""),"",D${r}*IFERROR(INDEX($O$5:$O$9,MATCH(B${r},$A$5:$A$9,0)),${MAINRATE})/${MAINRATE})`), { numFmt: MF, font: { color: { argb: GREY } } });
      }
      dateCheck(sh, `A${RT0}:A${RT}`); list(sh, `B${RT0}:C${RT}`, '$A$5:$A$9');
      put(sh, 'H12', 'Logged without a bank account'); head(sh, 12, 7, 8);
      put(sh, 'H13', "Where it's logged"); put(sh, 'I13', 'Entries'); head(sh, 13, 7, 8);
      [['Spending', `COUNTIFS(${SP('A')},"<>",${SP('G')},"")`], ['Income', `COUNTIFS(${IN('A')},"<>",${IN('E')},"")`], ['Card bills', `COUNTIFS(${CB('A')},"<>",${CB('E')},"")`]].forEach(([a, f], i) => { put(sh, `H${i + 14}`, a); put(sh, `I${i + 14}`, F(f)); });
      widths(sh, [20, 16, 13, 16, 14, 14, 14, 18, 14, 18, 16, 13, 18, 10, 12]);
      sh.views = [{ state: 'frozen', ySplit: 4 }];
    }

    // ---- Monthly summary
    const MSR = { first: 4, last: 3 + CAT_SLOTS }; // category rows
    const R = { other: MSR.last + 1, total: MSR.last + 2, income: MSR.last + 3, save: MSR.last + 4, rate: MSR.last + 5, cardH: MSR.last + 7, card: MSR.last + 8, bill: MSR.last + 9, invH: MSR.last + 11, inv: MSR.last + 12, left: MSR.last + 13, share: MSR.last + 14 };
    {
      const sh = ws['Monthly summary'];
      title(sh, 'A1', 'Monthly summary');
      put(sh, 'A2', 'First month shown', { font: { bold: true } }); put(sh, 'B2', first, { numFmt: MON }); fillR(sh, 'B2', PEACH);
      put(sh, 'C2', 'Shows 13 months from this date. Change it to see a different period.', { font: { color: { argb: GREY } } });
      put(sh, 'Q2', 'This month', { font: { bold: true } }); put(sh, 'R2', F('DATE(YEAR(TODAY()),MONTH(TODAY()),1)'), { numFmt: MON });
      put(sh, 'A3', 'Category');
      for (let i = 0; i < MONTHS; i++) put(sh, `${col(1 + i)}3`, F(i ? `EDATE(${col(i)}3,1)` : 'DATE(YEAR($B$2),MONTH($B$2),1)'), { numFmt: MON });
      put(sh, 'O3', 'Total, all 13 months'); put(sh, 'P3', `Monthly limit`); put(sh, 'Q3', 'Spent this month'); put(sh, 'R3', 'Left this month');
      head(sh, 3, 0, 17); sh.getRow(3).height = 32;
      const M = c => `${c}$3`;
      for (let r = MSR.first; r <= MSR.last; r++) {
        const cr = r - MSR.first + 2;
        put(sh, `A${r}`, F(`IF(Categories!$A$${cr}="","",Categories!$A$${cr})`));
        for (let i = 0; i < MONTHS; i++) { const c = col(1 + i); put(sh, `${c}${r}`, F(`IF($A${r}="","",SUMIFS(${SP('I')},${SP('C')},$A${r},${inMonth(SP, 'A', M(c))}))`)); }
        put(sh, `O${r}`, F(`IF($A${r}="","",SUM(B${r}:N${r}))`));
        put(sh, `P${r}`, F(`IF(OR($A${r}="",Categories!$B$${cr}=""),"",Categories!$B$${cr})`));
        put(sh, `Q${r}`, F(`IF($A${r}="","",SUMIFS(${SP('I')},${SP('C')},$A${r},${inMonth(SP, 'A', '$R$2')}))`));
        put(sh, `R${r}`, F(`IF(OR($A${r}="",P${r}=""),"",P${r}-Q${r})`));
        put(sh, `T${r}`, F(`IF(OR($A${r}="",N(O${r})=0),"",O${r}+ROW()/10000000)`));
      }
      const rowF = (r, label, f, opt) => {
        put(sh, `A${r}`, label, { font: { bold: !!(opt && opt.bold) } });
        for (let i = 0; i < MONTHS; i++) { const c = col(1 + i); put(sh, `${c}${r}`, F(f(M(c), c))); }
        put(sh, `O${r}`, F(opt && opt.tot ? opt.tot : `SUM(B${r}:N${r})`));
        if (opt && opt.lim) put(sh, `P${r}`, F(opt.lim));
        put(sh, `Q${r}`, F(f('$R$2', 'Q')));
        if (opt && opt.left) put(sh, `R${r}`, F(opt.left));
      };
      rowF(R.total, 'Total spending', m => `SUMIFS(${SP('I')},${inMonth(SP, 'A', m)})`, { bold: true, lim: `SUM(P${MSR.first}:P${MSR.last})`, left: `IF(P${R.total}=0,"",P${R.total}-Q${R.total})` });
      rowF(R.other, 'Not in the category list', (m, c) => `${c}${R.total}-SUM(${c}${MSR.first}:${c}${MSR.last})`);
      rowF(R.income, 'Income', m => `SUMIFS(${IN('G')},${inMonth(IN, 'A', m)})`, { bold: true });
      rowF(R.save, 'Savings (income minus spending)', (m, c) => `${c}${R.income}-${c}${R.total}`, { bold: true });
      rowF(R.rate, 'Savings rate', (m, c) => `IF(N(${c}${R.income})=0,"",${c}${R.save}/${c}${R.income})`, { tot: `IF(N(O${R.income})=0,"",O${R.save}/O${R.income})` });
      put(sh, `A${R.cardH}`, 'Credit card'); head(sh, R.cardH, 0, 17);
      rowF(R.card, 'Spent on credit card', m => `SUMIFS(${SP('I')},${SP('E')},"Credit card",${inMonth(SP, 'A', m)})`);
      rowF(R.bill, 'Credit card bill paid', m => `SUMIFS(${CB('G')},${inMonth(CB, 'A', m)})`);
      put(sh, `A${R.invH}`, 'Investments'); head(sh, R.invH, 0, 17);
      rowF(R.inv, 'Invested (counts once the date has passed)', m => `SUMIFS(${IV('H')},${inMonth(IV, 'A', m)},${IV('A')},"<="&TODAY())`);
      rowF(R.left, 'Cash left after investing', (m, c) => `${c}${R.save}-${c}${R.inv}`);
      rowF(R.share, 'Share of savings invested', (m, c) => `IF(N(${c}${R.save})<=0,"",${c}${R.inv}/${c}${R.save})`, { tot: `IF(N(O${R.save})<=0,"",O${R.inv}/O${R.save})` });
      for (let r = MSR.first; r <= R.share; r++) for (let c = 1; c <= 17; c++) { const x = sh.getCell(r, c + 1); if (!x.numFmt || x.numFmt === 'General') x.numFmt = MF; }
      [R.rate, R.share].forEach(r => fmtR(sh, `B${r}:R${r}`, PCT));
      fillR(sh, `A${R.total}:R${R.total}`, MINT); fillR(sh, `A${R.save}:R${R.save}`, MINT);
      boxR(sh, `A${MSR.first}:R${R.rate}`); boxR(sh, `A${R.card}:R${R.bill}`); boxR(sh, `A${R.inv}:R${R.share}`);
      sh.getColumn('T').hidden = true;
      widths(sh, [34, ...Array(MONTHS).fill(12), 16, 14, 14, 14, 3, 6]);
      sh.views = [{ state: 'frozen', xSplit: 1, ySplit: 3 }];
      sh.addConditionalFormatting({ ref: `R${MSR.first}:R${R.total}`, rules: [{ type: 'cellIs', operator: 'lessThan', formulae: ['0'], style: { font: { color: { argb: RED }, bold: true } } }] });
    }

    // ---- Dashboard
    {
      const sh = ws.Dashboard, MSN = "'Monthly summary'";
      sh.views = [{ showGridLines: false }];
      widths(sh, [2, 13, 11, 13, 11, 13, 11, 13, 11, 13, 11, 13, 11, 2, 2]);
      title(sh, 'B2', 'Money dashboard', 22);
      put(sh, 'J2', 'MONTH ▸', { font: { bold: true, color: { argb: TEAL } }, alignment: { horizontal: 'right', vertical: 'middle' } });
      const pick = thisM >= first && thisM <= new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + MONTHS - 1, 1)) ? thisM : first;
      sh.mergeCells('K2:L2');
      put(sh, 'K2', pick, { numFmt: 'mmmm yyyy', font: { bold: true, size: 13, color: { argb: TEAL } }, alignment: { horizontal: 'center', vertical: 'middle' }, border: { top: { style: 'medium', color: { argb: TEAL } }, left: { style: 'medium', color: { argb: TEAL } }, bottom: { style: 'medium', color: { argb: TEAL } }, right: { style: 'medium', color: { argb: TEAL } } } });
      list(sh, 'K2', `${MSN}!$B$3:$N$3`);
      sh.getRow(2).height = 30;
      const B0 = 15, B1 = B0 + CAT_SLOTS - 1, T0 = B1 + 3, T1 = T0 + 2, T2 = T1 + MONTHS - 1, W0 = T2 + 3, W1 = W0 + 2, W2 = W1 + CAT_SLOTS - 1;
      const S1 = W2 + 4, MSEL = `$C$${S1}`, WARN = `$C$${S1 + 1}`;
      put(sh, 'B3', F(`"Figures for "&TEXT(${MSEL},"mmmm yyyy")&". Whole period: "&TEXT(${MSN}!$B$3,"mmm yyyy")&" to "&TEXT(${MSN}!$N$3,"mmm yyyy")&". Pick a month in the box at the top right."`), { font: { color: { argb: GREY } } });
      const mon = (f, m) => f(m || MSEL);
      const sp = m => `SUMIFS(${SP('I')},${inMonth(SP, 'A', m)})`, inc = m => `SUMIFS(${IN('G')},${inMonth(IN, 'A', m)})`, inv = m => `SUMIFS(${IV('H')},${inMonth(IV, 'A', m)},${IV('A')},"<="&TODAY())`;
      const prev = `EDATE(${MSEL},-1)`;
      const money0 = (x, s) => `"${s}"&TEXT(${x},"#,##0")`;
      const tile = (c, row, label, f, nf, note) => {
        const c2 = col(c + 1);
        const L = `${col(c)}${row}`, V = `${col(c)}${row + 1}`, N = `${col(c)}${row + 2}`;
        sh.mergeCells(`${L}:${c2}${row}`); sh.mergeCells(`${V}:${c2}${row + 1}`); sh.mergeCells(`${N}:${c2}${row + 2}`);
        put(sh, L, label, { font: { bold: true, size: 10, color: { argb: GREY } }, alignment: { vertical: 'bottom' } });
        put(sh, V, F(f), { numFmt: nf, font: { bold: true, size: 18, color: { argb: TEAL } }, alignment: { horizontal: 'left', vertical: 'middle' } });
        put(sh, N, note ? F(note) : null, { font: { size: 9, color: { argb: GREY } }, alignment: { wrapText: true, vertical: 'top' } });
        fillR(sh, `${L}:${c2}${row + 2}`, MINT);
        return V;
      };
      sh.getRow(6).height = 30; sh.getRow(10).height = 30; sh.getRow(7).height = 28; sh.getRow(11).height = 28;
      const whole = r => `${MSN}!$O$${r}`;
      tile(1, 5, 'Income', mon(inc), MF0, `"Whole period "&${money0(whole(R.income), MS)}`);
      tile(3, 5, 'Spending', mon(sp), MF0, `IF(${sp(prev)}=0,"Nothing logged the month before",TEXT(ABS(${sp(MSEL)}-${sp(prev)})/${sp(prev)},"0%")&IF(${sp(MSEL)}>=${sp(prev)}," more"," less")&" than the month before")`);
      tile(5, 5, 'Savings', `${inc(MSEL)}-${sp(MSEL)}`, MF0, `"Whole period "&${money0(whole(R.save), MS)}`);
      tile(7, 5, 'Savings rate', `IF(${inc(MSEL)}=0,"",(${inc(MSEL)}-${sp(MSEL)})/${inc(MSEL)})`, PCT, `"Whole period "&IF(N(${whole(R.income)})=0,"-",TEXT(${whole(R.save)}/${whole(R.income)},"0.0%"))`);
      const CT = c => `'Credit card'!$${c}$${CTOT}`;
      tile(9, 5, 'Credit cards owe', CT('K'), MF0, `IF(N(${CT('B')})=0,"Add your card limits on the Credit card tab","Available "&${money0(CT('L'), MS)}&" of "&${money0(CT('B'), MS)}&IF(${CT('N')}="","",". Next due "&TEXT(${CT('N')},"d mmm")))`);
      const used = tile(11, 5, 'Credit used', CT('M'), PCT, `"All cards. Try to stay under "&TEXT(${WARN},"0%")`);
      sh.addConditionalFormatting({ ref: used, rules: [{ type: 'expression', formulae: [`AND(ISNUMBER(${used}),${used}>${WARN})`], style: { font: { color: { argb: RED }, bold: true } } }] });
      tile(1, 9, 'Invested this month', mon(inv), MF0, `"Whole period "&${money0(whole(R.inv), MS)}`);
      tile(3, 9, 'Cash left after investing', `${inc(MSEL)}-${sp(MSEL)}-${inv(MSEL)}`, MF0, `"Whole period "&${money0(whole(R.left), MS)}`);
      tile(5, 9, 'Share of savings invested', `IF(${inc(MSEL)}-${sp(MSEL)}<=0,"",${inv(MSEL)}/(${inc(MSEL)}-${sp(MSEL)}))`, PCT, '"Of what you saved this month"');
      tile(7, 9, 'Invested to date', `SUMIFS(${IV('H')},${IV('A')},"<="&TODAY())`, MF0, '"Counts each investment once its date passes"');
      tile(9, 9, 'Expected in your accounts', 'Accounts!$J$10', MF0, '"From the Accounts tab, in your main currency"');
      tile(11, 9, 'Entries this month', `COUNTIFS(${inMonth(SP, 'A', MSEL)})+COUNTIFS(${inMonth(IN, 'A', MSEL)})`, '0', '"Spending and income lines logged"');

      // Budget vs spent, and top spending
      put(sh, 'B13', F(`"Budget vs spent, "&TEXT(${MSEL},"mmmm yyyy")`), { font: { bold: true, size: 13, color: { argb: TEAL } } });
      put(sh, 'H13', F(`"Top spending, "&TEXT(${MSEL},"mmmm yyyy")`), { font: { bold: true, size: 13, color: { argb: TEAL } } });
      sh.getRow(14).getCell(2).value = 'Category'; ['Limit', 'Spent', 'Left', 'Progress'].forEach((t, i) => { sh.getRow(14).getCell(4 + i).value = t; });
      sh.mergeCells('B14:C14');
      ['Category', null, 'Spent', 'Share of month', 'Month before'].forEach((t, i) => { if (t) sh.getRow(14).getCell(8 + i).value = t; });
      sh.mergeCells('H14:I14');
      head(sh, 14, 1, 5); head(sh, 14, 7, 11);
      for (let r = B0; r <= B1; r++) {
        const cr = r - B0 + 2;
        sh.mergeCells(`B${r}:C${r}`); sh.mergeCells(`H${r}:I${r}`);
        put(sh, `B${r}`, F(`IF(Categories!$A$${cr}="","",Categories!$A$${cr})`));
        put(sh, `D${r}`, F(`IF(OR($B${r}="",Categories!$B$${cr}=""),"",Categories!$B$${cr})`), { numFmt: MF0 });
        put(sh, `E${r}`, F(`IF($B${r}="","",SUMIFS(${SP('I')},${SP('C')},$B${r},${inMonth(SP, 'A', MSEL)}))`), { numFmt: MF0 });
        put(sh, `F${r}`, F(`IF(OR($B${r}="",$D${r}=""),"",$D${r}-$E${r})`), { numFmt: MF0 });
        put(sh, `G${r}`, F(`IF(OR($B${r}="",N($D${r})=0),"",$E${r}/$D${r})`), { numFmt: '0%' });
        put(sh, `Z${r}`, F(`IF(OR($B${r}="",N($E${r})=0),"",$E${r}+ROW()/10000000)`));
        const k = `ROWS($H$${B0}:H${r})`;
        put(sh, `H${r}`, F(`IFERROR(INDEX($B$${B0}:$B$${B1},MATCH(LARGE($Z$${B0}:$Z$${B1},${k}),$Z$${B0}:$Z$${B1},0)),"")`));
        put(sh, `J${r}`, F(`IF($H${r}="","",INDEX($E$${B0}:$E$${B1},MATCH($H${r},$B$${B0}:$B$${B1},0)))`), { numFmt: MF0 });
        put(sh, `K${r}`, F(`IF(OR($H${r}="",N(${sp(MSEL)})=0),"",$J${r}/${sp(MSEL)})`), { numFmt: '0%' });
        put(sh, `L${r}`, F(`IF($H${r}="","",SUMIFS(${SP('I')},${SP('C')},$H${r},${inMonth(SP, 'A', prev)}))`), { numFmt: MF0 });
      }
      boxR(sh, `B${B0}:G${B1}`); boxR(sh, `H${B0}:L${B1}`);
      sh.addConditionalFormatting({ ref: `G${B0}:G${B1}`, rules: [{ type: 'dataBar', minLength: 0, maxLength: 100, cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: 'FF1FA39C' }, gradient: false }] });
      sh.addConditionalFormatting({ ref: `F${B0}:F${B1}`, rules: [{ type: 'cellIs', operator: 'lessThan', formulae: ['0'], style: { font: { color: { argb: RED }, bold: true } } }] });
      sh.addConditionalFormatting({ ref: `K${B0}:K${B1}`, rules: [{ type: 'dataBar', minLength: 0, maxLength: 100, cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: CORAL }, gradient: false }] });
      sh.getColumn('Z').hidden = true;

      // Month by month, card by month, and the whole period by category
      put(sh, `B${T0}`, 'Month by month', { font: { bold: true, size: 13, color: { argb: TEAL } } });
      put(sh, `I${T0}`, 'Credit card by month', { font: { bold: true, size: 13, color: { argb: TEAL } } });
      ['Month', 'Income', 'Spending', 'Savings', 'Savings rate', 'Invested'].forEach((t, i) => { sh.getRow(T0 + 1).getCell(2 + i).value = t; });
      ['Month', 'Card spending', 'Card bill paid'].forEach((t, i) => { sh.getRow(T0 + 1).getCell(9 + i).value = t; });
      head(sh, T0 + 1, 1, 6); head(sh, T0 + 1, 8, 10);
      for (let r = T1; r <= T2; r++) {
        const k = `ROWS($B$${T1}:B${r})`, at = row => `INDEX(${MSN}!$B$${row}:$N$${row},${k})`;
        put(sh, `B${r}`, F(`INDEX(${MSN}!$B$3:$N$3,${k})`), { numFmt: MON });
        put(sh, `C${r}`, F(at(R.income)), { numFmt: MF0 }); put(sh, `D${r}`, F(at(R.total)), { numFmt: MF0 });
        put(sh, `E${r}`, F(at(R.save)), { numFmt: MF0 }); put(sh, `F${r}`, F(at(R.rate)), { numFmt: PCT }); put(sh, `G${r}`, F(at(R.inv)), { numFmt: MF0 });
        put(sh, `I${r}`, F(`B${r}`), { numFmt: MON }); put(sh, `J${r}`, F(at(R.card)), { numFmt: MF0 }); put(sh, `K${r}`, F(at(R.bill)), { numFmt: MF0 });
      }
      boxR(sh, `B${T1}:G${T2}`); boxR(sh, `I${T1}:K${T2}`);
      sh.addConditionalFormatting({ ref: `B${T1}:G${T2}`, rules: [{ type: 'expression', formulae: [`$B${T1}=${MSEL}`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFFF1E6' } }, font: { bold: true } } }] });
      put(sh, `B${W0}`, 'Spending by category, whole period', { font: { bold: true, size: 13, color: { argb: TEAL } } });
      sh.getRow(W0 + 1).getCell(2).value = 'Category'; sh.getRow(W0 + 1).getCell(4).value = 'Spent'; sh.getRow(W0 + 1).getCell(5).value = 'Share';
      sh.mergeCells(`B${W0 + 1}:C${W0 + 1}`); head(sh, W0 + 1, 1, 4);
      for (let r = W1; r <= W2; r++) {
        sh.mergeCells(`B${r}:C${r}`);
        const k = `ROWS($B$${W1}:B${r})`, T = `${MSN}!$T$${MSR.first}:$T$${MSR.last}`;
        put(sh, `B${r}`, F(`IFERROR(INDEX(${MSN}!$A$${MSR.first}:$A$${MSR.last},MATCH(LARGE(${T},${k}),${T},0)),"")`));
        put(sh, `D${r}`, F(`IF($B${r}="","",INDEX(${MSN}!$O$${MSR.first}:$O$${MSR.last},MATCH($B${r},${MSN}!$A$${MSR.first}:$A$${MSR.last},0)))`), { numFmt: MF0 });
        put(sh, `E${r}`, F(`IF(OR($B${r}="",N(${MSN}!$O$${R.total})=0),"",$D${r}/${MSN}!$O$${R.total})`), { numFmt: '0%' });
      }
      boxR(sh, `B${W1}:E${W2}`);
      sh.addConditionalFormatting({ ref: `E${W1}:E${W2}`, rules: [{ type: 'dataBar', minLength: 0, maxLength: 100, cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: TEAL2 }, gradient: false }] });

      // Settings, at the bottom so the top stays clean
      put(sh, `B${S1 - 1}`, 'Settings'); head(sh, S1 - 1, 1, 4);
      put(sh, `B${S1}`, 'Month shown'); put(sh, `C${S1}`, F('DATE(YEAR($K$2),MONTH($K$2),1)'), { numFmt: MON });
      put(sh, `D${S1}`, 'Pick it in the box at the top', { font: { color: { argb: GREY } } });
      put(sh, `B${S1 + 1}`, 'Credit used warning level'); put(sh, `C${S1 + 1}`, typeof opts.warn === 'number' ? opts.warn : 0.3, { numFmt: '0%' }); fillR(sh, `C${S1 + 1}`, PEACH);
      put(sh, `D${S1 + 1}`, 'The share of your card limit you want to stay under', { font: { color: { argb: GREY } } });
      result.chartRows = { month: [T1, T2], cats: [W1, W2], budget: [B0, B1] }; result.money = MF0;
    }

    // ---- How to use
    {
      const sh = ws['How to use'];
      title(sh, 'A1', 'How to use this Excel copy');
      const lines = [
        'Finance Tracker keeps this file up to date each time you save in the app. Changes you make here are replaced the next time the app saves, so add entries in the app.',
        'The Dashboard fills in by itself. Pick a month in the box at the top right to see its income, spending, savings, limits and top categories.',
        'The Monthly summary shows spending per category per month for 13 months. Change the first month at the top to see a different period.',
        'Spending, Income and Investments hold every entry, each in its own currency. The last column converts each amount to your main currency.',
        'Exchange rates and the main currency are on the Categories tab, next to the lists. They are the rates you set in the app, which never fetches them from the internet.',
        'Monthly limits are on the Categories tab, in your main currency. A blank limit means no limit.',
        'Card purchases are logged on Spending with payment method Credit card and the card in the Account column. Bill payments are on the Credit card tab, so nothing counts twice.',
        'Each card has its own limit, currency and start date. What it owes is what it owed on the start date, plus purchases after that date, minus payments after it. A negative figure means the card is in credit.',
        'SIPs, FDs and other investments are savings, not spending. An investment counts once its date has passed.',
        'The Accounts tab adds up each bank account in its own currency. Moves between your own accounts are listed at the bottom of that tab.',
        'Spending under a category that is not in the list shows in the row Not in the category list, so totals always add up.',
        'This file is not encrypted. Keep it somewhere private, such as your own Google Drive or OneDrive folder.',
      ];
      lines.forEach((t, i) => { put(sh, `A${i + 3}`, i + 1, { alignment: { vertical: 'top' } }); put(sh, `B${i + 3}`, t, { alignment: { wrapText: true, vertical: 'top' } }); sh.getRow(i + 3).height = 32; });
      widths(sh, [5, 110]);
    }
    return wb;
  }
  const result = { chartRows: null };
  const api = { build: (E, t, o) => { const wb = build(E, t, o); wb.ftChartRows = result.chartRows; wb.ftMoney = result.money; return wb; }, SYM, CODES };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FTLayout = api;
})(typeof self !== 'undefined' ? self : this);
