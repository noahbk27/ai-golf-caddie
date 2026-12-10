#!/usr/bin/env node
/**
 * Browser check for issue #57: drives the real club setup page in headless
 * Chrome at 375 px against plain Firebase emulators, over the DevTools
 * protocol. Windows only, like the other end-to-end checks. Run:
 *
 *   npm run test:clubs        (about a minute: it starts the emulators)
 *
 * What it proves, numbered as in docs/backlog.md ("Club setup: a club saved
 * right after another is lost, and saves wait for the server with no signal"):
 *   AC1  Save A, tap B in the same instant, save B: both are in the bag and on the server
 *   AC2  when A's save finishes, B's editor is still open with B's title and value
 *   AC3  three clubs saved back to back are all kept
 *   AC4  no console error or exception in any of that
 *   AC5  two quick taps on Save save once; Save is disabled while it runs
 *   AC6  a blank yardage shows the message and saves nothing
 *   AC7  saveClub with no club name refuses and writes nothing
 *   AC10 offline: a saved club is in the bag within a second, and on the server after reconnect
 *   AC11 offline: a changed handicap shows as "11.0" at once, and is on the server after reconnect
 *   AC12 offline: a removed club leaves the bag at once, and is gone from the server after reconnect
 *
 * It does not touch emulator-data: the emulators start plain (no import, no
 * export). It refuses to start if an emulator port is in use, and stops what
 * it started, including the Firestore emulator Firebase leaves behind.
 * Needs Chrome (CHROME_PATH, or the usual Windows locations) and Node 22+ for
 * the built-in WebSocket. Exit codes: 0 all checks passed, 1 a check failed,
 * 2 not run (nothing was started).
 */
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { CHECK_PORTS, busyMessage } = require('./rules-runner-lib.js');
const { busyPorts, cleanUp } = require('./emulator-ports.js');

const ROOT = path.join(__dirname, '..');
const BASE = 'http://127.0.0.1:5000';
const FS_REST = 'http://127.0.0.1:8080/v1/projects/demo-ai-golf-caddie/databases/(default)/documents';
const AUTH_REST = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-ai-golf-caddie/accounts:batchGet?maxResults=100';
const ADMIN = { Authorization: 'Bearer owner' }; // the emulator's rules-bypass token; only works on the emulator
const DEBUG_PORT = 9361;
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'caddie-club-check-'));
  const consoleErrors = [];
  try {
    // ---- wait for the emulators ----
    // Ready means every emulator answers a real request, not just that its port accepts a connection.
    const answers = async (url, init) => { try { return (await fetch(url, init)).status === 200; } catch { return false; } };
    let up = false;
    for (let i = 0; i < 120 && !up; i++) {
      await sleep(1000);
      up = (await answers(`${BASE}/index.html`)) && (await answers(`${FS_REST}/courses`, { headers: ADMIN })) && (await answers(AUTH_REST, { headers: ADMIN }));
    }
    if (up) await sleep(2000); // let the Firestore emulator finish starting its stream endpoint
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
    ws.addEventListener('message', (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      if (msg.method === 'Runtime.exceptionThrown') consoleErrors.push('exception: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') consoleErrors.push('console.error: ' + msg.params.args.map((a) => a.value ?? a.description).join(' '));
    });
    const send = (method, params = {}) => new Promise((res) => { const id = ++nextId; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
    await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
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
    const squash = (s) => String(s).replace(/\s+/g, ' ').trim();
    const J = JSON.stringify;
    const text = (sel) => ev(`(document.querySelector(${J(sel)})?.textContent || '').trim()`);
    const setValue = (sel, v) => ev(`(() => { const e = document.querySelector(${J(sel)}); e.focus(); e.value = ${J(v)}; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); })()`);
    const tapPill = (name) => `[...document.querySelectorAll('#pill-grid .pill')].find((p) => p.textContent.trim() === ${J(name)}).click()`;
    const bagText = () => text('#bag-list');
    const inBag = (name, yards) => `new RegExp(${J(name + '\\s*' + yards + '\\s*yards')}).test(document.querySelector('#bag-list').textContent.replace(/\\s+/g, ' '))`;
    const editorHidden = () => ev("document.querySelector('#distance-editor').hidden");
    // The Firestore SDK logs one console error when the connection drops; that is its offline notice, not an app error.
    const appErrors = () => consoleErrors.filter((e) => !/Could not reach Cloud Firestore backend/.test(e));

    const email = `clubcheck.${Date.now()}@example.com`; // fresh, made-up address
    const password = 'fairway-57'; // test-only
    const step = async (name, fn) => { try { check(name, true, (await fn()) || ''); } catch (e) { check(name, false, e.message); } };
    const go = async (p) => { await send('Page.navigate', { url: BASE + p }); await sleep(300); await waitFor("document.readyState === 'complete'", `load ${p}`); };
    const serverClub = async (uid, name) => {
      const r = await fetch(`${FS_REST}/users/${uid}/clubs/${encodeURIComponent(name)}`, { headers: ADMIN });
      return r.status === 200 ? Number(Object.values((await r.json()).fields.distance)[0]) : null;
    };
    const serverHandicap = async (uid) => {
      const r = await fetch(`${FS_REST}/users/${uid}`, { headers: ADMIN });
      return r.status === 200 ? Number(Object.values(((await r.json()).fields || {}).handicap || { x: null })[0]) : null;
    };
    const eventually = async (fn, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v.ok) return { ...v, seconds: (Date.now() - t0) / 1000 }; await sleep(500); } return { ...v, seconds: null }; };

    // ---- set-up: a new golfer with an empty bag ----
    let uid = null;
    await step('set-up: create an account and land on club setup with an empty bag', async () => {
      await go('/index.html'); await sleep(400);
      await ev("document.querySelector('#mode-toggle').click()"); await sleep(150);
      await setValue('#email', email); await setValue('#password', password);
      await ev("document.querySelector('#submit-button').click()");
      await waitFor("location.pathname.endsWith('club-setup.html')", 'club setup', 20000);
      await waitFor("document.querySelectorAll('#pill-grid .pill').length > 0", 'pills'); await sleep(500);
      const accounts = (await (await fetch(AUTH_REST, { headers: ADMIN })).json()).users || [];
      uid = (accounts.find((a) => a.email === email) || {}).localId;
      const empty = await ev("document.querySelectorAll('#bag-list li').length === 0 && !document.querySelector('#bag-empty').hidden");
      if (!uid || !empty) throw new Error(`uid=${uid} emptyBag=${empty}`);
      return 'uid found, bag empty';
    });

    // ---- AC1, AC2: Save A and tap B in the same instant ----
    await step('AC1/AC2 Save Driver 250 and tap 7 Iron in the same instant: when Driver finishes, the 7 Iron editor is still open with its title and what I typed', async () => {
      await ev(tapPill('Driver')); await sleep(250);
      await setValue('#club-distance', '250');
      await ev(`(() => { document.querySelector('#save-distance').click(); ${tapPill('7 Iron')}; })()`);
      await setValue('#club-distance', '150');
      await waitFor(inBag('Driver', 250), 'Driver in the bag');
      await sleep(900); // well past the point where the first save has finished and would have closed the editor
      const state = await ev("({ hidden: document.querySelector('#distance-editor').hidden, title: document.querySelector('#editor-title').textContent.trim(), value: document.querySelector('#club-distance').value })");
      if (state.hidden || state.title !== '7 Iron' || state.value !== '150') throw new Error(`after the first save finished: ${J(state)}`);
      return `editor open: ${J(state)}`;
    });
    await step('AC1 then Save the 7 Iron: Driver 250 and 7 Iron 150 are in the bag and on the server', async () => {
      await ev("document.querySelector('#save-distance').click()");
      await waitFor(inBag('7 Iron', 150), '7 Iron in the bag');
      const got = await eventually(async () => { const d = await serverClub(uid, 'Driver'), i = await serverClub(uid, '7 Iron'); return { ok: d === 250 && i === 150, d, i }; });
      if (!got.ok) throw new Error(`server: Driver ${got.d}, 7 Iron ${got.i}; bag: ${squash(await bagText())}`);
      return `bag: ${squash(await bagText())}; server Driver ${got.d}, 7 Iron ${got.i}`;
    });

    // ---- AC3: three clubs back to back, like a quick golfer ----
    await step('AC3 three clubs back to back (Pitching Wedge 100, Gap Wedge 90, Sand Wedge 80), each tapped while the last is saving, with half a second of typing each', async () => {
      for (const [name, yards] of [['Pitching Wedge', 100], ['Gap Wedge', 90], ['Sand Wedge', 80]]) {
        await ev(tapPill(name)); await sleep(500); // a person takes about this long to type a yardage
        await setValue('#club-distance', String(yards));
        await ev("document.querySelector('#save-distance').click()");
        await sleep(60); // the next club is tapped while this one is still saving
      }
      await waitFor(`${inBag('Pitching Wedge', 100)} && ${inBag('Gap Wedge', 90)} && ${inBag('Sand Wedge', 80)}`, 'all three in the bag', 15000);
      const got = await eventually(async () => { const v = [await serverClub(uid, 'Pitching Wedge'), await serverClub(uid, 'Gap Wedge'), await serverClub(uid, 'Sand Wedge')]; return { ok: v.join() === '100,90,80', v }; });
      if (!got.ok) throw new Error(`server: ${got.v.join(', ')}`);
      return `bag: ${squash(await bagText())}`;
    });

    // ---- AC5: two quick taps on Save ----
    await step('AC5 two quick taps on Save for the 8 Iron: Save is disabled while it runs, the club is saved once', async () => {
      await sleep(600);
      await ev(tapPill('8 Iron')); await sleep(150);
      await setValue('#club-distance', '140');
      const disabledRightAfter = await ev("(() => { const b = document.querySelector('#save-distance'); b.click(); const d = b.disabled; b.click(); return d; })()");
      await waitFor(inBag('8 Iron', 140), '8 Iron in the bag');
      await sleep(800);
      const rows = await ev("[...document.querySelectorAll('#bag-list .club-name')].filter((n) => n.textContent.trim() === '8 Iron').length");
      const enabledAgain = await ev("!document.querySelector('#save-distance').disabled");
      if (!disabledRightAfter || rows !== 1 || !enabledAgain) throw new Error(`disabledRightAfterFirstTap=${disabledRightAfter} bagRows=${rows} enabledAgain=${enabledAgain}`);
      return 'disabled right after the first tap; one bag row; Save usable again';
    });

    // ---- AC6: blank yardage ----
    await step('AC6 a blank yardage shows "Distance is required" and saves nothing', async () => {
      const before = squash(await bagText());
      await ev(tapPill('9 Iron')); await sleep(150);
      await setValue('#club-distance', '');
      await ev("document.querySelector('#save-distance').click()"); await sleep(600);
      const msg = await text('#editor-error'), after = squash(await bagText());
      if (msg !== 'Distance is required' || after !== before || (await serverClub(uid, '9 Iron')) !== null) throw new Error(`message="${msg}" bagChanged=${after !== before}`);
      await ev("document.querySelector('#cancel-distance').click()");
      return `"${msg}"`;
    });

    // ---- AC7: saveClub with no club name ----
    await step('AC7 saveClub with no club name refuses with a message and writes nothing', async () => {
      const countClubs = async () => ((await (await fetch(`${FS_REST}/users/${uid}/clubs?pageSize=100`, { headers: ADMIN })).json()).documents || []).length;
      const before = await countClubs();
      const r = await ev(`(async () => {
        const p = await import('/assets/profile.js'); const out = [];
        for (const name of [null, undefined, '', '   ']) { try { await p.saveClub(${J(uid)}, name, 100); out.push('wrote'); } catch (e) { out.push(String(e.message)); } }
        return out; })()`);
      const ok = r.every((m) => m !== 'wrote' && /club/i.test(m) && !/indexOf/.test(m));
      await sleep(800);
      const after = await countClubs();
      if (!ok || after !== before) throw new Error(`messages=${J(r)} clubsOnServerBefore=${before} after=${after}`);
      return `refused with: "${r[0]}"; the server still has ${after} clubs`;
    });

    // ---- AC4: online part is done ----
    check('AC4 no console error or exception in any of the online steps above', appErrors().length === 0, appErrors().length ? J(appErrors()) : 'none');

    // ---- AC10 to AC12: no signal ----
    const errorsBeforeOffline = consoleErrors.length;
    await go('/club-setup.html'); await waitFor("document.querySelectorAll('#bag-list li').length > 0", 'bag after reload'); await sleep(800);
    await setOffline(true); await sleep(2500);
    await step('AC10 offline: save 5 Iron 200: it is in the bag within a second, the editor closes and Save is usable', async () => {
      await ev(tapPill('5 Iron')); await sleep(200);
      await setValue('#club-distance', '200');
      const t0 = Date.now();
      await ev("document.querySelector('#save-distance').click()");
      const ms = await waitFor(`${inBag('5 Iron', 200)} && document.querySelector('#distance-editor').hidden`, '5 Iron in the bag and the editor closed', 6000);
      const enabled = await ev("!document.querySelector('#save-distance').disabled");
      if (ms > 1000 || !enabled) throw new Error(`took ${ms} ms, Save usable=${enabled}`);
      return `in the bag and editor closed after ${ms} ms`;
    });
    await step('AC11 offline: change the handicap to 11: it shows "11.0" within a second', async () => {
      await setValue('#handicap', '11'); await ev("document.querySelector('#handicap').blur()");
      const ms = await waitFor("document.querySelector('#handicap').value === '11.0'", 'handicap shown as 11.0', 6000);
      if (ms > 1000) throw new Error(`took ${ms} ms`);
      return `shown as 11.0 after ${ms} ms`;
    });
    await step('AC12 offline: remove the Sand Wedge: it leaves the bag within a second', async () => {
      const t0 = Date.now();
      await ev("[...document.querySelectorAll('#bag-list li')].find((li) => li.textContent.includes('Sand Wedge')).querySelector('.remove-link').click()");
      const ms = await waitFor("![...document.querySelectorAll('#bag-list .club-name')].some((n) => n.textContent.trim() === 'Sand Wedge')", 'Sand Wedge gone from the bag', 6000);
      if (ms > 1000) throw new Error(`took ${ms} ms`);
      return `gone after ${ms} ms`;
    });
    await step('AC10 to AC12 the page raised no error of its own while offline', async () => {
      const own = appErrors().slice(errorsBeforeOffline > 0 ? 0 : 0).filter((e) => !consoleErrors.slice(0, errorsBeforeOffline).includes(e));
      if (own.length) throw new Error(J(own));
      return 'none (the SDK\'s own "Could not reach Cloud Firestore backend" notice is ignored)';
    });
    await setOffline(false);
    await step('AC10 after the signal returns the 5 Iron is on the server', async () => {
      const got = await eventually(async () => { const v = await serverClub(uid, '5 Iron'); return { ok: v === 200, v }; });
      if (!got.ok) throw new Error(`5 Iron on the server: ${got.v}`);
      return `on the server ${got.seconds} s after reconnect`;
    });
    await step('AC11 after the signal returns the handicap 11 is on the server', async () => {
      const got = await eventually(async () => { const v = await serverHandicap(uid); return { ok: v === 11, v }; });
      if (!got.ok) throw new Error(`handicap on the server: ${got.v}`);
      return `on the server ${got.seconds} s after reconnect`;
    });
    await step('AC12 after the signal returns the Sand Wedge is gone from the server', async () => {
      const got = await eventually(async () => { const v = await serverClub(uid, 'Sand Wedge'); return { ok: v === null, v }; });
      if (!got.ok) throw new Error(`Sand Wedge still on the server: ${got.v}`);
      return `gone ${got.seconds} s after reconnect`;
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
