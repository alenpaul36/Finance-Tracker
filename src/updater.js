'use strict';
// Updates from the app's GitHub releases. Nothing installs without the user pressing
// "Install now". Only a published release counts: GitHub's "latest" link skips drafts
// and pre-releases, and pushes to the code never reach anyone.
//
// What is checked before an update runs:
//   - every address is https on github.com or GitHub's own download hosts, redirects included;
//   - latest.yml names a newer version and an installer called Finance-Tracker-Setup-<version>.exe;
//   - the downloaded installer has the size and SHA-512 that latest.yml gives.
// Whoever can publish a release on the repo can publish an update, so the GitHub account's
// own security (two-factor sign-in) is what protects it.
// The installer runs silently over the installed copy. Data in %APPDATA% is not touched.
const { app } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { getter, testFeed, err } = require('./online');

const OWNER = 'alenpaul36';
const REPO = 'Finance-Tracker';
const RELEASES = `https://github.com/${OWNER}/${REPO}/releases`;
const HOSTS = new Set(['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com', 'github-releases.githubusercontent.com']);
const MAX_MANIFEST = 64 * 1024;
const MAX_INSTALLER = 400 * 1024 * 1024;

const TEST_FEED = testFeed('FT_UPDATE_FEED');
const net = getter({ partition: 'ft-updater', hosts: HOSTS, test: TEST_FEED, who: 'GitHub' });

const SEMVER = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/;
function newer(a, b) {
  const x = SEMVER.exec(a), y = SEMVER.exec(b);
  if (!x || !y) return false;
  for (let i = 1; i <= 3; i++) { const d = Number(x[i]) - Number(y[i]); if (d) return d > 0; }
  return false;
}

// latest.yml as scripts/build-installer.js writes it. Anything that doesn't fit is refused.
function parseManifest(text) {
  const one = re => { const m = re.exec(text); return m ? m[1] : ''; };
  const version = one(/^version:\s*'?(\d{1,4}\.\d{1,4}\.\d{1,4})'?\s*$/m);
  const file = one(/^path:\s*'?([A-Za-z0-9.-]{1,80})'?\s*$/m);
  const sha512 = one(/^sha512:\s*'?([A-Za-z0-9+/]{86}==)'?\s*$/m);
  const size = Number(one(/^\s+size:\s*(\d{1,12})\s*$/m));
  const date = one(/^releaseDate:\s*'?([0-9T:.Z-]{10,30})'?\s*$/m);
  if (!version || file !== `Finance-Tracker-Setup-${version}.exe` || !sha512 || !(size > 0 && size <= MAX_INSTALLER)) {
    throw err('bad_manifest', 'The update information on GitHub isn\'t in the expected form.');
  }
  return { version, file, sha512, size, date };
}

class Updater {
  constructor({ dir, onProgress, beforeInstall }) {
    this.prefsFile = path.join(dir, 'updates.json');
    this.onProgress = onProgress || (() => {});
    this.beforeInstall = beforeInstall || (() => {});
    this.found = null;
    this.busy = false;
  }

  // Updates install with the Windows installer. Elsewhere only the test feed is used.
  supported() { return process.platform === 'win32' ? app.isPackaged || !!TEST_FEED : !!TEST_FEED; }

  prefs() {
    let p = {};
    try { p = JSON.parse(fs.readFileSync(this.prefsFile, 'utf8')) || {}; } catch { /* none yet */ }
    return { checkOnStart: p.checkOnStart !== false };
  }

  setCheckOnStart(on) {
    fs.mkdirSync(path.dirname(this.prefsFile), { recursive: true });
    fs.writeFileSync(this.prefsFile, JSON.stringify({ checkOnStart: !!on }) + '\n');
    return this.prefs();
  }

  info() {
    return { supported: this.supported(), version: app.getVersion(), ...this.prefs(), found: this.found && { version: this.found.version, size: this.found.size, date: this.found.date } };
  }

  url(part) { return (TEST_FEED || RELEASES) + part; }

  async check() {
    if (!this.supported()) throw err('not_supported', 'Updates install on Windows only.');
    let buf;
    try { buf = await net.get(this.url(TEST_FEED ? '/latest.yml' : '/latest/download/latest.yml'), MAX_MANIFEST); }
    catch (e) { if (e.code === 'not_found') { this.found = null; return { ...this.info(), state: 'none' }; } throw e; }
    const m = parseManifest(buf.toString('utf8'));
    if (!newer(m.version, app.getVersion())) { this.found = null; return { ...this.info(), state: 'current' }; }
    this.found = m;
    return { ...this.info(), state: 'available' };
  }

  // Downloads, checks and starts the installer for the version that check() found.
  async install(version) {
    if (this.busy) throw err('busy', 'The update is already downloading.');
    const m = this.found;
    if (!m || m.version !== String(version)) throw err('stale', 'Check for updates again first.');
    this.busy = true;
    try {
      const url = this.url(`/download/v${m.version}/${m.file}`);
      const bytes = await net.get(url, m.size, got => this.onProgress({ got, total: m.size }));
      const want = Buffer.from(m.sha512, 'base64');
      const have = crypto.createHash('sha512').update(bytes).digest();
      if (bytes.length !== m.size || want.length !== have.length || !crypto.timingSafeEqual(want, have)) {
        throw err('bad_hash', 'The downloaded update doesn\'t match its checksum, so it wasn\'t installed. Try again later.');
      }
      const dir = fs.mkdtempSync(path.join(app.getPath('temp'), 'finance-tracker-update-'));
      const file = path.join(dir, m.file);
      fs.writeFileSync(file, bytes, { mode: 0o700, flag: 'wx' });
      if (process.platform !== 'win32') {
        // Test runs stop here: the file is downloaded and checked, and nothing is run.
        return { state: 'ready', version: m.version, test: true };
      }
      await this.beforeInstall();
      const child = spawn(file, ['/S', '/RELAUNCH'], { detached: true, stdio: 'ignore', windowsHide: false });
      child.unref();
      setTimeout(() => app.quit(), 400);
      return { state: 'installing', version: m.version };
    } finally {
      this.busy = false;
    }
  }
}

module.exports = { Updater, parseManifest, newer };
