#!/usr/bin/env node
/**
 * Browser check for issue #65: drives the real pages in headless Chrome at
 * 375 px against plain Firebase emulators, over the DevTools protocol, with
 * the network switched off. Windows only, like the other end-to-end checks. Run:
 *
 *   npm run test:offline        (about two minutes: it starts the emulators)
 *
 * Numbered as in docs/Backlog.md ("US04 offline: the recommendation page
 * stays blank for a golfer who never saved a handicap"):
 *   AC1  no handicap ever saved, no signal: recommend.html shows its form within 2 s and recommends a club
 *   AC2  a handicap saved, no signal: unchanged (the form within 5 s; AC1 keeps 2 s)
 *   AC3  no profile document, no signal: getProfile resolves handicap null and the cached clubs
 *   AC4  a new account: users/{uid} exists on the server with a creation time and no handicap,
 *        and createProfile never overwrites a handicap
 *   AC5  getProfile fails: the form still shows with "Couldn't load your bag.", and Get recommendation
 *        repeats that message instead of answering
 *   AC6  the active round cannot be read: the form still shows, without the scorecard prefill
 *   AC7  a golfer whose bag really is empty, online: "Your bag is empty" still shows
 *   AC8  no handicap, no signal: club-setup, dashboard and short-game load with no uncaught error
 *
 * The golfer for AC1, AC3 and AC8 is created straight in the Auth emulator, so
 * the account has no users/{uid} document, like every account made before #65.
 * AC5 and AC6 are forced by serving the page a profile.js or rounds.js whose
 * read rejects (Chrome's Fetch domain); nothing in the repo is changed.
 *
 * It does not touch emulator-data: the emulators start plain (no import, no
 * export). It refuses to start if an emulator port is in use, and stops what
 * it started, including the Firestore emulator Firebase leaves behind.
 * Needs Chrome (CHROME_PATH, or the usual Windows locations) and Node 22+ for
 * the built-in WebSocket. Exit codes: 0 all checks passed, 1 a check failed,
 * 2 not run (nothing was started).
 */
const { spawn, execFileSync, spawnSync } = require('node:child_process');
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
const DEBUG_PORT = 9362;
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
const check = (name, ok, note = '') => results.push({ at: new Date().toTimeString().slice(0, 8), name, ok: Boolean(ok), note }); // the time lets a reader of the output spot a gap (a laptop that slept)

async function main() {
  if (process.platform !== 'win32') notRun('this check is for Windows, like the other end-to-end checks.');
  if (typeof WebSocket === 'undefined') notRun('it needs Node 22 or newer for the built-in WebSocket.');
  const chromePath = findChrome();
  if (!chromePath) notRun('Chrome was not found. Set CHROME_PATH to chrome.exe.');
  const busy = await busyPorts(CHECK_PORTS);
  if (busy.length) { console.error(busyMessage(busy)); process.exit(2); }

  const emulators = spawn('firebase emulators:start', { cwd: ROOT, shell: true, stdio: 'ignore' }); // plain: no import or export
  let chrome = null;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'caddie-offline-check-'));
  const consoleErrors = [];
  let onPaused = null;
  const seenUrls = new Map(); const failedLoads = []; // pages and scripts the browser could not load, for the failure notes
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
    if (up) spawnSync('node', ['scripts/seed-courses.js'], { cwd: ROOT, stdio: 'ignore' }); // Drumlins, for AC6; touches only the plain emulators started here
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
      if (msg.method === 'Fetch.requestPaused' && onPaused) onPaused(msg.params);
      if (msg.method === 'Network.requestWillBeSent') seenUrls.set(msg.params.requestId, msg.params.request.url);
      if (msg.method === 'Network.loadingFailed' && ['Document', 'Script', 'Stylesheet'].includes(msg.params.type)) failedLoads.push(`${new Date().toTimeString().slice(0, 8)} ${msg.params.type} ${msg.params.errorText} ${(seenUrls.get(msg.params.requestId) || '').replace(BASE, '')}`);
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

    const password = 'fairway-65'; // test-only, made-up
    const step = async (name, fn) => { try { check(name, true, (await fn()) || ''); } catch (e) { check(name, false, e.message); } };
    // Waits for the NEW document: a fixed pause and "readyState is complete" can describe the page that was
    // already open, and the next navigation then aborts this one before it has loaded or been cached.
    const go = async (p) => {
      let before = 0; try { before = await ev('performance.timeOrigin'); } catch { /* no page yet */ }
      await send('Page.navigate', { url: BASE + p });
      await waitFor(`performance.timeOrigin !== ${before} && document.readyState === 'complete'`, `load ${p}`, 20000);
    };
    const serverClub = async (uid, name) => {
      const r = await fetch(`${FS_REST}/users/${uid}/clubs/${encodeURIComponent(name)}`, { headers: ADMIN });
      return r.status === 200 ? Number(Object.values((await r.json()).fields.distance)[0]) : null;
    };
    const serverHandicap = async (uid) => {
      const r = await fetch(`${FS_REST}/users/${uid}`, { headers: ADMIN });
      return r.status === 200 ? Number(Object.values(((await r.json()).fields || {}).handicap || { x: null })[0]) : null;
    };
    const eventually = async (fn, ms = 20000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v.ok) return { ...v, seconds: (Date.now() - t0) / 1000 }; await sleep(500); } return { ...v, seconds: null }; };

    const SIGNUP_REST = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key';
    const stamp = Date.now();
    const legacyEmail = `offlinecheck.legacy.${stamp}@example.com`; // made-up
    const newEmail = `offlinecheck.new.${stamp}@example.com`; // made-up
    const shown = async () => squash(await ev('document.body.innerText')); // what a golfer sees, not hidden or script text
    // Opens a page and returns how long its content took, in ms from the start of the navigation (null if it
    // did not come within `limit`). Every step reports this time, pass or fail, so slow runs show in the output.
    const timedOpen = async (page, readyExpr, limit = 15000) => {
      const t0 = Date.now();
      await go(page);
      try {
        await waitFor(readyExpr, page, limit);
        const ms = Date.now() - t0;
        // When the browser finished loading the document itself, so a slow form can be told from a slow page load.
        lastLoad = await ev("(() => { const n = performance.getEntriesByType('navigation')[0]; return n ? Math.round(n.loadEventEnd) : null; })()").catch(() => null);
        return ms;
      } catch { return null; }
    };
    let lastLoad = null;
    const FORM = "!document.querySelector('#question-flow').hidden";
    const errorsFrom = (mark) => appErrors().slice(mark);
    const visible = (sel) => ev(`(() => { const e = document.querySelector(${J(sel)}); return !!e && !e.hidden && e.getClientRects().length > 0; })()`);
    const serverProfile = async (uid) => { const r = await fetch(`${FS_REST}/users/${uid}`, { headers: ADMIN }); return r.status === 200 ? ((await r.json()).fields || {}) : null; };
    const signInPage = async (email) => {
      await go('/index.html'); await sleep(400);
      await setValue('#email', email); await setValue('#password', password);
      await ev("document.querySelector('#submit-button').click()");
      await waitFor("!location.pathname.endsWith('index.html')", 'leave sign-in', 20000); await sleep(600);
    };
    const recommend = async (dist, lie) => {
      await setValue('#distance', String(dist));
      await ev(`document.querySelector('[data-lie=${lie}]').click(); document.querySelector('#distance').value = ${J(String(dist))}; document.querySelector('#get-recommendation').click();`);
    };
    // Serves one module of the app as a stub whose named function rejects (AC5, AC6).
    const breakModule = async (urlPart, source) => {
      await send('Network.setCacheDisabled', { cacheDisabled: true }); // so the page asks for the module and Fetch can answer
      await send('Fetch.enable', { patterns: [{ urlPattern: `*${urlPart}*`, requestStage: 'Request' }] });
      onPaused = (p) => { send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }], body: Buffer.from(source).toString('base64') }); };
    };
    const unbreak = async () => { onPaused = null; await send('Fetch.disable'); await send('Network.setCacheDisabled', { cacheDisabled: false }); };

    // ---- set-up: a golfer made before #65 (no profile document), signed in on the page ----
    let uid = null;
    await step('set-up: an account made straight in the Auth emulator signs in; it has clubs and no handicap, and no users/{uid} document', async () => {
      const r = await (await fetch(SIGNUP_REST, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J({ email: legacyEmail, password, returnSecureToken: true }) })).json();
      uid = r.localId; if (!uid) throw new Error('could not create the account: ' + J(r));
      await signInPage(legacyEmail);
      await go('/club-setup.html'); await sleep(600); // profile.js needs profile-logic.js, which this page loads
      await ev(`(async () => { const p = await import('/assets/profile.js'); for (const [n, y] of [['Driver',250],['5 Iron',190],['7 Iron',150],['9 Iron',125],['Sand Wedge',80]]) await p.saveClub(${J(uid)}, n, y); })()`);
      await sleep(800);
      const doc = await serverProfile(uid);
      if (doc !== null) throw new Error('a users/{uid} document exists already: ' + J(doc));
      return 'five clubs saved, no profile document on the server';
    });
    for (const [page, ready] of [
      ['/dashboard.html', "/5 clubs/.test(document.querySelector('#bag-status').textContent)"],
      ['/club-setup.html', "document.querySelectorAll('#bag-list li').length === 5"],
      ['/short-game.html', "document.querySelectorAll('#green-map *').length > 3"],
      ['/recommend.html', "!document.querySelector('#question-flow').hidden"],
    ]) { await go(page); await waitFor(ready, `${page} to finish loading online`, 20000); await sleep(600); } // the golfer has been here online

    // ---- AC1, AC3, AC8: no handicap ever saved, no signal ----
    await setOffline(true); await sleep(2000);
    let mark = appErrors().length;
    await step('AC1 no handicap, no signal: recommend.html shows its form within 2 s and 150 yards from the fairway recommends the 7 Iron', async () => {
      const ms = await timedOpen('/recommend.html', FORM); // from the start of the navigation, not from when the page finished loading
      if (ms === null) throw new Error(`form after: never (15 s); the page shows "${(await shown())}"; errors: ${J(errorsFrom(mark))}`);
      if (ms > 2000) throw new Error(`form after ${ms} ms, over the 2000 ms limit`);
      await recommend(150, 'fairway');
      await waitFor("!document.querySelector('#result').hidden", 'a result', 3000);
      const club = await text('#result-club');
      if (club !== '7 Iron') throw new Error(`recommended "${club}"`);
      if (errorsFrom(mark).length) throw new Error('uncaught: ' + J(errorsFrom(mark)));
      return `form after ${ms} ms from the start of the navigation (page load event at ${lastLoad} ms), "${club}", no uncaught error`;
    });
    await step('AC3 no profile document, no signal: getProfile resolves handicap null and the five cached clubs', async () => {
      const r = await ev(`(async () => { try { const p = await import('/assets/profile.js'); const x = await p.getProfile(${J(uid)}); return { handicap: x.handicap, clubs: x.clubs.length }; } catch (e) { return { error: String(e.message) }; } })()`);
      if (r.error || r.handicap !== null || r.clubs !== 5) throw new Error(J(r));
      return J(r);
    });
    for (const [page, ready] of [
      ['/club-setup.html', "document.querySelectorAll('#bag-list li').length === 5"],
      ['/dashboard.html', "/5 clubs/.test(document.querySelector('#bag-status').textContent)"],
      ['/short-game.html', "document.querySelectorAll('#green-map *').length > 3"],
    ]) {
      await step(`AC8 no handicap, no signal: ${page.slice(1)} loads with no uncaught error`, async () => {
        const m = appErrors().length;
        const ms = await timedOpen(page, ready, 6000);
        if (ms === null) { const e = new Error('content after: never (6 s)'); throw new Error(`${e.message}; the page shows "${(await shown()).slice(0, 120)}"; errors: ${J(errorsFrom(m))}; pages and scripts the browser could not load: ${J(failedLoads.slice(-6))}`); }
        if (errorsFrom(m).length) throw new Error('uncaught: ' + J(errorsFrom(m)));
        return `content after ${ms} ms from the start of the navigation, no uncaught error`;
      });
    }

    // ---- AC2: a handicap saved, no signal ----
    await setOffline(false); await sleep(800);
    await go('/club-setup.html'); await waitFor("document.querySelectorAll('#bag-list li').length > 0", 'bag'); await sleep(400);
    await ev(`(async () => { const p = await import('/assets/profile.js'); await p.saveHandicap(${J(uid)}, 12.4); })()`);
    const hgot = await eventually(async () => { const v = await serverHandicap(uid); return { ok: v === 12.4, v }; }, 30000);
    if (!hgot.ok) throw new Error('set-up: the handicap did not reach the server: ' + hgot.v);
    await go('/recommend.html'); await sleep(900);
    await setOffline(true); await sleep(2000);
    await step('AC2 a handicap saved, no signal: recommend.html shows its form and recommends as before', async () => {
      const m = appErrors().length;
      const ms = await timedOpen('/recommend.html', FORM);
      if (ms === null) throw new Error(`form after: never (15 s); the page shows "${(await shown())}"`);
      await recommend(150, 'fairway'); await waitFor("!document.querySelector('#result').hidden", 'a result', 3000);
      const club = await text('#result-club');
      if (club !== '7 Iron' || errorsFrom(m).length || ms > 5000) throw new Error(`club="${club}" form after ${ms} ms (limit 5000) errors=${J(errorsFrom(m))}`);
      return `form after ${ms} ms from the start of the navigation (page load event at ${lastLoad} ms), "${club}", no uncaught error`;
    });
    await setOffline(false); await sleep(800);

    // ---- AC5: getProfile fails ----
    await step('AC5 getProfile fails: the form still shows with "Couldn\'t load your bag.", and Get recommendation repeats it instead of answering', async () => {
      await breakModule('/assets/profile.js', "export async function getProfile() { throw new Error('stubbed: the profile cannot be read'); }");
      const m = appErrors().length;
      const formMs = await timedOpen('/recommend.html', FORM, 10000); await sleep(500);
      const formShown = await visible('#question-flow');
      const msg = squash(await text('#load-error'));
      await recommend(150, 'fairway'); await sleep(500);
      const after = { result: await visible('#result'), msg: squash(await text('#load-error')), ask: squash(await text('#ask-error')), body: (await shown()) };
      await unbreak();
      if (formMs === null) throw new Error('form after: never (10 s)');
      if (!formShown || !/Couldn't load your bag\./.test(msg) || after.result || !/Couldn't load your bag\./.test(after.msg + ' ' + after.ask) || /No club fits|Your bag is empty/.test(after.body)) throw new Error(`form=${formShown} message="${msg}" after=${J(after)}`);
      if (errorsFrom(m).length) throw new Error('uncaught: ' + J(errorsFrom(m)));
      return `form after ${formMs} ms from the start of the navigation, "${msg}", no answer given, no uncaught error`;
    });

    // ---- AC6: the active round cannot be read ----
    await step('AC6 the active round cannot be read: the form still shows, without the scorecard prefill', async () => {
      await ev(`(async () => { const r = await import('/assets/rounds.js'); const d = (await r.getCourses()).find((c) => /drumlins/i.test(c.name)); await r.startRound(${J(uid)}, d.id, 1); })()`);
      const rgot = await eventually(async () => { const x = await (await fetch(`${FS_REST}/users/${uid}/rounds`, { headers: ADMIN })).json(); return { ok: (x.documents || []).length === 1 }; }, 30000);
      if (!rgot.ok) throw new Error('set-up: the round did not reach the server');
      await go('/recommend.html');
      await waitFor("document.querySelector('#distance').value !== ''", 'the scorecard prefill', 10000).catch(() => {});
      const prefilled = await ev("document.querySelector('#distance').value"); // with the round readable, the tee yardage is prefilled
      if (!prefilled) throw new Error('set-up problem: the scorecard prefill did not appear with the round readable');
      await breakModule('/assets/rounds.js', "export async function getActiveRound() { throw new Error('stubbed: the round cannot be read'); }\nexport async function getCourses() { return []; }");
      const m = appErrors().length;
      const formMs = await timedOpen('/recommend.html', FORM, 10000); await sleep(1500); // time for a prefill to show, if one were going to
      const state = { form: await visible('#question-flow'), distance: await ev("document.querySelector('#distance').value"), hint: await visible('#distance-hint') };
      await unbreak();
      if (!state.form || state.distance !== '' || state.hint) throw new Error(`form after ${formMs === null ? 'never (10 s)' : formMs + ' ms'}; ${J(state)}`);
      if (errorsFrom(m).length) throw new Error('uncaught: ' + J(errorsFrom(m)));
      return `form after ${formMs} ms from the start of the navigation, distance empty, no hint (it was "${prefilled}" with the round readable)`;
    });

    // ---- AC4 and AC7: a new account, made on the sign-up page ----
    await step('AC4 createProfile never overwrites a handicap: with a handicap of 12.4 saved, calling it keeps 12.4 and adds a creation time', async () => {
      await go('/dashboard.html'); await sleep(500);
      const r = await ev(`(async () => { try { const p = await import('/assets/profile.js'); await p.createProfile(${J(uid)}); return 'ok'; } catch (e) { return 'error: ' + e.message; } })()`);
      let doc = null;
      for (let i = 0; i < 40; i++) { doc = await serverProfile(uid); if (doc && doc.createdAt) break; await sleep(500); }
      const h = doc && doc.handicap && Number(Object.values(doc.handicap)[0]);
      if (r !== 'ok' || h !== 12.4 || !doc.createdAt) throw new Error(`createProfile: ${r}; server document: ${J(doc)}`);
      return `handicap ${h} kept, createdAt added`;
    });
    await ev("import('/assets/auth.js').then((a) => a.signOut())").catch(() => {}); await sleep(1200);
    let newUid = null;
    await step('AC4 a new account made on the sign-up page: users/{uid} exists on the server with a creation time and no handicap', async () => {
      await go('/index.html'); await sleep(400);
      await ev("document.querySelector('#mode-toggle').click()"); await sleep(150);
      await setValue('#email', newEmail); await setValue('#password', password);
      await ev("document.querySelector('#submit-button').click()");
      await waitFor("location.pathname.endsWith('club-setup.html')", 'club setup', 20000);
      newUid = (((await (await fetch(AUTH_REST, { headers: ADMIN })).json()).users || []).find((a) => a.email === newEmail) || {}).localId;
      // The write is saved on the device and may reach the server a moment after the redirect, so poll for it
      // like the other steps do instead of pausing a fixed time.
      const got = await eventually(async () => { const d = await serverProfile(newUid); return { ok: Boolean(d && d.createdAt), d }; }, 30000);
      const doc = got.d;
      if (!doc || !doc.createdAt || doc.handicap) throw new Error(`server document after 30 s: ${J(doc)}`);
      return `users/{uid} has createdAt and no handicap: ${J(Object.keys(doc))}`;
    });
    await step('AC7 a golfer with a really empty bag, online: recommend.html says "Your bag is empty" with the link to club setup', async () => {
      const ms = await timedOpen('/recommend.html', "!document.querySelector('#empty-bag').hidden", 10000); await sleep(800);
      const shown = await visible('#empty-bag'), form = await visible('#question-flow'), msg = squash(await text('#load-error'));
      const link = await ev("!!document.querySelector('#empty-bag a[href=\"club-setup.html\"]')");
      if (!shown || form || !link || msg) throw new Error(`empty-bag message after ${ms === null ? 'never (10 s)' : ms + ' ms'}; emptyBag=${shown} form=${form} link=${link} loadError="${msg}"`);
      return `empty-bag message after ${ms} ms from the start of the navigation, link shown, no load-error line`;
    });
    check('no uncaught error anywhere in the online and offline steps above', appErrors().length === 0, appErrors().length ? J(appErrors()) : 'none');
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

  for (const r of results) console.log(`${r.at}  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.note ? `\n      ${r.note}` : ''}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} of ${results.length} passed`);
  process.exit(failed ? 1 : 0);
}

main();
