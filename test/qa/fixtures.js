'use strict';
// Made-up statements for testing. No real person, account or transaction is in here: names,
// amounts, account and card numbers are invented, and the numbers are short or masked samples.

const ExcelJS = require('exceljs');

const ago = n => { const x = new Date(); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - n); return x; };
const dmy = d => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dMy = d => `${String(d.getDate()).padStart(2, '0')} ${MON[d.getMonth()]} ${d.getFullYear()}`;

// A one-page text PDF with the given lines, using a standard font.
function pdf(lines) {
  const esc = s => s.replace(/[()\\]/g, m => '\\' + m);
  const content = 'BT /F1 9 Tf 36 800 Td 13 TL ' + lines.map(l => `(${esc(l)}) '`).join(' ') + ' ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

// Savings account statement as a PDF, from a bank on the app's list.
function bankPdf() {
  return pdf([
    'Axis Bank Ltd', 'Statement of Account - Savings Account', 'Customer: Sample Person',
    'Account No: XXXXXXXX4321    Currency: INR', `Period: ${dmy(ago(30))} to ${dmy(ago(1))}`,
    'Date        Narration                              Withdrawal      Deposit        Balance',
    `${dmy(ago(29))}  Opening Balance                                                    25,000.00`,
    `${dmy(ago(28))}  UPI/SAMPLE GROCER/Payment                  845.00                    24,155.00`,
    `${dmy(ago(25))}  NEFT SALARY SAMPLE EMPLOYER CO                          60,000.00     84,155.00`,
    `${dmy(ago(20))}  UPI/CAFE EXAMPLE/Payment                   210.00                    83,945.00`,
    `${dmy(ago(15))}  SIP SAMPLE INDEX FUND                    5,000.00                    78,945.00`,
    `${dmy(ago(10))}  CREDIT CARD PAYMENT SAMPLE                12,000.00                   66,945.00`,
    `${dmy(ago(5))}  ATM CASH WDL                              2,000.00                    64,945.00`,
    `Closing Balance                                                                 64,945.00`,
  ]);
}

// Credit card statement as a PDF.
function cardPdf() {
  return pdf([
    'ICICI Bank', 'Credit Card Statement', 'Card Number: 4XXX XXXX XXXX 9876',
    `Statement Date: ${dMy(ago(2))}    Payment Due Date: ${dMy(ago(-18))}`,
    'Credit Limit: 1,50,000.00   Available Credit Limit: 1,41,000.00', 'Total Amount Due: 9,000.00   Minimum Amount Due: 450.00',
    'Date          Transaction Details                         Amount',
    `${dMy(ago(26))}  AMAZON EXAMPLE ORDER                        2,499.00`,
    `${dMy(ago(22))}  SWIGGY SAMPLE ORDER                           640.00`,
    `${dMy(ago(18))}  PAYMENT RECEIVED - THANK YOU               5,000.00 Cr`,
    `${dMy(ago(12))}  NETFLIX SAMPLE SUBSCRIPTION                  649.00`,
    `${dMy(ago(8))}  REFUND SAMPLE STORE                          399.00 Cr`,
    `${dMy(ago(4))}  UBER SAMPLE TRIP                             312.00`,
  ]);
}

// Current account statement as CSV, from a bank that isn't on the app's list.
function bankCsv() {
  return Buffer.from([
    'Example Co-operative Bank', 'Current account statement', 'Account number,XXXXXX7788', '',
    'Txn Date,Description,Debit,Credit,Balance',
    `${dmy(ago(27))},UPI/123456789012/BAKERY EXAMPLE/bakery.example@okaxis/Payment,320.00,,9680.00`,
    `${dmy(ago(24))},UPI-SAMPLE PHARMACY,540.00,,9140.00`,
    `${dmy(ago(21))},REFUND SAMPLE STORE,,799.00,9939.00`,
    `${dmy(ago(18))},NEFT SALARY EXAMPLE CO REF 998877665544,,40000.00,49939.00`,
    `${dmy(ago(14))},ELECTRICITY BILL SAMPLE,1650.00,,48289.00`,
  ].join('\n'));
}

// Credit card statement as CSV, with Dr and Cr marks in one amount column.
function cardCsv() {
  return Buffer.from([
    'Credit card statement', 'Card no,XXXX XXXX XXXX 1122', '',
    'Date,Details,Amount,Type',
    `${dmy(ago(19))},FLIPKART SAMPLE ORDER,1299.00,Dr`,
    `${dmy(ago(17))},ZOMATO SAMPLE ORDER,455.00,Dr`,
    `${dmy(ago(9))},PAYMENT THANK YOU,3000.00,Cr`,
  ].join('\n'));
}

// Savings account statement as Excel, in UAE dirhams.
async function bankXlsx() {
  const wb = new ExcelJS.Workbook();
  const s = wb.addWorksheet('Statement');
  s.addRow(['Emirates NBD']); s.addRow(['Savings account statement']); s.addRow(['Account', 'XXXXXXXX5566']); s.addRow(['Currency', 'AED']); s.addRow([]);
  s.addRow(['Transaction Date', 'Narration', 'Debit', 'Credit', 'Running Balance']);
  const d = n => { const x = ago(n); return new Date(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())); };
  s.addRow([d(16), 'CARREFOUR EXAMPLE', 210.5, null, 4789.5]);
  s.addRow([d(13), 'SALIK SAMPLE TOLL', 40, null, 4749.5]);
  s.addRow([d(11), 'SALARY SAMPLE LLC', null, 9000, 13749.5]);
  s.addRow([d(6), 'DEWA SAMPLE BILL', 380, null, 13369.5]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// A debit card statement: a bank account statement whose lines are card purchases.
function debitCsv() {
  return Buffer.from([
    'Kotak Mahindra Bank', 'Savings account statement (debit card transactions)', 'A/c No.,XXXXXX2468', '',
    'Date,Narration,Withdrawal (Dr),Deposit (Cr),Balance',
    `${dmy(ago(23))},POS DEBIT CARD SAMPLE SUPERMARKET,1120.00,,30880.00`,
    `${dmy(ago(16))},ECOM DEBIT CARD SAMPLE SHOP,2350.00,,28530.00`,
    `${dmy(ago(7))},INTEREST CREDIT,,112.00,28642.00`,
  ].join('\n'));
}

// A PDF with a password, to check the password prompt. Built with no encryption library:
// pdf.js reports it as password protected because of the /Encrypt entry.
module.exports = { bankPdf, cardPdf, bankCsv, cardCsv, bankXlsx, debitCsv, pdf, ago, dmy };
