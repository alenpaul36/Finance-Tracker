'use strict';
// A small Chrome DevTools Protocol client for driving the packaged app in tests.
// The packaged app is started with --remote-debugging-port, so the test works on the exact
// files that ship (app.asar, fuses, the app:// protocol) rather than on the source folder.

const { spawn } = require('child_process');
const http = require('http');

const wait = ms => new Promise(r => setTimeout(r, ms));
const getJSON = url => new Promise((res, rej) => {
  http.get(url, r => { let b = ''; r.on('data', d => { b += d; }); r.on('end', () => { try { res(JSON.parse(b)); } catch (e) { rej(e); } }); }).on('error', rej);
});

class Page {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.events = []; this.problems = [];
    ws.addEventListener('message', ev => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) {
        const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id);
        if (m.error) rej(new Error(m.error.message)); else res(m.result);
        return;
      }
      if (m.method === 'Runtime.exceptionThrown') this.problems.push('exception: ' + (m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || m.params.exceptionDetails.text));
      if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'assert')) this.problems.push('console: ' + m.params.args.map(a => a.value || a.description || '').join(' '));
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') this.problems.push('log: ' + m.params.entry.text + (m.params.entry.url ? ' ' + m.params.entry.url : ''));
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
  async js(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error('page error: ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async until(expr, ms = 15000, what = expr) {
    const t = Date.now();
    while (Date.now() - t < ms) { try { if (await this.js(expr)) return true; } catch { /* page reloading */ } await wait(150); }
    throw new Error('timed out waiting for ' + what);
  }
  // Puts a real file from disk into an <input type=file>, as the file picker would.
  async setFile(selector, file) {
    const { root } = await this.send('DOM.getDocument', { depth: 1 });
    const { nodeId } = await this.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    if (!nodeId) throw new Error('no element ' + selector);
    await this.send('DOM.setFileInputFiles', { nodeId, files: [file] });
  }
  async shot(file) {
    const fs = require('fs');
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
  }
  close() { try { this.ws.close(); } catch { /* closed */ } }
}

// Starts the packaged app and connects to its window.
async function launch(bin, { home, port = 9333, args = [] }) {
  const env = { ...process.env, XDG_CONFIG_HOME: home + '/.config' };
  const proc = spawn(bin, ['--no-sandbox', `--remote-debugging-port=${port}`, ...args], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  proc.stdout.on('data', d => { log += d; }); proc.stderr.on('data', d => { log += d; });
  let target = null;
  for (let i = 0; i < 100 && !target; i++) {
    await wait(200);
    try { target = (await getJSON(`http://127.0.0.1:${port}/json/list`)).find(t => t.type === 'page' && t.url.startsWith('app://ft/')); } catch { /* not up yet */ }
  }
  if (!target) { proc.kill('SIGKILL'); throw new Error('app window did not open. Log:\n' + log.slice(-2000)); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
  const page = new Page(ws);
  await page.send('Runtime.enable'); await page.send('Log.enable'); await page.send('Page.enable'); await page.send('DOM.enable');
  const quit = async () => {
    page.close();
    if (proc.exitCode !== null) return;
    proc.kill('SIGTERM');
    for (let i = 0; i < 50 && proc.exitCode === null; i++) await wait(100);
    if (proc.exitCode === null) proc.kill('SIGKILL');
  };
  return { page, proc, quit, log: () => log };
}

module.exports = { launch, wait };
