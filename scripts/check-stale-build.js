#!/usr/bin/env node
/**
 * Browser check for issue #125: a page and its scripts from different builds fix themselves.
 * Drives the real pages in headless Chrome at 375 px against plain Firebase emulators, over the
 * DevTools protocol. Windows only. Run:
 *
 *   npm run test:stale        (about two minutes: it starts the emulators)
 *
 * It stamps src/ in place with a test build id (scripts/stamp-version.js, the same code a deploy
 * uses) and removes the stamp when it ends, whether it passed or not. Numbered as in docs/backlog.md (#125):
 *   AC1  a stamped page loads every script and style with ?v=<id>, and the page works
 *   AC4  the page is served as an OLD build once (new scripts): it reloads itself once and then works
 *   AC4  the build.js script is served as an OLD build once: same, one reload, then it works
 *   AC4  the page is served as an OLD build every time: it reloads once and never again (no loop)
 *   AC5  matching builds: no reload, nothing visible
 *
 * Refuses to start if an emulator port is in use; stops what it started. Needs Chrome and Node 22+.
 * Exit codes: 0 all passed, 1 a check failed, 2 not run.
 */
const { spawn, execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { CHECK_PORTS, busyMessage } = require('./rules-runner-lib.js');
const { busyPorts, cleanUp, removeTempDir } = require('./emulator-ports.js');

const ROOT = path.join(__dirname, '..');
const BASE = 'http://127.0.0.1:5000';
const FS_REST = 'http://127.0.0.1:8080/v1/projects/demo-ai-golf-caddie/databases/(default)/documents';
const AUTH_REST = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-ai-golf-caddie/accounts:batchGet?maxResults=100';
const SIGNUP_REST = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key';
const ADMIN = { Authorization: 'Bearer owner' }; // the emulator's rules-bypass token; only works on the emulator
const DEBUG_PORT = 9368;
const LIMIT_MS = 12000; // the reads give up at 8 s and the page watchdog at 9 s; this leaves room for slow machines
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function notRun(why) { console.error(`Not run: ${why}`); process.exit(2); }

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

const results = [];
const check = (name, ok, note = '') => results.push({ at: new Date().toTimeString().slice(0, 8), name, ok: Boolean(ok), note });

async function main() {
  if (process.platform !== 'win32') notRun('this check is for Windows, like the other end-to-end checks.');
  if (typeof WebSocket === 'undefined') notRun('it needs Node 22 or newer for the built-in WebSocket.');
  const chromePath = findChrome();
  if (!chromePath) notRun('Chrome was not found. Set CHROME_PATH to chrome.exe.');
  const busy = await busyPorts(CHECK_PORTS);
  if (busy.length) { console.error(busyMessage(busy)); process.exit(2); }

  const BUILD = 'check' + Date.now(); // the test build id
  const { stampText, stampableFiles } = require('./stamp-version.js');
  for (const f of stampableFiles()) fs.writeFileSync(f, stampText(fs.readFileSync(f, 'utf8'), BUILD)); // removed again in the finally block below
  const emulators = spawn('firebase emulators:start', { cwd: ROOT, shell: true, stdio: 'ignore' }); // plain: no import or export
  let chrome = null;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'caddie-stale-check-'));
  try {
    // ---- wait for the emulators ----
    const answers = async (url, init) => { try { return (await fetch(url, init)).status === 200; } catch { return false; } };
    let up = false;
    for (let i = 0; i < 120 && !up; i++) {
      await sleep(1000);
      up = (await answers(`${BASE}/index.html`)) && (await answers(`${FS_REST}/courses`, { headers: ADMIN })) && (await answers(AUTH_REST, { headers: ADMIN }));
    }
    if (up) await sleep(2000);
    check('emulators start (Hosting 5000, Firestore 8080, Auth 9099)', up);
    if (!up) throw new Error('the emulators did not start');
    spawnSync('node', ['scripts/seed-courses.js'], { cwd: ROOT, stdio: 'ignore' });

    // ---- Chrome and the DevTools connection ----
    chrome = spawn(chromePath, [
      '--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', '--window-size=375,812', 'about:blank',
    ], { stdio: 'ignore' });
    let target;
    for (let i = 0; i < 50 && !target; i++) {
      try { target = (await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json()).find((t) => t.type === 'page'); } catch { /* not up yet */ }
      if (!target) await sleep(200);
    }
    if (!target) throw new Error('Chrome did not start');


    let mode = null; // what to do with the next requests: null, or { match: url fragment, alter: (body) => body, times: n }
    let navigations = 0; const errors = [];
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => socket.addEventListener('open', r));
    let nextId = 0; const pending = new Map();
    const send = (method, params = {}) => new Promise((res) => { const id = ++nextId; pending.set(id, res); socket.send(JSON.stringify({ id, method, params })); });
    socket.addEventListener('message', async (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      if (msg.method === 'Runtime.exceptionThrown') errors.push('exception: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push('console.error: ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
      if (msg.method === 'Log.entryAdded') errors.push('log: ' + msg.params.entry.text + ' ' + (msg.params.entry.url || ''));
      if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) errors.push('http ' + msg.params.response.status + ' ' + msg.params.response.url);
      if (msg.method === 'Network.loadingFailed') errors.push('load failed: ' + msg.params.errorText + ' ' + (msg.params.blockedReason || ''));
      if (msg.method === 'Page.frameNavigated' && !msg.params.frame.parentId) navigations++;
      if (msg.method === 'Fetch.requestPaused') {
        const { requestId, request } = msg.params;
        if (mode && mode.times > 0 && request.url.includes(mode.match)) {
          mode.times--;
          // Fetch the real file ourselves and serve it changed: this is the "old build meets new build" mix.
          const real = await fetch(request.url);
          const body = mode.alter(await real.text());
          await send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: real.headers.get('content-type') }, { name: 'Cache-Control', value: 'no-store' }], body: Buffer.from(body).toString('base64') });
        } else {
          await send('Fetch.continueRequest', { requestId });
        }
      }
    });
    await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Log.enable');
    // Chrome's cache must be off: Hosting caches build.js for an hour, and a cached copy never reaches Fetch.requestPaused, so the fake old build.js was never served (#131).
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Fetch.enable', { patterns: [{ urlPattern: `${BASE}/*.html*` }, { urlPattern: `${BASE}/assets/build.js*` }] });
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
    const J = JSON.stringify;
    const ev = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'evaluation failed');
      return r.result.result.value;
    };
    const waitFor = async (expr, what, ms = 15000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) { try { if (await ev(expr)) return Date.now() - t0; } catch { /* not ready */ } await sleep(80); }
      throw new Error(`timed out waiting for ${what} (${ms} ms)`);
    };
    const setValue = (sel, v) => ev(`(() => { const e = document.querySelector(${J(sel)}); e.focus(); e.value = ${J(v)}; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); })()`);
    const noSideScroll = () => ev('document.documentElement.scrollWidth <= 375 && document.body.scrollWidth <= 375');
    const step = async (name, fn) => { errors.length = 0; try { check(name, true, (await fn()) || ''); } catch (e) { let seen = ''; try { seen = ' | page: ' + (await ev('location.href + " " + document.body.innerText.slice(0, 160)')).replace(/\s+/g, ' '); } catch { /* none */ } check(name, false, e.message + seen + (errors.length ? ' | ' + errors.slice(0, 3).join(' | ') : '')); } };
    const HOLE1 = "document.querySelector('#hole-number')?.textContent.trim() === '1'";
    const load = async (p) => { navigations = 0; await send('Page.navigate', { url: BASE + p }); };

    // ---- set-up: an account (made-up), clubs, a round at Drumlins hole 1 ----
    const password = 'fairway-125'; // test-only, made-up
    const email = `stalecheck.${Date.now()}@example.com`; // made-up
    let uid = null;
    await step('set-up: an account with clubs and a round at Drumlins hole 1, on the stamped pages', async () => {
      const r = await (await fetch(SIGNUP_REST, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J({ email, password, returnSecureToken: true }) })).json();
      uid = r.localId; if (!uid) throw new Error('could not create the account: ' + J(r));
      await load('/index.html'); await waitFor("!!document.querySelector('#email') && document.readyState === 'complete'", 'sign-in form'); await sleep(2500); // the sign-in page has no ready signal: give its module time to attach
      await setValue('#email', email); await setValue('#password', password);
      await ev("document.querySelector('#submit-button').click()");
      await waitFor("!location.pathname.endsWith('index.html')", 'leave sign-in', 20000); await sleep(800);
      await load('/club-setup.html'); await sleep(1500);
      await ev(`(async () => { const p = await import('/assets/profile.js'); for (const [n, y] of [['Driver',250],['7 Iron',150]]) await p.saveClub(${J(uid)}, n, y); })()`);
      await ev(`(async () => { const r = await import('/assets/rounds.js'); const d = (await r.getCourses()).find((c) => /drumlins/i.test(c.name)); await r.startRound(${J(uid)}, d.id, 1); })()`);
      await sleep(1500);
      return 'ok';
    });

    // ---- AC1 / AC5: matching builds ----
    await step('AC1 a stamped page asks for every script and style with ?v=<id>, and the hole screen works', async () => {
      mode = null;
      await load('/round.html');
      await waitFor(HOLE1, 'hole 1', 20000);
      const urls = await ev("[...document.querySelectorAll('script[src], link[rel=stylesheet]')].map((e) => e.getAttribute('src') || e.getAttribute('href'))");
      const bare = urls.filter((u) => !u.includes('?v=' + BUILD));
      if (!urls.length || bare.length) throw new Error(`not stamped: ${J(bare)}`);
      const mods = await ev("performance.getEntriesByType('resource').map((r) => r.name).filter((n) => n.includes('/assets/') && n.endsWith('.js') || n.includes('.js?'))");
      const loose = mods.filter((n) => n.includes('127.0.0.1:5000/assets/') && !n.includes('?v=' + BUILD));
      if (loose.length) throw new Error(`loaded without a stamp: ${J(loose)}`);
      return `${urls.length} references stamped, ${mods.length} scripts loaded`;
    });
    await step('AC5 matching builds: the page loaded once, no reload, no message, 375 px', async () => {
      await sleep(2500);
      const msg = await ev("!!document.querySelector('.load-failure:not([hidden])')");
      if (navigations !== 1) throw new Error(`${navigations} navigations`);
      if (msg) throw new Error('a load message is showing');
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      return '1 navigation';
    });

    // ---- AC4: a page from an old build, once ----
    const oldPage = (html) => html.replace(`data-build="${BUILD}"`, 'data-build="20000101000-old"');
    await step('AC4 new scripts with an old page, once: the page reloads itself once and then works', async () => {
      mode = { match: '/round.html', alter: oldPage, times: 1 };
      await load('/round.html');
      await waitFor(HOLE1, 'hole 1 after the reload', 30000); await sleep(1500);
      const name = await ev('window.name'); const msg = await ev("!!document.querySelector('.load-failure:not([hidden])')");
      if (navigations !== 2) throw new Error(`${navigations} navigations (wanted 2: the load and one reload)`);
      if (name !== '' || msg) throw new Error(`window.name "${name}", message shown ${msg}`);
      return '2 navigations, flag cleared, no message';
    });
    await step('AC4 an old build.js with a new page, once: the same one reload, then it works', async () => {
      mode = { match: '/assets/build.js', alter: () => "window.BUILD_ID = '20000101000-old';", times: 1 };
      await load('/round.html');
      await waitFor(HOLE1, 'hole 1 after the reload', 30000); await sleep(1500);
      if (navigations !== 2) throw new Error(`${navigations} navigations (wanted 2)`);
      return '2 navigations';
    });

    // ---- AC4 (negative): old every time, no loop ----
    await step('AC4 (negative) an old page every time: it reloads once and never again', async () => {
      mode = { match: '/round.html', alter: oldPage, times: 1000 };
      await load('/round.html');
      await sleep(12000);
      if (navigations !== 2) throw new Error(`${navigations} navigations (wanted exactly 2, no loop)`);
      mode = null;
      return '2 navigations after 12 s';
    });

    socket.close();
  } catch (e) {
    check(`the check ran to the end (${e.message.split('\n')[0]})`, false);
  } finally {
    try { execFileSync('node', ['scripts/stamp-version.js', 'unstamp'], { cwd: ROOT, stdio: 'ignore' }); } catch { /* nothing to remove */ }
    if (chrome) { try { execFileSync('taskkill', ['/pid', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ } }
    try { execFileSync('taskkill', ['/pid', String(emulators.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ }
    const report = await cleanUp();
    await sleep(1000);
    removeTempDir(profile);
    const stillBusy = await busyPorts(CHECK_PORTS);
    check('the build stamp is removed from src/ and everything started is stopped', !stillBusy.length && !report.left.length && !/\?v=|data-build="(?!dev)/.test(fs.readFileSync(path.join(ROOT, 'src', 'round.html'), 'utf8')), stillBusy.length ? `still in use: ${stillBusy.join(', ')}` : 'clean');
  }

  for (const r of results) console.log(`${r.at}  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.note ? `\n      ${r.note}` : ''}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} of ${results.length} passed`);
  process.exit(failed ? 1 : 0);
}

main();
