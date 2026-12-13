'use strict';
// Google sign-in and the small set of Google Sheets and Drive calls the app needs.
// Runs in the main process only. The page never sees a token: it asks for one of the
// allow-listed operations below over IPC and gets plain data back.

const crypto = require('crypto');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { template } = require('./tracker-template');

const SCOPES = ['openid', 'email', 'profile', 'https://www.googleapis.com/auth/drive.file'];
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const SHEET_MIME = 'application/vnd.google-apps.spreadsheet';

const CLIENT_ID_RE = /^[0-9]{6,30}-[a-z0-9]{10,64}\.apps\.googleusercontent\.com$/;
const CLIENT_SECRET_RE = /^[A-Za-z0-9_-]{10,100}$/;
const ID_RE = /^[A-Za-z0-9_-]{20,80}$/;

const validClient = c => (c && CLIENT_ID_RE.test(String(c.id)) && CLIENT_SECRET_RE.test(String(c.secret)) ? { id: String(c.id), secret: String(c.secret) } : null);
const err = (code, message, extra) => Object.assign({ code, message: message ? String(message).slice(0, 300) : '' }, extra || {});
const b64url = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

class Google {
  // store: {read(name) -> string|null, write(name, string), remove(name)}; encrypted by the caller.
  // openExternal(url): opens the system browser.
  // builtInClient: {id, secret} baked in at build time (see scripts/write-oauth-config.js), or null.
  constructor({ store, openExternal, fetchImpl, timeZone, builtInClient }) {
    this.store = store;
    this.builtIn = validClient(builtInClient);
    this.openExternal = openExternal;
    this.fetch = fetchImpl || globalThis.fetch;
    this.timeZone = timeZone || 'Asia/Kolkata';
    this.access = null; // {token, exp}
    this.user = null; // {email, name}
    this.pending = null; // the sign-in in progress
  }

  // ---------- client settings ----------
  // A client the user entered on this computer wins; otherwise the one built into the app.
  customClient() {
    try { return validClient(JSON.parse(this.store.read('client') || 'null')); } catch { return null; }
  }
  client() { return this.customClient() || this.builtIn; }
  setClient({ id, secret }) {
    id = String(id || '').trim();
    secret = String(secret || '').trim();
    if (!CLIENT_ID_RE.test(id)) throw err('bad_client_id', 'That client ID doesn\'t look right. It ends in .apps.googleusercontent.com.');
    if (!CLIENT_SECRET_RE.test(secret)) throw err('bad_client_secret', 'That client secret doesn\'t look right.');
    this.store.write('client', JSON.stringify({ id, secret }));
    this.forget();
    return true;
  }
  clearClient() { this.forget(); this.store.remove('client'); return true; }
  status() {
    return { configured: !!this.client(), builtIn: !!this.builtIn, custom: !!this.customClient(), signedIn: !!this.store.read('refresh'), user: this.user };
  }

  // ---------- sign-in (OAuth 2.0 for desktop apps: system browser, loopback redirect, PKCE) ----------
  async signIn() {
    const c = this.client();
    if (!c) throw err('not_configured');
    if (this.store.read('refresh')) {
      try { await this.token(); return await this.whoami(); } catch (e) { if (e.code !== 'needs_reauth') throw e; }
    }
    this.cancelSignIn();
    const verifier = b64url(crypto.randomBytes(48));
    const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
    const state = b64url(crypto.randomBytes(24));
    const server = http.createServer();
    await new Promise((res, rej) => { server.once('error', rej); server.listen(0, '127.0.0.1', res); });
    const redirect = `http://127.0.0.1:${server.address().port}`;
    const result = new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(err('timeout', 'Google sign-in wasn\'t finished in time.')), 5 * 60 * 1000);
      const finish = (e, code) => {
        clearTimeout(timer);
        server.close();
        this.pending = null;
        if (e) reject(e); else resolve(code);
      };
      this.pending = { cancel: () => finish(err('cancelled', 'Sign-in was cancelled.')) };
      server.on('request', (req, rsp) => {
        const u = new URL(req.url, redirect);
        if (u.pathname !== '/') { rsp.writeHead(404); rsp.end(); return; }
        const page = (title, body) => {
          rsp.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", 'Cache-Control': 'no-store' });
          rsp.end(`<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:16px system-ui;margin:12vh auto;max-width:28rem;color:#123;text-align:center"><h1 style="font-size:22px">${title}</h1><p>${body}</p></body>`);
        };
        if (u.searchParams.get('state') !== state) { page('Sign-in didn\'t match', 'Go back to Finance Tracker and try again.'); return; }
        const e = u.searchParams.get('error');
        if (e) { page('Sign-in was cancelled', 'You can close this tab and go back to Finance Tracker.'); finish(err(e === 'access_denied' ? 'cancelled' : 'auth_error', e)); return; }
        const code = u.searchParams.get('code');
        if (!code) { page('Sign-in didn\'t finish', 'Go back to Finance Tracker and try again.'); finish(err('auth_error', 'no code')); return; }
        page('You\'re signed in', 'You can close this tab and go back to Finance Tracker.');
        finish(null, code);
      });
    });
    const q = new URLSearchParams({
      client_id: c.id, redirect_uri: redirect, response_type: 'code', scope: SCOPES.join(' '),
      code_challenge: challenge, code_challenge_method: 'S256', state, access_type: 'offline', prompt: 'consent select_account',
    });
    await this.openExternal(`${AUTH_URL}?${q}`);
    const code = await result;
    const tok = await this.postForm(TOKEN_URL, {
      code, client_id: c.id, client_secret: c.secret, redirect_uri: redirect, grant_type: 'authorization_code', code_verifier: verifier,
    });
    const granted = String(tok.scope || '').split(/\s+/);
    if (!granted.includes('https://www.googleapis.com/auth/drive.file')) {
      throw err('scope_missing', 'Finance Tracker needs permission to see the files it creates in your Google Drive. Sign in again and tick that box.');
    }
    if (!tok.refresh_token) throw err('auth_error', 'Google didn\'t return a sign-in that can be kept.');
    this.store.write('refresh', tok.refresh_token);
    this.access = { token: tok.access_token, exp: Date.now() + (Number(tok.expires_in) || 3000) * 1000 };
    return this.whoami();
  }
  cancelSignIn() { if (this.pending) this.pending.cancel(); return true; }

  async signOut() {
    const r = this.store.read('refresh');
    this.forget();
    if (r) {
      try { await this.fetch(REVOKE_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: r }) }); } catch { /* best effort */ }
    }
    return true;
  }
  forget() { this.store.remove('refresh'); this.access = null; this.user = null; }

  async whoami() {
    const u = await this.api('GET', USERINFO_URL);
    this.user = { email: String(u.email || ''), name: String(u.name || '') };
    return this.user;
  }

  async postForm(url, body) {
    let r;
    try {
      r = await this.fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body), signal: AbortSignal.timeout(30000) });
    } catch (e) { throw err('server_unavailable', e && e.message); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (j.error === 'invalid_grant') { this.forget(); throw err('needs_reauth', 'Google needs you to sign in again.'); }
      if (j.error === 'invalid_client' || j.error === 'unauthorized_client') throw err('bad_client', j.error_description || j.error);
      throw err('auth_error', j.error_description || j.error || r.status);
    }
    return j;
  }

  async token() {
    if (this.access && Date.now() < this.access.exp - 60000) return this.access.token;
    const c = this.client();
    const r = this.store.read('refresh');
    if (!c) throw err('not_configured');
    if (!r) throw err('needs_reauth', 'Sign in with Google first.');
    const tok = await this.postForm(TOKEN_URL, { client_id: c.id, client_secret: c.secret, refresh_token: r, grant_type: 'refresh_token' });
    this.access = { token: tok.access_token, exp: Date.now() + (Number(tok.expires_in) || 3000) * 1000 };
    if (tok.refresh_token) this.store.write('refresh', tok.refresh_token);
    return this.access.token;
  }

  // opts.once: the request adds something (a row, a file), so it is not repeated after a network
  // error or a server error, where Google may already have done it. 429 and 401 are safe to repeat.
  async api(method, url, body, opts = {}) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const t = await this.token();
      const headers = { Authorization: `Bearer ${t}` };
      let payload;
      if (opts.raw) { payload = opts.raw; headers['Content-Type'] = opts.contentType; }
      else if (body !== undefined) { payload = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
      let r;
      try { r = await this.fetch(url, { method, headers, body: payload, signal: AbortSignal.timeout(45000) }); }
      catch (e) { if (attempt < 2 && !opts.once) { await new Promise(s => setTimeout(s, 800 * (attempt + 1))); continue; } throw err('server_unavailable', e && e.message); }
      if (r.status === 401 && attempt === 0) { this.access = null; continue; }
      if ((r.status === 429 || (r.status >= 500 && !opts.once)) && attempt < 2) { await new Promise(s => setTimeout(s, 1000 * (attempt + 1) + Math.random() * 500)); continue; }
      if (r.status === 204) return {};
      const j = await r.json().catch(() => ({}));
      if (r.ok) return j;
      const m = (j.error && (j.error.message || j.error)) || r.statusText;
      if (r.status === 401) { this.forget(); throw err('needs_reauth', 'Google needs you to sign in again.'); }
      if (r.status === 404) throw err('not_found', m);
      if (r.status === 403) throw err('forbidden', m);
      if (r.status === 429 || r.status >= 500) throw err('upstream_error', opts.once ? `${m} It may still have gone through.` : m);
      throw err('tool_error', m);
    }
    throw err('upstream_error', 'Google didn\'t answer.');
  }

  // ---------- the operations the page may ask for ----------
  async call(server, tool, input) {
    input = input && typeof input === 'object' ? input : {};
    const key = `${server}/${tool}`;
    const h = OPS[key];
    if (!h) throw err('not_allowed', key);
    return h.call(this, input);
  }
}

// ---------- input checks ----------
const id = (v, what = 'id') => { if (!ID_RE.test(String(v || ''))) throw err('bad_input', `bad ${what}`); return String(v); };
const range = v => {
  v = String(v || '');
  if (!v || v.length > 120 || /[\u0000-\u001f]/.test(v)) throw err('bad_input', 'bad range');
  return v;
};
const values = v => {
  if (!Array.isArray(v) || v.length > 5000) throw err('bad_input', 'bad values');
  return v.map(row => {
    if (!Array.isArray(row) || row.length > 30) throw err('bad_input', 'bad row');
    return row.map(c => {
      if (c === null || c === undefined) return '';
      if (typeof c === 'number') { if (!Number.isFinite(c)) throw err('bad_input', 'bad number'); return c; }
      if (typeof c === 'boolean') return c;
      const s = String(c);
      if (s.length > 50000) throw err('bad_input', 'cell too long');
      return s;
    });
  });
};
const title = v => {
  const s = String(v || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 100);
  if (!s) throw err('bad_input', 'bad title');
  return s;
};
const esc = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

// The page writes Drive queries in the older "title = '...'" form. Only a handful of shapes are
// needed, so instead of passing text through, rebuild a query from the parts we recognise.
function driveQuery(q) {
  q = String(q || '');
  if (q.length > 500) throw err('bad_input', 'query too long');
  const parts = ['trashed = false'];
  const t = q.match(/\btitle\s*=\s*'((?:[^'\\]|\\.)*)'/);
  if (t) parts.push(`name = '${esc(t[1].replace(/\\(.)/g, '$1'))}'`);
  const tc = q.match(/\btitle\s+contains\s+'((?:[^'\\]|\\.)*)'/);
  if (tc) parts.push(`name contains '${esc(tc[1].replace(/\\(.)/g, '$1'))}'`);
  const tn = q.match(/\btitle\s*!=\s*'((?:[^'\\]|\\.)*)'/);
  if (tn) parts.push(`name != '${esc(tn[1].replace(/\\(.)/g, '$1'))}'`);
  if (/mimeType\s*=\s*'application\/vnd\.google-apps\.spreadsheet'/.test(q)) parts.push(`mimeType = '${SHEET_MIME}'`);
  if (/owner\s*=\s*'me'/.test(q)) parts.push("'me' in owners");
  return parts.join(' and ');
}
const fileOut = f => ({
  id: f.id, title: f.name, modifiedTime: f.modifiedTime || '', mimeType: f.mimeType || '',
  owner: (f.owners && f.owners[0] && f.owners[0].emailAddress) || '', ownerName: (f.owners && f.owners[0] && f.owners[0].displayName) || '',
  webViewLink: f.webViewLink || '',
});
const FILE_FIELDS = 'id,name,mimeType,modifiedTime,webViewLink,owners(displayName,emailAddress)';

const OPS = {
  async 'Google Sheets/get_values'(i) {
    const r = await this.api('GET', `${SHEETS}/${id(i.spreadsheetId)}/values/${encodeURIComponent(range(i.range))}`);
    return { range: r.range, values: r.values || [] };
  },
  async 'Google Sheets/update_values'(i) {
    const r = await this.api('PUT', `${SHEETS}/${id(i.spreadsheetId)}/values/${encodeURIComponent(range(i.range))}?valueInputOption=USER_ENTERED`, { values: values(i.values) });
    return { updatedRange: r.updatedRange, updatedCells: r.updatedCells };
  },
  async 'Google Sheets/append_values'(i) {
    const r = await this.api('POST', `${SHEETS}/${id(i.spreadsheetId)}/values/${encodeURIComponent(range(i.range))}:append?valueInputOption=USER_ENTERED&insertDataOption=OVERWRITE`, { values: values(i.values) }, { once: true });
    return { updates: r.updates || {} };
  },
  async 'Google Sheets/get_spreadsheet'(i) {
    const fields = Array.isArray(i.fields) && i.fields.length ? i.fields.filter(f => /^[A-Za-z.()]{1,80}$/.test(f)).slice(0, 10).join(',') : 'properties.title,sheets.properties.title';
    return this.api('GET', `${SHEETS}/${id(i.spreadsheetId)}?fields=${encodeURIComponent(fields)}`);
  },
  async 'Google Drive/search_files'(i) {
    const n = Math.min(Math.max(Number(i.pageSize) || 10, 1), 50);
    const q = new URLSearchParams({ q: driveQuery(i.query), pageSize: String(n), orderBy: 'modifiedTime desc', fields: `files(${FILE_FIELDS})`, spaces: 'drive' });
    const r = await this.api('GET', `${DRIVE}?${q}`);
    return { files: (r.files || []).map(fileOut) };
  },
  async 'Google Drive/get_file_metadata'(i) {
    return fileOut(await this.api('GET', `${DRIVE}/${id(i.fileId, 'file id')}?fields=${encodeURIComponent(FILE_FIELDS)}`));
  },
  async 'Google Drive/create_file'(i) {
    // Used for the encrypted account store: a CSV that Drive turns into a private Google Sheet.
    const text = String(i.textContent || '');
    if (text.length > 200000) throw err('bad_input', 'file too large');
    const boundary = 'ft' + crypto.randomBytes(12).toString('hex');
    const meta = { name: title(i.title), mimeType: SHEET_MIME };
    const raw = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: text/csv; charset=UTF-8\r\n\r\n${text}\r\n--${boundary}--`;
    const r = await this.api('POST', `${UPLOAD}?uploadType=multipart&fields=id,name`, undefined, { raw, contentType: `multipart/related; boundary=${boundary}`, once: true });
    return { id: r.id, title: r.name };
  },
  async 'Google Drive/trash_file'(i) {
    await this.api('PATCH', `${DRIVE}/${id(i.fileId, 'file id')}?fields=id,trashed`, { trashed: true });
    return { trashed: true };
  },
  async 'Finance Tracker/create_tracker'(i) {
    // A new tracker sheet with every tab, formula and dropdown the app reads.
    const t = template({ title: i.title ? title(i.title) : 'Finance Tracker', timeZone: this.timeZone });
    const s = await this.api('POST', `${SHEETS}?fields=spreadsheetId,properties.title`, t.create, { once: true });
    const sid = s.spreadsheetId;
    await this.api('POST', `${SHEETS}/${sid}/values:batchUpdate`, { valueInputOption: 'USER_ENTERED', data: t.values });
    await this.api('POST', `${SHEETS}/${sid}:batchUpdate`, { requests: t.format });
    return { id: sid, title: s.properties && s.properties.title };
  },
};

module.exports = { Google, driveQuery, SCOPES, CLIENT_ID_RE, CLIENT_SECRET_RE, OPS };
