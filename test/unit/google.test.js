'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Google, driveQuery, SCOPES, CLIENT_ID_RE } = require('../../src/google');

const SID = 'A'.repeat(44);
const memStore = () => {
  const m = new Map();
  return { read: k => (m.has(k) ? m.get(k) : null), write: (k, v) => m.set(k, v), remove: k => m.delete(k), m };
};
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, statusText: String(status), json: async () => body });

function signedIn(fetchImpl) {
  const store = memStore();
  store.write('client', JSON.stringify({ id: '123456789-abcdefghijklmnop.apps.googleusercontent.com', secret: 'GOCSPX-sample_secret' }));
  store.write('refresh', 'sample-refresh');
  const g = new Google({ store, openExternal: async () => {}, fetchImpl });
  g.access = { token: 'sample-access', exp: Date.now() + 3600e3 };
  return g;
}

test('scopes ask only for files the app creates', () => {
  assert.ok(SCOPES.includes('https://www.googleapis.com/auth/drive.file'));
  assert.ok(!SCOPES.some(s => /\/auth\/(drive|spreadsheets)$/.test(s)), 'no full Drive or Sheets scope');
});

test('client ID check', () => {
  assert.ok(CLIENT_ID_RE.test('123456789-abcdefghijklmnop.apps.googleusercontent.com'));
  assert.ok(!CLIENT_ID_RE.test('https://evil.example/123-abc.apps.googleusercontent.com'));
  assert.ok(!CLIENT_ID_RE.test('123456789-abc.apps.googleusercontent.com.evil.example'));
});

test('setClient rejects bad values and stores good ones', () => {
  const store = memStore();
  const g = new Google({ store, openExternal: async () => {} });
  assert.throws(() => g.setClient({ id: 'nope', secret: 'GOCSPX-sample_secret' }), { code: 'bad_client_id' });
  assert.throws(() => g.setClient({ id: '123456789-abcdefghijklmnop.apps.googleusercontent.com', secret: 'bad secret!' }), { code: 'bad_client_secret' });
  g.setClient({ id: ' 123456789-abcdefghijklmnop.apps.googleusercontent.com ', secret: 'GOCSPX-sample_secret' });
  assert.deepStrictEqual(g.status(), { configured: true, builtIn: false, custom: true, signedIn: false, user: null });
});

test('driveQuery rebuilds only known shapes and escapes quotes', () => {
  assert.strictEqual(driveQuery("title = 'Finance Tracker app data' and trashed = false"), "trashed = false and name = 'Finance Tracker app data'");
  assert.strictEqual(driveQuery("title contains 'it\\'s'"), "trashed = false and name contains 'it\\'s'");
  assert.strictEqual(driveQuery("owner = 'me' and mimeType = 'application/vnd.google-apps.spreadsheet'"), "trashed = false and mimeType = 'application/vnd.google-apps.spreadsheet' and 'me' in owners");
  assert.strictEqual(driveQuery("sharedWithMe or fullText contains 'x'"), 'trashed = false');
  assert.throws(() => driveQuery('x'.repeat(501)), { code: 'bad_input' });
});

test('only allow-listed operations run', async () => {
  const g = signedIn(async () => { throw new Error('should not fetch'); });
  await assert.rejects(g.call('Google Drive', 'delete_file', {}), { code: 'not_allowed' });
  await assert.rejects(g.call('Google Sheets', 'get_values', { spreadsheetId: '../x', range: 'A1' }), { code: 'bad_input' });
  await assert.rejects(g.call('Google Sheets', 'append_values', { spreadsheetId: SID, range: 'Spending!A:H', values: [[Infinity]] }), { code: 'bad_input' });
});

test('append is not repeated after a server error', async () => {
  let calls = 0;
  const g = signedIn(async () => { calls++; return json(503, { error: { message: 'busy' } }); });
  await assert.rejects(g.call('Google Sheets', 'append_values', { spreadsheetId: SID, range: 'Spending!A:H', values: [['x']] }), e => e.code === 'upstream_error' && /may still have gone through/.test(e.message));
  assert.strictEqual(calls, 1);
});

test('append keeps the sheet formatting (OVERWRITE)', async () => {
  let url;
  const g = signedIn(async u => { url = u; return json(200, { updates: { updatedRows: 1 } }); });
  await g.call('Google Sheets', 'append_values', { spreadsheetId: SID, range: 'Spending!A:H', values: [['1 Dec 2026', 100]] });
  assert.match(url, /insertDataOption=OVERWRITE/);
  assert.match(url, /valueInputOption=USER_ENTERED/);
});

test('reads retry on a server error', async () => {
  let calls = 0;
  const g = signedIn(async () => (++calls < 2 ? json(500, {}) : json(200, { values: [['a']] })));
  const r = await g.call('Google Sheets', 'get_values', { spreadsheetId: SID, range: 'Spending!A1:A2' });
  assert.deepStrictEqual(r.values, [['a']]);
  assert.strictEqual(calls, 2);
});

test('a revoked sign-in asks the user to sign in again', async () => {
  const g = signedIn(async () => json(400, { error: 'invalid_grant' }));
  g.access = null;
  await assert.rejects(g.call('Google Sheets', 'get_values', { spreadsheetId: SID, range: 'A1' }), { code: 'needs_reauth' });
  assert.strictEqual(g.status().signedIn, false);
});
