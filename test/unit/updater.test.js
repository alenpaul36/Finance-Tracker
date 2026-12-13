'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const { parseManifest, newer } = require('../../src/updater');

const sha = crypto.createHash('sha512').update('x').digest('base64');
const yml = v => `version: ${v}\nfiles:\n  - url: Finance-Tracker-Setup-${v}.exe\n    sha512: ${sha}\n    size: 1234\npath: Finance-Tracker-Setup-${v}.exe\nsha512: ${sha}\nreleaseDate: '2026-12-13T17:00:00.000Z'\n`;

test('reads the latest.yml that the build writes', () => {
  assert.deepStrictEqual(parseManifest(yml('1.5.0')), { version: '1.5.0', file: 'Finance-Tracker-Setup-1.5.0.exe', sha512: sha, size: 1234, date: '2026-12-13T17:00:00.000Z' });
});

test('refuses a manifest that names another file or has no checksum', () => {
  assert.throws(() => parseManifest(yml('1.5.0').replace(/path: .*/, 'path: other.exe')), { code: 'bad_manifest' });
  assert.throws(() => parseManifest(yml('1.5.0').replace(/^sha512: .*$/m, 'sha512: nope')), { code: 'bad_manifest' });
  assert.throws(() => parseManifest(yml('1.5.0').replace(/path: .*/, 'path: ../Finance-Tracker-Setup-1.5.0.exe')), { code: 'bad_manifest' });
  assert.throws(() => parseManifest('<html>not found</html>'), { code: 'bad_manifest' });
});

test('only a higher version counts as an update', () => {
  assert.ok(newer('1.5.1', '1.5.0'));
  assert.ok(newer('1.10.0', '1.9.9'));
  assert.ok(newer('2.0.0', '1.99.99'));
  assert.ok(!newer('1.5.0', '1.5.0'));
  assert.ok(!newer('1.4.9', '1.5.0'));
  assert.ok(!newer('1.6.0-beta', '1.5.0'));
});

const { parseRates } = require('../../src/rates');
test('turns US dollar rates into rupees for each currency', () => {
  const r = parseRates('{"amount":1.0,"base":"USD","date":"2026-12-11","rates":{"EUR":0.92421,"INR":92.42}}');
  assert.deepStrictEqual(r.rates, { USD: 92.42, EUR: 99.9989, AED: 25.1654 });
  assert.strictEqual(r.date, '2026-12-11');
});
test('refuses rates that are missing or out of range', () => {
  for (const bad of ['', '<html>', '{"base":"EUR","date":"2026-12-11","rates":{"EUR":1,"INR":92}}', '{"base":"USD","date":"2026-12-11","rates":{"EUR":0.9,"INR":0}}', '{"base":"USD","date":"soon","rates":{"EUR":0.9,"INR":92}}']) {
    assert.throws(() => parseRates(bad), { code: 'bad_rates' });
  }
});
