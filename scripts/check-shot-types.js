#!/usr/bin/env node
/**
 * Browser check for issue #115 (US04d): drives the real hole screen and recommendation page in
 * headless Chrome at 375 px against plain Firebase emulators, over the DevTools protocol.
 * Windows only, like the other end-to-end checks. Run:
 *
 *   npm run test:shots        (about two minutes: it starts the emulators)
 *
 * Numbered as in docs/backlog.md (US04d):
 *   AC1  the hole screen lists Tee shot, Approach shot, Short game, Read the green (no "Recommend a club"), also for an earlier hole
 *   AC2  Tee shot opens the page as it was: 475 yards from the scorecard with its hint, lie Tee
 *   AC3  Approach shot opens it with a blank distance, lie Fairway, no Tee option, no hint; Use my location still fills
 *   AC4  Next shot → is bottom-right on a tee shot result and opens the approach version (for an earlier hole too); not on an approach result
 *   AC5  the same distance and lie give the same club on both versions
 *   AC6  an unknown ?shot= value is the tee shot
 *   AC7  no horizontal scroll at 375 px on each screen, and no uncaught error
 * Set SHOTS=<existing folder> to save 375 px screenshots (hole screen, tee shot, approach shot, tee result with Next shot).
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
const DEBUG_PORT = 9364;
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'caddie-shots-check-'));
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
      if (!process.env.SHOTS) return;
      const r = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(process.env.SHOTS, `${name}.png`), Buffer.from(r.result.data, 'base64'));
    };
    const go = async (p) => {
      let before = 0; try { before = await ev('performance.timeOrigin'); } catch { /* no page yet */ }
      await send('Page.navigate', { url: BASE + p });
      await waitFor(`performance.timeOrigin !== ${before} && document.readyState === 'complete'`, `load ${p}`, 20000);
    };
    const locate = async (pos, accuracy) => {
      await browser.send('Browser.grantPermissions', { origin: BASE, permissions: ['geolocation'] });
      await send('Emulation.setGeolocationOverride', { ...pos, accuracy });
    };
    const step = async (name, fn) => { try { check(name, true, (await fn()) || ''); } catch (e) { check(name, false, e.message); } };
    const eventually = async (fn, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v.ok) return v; await sleep(500); } return v; };

    // ---- set-up: an account (made-up), four clubs, a round at Drumlins hole 1 ----
    const password = 'fairway-115'; // test-only, made-up
    const email = `shotscheck.${Date.now()}@example.com`; // made-up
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

    const clickNav = async (sel) => {
      const before = await ev('performance.timeOrigin');
      await ev(`document.querySelector(${J(sel)}).click()`);
      await waitFor(`performance.timeOrigin !== ${before} && document.readyState === 'complete'`, `navigate from ${sel}`, 20000);
      await sleep(300);
    };
    const pillState = () => ev(`(() => { const p = (l) => document.querySelector('#lie-pills [data-lie=' + l + ']'); const shown = (e) => !e.hidden && e.getClientRects().length > 0;
      return { tee: shown(p('tee')), fairway: shown(p('fairway')), rough: shown(p('rough')), deepRough: shown(p('deepRough')), sand: shown(p('sand')), selected: [...document.querySelectorAll('#lie-pills .pill.selected')].map((e) => e.dataset.lie) }; })()`);
    // Waits until the page has read the active round (the Use my location button, shown for Drumlins once the round is read, or the earlier-hole marker).
    const roundRead = (earlier) => waitFor(earlier ? "!!document.querySelector('#earlier-marker')" : "!document.querySelector('#use-location').hidden", 'the active round to be read', 20000).then(() => sleep(400));
    const recommend = async (dist, lie) => {
      await ev(`document.querySelector('[data-lie=${lie}]').click(); (() => { const e = document.querySelector('#distance'); e.value = ${J(String(dist))}; e.dispatchEvent(new Event('input', { bubbles: true })); })(); document.querySelector('#get-recommendation').click();`);
      await waitFor("!document.querySelector('#result').hidden", 'a recommendation', 3000);
      return text('#result-club');
    };

    // ---- AC1 ----
    await go('/round.html'); await waitFor("document.querySelector('#hole-number').textContent.trim() === '1'", 'hole 1', 20000); await sleep(800);
    await step('AC1 the hole screen lists Tee shot, Approach shot, Short game, Read the green, with no "Recommend a club"', async () => {
      const links = await ev("[...document.querySelectorAll('main > a.continue-btn, main > a.secondary-btn')].map((a) => a.textContent.trim())");
      const hrefs = await ev("['#tee-shot-link', '#approach-shot-link'].map((s) => document.querySelector(s).getAttribute('href'))");
      const body = squash(await ev('document.body.innerText'));
      const want = ['Tee shot', 'Approach shot', 'Short game, within 30 yards', 'Read the green', 'Enter score'];
      if (J(links) !== J(want)) throw new Error(`buttons ${J(links)}`);
      if (J(hrefs) !== J(['recommend.html', 'recommend.html?shot=approach'])) throw new Error(`links ${J(hrefs)}`);
      if (/Recommend a club/.test(body)) throw new Error('"Recommend a club" is still on the page');
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      await shot('1-hole-screen');
      return `${links.join(' | ')}; ${hrefs.join(', ')}`;
    });

    // ---- AC2: Tee shot ----
    await step('AC2 Tee shot opens the page as it was: 475 yards from the scorecard with its hint, lie Tee, all five lies', async () => {
      await clickNav('#tee-shot-link');
      await waitFor("!document.querySelector('#distance-hint').hidden", 'the yardage hint', 20000); await sleep(300);
      const value = await field(); const hint = await text('#distance-hint'); const pills = await pillState();
      if (value !== '475' || !/^Hole 1: 475 yards from the tee/.test(hint) || J(pills.selected) !== '["tee"]' || !pills.tee) throw new Error(`field "${value}" hint "${hint}" pills ${J(pills)}`);
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      await shot('2-tee-shot');
      return `field ${value}, hint shown, lie Tee`;
    });

    // ---- AC3: Approach shot ----
    await step('AC3 Approach shot opens with a blank distance, lie Fairway, no Tee option, no hint; the other four lies stay', async () => {
      await go('/round.html'); await waitFor("document.querySelector('#hole-number').textContent.trim() === '1'", 'hole 1', 20000); await sleep(800);
      await clickNav('#approach-shot-link'); await roundRead(false);
      const value = await field(); const hintShown = await visible('#distance-hint'); const pills = await pillState(); const title = await text('h1');
      if (value !== '' || hintShown || pills.tee || !pills.fairway || !pills.rough || !pills.deepRough || !pills.sand || J(pills.selected) !== '["fairway"]') throw new Error(`field "${value}" hint shown ${hintShown} pills ${J(pills)}`);
      if (title !== 'Club recommendation') throw new Error(`title "${title}"`);
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      await shot('3-approach-shot');
      return 'field blank, no hint, Fairway selected, Tee hidden, title unchanged';
    });
    await step('AC3 Use my location still works on the approach page: a fix 100 yards from the green fills about 100', async () => {
      await browser.send('Browser.grantPermissions', { origin: BASE, permissions: ['geolocation'] });
      await send('Emulation.setGeolocationOverride', { latitude: GREEN1.lat + 0.000822, longitude: GREEN1.lng, accuracy: 8 });
      await ev("document.querySelector('#use-location').click()");
      await waitFor("document.querySelector('#distance').value !== ''", 'the GPS fill', 9000);
      const value = await field();
      if (!/^(99|100|101)$/.test(value) || !(await visible('#gps-accuracy'))) throw new Error(`field "${value}"`);
      return `field ${value}, accuracy shown`;
    });

    // ---- AC5: same answer ----
    await step('AC5 the same distance and lie give the same club on both versions (140 yards from the fairway)', async () => {
      await go('/recommend.html?shot=approach'); await roundRead(false);
      const approach = await recommend(140, 'fairway');
      await go('/recommend.html'); await waitFor("!document.querySelector('#distance-hint').hidden", 'the hint', 20000); await sleep(300);
      const tee = await recommend(140, 'fairway');
      if (!approach || approach !== tee) throw new Error(`approach "${approach}" vs tee "${tee}"`);
      return `${approach} on both`;
    });

    // ---- AC4: Next shot ----
    const nextInfo = () => ev(`(() => { const n = document.querySelector('#next-shot'); const b = document.querySelector('#back-to-hole'); const card = document.querySelector('.card'); const cs = getComputedStyle(card);
      const r = n.getBoundingClientRect(); const br = b.getBoundingClientRect(); const inner = card.getBoundingClientRect().right - parseFloat(cs.paddingRight);
      return { shown: !n.hidden && r.width > 0, text: n.textContent.trim(), href: n.getAttribute('href'), rightGap: Math.round(inner - r.right), sameRow: Math.abs((r.top + r.bottom) / 2 - (br.top + br.bottom) / 2) < 8, rightOfBack: r.left > br.right, h: Math.round(r.height) }; })()`);
    await step('AC4 a tee shot result shows "Next shot →" at the bottom right, on the row of Back to the hole', async () => {
      await go('/recommend.html'); await waitFor("!document.querySelector('#distance-hint').hidden", 'the hint', 20000); await sleep(300);
      const club = await recommend(475, 'tee');
      const n = await nextInfo();
      if (!n.shown || n.text !== 'Next shot →' || n.href !== 'recommend.html?shot=approach' || Math.abs(n.rightGap) > 2 || !n.sameRow || !n.rightOfBack) throw new Error(J(n));
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      await ev("window.scrollTo(0, document.body.scrollHeight)"); await sleep(200);
      await shot('4-tee-result-next-shot');
      return `${club}; ${J(n)}`;
    });
    await step('AC4 tapping Next shot opens the approach version for the same hole: blank distance, Fairway, no Tee option', async () => {
      await clickNav('#next-shot'); await roundRead(false);
      const url = await ev('location.pathname + location.search'); const value = await field(); const pills = await pillState();
      if (url !== '/recommend.html?shot=approach' || value !== '' || pills.tee || J(pills.selected) !== '["fairway"]') throw new Error(`${url} field "${value}" pills ${J(pills)}`);
      return url;
    });
    await step('AC4 an approach shot result has no Next shot →', async () => {
      await recommend(140, 'fairway');
      const n = await nextInfo();
      if (n.shown) throw new Error('Next shot is shown on an approach result: ' + J(n));
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      return 'hidden';
    });
    await step('AC4 an earlier hole keeps its hole: Previous hole gives hole 1 with both buttons for it, and Next shot opens the approach page for hole 1', async () => {
      await ev(`(async () => { const r = await import('/assets/rounds.js'); const s = await import('/assets/scores.js'); const a = await r.getActiveRound(${J(uid)}); await s.saveScore(${J(uid)}, a.id, 1, 4); })()`);
      await eventually(async () => { const x = await (await fetch(`${FS_REST}/users/${uid}/rounds`, { headers: ADMIN })).json(); const id = x.documents[0].name.split('/').pop(); const y = await (await fetch(`${FS_REST}/users/${uid}/rounds/${id}/scores`, { headers: ADMIN })).json(); return { ok: (y.documents || []).length === 1 }; }, 30000);
      await go('/round.html?hole=1'); await waitFor("!!document.querySelector('#earlier-marker')", 'the earlier-hole screen', 20000); await sleep(800);
      const hrefs = await ev("['#tee-shot-link', '#approach-shot-link'].map((s) => document.querySelector(s).getAttribute('href'))");
      if (J(hrefs) !== J(['recommend.html?hole=1', 'recommend.html?shot=approach&hole=1'])) throw new Error(`hole screen links ${J(hrefs)}`);
      await clickNav('#tee-shot-link'); await waitFor("!document.querySelector('#distance-hint').hidden", 'the hint', 20000); await sleep(300);
      if (!/^Hole 1: 475/.test(await text('#distance-hint'))) throw new Error('tee shot on hole 1 has the wrong hint');
      await recommend(475, 'tee');
      const n = await nextInfo();
      if (!n.shown || n.href !== 'recommend.html?shot=approach&hole=1') throw new Error('Next shot link ' + J(n));
      await clickNav('#next-shot'); await roundRead(true);
      const marker = await text('#earlier-marker'); const value = await field(); const back = await ev("document.querySelector('#back-to-hole').getAttribute('href')"); const pills = await pillState();
      if (!/^Playing hole 1/.test(marker) || value !== '' || pills.tee || back !== 'round.html?hole=1') throw new Error(`marker "${marker}" field "${value}" back "${back}" pills ${J(pills)}`);
      if (!(await noSideScroll())) throw new Error('horizontal scroll at 375 px');
      return `${marker}; back to ${back}`;
    });

    // ---- AC6 ----
    await step('AC6 an unknown ?shot= value is the tee shot: the hole\'s yardage, its hint, Tee selected', async () => {
      await go('/recommend.html?shot=putt'); await waitFor("!document.querySelector('#distance-hint').hidden", 'the hint', 20000); await sleep(300);
      const value = await field(); const pills = await pillState();
      // Hole 1 is scored by now, so the current hole is hole 2 (400 yards on the scorecard).
      if (value !== '400' || !/^Hole 2: 400 yards/.test(await text('#distance-hint')) || !pills.tee || J(pills.selected) !== '["tee"]') throw new Error(`field "${value}" pills ${J(pills)}`);
      return 'tee shot page: hole 2, 400 yards, Tee';
    });

    check('AC7 no uncaught error anywhere in the steps above', consoleErrors.length === 0, consoleErrors.length ? J(consoleErrors) : 'none');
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
