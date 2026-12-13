'use strict';
const { app, BrowserWindow, ipcMain, protocol, shell, session, safeStorage, Menu, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { Google } = require('./google');

const APP_ORIGIN = 'app://ft';
const APP_DIR = path.join(__dirname, '..', 'app');
const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "font-src 'self'", "worker-src 'self'", "connect-src 'self'", "form-action 'none'", "frame-ancestors 'none'",
  "base-uri 'none'", "object-src 'none'", "media-src 'none'", "frame-src 'none'", "manifest-src 'none'",
].join('; ');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
const EXTERNAL_HOSTS = new Set(['docs.google.com', 'drive.google.com', 'myaccount.google.com', 'console.cloud.google.com', 'support.google.com', 'github.com']);

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } }]);

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.setAppUserModelId('com.financetracker.desktop');

// ---------- encrypted local store for the Google client settings and sign-in ----------
function makeStore() {
  const dir = path.join(app.getPath('userData'), 'secure');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = n => path.join(dir, `${n.replace(/[^a-z]/g, '')}.bin`);
  return {
    read(n) {
      try {
        const b = fs.readFileSync(file(n));
        if (!safeStorage.isEncryptionAvailable()) return null;
        return safeStorage.decryptString(b);
      } catch { return null; }
    },
    write(n, s) {
      if (!safeStorage.isEncryptionAvailable()) throw Object.assign(new Error('Windows could not protect the sign-in on this computer.'), { code: 'no_secure_storage' });
      const tmp = file(n) + '.tmp';
      fs.writeFileSync(tmp, safeStorage.encryptString(String(s)), { mode: 0o600 });
      fs.renameSync(tmp, file(n));
    },
    remove(n) { try { fs.rmSync(file(n), { force: true }); } catch { /* gone */ } },
  };
}

function safeExternal(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'https:' && (EXTERNAL_HOSTS.has(u.hostname) || u.hostname === 'accounts.google.com')) return shell.openExternal(u.toString());
  } catch { /* ignore */ }
  return Promise.resolve();
}

let win = null;
let google = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1320, height: 860, minWidth: 900, minHeight: 620, show: false,
    backgroundColor: '#0b1f1d', title: 'Finance Tracker',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false,
      webSecurity: true, allowRunningInsecureContent: false, webviewTag: false, spellcheck: false,
      devTools: !app.isPackaged,
    },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { safeExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(APP_ORIGIN + '/')) { e.preventDefault(); safeExternal(url); } });
  win.webContents.on('will-attach-webview', e => e.preventDefault());
  win.loadURL(`${APP_ORIGIN}/index.html`);
  win.on('closed', () => { win = null; });
}

function serveApp() {
  protocol.handle('app', async req => {
    const u = new URL(req.url);
    if (u.host !== 'ft') return new Response('Not found', { status: 404 });
    let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
    const full = path.normalize(path.join(APP_DIR, rel));
    if (!full.startsWith(APP_DIR + path.sep)) return new Response('Not found', { status: 404 });
    try {
      const body = await fs.promises.readFile(full);
      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
          'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
          'Cross-Origin-Opener-Policy': 'same-origin', 'Cache-Control': 'no-store',
        },
      });
    } catch { return new Response('Not found', { status: 404 }); }
  });
}

function lockDownSession() {
  const s = session.defaultSession;
  // No spell checker: it would download dictionaries from Google in the background.
  s.setSpellCheckerEnabled(false);
  s.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  s.setPermissionCheckHandler(() => false);
  s.setDevicePermissionHandler(() => false);
  // The page talks only to app://ft. All Google traffic goes through the main process.
  s.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, cb) => cb({ cancel: true }));
  s.on('will-download', e => e.preventDefault());
}

// Node's URL gives the origin "null" for custom schemes, so compare the address itself.
const fromApp = e => { try { const u = e.senderFrame && e.senderFrame.url; return typeof u === 'string' && u.startsWith(APP_ORIGIN + '/'); } catch { return false; } };
const wrap = fn => async (e, ...args) => {
  if (!fromApp(e)) return { ok: false, error: { code: 'forbidden', message: '' } };
  try { return { ok: true, data: await fn(...args) }; }
  catch (err) { return { ok: false, error: { code: err.code || 'tool_error', message: String(err.message || '').slice(0, 300), retryable: err.code === 'upstream_error' || err.code === 'server_unavailable' } }; }
};

function registerIpc() {
  ipcMain.handle('g:status', wrap(() => google.status()));
  ipcMain.handle('g:setClient', wrap(c => google.setClient(c || {})));
  ipcMain.handle('g:clearClient', wrap(() => google.clearClient()));
  ipcMain.handle('g:signIn', wrap(async () => { const u = await google.signIn(); if (win) { if (win.isMinimized()) win.restore(); win.focus(); } return u; }));
  ipcMain.handle('g:cancel', wrap(() => google.cancelSignIn()));
  ipcMain.handle('g:signOut', wrap(() => google.signOut()));
  ipcMain.handle('g:call', wrap((server, tool, input) => google.call(String(server), String(tool), input)));
  ipcMain.handle('app:version', wrap(() => app.getVersion()));
  ipcMain.handle('app:openExternal', wrap(url => safeExternal(String(url))));
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('web-contents-created', (_e, wc) => {
  wc.on('will-redirect', (e, url) => { if (!url.startsWith(APP_ORIGIN + '/')) e.preventDefault(); });
});

// The Google OAuth client written at build time by scripts/write-oauth-config.js.
// Missing in a build made without one: the app then asks for a client on its first screen.
function loadBuiltInClient() {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(__dirname, 'oauth-client.json'), 'utf8'));
    return { id: c.client_id, secret: c.client_secret };
  } catch { return null; }
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  lockDownSession();
  serveApp();
  google = new Google({
    store: makeStore(),
    openExternal: url => shell.openExternal(url),
    fetchImpl: (url, opts) => net.fetch(url, opts),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    builtInClient: loadBuiltInClient(),
  });
  registerIpc();
  createWindow();
});
app.on('window-all-closed', () => app.quit());
