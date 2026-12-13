'use strict';
// The app's only ways online: a GET to a short fixed list of addresses, each in a session of
// its own with no cookies, cache or spell checker. The app window itself can reach nothing.
const { net, session } = require('electron');

const err = (code, message) => Object.assign(new Error(message), { code });

// For tests only: a feed on this computer (http://127.0.0.1:<port>). Anything else is ignored.
const testFeed = name => {
  const v = process.env[name] || '';
  return /^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(v) ? v : '';
};

// hosts: the https hosts allowed, redirects included. who: how errors name the other end.
function getter({ partition, hosts, test, who }) {
  const Who = who.charAt(0).toUpperCase() + who.slice(1);
  const allowed = url => {
    try {
      const u = new URL(url);
      if (test) return u.origin === test;
      return u.protocol === 'https:' && hosts.has(u.hostname) && !u.username && !u.password && (u.port === '' || u.port === '443');
    } catch { return false; }
  };
  let ses = null;
  const sess = () => {
    if (ses) return ses;
    ses = session.fromPartition(partition, { cache: false });
    // Every session has its own spell checker, which would fetch a dictionary from Google.
    ses.setSpellCheckerEnabled(false);
    try { ses.setSpellCheckerLanguages([]); } catch { /* not on macOS */ }
    ses.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
    ses.setPermissionCheckHandler(() => false);
    ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !allowed(d.url) }));
    return ses;
  };

  const get = (url, max, progress) => new Promise((resolve, reject) => {
    if (!allowed(url)) { reject(err('blocked', `That address isn't ${who}'s, so it wasn't opened.`)); return; }
    const req = net.request({ url, session: sess(), redirect: 'manual', useSessionCookies: false, credentials: 'omit', cache: 'no-store' });
    let hops = 0, done = false;
    const fail = e => { if (done) return; done = true; clearTimeout(timer); reject(e); };
    const timer = setTimeout(() => { req.abort(); fail(err('offline', `${Who} didn't answer. Check your internet connection and try again.`)); }, max > 1e6 ? 10 * 60 * 1000 : 30 * 1000);
    req.on('redirect', (_status, _method, to) => {
      if (++hops > 5 || !allowed(to)) { req.abort(); fail(err('blocked', `The request was sent somewhere other than ${who}, so it was stopped.`)); return; }
      req.followRedirect();
    });
    req.on('response', res => {
      if (res.statusCode === 404) { res.on('data', () => {}); fail(err('not_found', 'not found')); return; }
      if (res.statusCode !== 200) { res.on('data', () => {}); fail(err('offline', `${Who} answered with an error (${res.statusCode}). Try again later.`)); return; }
      const chunks = []; let got = 0;
      res.on('data', c => {
        got += c.length;
        if (got > max) { req.abort(); fail(err('too_big', `${Who} sent more than expected, so it was stopped.`)); return; }
        chunks.push(c);
        if (progress) progress(got);
      });
      res.on('end', () => { if (done) return; done = true; clearTimeout(timer); resolve(Buffer.concat(chunks)); });
      res.on('error', () => fail(err('offline', 'The download stopped. Check your internet connection and try again.')));
    });
    req.on('error', () => fail(err('offline', `Couldn't reach ${who}. Check your internet connection and try again.`)));
    req.setHeader('Cache-Control', 'no-cache');
    req.end();
  });
  return { get, allowed };
}

module.exports = { getter, testFeed, err };
