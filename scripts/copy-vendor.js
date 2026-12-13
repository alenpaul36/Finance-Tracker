'use strict';
// Copies the third-party files the page needs into app/vendor, so the app loads nothing from the internet.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'app', 'vendor');
fs.mkdirSync(out, { recursive: true });
const files = [
  ['node_modules/pdfjs-dist/build/pdf.min.js', 'pdf.min.js'],
  ['node_modules/pdfjs-dist/build/pdf.worker.min.js', 'pdf.worker.min.js'],
  ['node_modules/pdfjs-dist/LICENSE', 'pdfjs-LICENSE.txt'],
  ['node_modules/exceljs/dist/exceljs.min.js', 'exceljs.min.js'],
  ['node_modules/exceljs/LICENSE', 'exceljs-LICENSE.txt'],
  ['node_modules/jszip/dist/jszip.min.js', 'jszip.min.js'],
  ['node_modules/jszip/LICENSE.markdown', 'jszip-LICENSE.txt'],
  ...[400, 500, 600, 700].map(w => [`node_modules/@fontsource/onest/files/onest-latin-${w}-normal.woff2`, `onest-${w}.woff2`]),
  ['node_modules/@fontsource/onest/LICENSE', 'onest-LICENSE.txt'],
];
for (const [from, to] of files) {
  fs.copyFileSync(path.join(root, from), path.join(out, to));
  console.log('vendor:', to);
}
