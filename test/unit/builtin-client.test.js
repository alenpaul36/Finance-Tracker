'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Google } = require('../../src/google');

const BUILT = { id: '111111111-builtinclientabc.apps.googleusercontent.com', secret: 'GOCSPX-builtin_sample' };
const OWN = { id: '222222222-ownclientabcdefg.apps.googleusercontent.com', secret: 'GOCSPX-own_sample' };
const memStore = () => { const m = new Map(); return { read: k => (m.has(k) ? m.get(k) : null), write: (k, v) => m.set(k, v), remove: k => m.delete(k) }; };

test('a built-in client means no setup screen', () => {
  const g = new Google({ store: memStore(), openExternal: async () => {}, builtInClient: BUILT });
  assert.deepStrictEqual(g.client(), BUILT);
  assert.deepStrictEqual(g.status(), { configured: true, builtIn: true, custom: false, signedIn: false, user: null });
});

test('a client entered on this computer wins, and clearing it goes back to the built-in one', () => {
  const g = new Google({ store: memStore(), openExternal: async () => {}, builtInClient: BUILT });
  g.setClient(OWN);
  assert.deepStrictEqual(g.client(), OWN);
  g.clearClient();
  assert.deepStrictEqual(g.client(), BUILT);
});

test('a malformed built-in client is ignored', () => {
  const g = new Google({ store: memStore(), openExternal: async () => {}, builtInClient: { id: 'x', secret: 'y' } });
  assert.strictEqual(g.client(), null);
  assert.strictEqual(g.status().configured, false);
});

test('the build script writes the client file and never prints the values', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ft-oauth-'));
  const file = path.join(dir, 'oauth-client.json');
  const run = env => spawnSync(process.execPath, [path.join(__dirname, '..', '..', 'scripts', 'write-oauth-config.js')], { env: { PATH: process.env.PATH, FT_OAUTH_CONFIG_FILE: file, ...env }, encoding: 'utf8' });
  try {
    const bad = run({ FT_GOOGLE_CLIENT_ID: 'not-a-client', FT_GOOGLE_CLIENT_SECRET: 'GOCSPX-builtin_sample' });
    assert.strictEqual(bad.status, 1);
    assert.ok(!fs.existsSync(file));
    assert.ok(!(bad.stdout + bad.stderr).includes('GOCSPX-builtin_sample'));
    const good = run({ FT_GOOGLE_CLIENT_ID: BUILT.id, FT_GOOGLE_CLIENT_SECRET: BUILT.secret });
    assert.strictEqual(good.status, 0);
    assert.ok(!(good.stdout + good.stderr).includes(BUILT.secret) && !(good.stdout + good.stderr).includes(BUILT.id));
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { client_id: BUILT.id, client_secret: BUILT.secret });
    const none = run({});
    assert.strictEqual(none.status, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
