'use strict';
// Finance Tracker's encrypted local data.
//
// One random 256-bit data key encrypts everything (AES-256-GCM). That key is saved twice:
//  - wrapped by Windows data protection (DPAPI, through Electron's safeStorage), so it opens with
//    the Windows sign-in of the person who set it up, with no app password; and
//  - wrapped by a recovery key shown once at setup (scrypt), so the data can be opened on a new
//    computer or after Windows is reinstalled.
// When a backup folder is chosen, an encrypted backup file is kept there that only the recovery
// key opens.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Book } = require('./book');

const MAGIC = Buffer.from('FTD1');
const AAD = Buffer.from('finance-tracker-data-v1');
const RK_AAD = Buffer.from('finance-tracker-recovery-v1');
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 96 * 1024 * 1024 };
const ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32: no I, L, O or U
const BACKUP_NAME = 'Finance Tracker backup.ftbackup';
const COLORS = ['#0f8a7f', '#2f6fdb', '#c2410c', '#8a4fc4', '#b8327a', '#2e8540', '#a87a08'];
const err = (code, message) => Object.assign(new Error(message), { code });

function encodeKey(buf) {
  let bits = 0, val = 0, out = '';
  for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += ALPHA[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits) out += ALPHA[(val << (5 - bits)) & 31];
  return out.match(/.{1,4}/g).join('-');
}
function decodeKey(text) {
  const s = String(text || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== 32 || /U/.test(s)) return null;
  let bits = 0, val = 0; const out = [];
  for (const ch of s) { val = (val << 5) | ALPHA.indexOf(ch); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return Buffer.from(out);
}
const newRecoveryKey = () => crypto.randomBytes(20);

function seal(key, plain, aad) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv); c.setAAD(aad);
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return { iv, tag: c.getAuthTag(), ct };
}
function open(key, { iv, tag, ct }, aad) {
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv); d.setAAD(aad); d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]);
}
const b64 = b => Buffer.from(b).toString('base64');
const unb64 = s => Buffer.from(String(s || ''), 'base64');

function wrapWithRecovery(dataKey, rk) {
  const salt = crypto.randomBytes(16);
  const kek = crypto.scryptSync(rk, salt, 32, SCRYPT);
  const s = seal(kek, dataKey, RK_AAD);
  return { kdf: 'scrypt', N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, salt: b64(salt), iv: b64(s.iv), tag: b64(s.tag), ct: b64(s.ct) };
}
function unwrapWithRecovery(w, rk) {
  if (!w || w.kdf !== 'scrypt' || w.N > (1 << 17) || w.r !== 8 || w.p !== 1) throw err('damaged', 'The recovery data is damaged.');
  const kek = crypto.scryptSync(rk, unb64(w.salt), 32, { N: w.N, r: w.r, p: w.p, maxmem: SCRYPT.maxmem * 2 });
  try { return open(kek, { iv: unb64(w.iv), tag: unb64(w.tag), ct: unb64(w.ct) }, RK_AAD); }
  catch { throw err('wrong_key', "That recovery key doesn't open this data."); }
}

function writeAtomic(file, buf) {
  const tmp = file + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
  fs.writeFileSync(tmp, buf, { mode: 0o600 });
  fs.renameSync(tmp, file);
}

const safeName = s => String(s || 'Account').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 40) || 'Account';
const rid = () => crypto.randomBytes(9).toString('base64url');

class Store {
  // protect: { available(), encrypt(buffer) -> buffer, decrypt(buffer) -> buffer } (Windows DPAPI in the app)
  constructor({ dir, protect, today }) {
    this.dir = dir; this.protect = protect; this.today = today;
    this.keysFile = path.join(dir, 'keys.json');
    this.dataFile = path.join(dir, 'data.ftd');
    this.key = null; this.data = null; this.keys = null; this.books = new Map();
    this.shownKey = null; this.pending = null; this.backupTimer = null; this.lastError = '';
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }

  // ---------- state ----------
  status() {
    if (!fs.existsSync(this.keysFile)) return { state: 'new', protectAvailable: this.protect.available() };
    if (!this.key) this.tryOpen();
    if (!this.key) return { state: 'locked', why: this.lastError };
    return {
      state: 'ready',
      profiles: this.data.profiles.map(p => ({ id: p.id, name: p.name, color: p.color, created: p.created, used: p.used })),
      folder: this.data.folder || null,
      backupAt: this.data.backupAt || null,
      backupError: this.data.backupError || '',
      recoveryCreated: this.keys.recoveryCreated || null,
    };
  }

  readKeys() {
    const k = JSON.parse(fs.readFileSync(this.keysFile, 'utf8'));
    if (!k || k.v !== 1 || !k.recovery) throw err('damaged', 'The key file is damaged.');
    return k;
  }

  tryOpen() {
    try {
      this.keys = this.readKeys();
      if (!k_ok(this.keys.windows)) { this.lastError = 'not_this_windows'; return; }
      let key;
      try { key = this.protect.decrypt(unb64(this.keys.windows)); }
      catch { this.lastError = 'not_this_windows'; return; }
      if (key.length !== 32) { this.lastError = 'not_this_windows'; return; }
      this.load(key);
    } catch (e) { this.key = null; this.lastError = e.code || 'damaged'; }
  }

  load(key) {
    let data = { v: 1, profiles: [], folder: null };
    if (fs.existsSync(this.dataFile)) {
      const buf = fs.readFileSync(this.dataFile);
      if (buf.length < 4 + 12 + 16 || !buf.subarray(0, 4).equals(MAGIC)) throw err('damaged', 'The data file is damaged.');
      let plain;
      try { plain = open(key, { iv: buf.subarray(4, 16), tag: buf.subarray(16, 32), ct: buf.subarray(32) }, AAD); }
      catch { throw err('wrong_key', "This key doesn't open the data on this computer."); }
      data = JSON.parse(plain.toString('utf8'));
    }
    if (!data || !Array.isArray(data.profiles)) throw err('damaged', 'The data file is damaged.');
    this.key = key; this.data = data; this.books.clear();
    this.lastError = '';
  }

  requireReady() { if (!this.key) { this.status(); if (!this.key) throw err('locked', 'Finance Tracker is locked.'); } }

  // ---------- setup and recovery ----------
  setup() {
    if (fs.existsSync(this.keysFile)) throw err('exists', 'Finance Tracker is already set up on this computer.');
    if (!this.protect.available()) throw err('no_secure_storage', "Windows data protection isn't available, so Finance Tracker can't keep your data safe on this computer.");
    const key = crypto.randomBytes(32), rk = newRecoveryKey();
    this.keys = { v: 1, windows: b64(this.protect.encrypt(key)), recovery: wrapWithRecovery(key, rk), created: Date.now(), recoveryCreated: Date.now() };
    this.key = key; this.data = { v: 1, profiles: [], folder: null }; this.books.clear();
    this.save();
    writeAtomic(this.keysFile, JSON.stringify(this.keys));
    this.shownKey = encodeKey(rk);
    return { recoveryKey: this.shownKey };
  }

  unlockWithRecovery(text) {
    const rk = decodeKey(text);
    if (!rk) throw err('bad_key', 'A recovery key has 32 letters and numbers, in groups of four.');
    const keys = this.readKeys();
    const key = unwrapWithRecovery(keys.recovery, rk);
    this.keys = keys;
    this.load(key);
    if (this.protect.available()) { this.keys.windows = b64(this.protect.encrypt(key)); writeAtomic(this.keysFile, JSON.stringify(this.keys)); }
    return true;
  }

  newRecovery() {
    this.requireReady();
    const rk = newRecoveryKey();
    this.keys.recovery = wrapWithRecovery(this.key, rk);
    this.keys.recoveryCreated = Date.now();
    writeAtomic(this.keysFile, JSON.stringify(this.keys));
    this.backupNow();
    this.shownKey = encodeKey(rk);
    return { recoveryKey: this.shownKey };
  }
  forgetShownKey() { this.shownKey = null; return true; }

  // ---------- backup file ----------
  backupPath() { return this.data && this.data.folder ? path.join(this.data.folder, BACKUP_NAME) : null; }
  flush() { if (this.backupTimer) this.backupNow(); }
  scheduleBackup() { clearTimeout(this.backupTimer); this.backupTimer = setTimeout(() => this.backupNow(), 1500); if (this.backupTimer.unref) this.backupTimer.unref(); }
  backupNow() {
    clearTimeout(this.backupTimer); this.backupTimer = null;
    const file = this.backupPath(); if (!file || !this.key) return false;
    try {
      const s = seal(this.key, Buffer.from(JSON.stringify(this.data)), AAD);
      writeAtomic(file, JSON.stringify({ app: 'Finance Tracker', kind: 'backup', v: 1, created: new Date().toISOString(), recovery: this.keys.recovery, data: { iv: b64(s.iv), tag: b64(s.tag), ct: b64(s.ct) } }));
      this.data.backupAt = Date.now(); this.data.backupError = '';
      return true;
    } catch (e) {
      this.data.backupError = e.code === 'ENOENT' ? 'The backup folder is missing.' : 'The backup could not be saved.';
      return false;
    } finally { this.writeData(); }
  }

  readBackupFile(file) {
    const st = fs.statSync(file);
    if (st.size > 200 * 1024 * 1024) throw err('too_big', 'That file is too large to be a Finance Tracker backup.');
    let b;
    try { b = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { throw err('not_backup', "That file isn't a Finance Tracker backup."); }
    if (!b || b.app !== 'Finance Tracker' || b.kind !== 'backup' || b.v !== 1 || !b.recovery || !b.data) throw err('not_backup', "That file isn't a Finance Tracker backup.");
    this.pending = { b, folder: path.dirname(file) };
    return { created: b.created || '' };
  }

  restore(text) {
    if (!this.pending) throw err('no_backup', 'Choose the backup file first.');
    if (this.key && this.data.profiles.length) throw err('exists', 'This computer already has Finance Tracker data. Delete it in Settings before restoring.');
    const rk = decodeKey(text);
    if (!rk) throw err('bad_key', 'A recovery key has 32 letters and numbers, in groups of four.');
    const { b, folder } = this.pending;
    const key = unwrapWithRecovery(b.recovery, rk);
    let data;
    try { data = JSON.parse(open(key, { iv: unb64(b.data.iv), tag: unb64(b.data.tag), ct: unb64(b.data.ct) }, AAD).toString('utf8')); }
    catch { throw err('damaged', 'The backup file is damaged.'); }
    if (!data || !Array.isArray(data.profiles)) throw err('damaged', 'The backup file is damaged.');
    if (!this.protect.available()) throw err('no_secure_storage', "Windows data protection isn't available on this computer.");
    data.folder = folder; data.backupError = '';
    this.keys = { v: 1, windows: b64(this.protect.encrypt(key)), recovery: b.recovery, created: Date.now(), recoveryCreated: b.recoveryCreated || null };
    this.key = key; this.data = data; this.books.clear(); this.pending = null;
    this.writeData();
    writeAtomic(this.keysFile, JSON.stringify(this.keys));
    return { profiles: data.profiles.length };
  }

  // ---------- saving ----------
  writeData() {
    if (!this.key) return;
    for (const [id, b] of this.books) { const p = this.data.profiles.find(x => x.id === id); if (p) p.book = b.tabs; }
    const s = seal(this.key, Buffer.from(JSON.stringify(this.data)), AAD);
    writeAtomic(this.dataFile, Buffer.concat([MAGIC, s.iv, s.tag, s.ct]));
  }
  save() { this.writeData(); if (this.data.folder) this.scheduleBackup(); }

  // ---------- accounts (profiles) ----------
  profile(id) { this.requireReady(); const p = this.data.profiles.find(x => x.id === id); if (!p) throw err('not_found', 'That account is not there any more.'); return p; }
  book(id) {
    const p = this.profile(id);
    if (!this.books.has(id)) { const b = new Book(p.book || Book.create({ today: this.today }).tabs, { today: this.today }); b.tidy(); b.recalc(); this.books.set(id, b); }
    return this.books.get(id);
  }
  createProfile(name) {
    this.requireReady();
    name = String(name || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40);
    if (!name) throw err('bad_input', 'Give the account a name.');
    if (this.data.profiles.some(p => p.name.toLowerCase() === name.toLowerCase())) throw err('exists', 'You already have an account with that name.');
    if (this.data.profiles.length >= 20) throw err('too_many', 'You can have up to 20 accounts.');
    const p = { id: rid(), name, color: COLORS[this.data.profiles.length % COLORS.length], created: Date.now(), used: Date.now(), settings: {}, imports: [], book: Book.create({ today: this.today }).tabs };
    this.data.profiles.unshift(p);
    this.save();
    return { id: p.id, name: p.name, color: p.color, created: p.created, used: p.used };
  }
  openProfile(id) {
    const p = this.profile(id); p.used = Date.now(); this.save();
    return { id: p.id, name: p.name, color: p.color, created: p.created, used: p.used, settings: p.settings || {}, imports: p.imports || [] };
  }
  updateProfile(id, patch) {
    const p = this.profile(id); patch = patch || {};
    if (patch.settings && typeof patch.settings === 'object') p.settings = JSON.parse(JSON.stringify(patch.settings));
    if (Array.isArray(patch.imports)) p.imports = JSON.parse(JSON.stringify(patch.imports.slice(-60)));
    if (typeof patch.name === 'string') {
      const n = patch.name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40);
      if (!n) throw err('bad_input', 'Give the account a name.');
      if (this.data.profiles.some(x => x.id !== id && x.name.toLowerCase() === n.toLowerCase())) throw err('exists', 'You already have an account with that name.');
      p.name = n;
    }
    if (JSON.stringify(p.settings || {}).length + JSON.stringify(p.imports || []).length > 200000) throw err('too_big', 'Too much to save.');
    this.save();
    return true;
  }
  deleteProfile(id) {
    const p = this.profile(id);
    const removed = this.removeExcel(p);
    this.data.profiles = this.data.profiles.filter(x => x.id !== id);
    this.books.delete(id);
    this.save();
    return { excelRemoved: removed };
  }

  // Removes this computer's data, the backup file and the Excel copies Finance Tracker saved.
  deleteAll() {
    const out = { backupRemoved: false, excelRemoved: 0 };
    if (this.key && this.data) {
      for (const p of this.data.profiles) if (this.removeExcel(p)) out.excelRemoved++;
      const bp = this.backupPath();
      if (bp) { try { fs.rmSync(bp, { force: true }); out.backupRemoved = true; } catch { /* left */ } }
    }
    for (const f of [this.dataFile, this.keysFile]) { try { fs.rmSync(f, { force: true }); } catch { /* gone */ } }
    this.key = null; this.data = null; this.keys = null; this.books.clear(); this.shownKey = null; this.pending = null;
    return out;
  }

  // ---------- the backup folder and the Excel copy ----------
  setFolder(dir) {
    this.requireReady();
    if (dir) { const st = fs.statSync(dir); if (!st.isDirectory()) throw err('bad_input', 'That is not a folder.'); }
    const old = this.backupPath();
    this.data.folder = dir || null; this.data.backupError = '';
    if (old && old !== this.backupPath()) { try { fs.rmSync(old, { force: true }); } catch { /* left */ } }
    this.writeData();
    if (dir) this.backupNow();
    return this.status();
  }
  excelPath(p) { return this.data.folder ? path.join(this.data.folder, `Finance Tracker - ${safeName(p.name)}.xlsx`) : null; }
  saveExcel(id, bytes) {
    const p = this.profile(id), file = this.excelPath(p);
    if (!file) throw err('no_folder', 'Choose a folder for the Excel copy first.');
    const buf = Buffer.from(bytes);
    if (buf.length < 4 || buf.length > 100 * 1024 * 1024 || buf.readUInt32LE(0) !== 0x04034b50) throw err('bad_input', 'The Excel copy could not be made.');
    if (p.excelFile && p.excelFile !== path.basename(file)) { try { fs.rmSync(path.join(this.data.folder, p.excelFile), { force: true }); } catch { /* left */ } }
    try { writeAtomic(file, buf); }
    catch (e) { throw err(e.code === 'EBUSY' || e.code === 'EPERM' ? 'file_open' : 'write_failed', e.code === 'EBUSY' || e.code === 'EPERM' ? 'The Excel copy is open in another program, so it was not updated. Close it and try again.' : 'The Excel copy could not be saved.'); }
    p.excelFile = path.basename(file); p.excelAt = Date.now();
    this.save();
    return { file: path.basename(file), at: p.excelAt };
  }
  excelInfo(id) { const p = this.profile(id); return { file: p.excelFile || null, at: p.excelAt || null, folder: this.data.folder || null }; }
  removeExcel(p) {
    if (!p.excelFile || !this.data.folder) return false;
    try { fs.rmSync(path.join(this.data.folder, p.excelFile), { force: true }); return true; } catch { return false; }
  }

  // ---------- the tracker itself ----------
  call(id, op, input) {
    const b = this.book(id); input = input || {};
    let out;
    if (op === 'get_values') return { values: b.get(input.range) };
    if (op === 'get_spreadsheet') return b.info();
    if (op === 'export') return b.exportRows();
    if (op === 'preview_import') return b.previewImport(input);
    if (op === 'update_values') out = b.update(input.range, input.values);
    else if (op === 'append_values') out = b.append(input.range, input.values);
    else if (op === 'delete_row') out = b.deleteRow(String(input.tab || ''), input.row, input.values);
    else if (op === 'undo_import') out = b.undoImport(input);
    else if (op === 'rename_card') out = b.renameCard(input.from, input.to);
    else if (op === 'remove_card') out = b.removeCard(input.name);
    else throw err('not_allowed', 'Unknown action');
    this.save();
    return out;
  }
}
const k_ok = s => typeof s === 'string' && s.length > 10;

module.exports = { Store, encodeKey, decodeKey, BACKUP_NAME };
