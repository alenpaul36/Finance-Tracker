// Builds "dist/Finance-Tracker-Setup-<version>.exe" from dist/win-unpacked
// with NSIS (makensis), which runs natively on Windows, macOS and Linux, and
// writes dist/latest.yml beside it for the app's update check. Upload both to
// the GitHub release tagged v<version>. The name has no spaces because GitHub
// renames release files that have them.
'use strict';
const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const { version } = require(path.join(root, 'package.json'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('version must be x.y.z');

const src = path.join(root, 'dist', 'win-unpacked');
if (!fs.existsSync(path.join(src, 'Finance Tracker.exe'))) {
  console.error('dist/win-unpacked is missing. Run "npm run dist:dir" first.');
  process.exit(1);
}
const name = `Finance-Tracker-Setup-${version}.exe`;
const out = path.join(root, 'dist', name);
const makensis = process.env.MAKENSIS || (process.platform === 'win32'
  ? 'C:\\Program Files (x86)\\NSIS\\makensis.exe' : 'makensis');

const args = [
  '-V2', '-INPUTCHARSET', 'UTF8',
  `-DVERSION=${version}`, `-DSRC_DIR=${src}`, `-DOUT_FILE=${out}`,
  path.join(root, 'build', 'installer.nsi'),
];
const r = spawnSync(makensis, args, { cwd: path.join(root, 'build'), stdio: 'inherit' });
if (r.error) { console.error(`Could not run makensis: ${r.error.message}`); process.exit(1); }
if (r.status !== 0) process.exit(r.status);
console.log(`Installer written to ${out}`);

const bytes = fs.readFileSync(out);
const sha512 = crypto.createHash('sha512').update(bytes).digest('base64');
const yml = [
  `version: ${version}`,
  'files:',
  `  - url: ${name}`,
  `    sha512: ${sha512}`,
  `    size: ${bytes.length}`,
  `path: ${name}`,
  `sha512: ${sha512}`,
  `releaseDate: '${new Date().toISOString()}'`,
  '',
].join('\n');
fs.writeFileSync(path.join(root, 'dist', 'latest.yml'), yml);
console.log('Update file written to dist/latest.yml');
