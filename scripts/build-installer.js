// Builds "dist/Finance Tracker Setup <version>.exe" from dist/win-unpacked
// with NSIS (makensis), which runs natively on Windows, macOS and Linux.
'use strict';
const { spawnSync } = require('child_process');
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
const out = path.join(root, 'dist', `Finance Tracker Setup ${version}.exe`);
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
