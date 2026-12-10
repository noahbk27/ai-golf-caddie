#!/usr/bin/env node
/**
 * Browser check for issue #40 (US04c): drives the real recommendation page in headless Chrome
 * at 375 px against plain Firebase emulators, over the DevTools protocol, with Chrome's
 * geolocation override faking where the golfer stands. Windows only, like the other end-to-end
 * checks. Run:
 *
 *   npm run test:gps        (about two minutes: it starts the emulators)
 *
 * Numbered as in docs/backlog.md (US04c):
 *   AC1  Drumlins hole 1: the button shows and nothing is asked of the browser or filled until the tap
 *   AC2  a fix 100 yards from the green: the field fills with 100, "±9 yds" shows, typing clears the note
 *   AC3  an earlier hole opened with ?hole=1 measures to hole 1's green, not the current hole's
 *   AC4  a placeholder course (no coordinates): no button
 *   AC5  permission denied, position unavailable, no fix in 5 s, no geolocation: a message, the field unchanged
 *   AC6  New York: "You don't seem to be on this hole", the field unchanged
 *   AC7  a fix of ±66 yards: the weak-signal message, the field unchanged; ±27 m still fills
 *   AC8  no signal: the tap still fills and no request leaves the page; recommending still works
 *   AC9  a typed distance survives every failed read
 *   #119 (layout) a three-digit distance (100, 475, 600 and the widest-digit 888) is not clipped in the field, with and without the accuracy note, and the arrows desktop Chrome draws in a number field are hidden
 *   #113 (layout) the field, "yards", the accuracy note and the button share one row, the button is right-aligned and at least 44 px tall
 * Also: no horizontal scroll at 375 px in each state, and no uncaught error.
 * Set GPS_SHOTS=<existing folder> to save 375 px screenshots of three states (scorecard, filled, weak signal) there.
 *
 * Chrome's override gives the position and accuracy; "no fix in 5 s" is a stand-in (the page's
 * location call is replaced by one that fails with code 3 after the timeout the page asked for),
 * because the override cannot make a fix late. The real browser timeout is not exercised.
 *
 * It does not touch emulator-data: the emulators start plain (no import, no export). It refuses
 * to start if an emulator port is in use, and stops what it started, including the Firestore
 * emulator Firebase leaves behind. Needs Chrome (CHROME_PATH, or the usual Windows locations)
 * and Node 22+ for the built-in WebSocket. Exit codes: 0 all checks passed, 1 a check failed,
 * 2 not run (nothing was started).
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
const ADMIN = { Authorization: 'Bearer owner' }; // the emulator's rules-bypass token; only works on the emulator
const DEBUG_PORT = 9363;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Drumlins hole 1 green (scripts/courses-data.json) and positions made from it:
// one degree of latitude is 121,610 yards, so 0.000822 degrees north is about 100 yards.
const GREEN1 = { lat: 43.016042, lng: -76.106088 };
const NORTH_100 = { latitude: GREEN1.lat + 0.000822, longitude: GREEN1.lng };
const NEW_YORK = { latitude: 40.7128, longitude: -74.006 };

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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'caddie-gps-check-'));
  const consoleErrors = [];
  const requests = []; // every request the page makes: { url, at }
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
    spawnSync('node', ['scripts/seed-courses.js'], { cwd: ROOT, stdio: 'ignore' }); // Drumlins, Farmington Woods and the eight placeholders; plain emulators only

    // ---- Chrome and the DevTools connections (one to the page, one to the browser for permissions) ----
    chrome = spawn(chromePath, [
      '--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', '--window-size=375,812', 'about:blank',
    ], { stdio: 'ignore' });
    let target; let browserWs;
    for (let i = 0; i < 50 && !target; i++) {
      try {
        target = (await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json()).find((t) => t.type === 'page');
        browserWs = (await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`)).json()).webSocketDebuggerUrl;
      } catch { /* not up yet */ }
      if (!target) await sleep(200);
    }
    if (!target) throw new Error('Chrome did not start');
    const connect = async (url, onMessage) => {
      const socket = new WebSocket(url);
      await new Promise((r) => socket.addEventListener('open', r));
      let nextId = 0; const pending = new Map();
      socket.addEventListener('message', (m) => {
        const msg = JSON.parse(m.data);
        if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
        if (onMessage) onMessage(msg);
      });
      return { socket, send: (method, params = {}) => new Promise((res) => { const id = ++nextId; pending.set(id, res); socket.send(JSON.stringify({ id, method, params })); }) };
    };
    const page = await connect(target.webSocketDebuggerUrl, (msg) => {
      if (msg.method === 'Network.requestWillBeSent') requests.push({ url: msg.params.request.url, at: Date.now() });
      if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push('exception: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') consoleErrors.push('console.error: ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
    });
    const browser = await connect(browserWs);
    const { send } = page;
    await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
    // Wraps the page's location call so the check can count calls and, for one case, stand in for a late fix.
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.__geo = { calls: [], mode: 'real' };
      const real = navigator.geolocation && navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
      if (real) navigator.geolocation.getCurrentPosition = function (ok, err, options) {
        window.__geo.calls.push(options);
        if (window.__geo.mode === 'no-fix') { setTimeout(() => err({ code: 3 }), options.timeout); return; }
        return real(ok, err, options);
      };` });

    const J = JSON.stringify;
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
    const squash = (s) => String(s).replace(/\s+/g, ' ').trim();
    const text = async (sel) => squash(await ev(`(document.querySelector(${J(sel)})?.textContent || '')`));
    const setValue = (sel, v) => ev(`(() => { const e = document.querySelector(${J(sel)}); e.focus(); e.value = ${J(v)}; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); })()`);
    const visible = (sel) => ev(`(() => { const e = document.querySelector(${J(sel)}); return !!e && !e.hidden && e.getClientRects().length > 0; })()`);
    const noSideScroll = () => ev('document.documentElement.scrollWidth <= 375 && document.body.scrollWidth <= 375');
    const field = () => ev("document.querySelector('#distance').value");
    const FORM = "!document.querySelector('#question-flow').hidden";
    const shot = async (name) => {
      if (!process.env.GPS_SHOTS) return;
      const r = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(process.env.GPS_SHOTS, `${name}.png`), Buffer.from(r.result.data, 'base64'));
    };
    // The distance row (#113): the field, "yards", the accuracy note (when shown) and the button on one line, the button at the right and 44 px tall, with space before the hint.
    // #119: does a distance fit in the field? Measures the text in the field's own font against the room inside it, and leaves the golfer's value as it was.
    const clipInfo = (v) => ev(`(() => { const i = document.querySelector('#distance'); const keep = i.value; i.value = ${J(v)};
      const cs = getComputedStyle(i); const span = document.createElement('span');
      span.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:' + cs.font; span.textContent = ${J(v)}; document.body.appendChild(span);
      const text = span.getBoundingClientRect().width; span.remove();
      const inner = i.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const out = { value: ${J(v)}, text: Math.round(text), room: Math.round(inner), spare: Math.round(inner - text), clipped: i.scrollWidth > i.clientWidth, arrows: cs.appearance }; // 'textfield' (or 'none') draws no up and down arrows; the default 'auto' does
      i.value = keep; return out; })()`);
    const noClip = async () => {
      const bad = []; const seen = [];
      for (const v of ['100', '475', '600', '888']) { const c = await clipInfo(v); seen.push(`${v}: ${c.text}px in ${c.room}px`); if (c.clipped || c.spare < 6 || !['textfield', 'none'].includes(c.arrows)) bad.push(J(c)); }
      if (bad.length) throw new Error('clipped or arrows showing: ' + bad.join('; '));
      return seen.join(', ');
    };
    const rowLayout = () => ev(`(() => {
      const box = (s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, h: r.height, shown: !e.hidden && r.width > 0 }; };
      const row = box('#distance-section .handicap-row'), input = box('#distance'), btn = box('#use-location'), acc = box('#gps-accuracy');
      const hint = document.querySelector('#distance-hint'); const hintBox = hint.hidden ? null : hint.getBoundingClientRect();
      const mid = (b) => (b.top + b.bottom) / 2;
      return { oneRow: Math.abs(mid(input) - mid(btn)) < 8 && (!acc.shown || Math.abs(mid(acc) - mid(btn)) < 8) && btn.bottom <= row.bottom + 1,
        rightAligned: Math.abs(row.right - btn.right) <= 2 && btn.left >= row.left && (!acc.shown || acc.right <= btn.left) && input.right <= btn.left, tall: btn.h >= 44, gap: hintBox ? Math.round(hintBox.top - row.bottom) : null, inside: btn.right <= 375 && acc.right <= 375 };
    })()`);
    const go = async (p) => {
      let before = 0; try { before = await ev('performance.timeOrigin'); } catch { /* no page yet */ }
      await send('Page.navigate', { url: BASE + p });
      await waitFor(`performance.timeOrigin !== ${before} && document.readyState === 'complete'`, `load ${p}`, 20000);
    };
    // The golfer's tap, then wait until the page has either filled the field or shown a message.
    const tap = async () => {
      const before = await field();
      await ev("document.querySelector('#use-location').click()");
      await waitFor(`document.querySelector('#gps-error').classList.contains('visible') || document.querySelector('#distance').value !== ${J(before)}`, 'the result of the tap', 9000);
      await sleep(150);
      return { value: await field(), error: await text('#gps-error'), accuracy: (await visible('#gps-accuracy')) ? await text('#gps-accuracy') : '' };
    };
    const locate = async (pos, accuracy) => {
      await browser.send('Browser.grantPermissions', { origin: BASE, permissions: ['geolocation'] });
      await send('Emulation.setGeolocationOverride', { ...pos, accuracy });
    };
    // Opens the page and waits until the active round has been read (the scorecard hint shows, or the course has none),
    // so the golfer's typing below is not overwritten by the prefill that arrives a moment after the form.
    const reopen = async (p, prefill = true) => {
      await go(p); await waitFor(FORM, 'the form', 15000);
      if (prefill) await waitFor("!document.querySelector('#distance-hint').hidden", 'the scorecard hint', 15000);
      await sleep(300);
    };
    const step = async (name, fn) => { try { check(name, true, (await fn()) || ''); } catch (e) { check(name, false, e.message); } };
    const eventually = async (fn, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v.ok) return v; await sleep(500); } return v; };

    // ---- set-up: an account (made-up), four clubs, a round at Drumlins hole 1 ----
    const password = 'fairway-40'; // test-only, made-up
    const email = `gpscheck.${Date.now()}@example.com`; // made-up
    const SIGNUP_REST = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key';
    let uid = null;
    await step('set-up: an account signs in, has clubs, and starts a round at Drumlins hole 1', async () => {
      const r = await (await fetch(SIGNUP_REST, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J({ email, password, returnSecureToken: true }) })).json();
      uid = r.localId; if (!uid) throw new Error('could not create the account: ' + J(r));
      await go('/index.html'); await sleep(400);
      await setValue('#email', email); await setValue('#password', password);
      await ev("document.querySelector('#submit-button').click()");
      await waitFor("!location.pathname.endsWith('index.html')", 'leave sign-in', 20000); await sleep(600);
      await go('/club-setup.html'); await sleep(600);
      await ev(`(async () => { const p = await import('/assets/profile.js'); for (const [n, y] of [['Driver',250],['5 Iron',190],['7 Iron',150],['9 Iron',125],['Sand Wedge',80]]) await p.saveClub(${J(uid)}, n, y); })()`);
      await ev(`(async () => { const r = await import('/assets/rounds.js'); const d = (await r.getCourses()).find((c) => /drumlins/i.test(c.name)); await r.startRound(${J(uid)}, d.id, 1); })()`);
      const got = await eventually(async () => { const x = await (await fetch(`${FS_REST}/users/${uid}/rounds`, { headers: ADMIN })).json(); return { ok: (x.documents || []).length === 1 }; }, 30000);
      if (!got.ok) throw new Error('the round did not reach the server');
      return 'five clubs, one round';
    });

    // ---- AC1 ----
    await reopen('/recommend.html');
    await step('AC1 Drumlins hole 1: the button shows next to the distance field; nothing was asked of the browser and the field still holds the scorecard yardage', async () => {
      const calls = await ev('window.__geo.calls.length');
      const shown = await visible('#use-location');
      const sameRow = await ev("(() => { const a = document.querySelector('#distance').closest('.handicap-row'); return a.contains(document.querySelector('#use-location')); })()");
      const value = await field();
      if (!shown || !sameRow || calls !== 0 || value !== '475') throw new Error(`button=${shown} sameRow=${sameRow} browser calls=${calls} field="${value}"`);
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      const lay = await rowLayout();
      if (!lay.oneRow || !lay.rightAligned || !lay.tall || !lay.inside || lay.gap < 12) throw new Error('layout ' + J(lay));
      await shot('1-scorecard');
      return `button visible in the distance row, 0 location calls, field 475 (scorecard), no side scroll; layout ${J(lay)}`;
    });

    // ---- AC2 ----
    await step('AC2 a fix 100 yards from the hole 1 green (±8 m): the field fills with 100, "±9 yds" shows, a hint says it is to the middle of the green, and the call asks for a 5 s timeout', async () => {
      await locate(NORTH_100, 8);
      const r = await tap();
      const hint = await text('#distance-hint');
      const call = await ev('window.__geo.calls[0]');
      if (!/^(99|100|101)$/.test(r.value) || r.accuracy !== '±9 yds' || r.error || !/middle of hole 1's green/.test(hint)) throw new Error(`field="${r.value}" accuracy="${r.accuracy}" error="${r.error}" hint="${hint}"`);
      if (call.timeout !== 5000 || call.enableHighAccuracy !== true) throw new Error('call options ' + J(call));
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      const lay = await rowLayout();
      if (!lay.oneRow || !lay.rightAligned || !lay.tall || !lay.inside || lay.gap < 12) throw new Error('layout with the accuracy note: ' + J(lay));
      const fit = await noClip();
      await shot('2-filled');
      return `field ${r.value}, ${r.accuracy}; layout ${J(lay)}; fit with the note: ${fit}`;
    });
    await step('AC2 the golfer can still edit the filled field: typing 130 keeps 130 and clears the accuracy note', async () => {
      await setValue('#distance', '130');
      const accuracy = await visible('#gps-accuracy');
      const value = await field();
      if (value !== '130' || accuracy) throw new Error(`field="${value}" accuracy visible=${accuracy}`);
      const fit = await noClip();
      await shot('2b-typed');
      return `field 130, note gone; fit without the note: ${fit}`;
    });

    // ---- AC5, AC6, AC7, AC9: the field holds the golfer's 130 through every failed read ----
    await step('AC5 permission denied: a short message, the field stays 130, the form still recommends', async () => {
      await browser.send('Browser.setPermission', { origin: BASE, permission: { name: 'geolocation' }, setting: 'denied' });
      const r = await tap();
      if (!/blocked/i.test(r.error) || r.value !== '130') throw new Error(`error="${r.error}" field="${r.value}"`);
      await ev("document.querySelector('[data-lie=fairway]').click(); document.querySelector('#get-recommendation').click();");
      await waitFor("!document.querySelector('#result').hidden", 'a recommendation', 3000);
      const club = await text('#result-club');
      if (club !== '9 Iron') throw new Error(`recommended "${club}"`); // 130 yards from the fairway: the 9 Iron carries 125
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      return `"${r.error}" field 130; Get recommendation still gave ${club}`;
    });
    await reopen('/recommend.html'); await setValue('#distance', '130');
    await step('AC5 position unavailable (location off): a message, the field stays 130', async () => {
      await browser.send('Browser.grantPermissions', { origin: BASE, permissions: ['geolocation'] });
      await send('Emulation.setGeolocationOverride', {}); // no position: Chrome reports "position unavailable"
      const r = await tap();
      if (!/Couldn't get your location/.test(r.error) || r.value !== '130') throw new Error(`error="${r.error}" field="${r.value}"`);
      return `"${r.error}"`;
    });
    await step('AC5 no fix within the 5 s the page asked for: a message after about 5 s, the field stays 130', async () => {
      await ev("window.__geo.mode = 'no-fix'");
      const t0 = Date.now();
      const r = await tap();
      const secs = (Date.now() - t0) / 1000;
      await ev("window.__geo.mode = 'real'");
      if (!/No GPS fix yet/.test(r.error) || r.value !== '130' || secs < 4.5 || secs > 7) throw new Error(`error="${r.error}" field="${r.value}" after ${secs}s`);
      return `"${r.error}" after ${secs.toFixed(1)} s (stand-in for the browser's timeout, see the header)`;
    });
    await step('AC5 the browser has no geolocation: a message, the field stays 130', async () => {
      await ev("Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true })");
      const r = await tap();
      if (!/can't share its location/.test(r.error) || r.value !== '130') throw new Error(`error="${r.error}" field="${r.value}"`);
      return `"${r.error}"`;
    });
    await reopen('/recommend.html'); await setValue('#distance', '130');
    await step('AC6 a fix in New York: "You don\'t seem to be on this hole", the field stays 130', async () => {
      await locate(NEW_YORK, 8);
      const r = await tap();
      if (!/You don't seem to be on this hole/.test(r.error) || r.value !== '130' || r.accuracy) throw new Error(`error="${r.error}" field="${r.value}" accuracy="${r.accuracy}"`);
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      return `"${r.error}"`;
    });
    await step('AC7 a fix of ±60 m (±66 yds): the weak-signal message with the accuracy, the field stays 130', async () => {
      await locate(NORTH_100, 60);
      const r = await tap();
      const want = "GPS signal too weak (±66 yds). Enter the distance by hand, or make sure Precise Location is on for your browser in your phone's location settings.";
      if (r.error !== want || r.value !== '130') throw new Error(`error="${r.error}" field="${r.value}"`);
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      await shot('3-weak-signal');
      return 'exact message shown, field unchanged';
    });
    await step('AC7 a fix of ±27 m (about ±30 yds) is still good enough and fills', async () => {
      await locate(NORTH_100, 27);
      const r = await tap();
      if (!/^(99|100|101)$/.test(r.value) || r.accuracy !== '±30 yds' || r.error) throw new Error(`field="${r.value}" accuracy="${r.accuracy}" error="${r.error}"`);
      const lay = await rowLayout();
      if (!lay.oneRow || !lay.rightAligned || !lay.tall || !lay.inside || !(await noSideScroll())) throw new Error('layout with the widest note (±30 yds): ' + J(lay));
      const fit = await noClip();
      await shot('2c-widest-note');
      return `field ${r.value}, ${r.accuracy}; layout ${J(lay)}; fit with the widest note: ${fit}`;
    });
    await step('AC9 a good fix after a failure clears the old message', async () => {
      const error = await visible('#gps-error');
      if (error) throw new Error('the old message is still showing: ' + await text('#gps-error'));
      return 'no message left';
    });

    // ---- AC3: score holes 1 to 4 so the current hole is 5, then open hole 1 as an earlier hole ----
    await step('AC3 on hole 5 (current), a fix 100 yards from the hole 1 green measures to hole 5; ?hole=1 measures to hole 1 (about 100)', async () => {
      await ev(`(async () => { const r = await import('/assets/rounds.js'); const s = await import('/assets/scores.js'); const a = await r.getActiveRound(${J(uid)}); for (const h of [1, 2, 3, 4]) await s.saveScore(${J(uid)}, a.id, h, 4); })()`);
      const got = await eventually(async () => { const x = await (await fetch(`${FS_REST}/users/${uid}/rounds`, { headers: ADMIN })).json(); const id = x.documents[0].name.split('/').pop(); const y = await (await fetch(`${FS_REST}/users/${uid}/rounds/${id}/scores`, { headers: ADMIN })).json(); return { ok: (y.documents || []).length === 4 }; }, 30000);
      if (!got.ok) throw new Error('the scores did not reach the server');
      await reopen('/recommend.html');
      await locate(NORTH_100, 8);
      const current = await tap();
      await reopen('/recommend.html?hole=1');
      const earlierMarker = await visible('#earlier-marker');
      const earlier = await tap();
      const hint = await text('#distance-hint');
      const hintNow = await text('#earlier-marker');
      const c = Number(current.value); const e = Number(earlier.value);
      if (!earlierMarker || !/^(99|100|101)$/.test(earlier.value) || !(Math.abs(c - 100) > 100) || !/hole 1's green/.test(hint)) throw new Error(`current hole 5 gave "${current.value}", ?hole=1 gave "${earlier.value}", earlier marker=${earlierMarker} "${hintNow}", hint="${hint}"`);
      return `hole 5 (current): ${c}; hole 1 (earlier, ?hole=1): ${e}`;
    });

    // ---- AC8: no signal ----
    await step('AC8 no signal: the tap still fills (100), no request leaves the page, and Get recommendation still answers', async () => {
      await reopen('/recommend.html?hole=1');
      await locate(NORTH_100, 8);
      await setOffline(true); await sleep(1500);
      const mark = requests.length;
      const r = await tap();
      await ev("document.querySelector('[data-lie=fairway]').click(); document.querySelector('#get-recommendation').click();");
      await waitFor("!document.querySelector('#result').hidden", 'a recommendation', 3000);
      const club = await text('#result-club');
      await sleep(500);
      // Firestore's own background channel to the emulators is not the page's request; anything else is.
      const stray = requests.slice(mark).filter((q) => !/^https?:\/\/127\.0\.0\.1:(8080|9099)\//.test(q.url) && !/^(data|blob|chrome-extension):/.test(q.url));
      await setOffline(false);
      if (!/^(99|100|101)$/.test(r.value) || r.error || stray.length) throw new Error(`field="${r.value}" error="${r.error}" other requests: ${J(stray.map((q) => q.url))}`);
      if (club !== '9 Iron') throw new Error(`recommended "${club}"`); // 100 yards from the fairway: the 9 Iron is the closest club in this bag
      return `field ${r.value} with no signal, ${requests.length - mark} requests since the tap (none outside Firestore/Auth), recommended ${club}`;
    });

    // ---- AC4: a placeholder course has no coordinates ----
    await step('AC4 a placeholder course (no coordinates): no button, and the page works as before', async () => {
      await ev(`(async () => { const r = await import('/assets/rounds.js'); await r.endRound(${J(uid)}); const d = (await r.getCourses()).find((c) => !c.holeGreens); await r.startRound(${J(uid)}, d.id, 1); })()`);
      const got = await eventually(async () => { const x = await (await fetch(`${FS_REST}/users/${uid}/rounds`, { headers: ADMIN })).json(); return { ok: (x.documents || []).length === 2 }; }, 30000);
      if (!got.ok) throw new Error('the second round did not reach the server');
      await reopen('/recommend.html', false);
      const shown = await visible('#use-location');
      const hidden = await ev("document.querySelector('#use-location').hidden");
      if (shown || !hidden) throw new Error(`button visible=${shown} hidden attribute=${hidden}`);
      await setValue('#distance', '150');
      await ev("document.querySelector('[data-lie=fairway]').click(); document.querySelector('#get-recommendation').click();");
      await waitFor("!document.querySelector('#result').hidden", 'a recommendation', 3000);
      return `no button; typed 150 from the fairway gave ${await text('#result-club')}`;
    });

    check('no uncaught error anywhere in the steps above', consoleErrors.length === 0, consoleErrors.length ? J(consoleErrors) : 'none');
    page.socket.close(); browser.socket.close();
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
