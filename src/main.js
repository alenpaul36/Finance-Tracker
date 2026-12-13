'use strict';
const { app, BrowserWindow, ipcMain, protocol, shell, session, safeStorage, Menu, dialog, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const { Store } = require('./store');
const { Updater } = require('./updater');
const { fetchRates } = require('./rates');

const APP_ORIGIN = 'app://ft';
const APP_DIR = path.join(__dirname, '..', 'app');
const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "font-src 'self'", "worker-src 'self'", "connect-src 'self'", "form-action 'none'", "frame-ancestors 'none'",
  "base-uri 'none'", "object-src 'none'", "media-src 'none'", "frame-src 'none'", "manifest-src 'none'",
].join('; ');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
const EXTERNAL_HOSTS = new Set(['github.com']);

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true } }]);

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.setAppUserModelId('com.financetracker.desktop');

// Windows data protection (DPAPI) through Electron's safeStorage. It ties the data key to the
// Windows account that set Finance Tracker up, so no app password is needed.
const protect = {
  available: () => {
    try {
      if (!safeStorage.isEncryptionAvailable()) return false;
      // On Linux a "basic_text" backend means no real protection, so it doesn't count.
      return !(process.platform === 'linux' && safeStorage.getSelectedStorageBackend && safeStorage.getSelectedStorageBackend() === 'basic_text');
    } catch { return false; }
  },
  encrypt: buf => safeStorage.encryptString(Buffer.from(buf).toString('base64')),
  decrypt: buf => Buffer.from(safeStorage.decryptString(Buffer.from(buf)), 'base64'),
};

function safeExternal(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'https:' && EXTERNAL_HOSTS.has(u.hostname)) return shell.openExternal(u.toString());
  } catch { /* ignore */ }
  return Promise.resolve();
}

let win = null;
let store = null;
let updater = null;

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
  // Turning it off doesn't stop the first dictionary download, so ask for no languages as well.
  try { s.setSpellCheckerLanguages([]); } catch { /* not on macOS */ }
  s.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  s.setPermissionCheckHandler(() => false);
  s.setDevicePermissionHandler(() => false);
  // The page talks only to app://ft. The app goes online only for the update check and, when
  // asked, exchange rates; each runs in a session of its own that reaches one fixed set of hosts
  // (src/online.js).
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

const parent = () => (win && !win.isDestroyed() ? win : undefined);
const str = v => String(v == null ? '' : v).slice(0, 200);

function registerIpc() {
  const h = (ch, fn) => ipcMain.handle(ch, wrap(fn));
  h('ft:status', () => store.status());
  h('ft:setup', () => store.setup());
  h('ft:unlock', key => store.unlockWithRecovery(str(key)));
  h('ft:pickBackup', async () => {
    const r = await dialog.showOpenDialog(parent(), { title: 'Choose your Finance Tracker backup', properties: ['openFile'], filters: [{ name: 'Finance Tracker backup', extensions: ['ftbackup'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    return store.readBackupFile(r.filePaths[0]);
  });
  h('ft:restore', key => store.restore(str(key)));
  h('ft:saveRecoveryFile', async () => {
    if (!store.shownKey) throw Object.assign(new Error('The recovery key is no longer shown.'), { code: 'gone' });
    const r = await dialog.showSaveDialog(parent(), { title: 'Save your recovery key', defaultPath: path.join(app.getPath('documents'), 'Finance Tracker recovery key.txt'), filters: [{ name: 'Text', extensions: ['txt'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, `Finance Tracker recovery key\r\n\r\n${store.shownKey}\r\n\r\nKeep this somewhere safe and away from this computer, for example printed or in a password manager.\r\nWith it and your backup file, your data can be opened on another computer.\r\nAnyone who has both can read your data.\r\n`, { mode: 0o600 });
    return path.basename(r.filePath);
  });
  h('ft:copyKey', () => {
    if (!store.shownKey) throw Object.assign(new Error('The recovery key is no longer shown.'), { code: 'gone' });
    clipboard.writeText(store.shownKey);
    return true;
  });
  h('ft:forgetKey', () => store.forgetShownKey());
  h('ft:newRecovery', () => store.newRecovery());
  h('ft:createProfile', name => store.createProfile(str(name)));
  h('ft:openProfile', id => store.openProfile(str(id)));
  h('ft:updateProfile', (id, patch) => store.updateProfile(str(id), patch));
  h('ft:deleteProfile', id => store.deleteProfile(str(id)));
  h('ft:deleteAll', () => store.deleteAll());
  h('ft:chooseFolder', async () => {
    const r = await dialog.showOpenDialog(parent(), { title: 'Choose a folder for your backup and Excel copy', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    return store.setFolder(r.filePaths[0]);
  });
  h('ft:clearFolder', () => store.setFolder(null));
  h('ft:openFolder', async () => { const st = store.status(); if (st.folder) await shell.openPath(st.folder); return true; });
  h('ft:saveExcel', (id, bytes) => {
    if (!(bytes instanceof Uint8Array) && !(bytes instanceof ArrayBuffer)) throw Object.assign(new Error('Bad file'), { code: 'bad_input' });
    return store.saveExcel(str(id), bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes);
  });
  h('ft:excelInfo', id => store.excelInfo(str(id)));
  h('ft:openExcel', async id => {
    const i = store.excelInfo(str(id));
    if (!i.file || !i.folder) return false;
    const full = path.join(i.folder, i.file);
    if (path.dirname(full) !== i.folder || path.extname(full).toLowerCase() !== '.xlsx' || !fs.existsSync(full)) return false;
    return (await shell.openPath(full)) === '';
  });
  h('ft:call', (id, op, input) => store.call(str(id), str(op), input));
  h('app:version', () => app.getVersion());
  h('rates:fetch', () => fetchRates());
  h('up:info', () => updater.info());
  h('up:check', () => updater.check());
  h('up:install', v => updater.install(str(v)));
  h('up:checkOnStart', on => updater.setCheckOnStart(on === true));
  h('app:openExternal', url => safeExternal(String(url)));
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('web-contents-created', (_e, wc) => {
  wc.on('will-redirect', (e, url) => { if (!url.startsWith(APP_ORIGIN + '/')) e.preventDefault(); });
});

// No background downloads: Chromium's component updater would otherwise reach Google's servers.
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-background-networking');

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  lockDownSession();
  serveApp();
  // The Google version kept a sign-in here. This version has no Google sign-in, so remove it.
  try { fs.rmSync(path.join(app.getPath('userData'), 'secure'), { recursive: true, force: true }); } catch { /* none */ }
  store = new Store({ dir: path.join(app.getPath('userData'), 'data'), protect });
  updater = new Updater({
    dir: app.getPath('userData'),
    onProgress: p => { if (win && !win.isDestroyed()) win.webContents.send('up:progress', p); },
    beforeInstall: () => { try { if (store && store.key) store.flush(); } catch { /* best effort */ } },
  });
  registerIpc();
  createWindow();
});
app.on('window-all-closed', () => { try { if (store && store.key) store.flush(); } catch { /* best effort */ } app.quit(); });
