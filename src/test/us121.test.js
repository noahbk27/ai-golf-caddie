/**
 * BUG · A page never waits forever on a read (#121). Numbered as in docs/backlog.md.
 * The pure limit logic is unit-tested here; the pages, data modules and the unlinked
 * /debug.html are source-text checks. The behaviour is driven in a real browser by
 * scripts/check-load-limit.js (npm run test:limit).
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../assets/limit-logic.js');

const ROOT = path.join(__dirname, '..', '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const never = () => new Promise(() => {});
const PAGES = ['dashboard', 'club-setup', 'start-round', 'round', 'recommend', 'short-game', 'putting', 'enter-score', 'history'];

test('#121: the limits add up to 8 seconds, and the page watchdog is a little later', () => {
  assert.equal(L.SERVER_MS + L.CACHE_MS, 8000);
  assert.equal(L.END_ROUND_MS, 8000);
  assert.ok(L.PAGE_MS > 8000);
  assert.equal(L.LOAD_MESSAGE, "Couldn't load. Tap to retry.");
});

test('#121: withLimit passes through an answer and an error that arrive in time', async () => {
  assert.equal(await L.withLimit(Promise.resolve(5), 50), 5);
  await assert.rejects(L.withLimit(Promise.reject(new Error('boom')), 50), /boom/);
});

test('#121: withLimit rejects with LoadTimeout when nothing answers', async () => {
  await assert.rejects(L.withLimit(never(), 20), (e) => e instanceof L.LoadTimeout);
});

test('#121: the reader returns the server answer when it comes in time', async () => {
  const read = L.makeReader({ serverMs: 30, cacheMs: 30 });
  assert.equal(await read(() => Promise.resolve('server'), () => Promise.resolve('cache')), 'server');
});

test('#121: a server error before the limit is passed on, not hidden by the cache', async () => {
  const read = L.makeReader({ serverMs: 30, cacheMs: 30 });
  await assert.rejects(read(() => Promise.reject(Object.assign(new Error('no'), { code: 'permission-denied' })), () => Promise.resolve('cache')), /no/);
});

test('#121: a silent server falls back to the cache', async () => {
  const read = L.makeReader({ serverMs: 20, cacheMs: 30 });
  assert.equal(await read(never, () => Promise.resolve('cache')), 'cache');
});

test('#121: a silent server and an empty cache is a LoadTimeout', async () => {
  const read = L.makeReader({ serverMs: 20, cacheMs: 30 });
  await assert.rejects(read(never, () => Promise.resolve({ empty: true }), (r) => !r.empty), (e) => e instanceof L.LoadTimeout);
});

test('#121: a silent server and a silent or failing cache is a LoadTimeout', async () => {
  const read = L.makeReader({ serverMs: 20, cacheMs: 20 });
  await assert.rejects(read(never, never), (e) => e instanceof L.LoadTimeout);
  await assert.rejects(read(never, () => Promise.reject(new Error('miss'))), (e) => e instanceof L.LoadTimeout);
});

test('#121: after a slow server read, later reads skip the server for a while', async () => {
  let t = 0;
  const read = L.makeReader({ serverMs: 20, cacheMs: 30, slowForMs: 1000, now: () => t });
  await read(never, () => Promise.resolve('c1'));
  let asked = false;
  t = 500;
  assert.equal(await read(() => { asked = true; return never(); }, () => Promise.resolve('c2')), 'c2');
  assert.equal(asked, false);
  t = 1500;
  assert.equal(await read(() => Promise.resolve('s3'), () => Promise.resolve('c3')), 's3');
});

test('#121: every page loads the limit logic and the guard before its module, and says when it is ready', () => {
  for (const p of PAGES) {
    const html = read('src', `${p}.html`);
    const a = html.indexOf('assets/limit-logic.js');
    const b = html.indexOf('assets/load-guard.js');
    const m = html.indexOf('<script type="module"');
    assert.ok(a > -1 && b > a && m > b, `${p}.html loads limit-logic.js, then load-guard.js, then its module`);
    assert.ok(html.includes('pageReady();'), `${p}.html calls pageReady()`);
  }
});

test('#121: the data modules read through the limited reader', () => {
  assert.match(read('src', 'assets', 'db.js'), /export const readDocs?\b/);
  for (const f of ['profile.js', 'rounds.js', 'scores.js']) {
    const src = read('src', 'assets', f);
    assert.ok(!/\bawait getDocs?\(/.test(src) && !/return getDocs?\(/.test(src), `${f} has no unlimited getDoc/getDocs`);
  }
});

test('#121: End round has a limit and shows a retry message', () => {
  for (const f of ['round.html', 'enter-score.html']) {
    const html = read('src', f);
    assert.match(html, /withLimit\(endRound\(uid\), END_ROUND_MS\)/);
    assert.match(html, /showLoadFailure\(END_ROUND_MESSAGE/);
  }
});

test('#121: /debug.html exists, is not linked from the app, and is not indexed', () => {
  const debug = read('src', 'debug.html');
  assert.match(debug, /noindex/);
  const files = fs.readdirSync(path.join(ROOT, 'src'), { recursive: true }).filter((f) => /\.(html|js)$/.test(f) && !/debug\.html$/.test(f) && !f.startsWith('test'));
  for (const f of files) assert.ok(!read('src', f).includes('debug.html'), `${f} does not mention debug.html`);
});
