'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { template, CATEGORIES, TABS } = require('../../src/tracker-template');

const t = template({ title: 'Finance Tracker (Test)', timeZone: 'Asia/Kolkata' });

test('creates every tab the app reads', () => {
  const names = t.create.sheets.map(s => s.properties.title);
  for (const n of ['Spending', 'Income', 'Investments', 'Credit card', 'Accounts', 'Categories', 'How to use']) assert.ok(names.includes(n), n);
  assert.strictEqual(t.create.properties.title, 'Finance Tracker (Test)');
  assert.strictEqual(t.create.properties.locale, 'en_IN');
  assert.deepStrictEqual(names, TABS.map(x => x.title || x));
});

test('Categories has no Total row that could be read as a category', () => {
  const cat = t.values.filter(v => /^'?Categories'?!/.test(v.range));
  const cells = cat.flatMap(v => v.values.map(r => String(r[0] || '')));
  assert.ok(!cells.some(c => /^total$/i.test(c.trim())));
  assert.ok(CATEGORIES.length >= 10);
});

test('every value range names a tab that exists', () => {
  const names = new Set(t.create.sheets.map(s => s.properties.title));
  for (const v of t.values) {
    const tab = v.range.split('!')[0].replace(/^'|'$/g, '');
    assert.ok(names.has(tab), v.range);
  }
});

test('formatting only touches the tabs it creates', () => {
  const ids = new Set(t.create.sheets.map(s => s.properties.sheetId));
  const seen = JSON.stringify(t.format).match(/"sheetId":\d+/g) || [];
  for (const s of seen) assert.ok(ids.has(Number(s.split(':')[1])), s);
});
