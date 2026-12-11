#!/usr/bin/env node
/**
 * Browser check for issue #121: a page never waits forever on Firestore. Drives the
 * real pages in headless Chrome at 375 px against plain Firebase emulators, over the
 * DevTools protocol. Windows only, like the other end-to-end checks. Run:
 *
 *   npm run test:limit        (about two minutes: it starts the emulators)
 *
 * The iPhone hang is simulated: Chrome's Fetch domain holds every request to the
 * Firestore emulator (port 8080) and never answers it, so a read waits forever.
 * Numbered as in docs/backlog.md (#121):
 *   AC1  a read that never answers, with the data cached: the hole screen shows the round from the cache within 12 s
 *   AC2  a read that never answers, nothing cached: "Couldn't load. Tap to retry." shows within 12 s, at 375 px
 *   AC3  tapping that message loads the page once Firestore answers again
 *   AC4  End round, never answered: with the round cached it ends (the read uses the cache, the write is queued);
 *        with nothing cached "Couldn't end the round. Tap to retry." shows and stays, and the golfer stays on the hole screen
 *   AC5  nothing is held (the normal case): the hole screen shows within 5 s and no message shows
 *   AC6  no screen's first read can hang silently: every page that reads Firestore shows the message
 *        or its content within 12 s (dashboard, club setup, start round, recommend, putting)
 *
 * It does not touch emulator-data (plain emulators), refuses to start if an emulator
 * port is in use, and stops what it started. Needs Chrome (CHROME_PATH, or the usual
 * Windows locations) and Node 22+. Set SHOTS to a folder to save screenshots.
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
const DEBUG_PORT = 9366;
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

  const emulators = spawn('firebase emulators:start', { cwd: ROOT, shell: true, stdio: 'ignore' }); // plain: no import or export
  let chrome = null;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'caddie-limit-check-'));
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

    const held = []; // ids of the requests held so far
    const trail = [];
    let holding = false;
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => socket.addEventListener('open', r));
    let nextId = 0; const pending = new Map();
    const send = (method, params = {}) => new Promise((res) => { const id = ++nextId; pending.set(id, res); socket.send(JSON.stringify({ id, method, params })); });
    socket.addEventListener('message', (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      // A held request is simply never answered: this is the "read that never comes back".
      if (msg.method === 'Fetch.requestPaused') held.push(msg.params.requestId);
      if (msg.method === 'Page.frameNavigated' && !msg.params.frame.parentId) trail.push(msg.params.frame.url.replace(BASE, '')); // where the page has been, for a failure note
    });
    await send('Runtime.enable'); await send('Page.enable');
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
    const squash = (s) => String(s).replace(/\s+/g, ' ').trim();
    const text = async (sel) => squash(await ev(`(document.querySelector(${J(sel)})?.textContent || '')`));
    const setValue = (sel, v) => ev(`(() => { const e = document.querySelector(${J(sel)}); e.focus(); e.value = ${J(v)}; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); })()`);
    const noSideScroll = () => ev('document.documentElement.scrollWidth <= 375 && document.body.scrollWidth <= 375');
    const shot = async (name) => {
      if (!process.env.SHOTS) return;
      const r = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(process.env.SHOTS, `${name}.png`), Buffer.from(r.result.data, 'base64'));
    };
    const go = async (p) => {
      let before = 0; try { before = await ev('performance.timeOrigin'); } catch { /* no page yet */ }
      await send('Page.navigate', { url: BASE + p });
      // A held page may never reach 'complete' (its module waits); the DOM being parsed is enough to start timing.
      await waitFor(`performance.timeOrigin !== ${before} && document.readyState !== 'loading'`, `load ${p}`, 20000);
    };
    // Hold every request to the Firestore emulator, or let them go again.
    const hold = async () => { holding = true; await send('Fetch.enable', { patterns: [{ urlPattern: 'http://127.0.0.1:8080/*' }] }); };
    const release = async () => {
      holding = false;
      await send('Fetch.disable');
      for (const id of held.splice(0)) await send('Fetch.failRequest', { requestId: id, errorReason: 'Failed' }).catch(() => {});
    };
    const step = async (name, fn) => { try { check(name, true, (await fn()) || ''); } catch (e) { let seen = ''; try { seen = ' | page: ' + (await ev('location.pathname + " " + document.body.innerText.slice(0, 200)')).replace(/\s+/g, ' '); } catch { /* none */ } check(name, false, e.message + seen + ` | pages visited: ${trail.slice(-6).join(' > ')}`); } };
    const signUp = async (email, password) => {
      const r = await (await fetch(SIGNUP_REST, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J({ email, password, returnSecureToken: true }) })).json();
      if (!r.localId) throw new Error('could not create the account: ' + J(r));
      return r.localId;
    };
    const signIn = async (email, password) => {
      await ev("import('/assets/auth.js').then((a) => a.signOut()).catch(() => {})").catch(() => {}); await sleep(800);
      await go('/index.html'); await sleep(500);
      await setValue('#email', email); await setValue('#password', password);
      await ev("document.querySelector('#submit-button').click()");
      await waitFor("!location.pathname.endsWith('index.html')", 'leave sign-in', 20000); await sleep(800);
    };
    const failure = () => text('.load-failure:not([hidden])');

    // ---- set-up: golfer A has clubs and a round at Drumlins hole 1 (all cached by visiting online); golfer B has nothing ----
    const password = 'fairway-121'; // test-only, made-up
    const emailA = `limitcheck.a.${Date.now()}@example.com`; const emailB = `limitcheck.b.${Date.now()}@example.com`; // made-up
    let uidA = null;
    await step('set-up: golfer A has clubs and an active round, and the hole screen is cached by one online visit', async () => {
      uidA = await signUp(emailA, password);
      await signIn(emailA, password);
      await go('/club-setup.html'); await sleep(600);
      await ev(`(async () => { const p = await import('/assets/profile.js'); for (const [n, y] of [['Driver',250],['7 Iron',150],['9 Iron',125]]) await p.saveClub(${J(uidA)}, n, y); })()`);
      await ev(`(async () => { const r = await import('/assets/rounds.js'); const d = (await r.getCourses()).find((c) => /drumlins/i.test(c.name)); await r.startRound(${J(uidA)}, d.id, 1); })()`);
      await go('/round.html');
      await waitFor("document.querySelector('#hole-number').textContent.trim() === '1'", 'hole 1', 20000);
      await sleep(1500); // let the cache settle
      return 'three clubs, one round, hole screen read once';
    });

    // ---- AC5: nothing held ----
    await step('AC5 nothing is held: the hole screen shows within 5 s and no message shows', async () => {
      await go('/round.html');
      const ms = await waitFor("document.querySelector('#hole-number').textContent.trim() === '1'", 'hole 1', 5000);
      const shown = await ev("!!document.querySelector('.load-failure:not([hidden])')");
      if (shown) throw new Error('a load message is showing on a page that loaded');
      return `${ms} ms`;
    });

    // ---- AC1: held, cached ----
    await step('AC1 Firestore never answers, the round is cached: the hole screen shows hole 1 from the cache within 12 s', async () => {
      await hold();
      await go('/round.html');
      const ms = await waitFor("document.querySelector('#hole-number').textContent.trim() === '1'", 'hole 1 from the cache', LIMIT_MS);
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      await shot('1-cached-while-held');
      return `shown after ${ms} ms, held requests: ${held.length}`;
    });

    // ---- AC4: End round, cached: the read falls back to the cache and the write is queued, so the golfer is not stuck ----
    await step('AC4 End round while Firestore never answers, with the round cached: it ends and opens the dashboard within 12 s', async () => {
      await ev("document.querySelector('#end-round').click()");
      const ms = await waitFor("location.pathname.endsWith('dashboard.html')", 'the dashboard', LIMIT_MS);
      return `dashboard after ${ms} ms`;
    });
    await release();

    // ---- AC2 / AC3: held, nothing cached ----
    await step('AC2 Firestore never answers, nothing cached: "Couldn\'t load. Tap to retry." shows within 12 s at 375 px', async () => {
      await signUp(emailB, password);
      await signIn(emailB, password);
      await hold();
      await go('/club-setup.html');
      const ms = await waitFor("!!document.querySelector('.load-failure:not([hidden])')", 'the load message', LIMIT_MS);
      const msg = await failure(); const box = await ev("(() => { const r = document.querySelector('.load-failure').getBoundingClientRect(); return { h: Math.round(r.height), right: Math.round(r.right) }; })()");
      if (msg !== "Couldn't load. Tap to retry.") throw new Error(`message "${msg}"`);
      if (box.h < 44 || box.right > 375) throw new Error(`message box ${J(box)}`);
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      await shot('3-load-timeout');
      return `${msg} after ${ms} ms, ${box.h} px tall`;
    });
    await step('AC4 End round with nothing cached and no answer: "Couldn\'t end the round. Tap to retry." within 12 s, and the golfer stays on the hole screen', async () => {
      await go('/round.html');
      await sleep(1500); // the End round link is a plain link until the page's module has run and attached its handler (see the backlog note)
      await ev("document.querySelector('#end-round').click()");
      await waitFor("document.querySelector('.load-failure:not([hidden])')?.textContent.includes('end the round')", 'the End round message', LIMIT_MS);
      await sleep(4000); // past the page watchdog (9 s): the specific message must stay
      const msg = await failure(); const where = await ev('location.pathname');
      if (msg !== "Couldn't end the round. Tap to retry.") throw new Error(`message "${msg}"`);
      if (!where.endsWith('round.html')) throw new Error(`left the hole screen for ${where}`);
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      await shot('2-end-round-timeout');
      return msg;
    });
    await step('AC3 tapping the message loads the page once Firestore answers again', async () => {
      await go('/club-setup.html');
      await waitFor("!!document.querySelector('.load-failure:not([hidden])')", 'the load message', LIMIT_MS);
      await release();
      const before = await ev('performance.timeOrigin');
      await ev("document.querySelector('.load-failure').click()");
      await waitFor(`performance.timeOrigin !== ${before} && document.readyState === 'complete'`, 'the page to reload', 20000);
      await waitFor("!!document.querySelector('#clubs-section') && !document.querySelector('.load-failure:not([hidden])')", 'club setup to load', 15000);
      return 'reloaded, no message';
    });

    // ---- AC6: every page that reads Firestore says something within 12 s ----
    for (const p of ['dashboard', 'start-round', 'recommend', 'putting', 'history', 'short-game']) {
      await step(`AC6 ${p}.html: with Firestore holding, the page shows the message or its content within 12 s`, async () => {
        await hold();
        await go(`/${p}.html`);
        // Content shows when the page is ready: the guard hides its banner and each page calls pageReady(). The message shows otherwise.
        const ms = await waitFor("!!document.querySelector('.load-failure:not([hidden])') || window.__pageReady === true", 'a message or the page', LIMIT_MS);
        const msg = await ev("!!document.querySelector('.load-failure:not([hidden])')");
        if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
        await release();
        return `${msg ? 'message' : 'content'} after ${ms} ms`;
      });
    }

    socket.close();
  } catch (e) {
    check(`the check ran to the end (${e.message.split('\n')[0]})`, false);
  } finally {
    if (chrome) { try { execFileSync('taskkill', ['/pid', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ } }
    try { execFileSync('taskkill', ['/pid', String(emulators.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ }
    const report = await cleanUp();
    await sleep(1000);
    removeTempDir(profile);
    const stillBusy = await busyPorts(CHECK_PORTS);
    check('everything the check started is stopped: emulator ports free, no Firestore emulator left', !stillBusy.length && !report.left.length, stillBusy.length ? `still in use: ${stillBusy.join(', ')}` : (report.stopped.length ? `stopped the leftover Firestore emulator (pid ${report.stopped.join(', ')})` : 'nothing left'));
  }

  for (const r of results) console.log(`${r.at}  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.note ? `\n      ${r.note}` : ''}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} of ${results.length} passed`);
  process.exit(failed ? 1 : 0);
}

main();
