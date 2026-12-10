#!/usr/bin/env node
/**
 * Browser check for US01c (issue #61): drives the real sign-in page's password
 * reset in headless Chrome at 375 px against plain Firebase emulators, over the
 * DevTools protocol. Windows only, like the other end-to-end checks. Run:
 *
 *   npm run test:reset        (about a minute: it starts the emulators)
 *
 * What it proves, numbered as in docs/backlog.md ("US01c · Golfer resets a
 * forgotten password"):
 *   AC1  "Forgot password", the account email, submit: "Check your email", and the emulator holds a
 *        reset link for that email; the link sets a new password that signs in
 *   AC2  an email with no account gets the same "Check your email" and no link is made
 *   AC3  something that is not an email: "Enter a valid email", nothing sent
 *   AC4  a blank email: "Enter a valid email", nothing sent
 *   AC5  no signal: the network message; any other error (a too-many-requests refusal is
 *        injected): the other message; the form stays open with the email in both
 *   AC6  two quick taps send one link; the button is disabled while it runs
 *   AC7  "Back to sign in" returns to sign-in; no horizontal scrolling at 375 px on both screens
 *   AC8  sign-in and create account still work; no console error, and neither the typed
 *        email nor a password is in the console, localStorage or sessionStorage
 *
 * The emulator sends no email, so the check reads the reset link from the Auth
 * emulator's oobCodes endpoint. It does not touch emulator-data: the emulators
 * start plain (no import, no export). It refuses to start if an emulator port
 * is in use, and stops what it started, including the Firestore emulator
 * Firebase leaves behind. Needs Chrome (CHROME_PATH, or the usual Windows
 * locations) and Node 22+ for the built-in WebSocket. Exit codes: 0 all checks
 * passed, 1 a check failed, 2 not run (nothing was started).
 */
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { CHECK_PORTS, busyMessage } = require('./rules-runner-lib.js');
const { busyPorts, cleanUp } = require('./emulator-ports.js');

const ROOT = path.join(__dirname, '..');
const BASE = 'http://127.0.0.1:5000';
const AUTH = 'http://127.0.0.1:9099';
const PROJECT = 'demo-ai-golf-caddie';
const AUTH_REST = `${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts:batchGet?maxResults=100`;
const FS_REST = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const OOB = `${AUTH}/emulator/v1/projects/${PROJECT}/oobCodes`;
const ADMIN = { Authorization: 'Bearer owner' }; // the emulator's rules-bypass token; only works on the emulator
const DEBUG_PORT = 9363;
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
const check = (name, ok, note = '') => results.push({ name, ok: Boolean(ok), note });

async function main() {
  if (process.platform !== 'win32') notRun('this check is for Windows, like the other end-to-end checks.');
  if (typeof WebSocket === 'undefined') notRun('it needs Node 22 or newer for the built-in WebSocket.');
  const chromePath = findChrome();
  if (!chromePath) notRun('Chrome was not found. Set CHROME_PATH to chrome.exe.');
  const busy = await busyPorts(CHECK_PORTS);
  if (busy.length) { console.error(busyMessage(busy)); process.exit(2); }

  const emulators = spawn('firebase emulators:start', { cwd: ROOT, shell: true, stdio: 'ignore' }); // plain: no import or export
  let chrome = null;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'caddie-reset-check-'));
  const consoleErrors = [];
  const consoleAll = [];
  let injectTooMany = false;
  try {
    // ---- wait for the emulators: every one must answer a real request ----
    const answers = async (url, init) => { try { return (await fetch(url, init)).status === 200; } catch { return false; } };
    let up = false;
    for (let i = 0; i < 120 && !up; i++) {
      await sleep(1000);
      up = (await answers(`${BASE}/index.html`)) && (await answers(`${FS_REST}/courses`, { headers: ADMIN })) && (await answers(AUTH_REST, { headers: ADMIN }));
    }
    if (up) await sleep(2000);
    check('emulators start (Hosting 5000, Firestore 8080, Auth 9099)', up);
    if (!up) throw new Error('the emulators did not start');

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
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r));
    let nextId = 0;
    const pending = new Map();
    const send = (method, params = {}) => new Promise((res) => { const id = ++nextId; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
    ws.addEventListener('message', (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push('exception: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
      if (msg.method === 'Runtime.consoleAPICalled') {
        const line = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
        consoleAll.push(line);
        if (msg.params.type === 'error') consoleErrors.push('console.error: ' + line);
      }
      // Injected refusal: the reset request gets what Firebase sends for too many attempts.
      if (msg.method === 'Fetch.requestPaused') {
        const { requestId, request } = msg.params;
        if (injectTooMany && /sendOobCode/.test(request.url)) {
          const body = Buffer.from(JSON.stringify({ error: { code: 400, message: 'TOO_MANY_ATTEMPTS_TRY_LATER', errors: [{ message: 'TOO_MANY_ATTEMPTS_TRY_LATER' }] } })).toString('base64');
          send('Fetch.fulfillRequest', { requestId, responseCode: 400, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: '*' }], body });
        } else {
          send('Fetch.continueRequest', { requestId });
        }
      }
    });
    await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
    await send('Fetch.enable', { patterns: [{ urlPattern: '*sendOobCode*' }] });
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });

    const ev = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'evaluation failed');
      return r.result.result.value;
    };
    const waitFor = async (expr, what, ms = 15000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) { try { if (await ev(expr)) return Date.now() - t0; } catch { /* not ready */ } await sleep(60); }
      throw new Error(`timed out waiting for ${what}`);
    };
    const setOffline = (offline) => send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    const J = JSON.stringify;
    const text = (sel) => ev(`(document.querySelector(${J(sel)})?.textContent || '').trim()`);
    const setValue = (sel, v) => ev(`(() => { const e = document.querySelector(${J(sel)}); e.focus(); e.value = ${J(v)}; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); })()`);
    const step = async (name, fn) => { try { check(name, true, (await fn()) || ''); } catch (e) { check(name, false, e.message); } };
    const go = async (p) => { await send('Page.navigate', { url: BASE + p }); await sleep(300); await waitFor("document.readyState === 'complete'", `load ${p}`); await sleep(500); };
    const resetCodes = async (email) => ((await (await fetch(OOB)).json()).oobCodes || []).filter((c) => c.requestType === 'PASSWORD_RESET' && c.email === email);
    // The page attaches its handlers after Firebase restores the session, which can take a moment on a cold
    // start, so tap until the reset screen is really showing instead of trusting one tap.
    const openReset = async () => {
      await go('/index.html');
      await waitFor("(() => { document.querySelector('#forgot-link').click(); return document.querySelector('#page-title').textContent.trim() === 'Reset password'; })()", 'the reset screen', 15000);
      await sleep(200);
    };
    const submitReset = (email) => setValue('#email', email).then(() => ev("document.querySelector('#submit-button').click()"));
    const shownError = () => text('#error-message');
    const emailValue = () => ev("document.querySelector('#email').value");
    const noHScroll = () => ev('document.documentElement.scrollWidth <= window.innerWidth');
    const signUpRest = async (email, password) => {
      const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J({ email, password, returnSecureToken: true }) });
      if (!r.ok) throw new Error('could not create the test account: ' + r.status);
    };

    const stamp = Date.now();
    const golfer = `resetcheck.${stamp}@example.com`; // fresh, made-up addresses
    const stranger = `nobody.${stamp}@example.com`;
    const oldPassword = 'fairway-61-old'; // test-only
    const newPassword = 'fairway-61-new'; // test-only
    await signUpRest(golfer, oldPassword);

    // ---- AC3, AC4: bad and blank emails send nothing ----
    await step('AC3 a typed non-email shows "Enter a valid email" and sends nothing', async () => {
      await openReset();
      await submitReset('not-an-email');
      await sleep(600);
      const msg = await shownError();
      const codes = (((await (await fetch(OOB)).json()).oobCodes) || []).length;
      if (msg !== 'Enter a valid email' || codes !== 0) throw new Error(`message "${msg}", reset links made: ${codes}`);
      return `"${msg}", no link made`;
    });
    await step('AC4 a blank email shows "Enter a valid email" and sends nothing', async () => {
      await openReset();
      await submitReset('   ');
      await sleep(600);
      const msg = await shownError();
      const codes = (((await (await fetch(OOB)).json()).oobCodes) || []).length;
      if (msg !== 'Enter a valid email' || codes !== 0) throw new Error(`message "${msg}", reset links made: ${codes}`);
      return `"${msg}", no link made`;
    });

    // ---- AC7: the reset screen and the way back ----
    await step('AC7 the reset screen has no horizontal scrolling at 375 px, and "Back to sign in" returns to sign-in', async () => {
      await openReset();
      const resetFits = await noHScroll();
      const title = await text('#page-title');
      const passwordShown = await ev("getComputedStyle(document.querySelector('#password-field')).display !== 'none' && !document.querySelector('#password-field').hidden");
      await ev("document.querySelector('#reset-back').click()"); await sleep(300);
      const back = await text('#page-title');
      const signInFits = await noHScroll();
      const passwordBack = await ev("!document.querySelector('#password-field').hidden");
      const linkBack = await ev("!!document.querySelector('#forgot-link') && !document.querySelector('#forgot-link').hidden");
      if (!resetFits || !signInFits || title === 'Sign in' || passwordShown || back !== 'Sign in' || !passwordBack || !linkBack) {
        throw new Error(JSON.stringify({ resetFits, signInFits, title, passwordShown, back, passwordBack, linkBack }));
      }
      return `reset screen "${title}", back on "${back}"; both fit in 375 px`;
    });

    // ---- AC2: an unknown email gets the same answer and no link ----
    await step('AC2 an email with no account gets "Check your email" and no link is made', async () => {
      await openReset();
      await submitReset(stranger);
      await waitFor("document.querySelector('#reset-status')?.textContent.trim() === 'Check your email'", '"Check your email"');
      await sleep(500);
      const made = (await resetCodes(stranger)).length;
      if (made !== 0) throw new Error(`a link was made for an address with no account (${made})`);
      return '"Check your email", no link made';
    });

    // ---- AC6: two quick taps send one link ----
    await step('AC6 two quick taps on Submit: the button is disabled while it runs and one link is sent', async () => {
      await openReset();
      const before = (await resetCodes(golfer)).length;
      await setValue('#email', golfer);
      const state = await ev(`(() => { const b = document.querySelector('#submit-button'); b.click(); const disabledAfterFirst = b.disabled; b.click(); return { disabledAfterFirst }; })()`);
      await waitFor("document.querySelector('#reset-status')?.textContent.trim() === 'Check your email'", '"Check your email"');
      await sleep(800);
      const made = (await resetCodes(golfer)).length - before;
      if (!state.disabledAfterFirst || made !== 1) throw new Error(`disabledAfterFirst=${state.disabledAfterFirst}, links made=${made}`);
      return 'disabled right after the first tap; exactly one link made';
    });

    // ---- AC1: the link works ----
    await step('AC1 the account email gets "Check your email" and a reset link; the link sets a new password that signs in', async () => {
      const codes = await resetCodes(golfer);
      if (!codes.length) throw new Error('the emulator holds no reset link for the account');
      const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=fake`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J({ oobCode: codes[codes.length - 1].oobCode, newPassword }) });
      if (!r.ok) throw new Error('the reset link was refused: ' + r.status);
      await go('/index.html');
      await setValue('#email', golfer); await setValue('#password', newPassword);
      await ev("document.querySelector('#submit-button').click()");
      await waitFor("location.pathname.endsWith('dashboard.html')", 'the dashboard after signing in with the new password', 20000);
      return 'signed in with the new password';
    });

    // ---- AC8 (create account still works), then back to a clean session ----
    await step('AC8 create account still works and lands on club setup', async () => {
      await ev("(async () => { const m = await import('/assets/auth.js'); await m.signOut(); })()").catch(() => {});
      await sleep(800);
      await go('/index.html');
      await ev("document.querySelector('#mode-toggle').click()"); await sleep(150);
      await setValue('#email', `second.${stamp}@example.com`); await setValue('#password', 'fairway-61-two');
      await ev("document.querySelector('#submit-button').click()");
      await waitFor("location.pathname.endsWith('club-setup.html')", 'club setup', 20000);
      await ev("(async () => { const m = await import('/assets/auth.js'); await m.signOut(); })()").catch(() => {});
      await sleep(800);
      return 'landed on club setup';
    });
    const appErrorsOnline = consoleErrors.filter((e) => !/Failed to load resource/.test(e)).slice();

    // ---- AC5: no signal, then another error ----
    await step('AC5 with no signal: "Couldn\'t send the email. Check your connection and try again." and the email is still in the form', async () => {
      await openReset();
      await setValue('#email', golfer);
      await setOffline(true); await sleep(300);
      await ev("document.querySelector('#submit-button').click()");
      await waitFor("document.querySelector('#error-message')?.textContent.trim().length > 0", 'an error message', 20000);
      const msg = await shownError(); const kept = await emailValue();
      const formOpen = await ev("document.querySelector('#signin-form') && !document.querySelector('#signin-form').hidden && !document.querySelector('#submit-button').disabled");
      await setOffline(false);
      if (msg !== "Couldn't send the email. Check your connection and try again." || kept !== golfer || !formOpen) throw new Error(JSON.stringify({ msg, kept, formOpen }));
      return `"${msg}"; email kept; form open and button usable`;
    });
    await step('AC5 for any other error (too many requests): "Something went wrong. Please try again in a moment." and the email is still in the form', async () => {
      await sleep(500);
      await openReset();
      await setValue('#email', golfer);
      injectTooMany = true;
      await ev("document.querySelector('#submit-button').click()");
      await waitFor("document.querySelector('#error-message')?.textContent.trim().length > 0", 'an error message', 20000);
      injectTooMany = false;
      const msg = await shownError(); const kept = await emailValue();
      const formOpen = await ev("document.querySelector('#signin-form') && !document.querySelector('#signin-form').hidden && !document.querySelector('#submit-button').disabled");
      if (msg !== 'Something went wrong. Please try again in a moment.' || kept !== golfer || !formOpen) throw new Error(JSON.stringify({ msg, kept, formOpen }));
      return `"${msg}"; email kept; form open and button usable`;
    });

    // ---- AC8: console and storage ----
    await step('AC8 no console error or exception in the online steps, and the password reset left no email or password in the console, localStorage or sessionStorage', async () => {
      const secrets = [golfer, stranger, oldPassword, newPassword, 'fairway-61-two'];
      const inConsole = consoleAll.filter((l) => secrets.some((s) => l.includes(s)));
      const stored = await ev(`(() => { const all = JSON.stringify(Object.entries(localStorage)) + JSON.stringify(Object.entries(sessionStorage)); return ${J(secrets)}.filter((s) => all.includes(s)); })()`);
      if (appErrorsOnline.length || inConsole.length || stored.length) throw new Error(JSON.stringify({ appErrorsOnline, inConsole: inConsole.length, stored }));
      return 'none';
    });
    ws.close();
  } catch (e) {
    check(`the check ran to the end (${e.message.split('\n')[0]})`, false);
  } finally {
    if (chrome) { try { execFileSync('taskkill', ['/pid', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ } }
    try { execFileSync('taskkill', ['/pid', String(emulators.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ }
    const report = await cleanUp();
    await sleep(1000);
    fs.rmSync(profile, { recursive: true, force: true });
    const stillBusy = await busyPorts(CHECK_PORTS);
    check('everything the check started is stopped: emulator ports free, no Firestore emulator left', !stillBusy.length && !report.left.length, stillBusy.length ? `still in use: ${stillBusy.join(', ')}` : (report.stopped.length ? `stopped the leftover Firestore emulator (pid ${report.stopped.join(', ')})` : 'nothing left'));
  }

  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.note ? `\n      ${r.note}` : ''}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} of ${results.length} passed`);
  process.exit(failed ? 1 : 0);
}

main();
