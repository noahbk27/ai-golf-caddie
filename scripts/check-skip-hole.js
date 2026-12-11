#!/usr/bin/env node
/**
 * Browser check for issue #88 (US08c): skip a hole without a score. Drives the real pages in
 * headless Chrome at 375 px against plain Firebase emulators, over the DevTools protocol.
 * Windows only, like the other end-to-end checks. Run:
 *
 *   npm run test:skip        (about two minutes: it starts the emulators)
 *
 * Numbered as in docs/backlog.md (US08c):
 *   AC1   nav row: Previous hole left, Next hole right, below Enter score; End round on its own row below
 *   AC2   Next hole asks "Skip hole N with no score?", Skip hole and Cancel on one line; Skip hole moves on
 *   AC3   Cancel changes nothing
 *   AC4   skipped holes add no strokes, par or "through N holes"; no score is written for them
 *   AC5   the hole page has no list of skipped holes
 *   AC6   Previous hole opens the full hole screen of the hole before (marker, every tool for that hole), to view, change
 *         or enter a score; the current hole stays put
 *   AC7   a blank score changes nothing (never deletes); Previous hole is hidden on the first hole
 *   AC8   Previous hole chains back to the start hole
 *   AC9   once every hole is scored or skipped, Next hole is gone
 *   AC10  skipping the last hole opens Round complete with the skipped holes; End round works with gaps
 *   AC11  history lists every hole on the course (also holes before the start hole), with a box to enter a score
 *   AC12  a blank score in history shows the message and keeps the old value
 *   AC13  a round with no skipped list (as every round saved before this) lands on the hole it always did
 *   AC14  a second tap while a skip is being saved, and a stale confirm, skip nothing extra
 *   AC15  skipping works with no signal and syncs after
 *   AC16  no horizontal scroll at 375 px on any of the pages
 *
 * It does not touch emulator-data: the emulators start plain. It refuses to start if an emulator
 * port is in use, and stops what it started, including the leftover Firestore emulator.
 * Exit codes: 0 all checks passed, 1 a check failed, 2 not run.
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
const DEBUG_PORT = 9364;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J = JSON.stringify;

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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'caddie-skip-check-'));
  const shots = fs.mkdtempSync(path.join(os.tmpdir(), 'caddie-skip-shots-'));
  const consoleErrors = [];
  let onPaused = null;
  try {
    const answers = async (url, init) => { try { return (await fetch(url, init)).status === 200; } catch { return false; } };
    let up = false;
    for (let i = 0; i < 120 && !up; i++) {
      await sleep(1000);
      up = (await answers(`${BASE}/index.html`)) && (await answers(`${FS_REST}/courses`, { headers: ADMIN })) && (await answers(AUTH_REST, { headers: ADMIN }));
    }
    if (up) await sleep(2000);
    check('emulators start (Hosting 5000, Firestore 8080, Auth 9099)', up);
    if (!up) throw new Error('the emulators did not start');
    spawnSync('node', ['scripts/seed-courses.js'], { cwd: ROOT, stdio: 'ignore' }); // Drumlins with its shapes, and the placeholder courses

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
    const text = (sel) => ev(`(document.querySelector(${J(sel)})?.textContent || '').trim()`);
    const setValue = (sel, v) => ev(`(() => { const e = document.querySelector(${J(sel)}); e.focus(); e.value = ${J(v)}; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); })()`);
    const appErrors = () => consoleErrors.filter((e) => !/Could not reach Cloud Firestore backend/.test(e));
    const step = async (name, fn) => { try { check(name, true, (await fn()) || ''); } catch (e) { check(name, false, e.message); } };
    const go = async (p) => {
      let before = 0; try { before = await ev('performance.timeOrigin'); } catch { /* no page yet */ }
      await send('Page.navigate', { url: BASE + p });
      await waitFor(`performance.timeOrigin !== ${before} && document.readyState === 'complete'`, `load ${p}`, 20000);
    };
    const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from(r.result.data, 'base64')); };
    const click = (sel) => ev(`document.querySelector(${J(sel)}).click()`);
    // Clicks something that loads another page and waits for the new page.
    const clickNav = async (sel) => {
      const before = await ev('performance.timeOrigin');
      await click(sel);
      await waitFor(`performance.timeOrigin !== ${before} && document.readyState === 'complete'`, `the page after ${sel}`, 20000);
    };
    const hole = async () => Number(await text('#hole-number'));
    const noSideways = async (label) => { const w = await ev('[document.documentElement.scrollWidth, window.innerWidth]'); if (w[0] > w[1]) throw new Error(`${label} scrolls sideways: ${w[0]} > ${w[1]}`); };
    const holePage = async () => { await go('/round.html'); await waitFor("document.querySelector('#hole-number')?.textContent.trim() !== '' && !!document.querySelector('#standing-line')", 'the hole page', 20000); await sleep(1200); };
    const scorePageReady = () => waitFor("document.querySelector('#hole-number').textContent.trim() !== ''", 'the score page');
    const openScore = async (query) => { await go(`/enter-score.html${query}`); await scorePageReady(); await sleep(400); };
    const standingText = async () => (await ev("document.querySelector('#standing-line').hidden")) ? '' : squash(await text('#standing-line'));
    const isHidden = (sel) => ev(`document.querySelector(${J(sel)}).hidden`);
    const box = (sel) => ev(`(() => { const r = document.querySelector(${J(sel)}).getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; })()`);
    // Skips the current hole through the page: Next hole, then Skip hole in the confirm.
    const skipThrough = async () => { await click('#next-hole'); await waitFor("!document.querySelector('#confirm-skip').hidden", 'the confirm'); await click('#skip-yes'); await sleep(1200); };
    // Scores the current hole on the score page, and waits for the hole page.
    const scoreCurrent = async (strokes) => {
      await clickNav('#score-link'); await scorePageReady();
      await setValue('#strokes', String(strokes));
      await clickNav('#save-score');
      await waitFor("document.querySelector('#hole-number')?.textContent.trim() !== ''", 'the hole page'); await sleep(1200);
    };
    // The round document and its score documents, read straight from the emulator.
    const serverRound = async (startHole) => {
      const docs = await (await fetch(`${FS_REST}/users/${uid}/rounds`, { headers: ADMIN })).json();
      const round = (docs.documents || []).filter((d) => d.fields.courseId?.stringValue === 'drumlins' && d.fields.startHole?.integerValue === String(startHole)).sort((a, b) => Number(b.fields.startedAt.integerValue) - Number(a.fields.startedAt.integerValue))[0];
      if (!round) throw new Error('round not found');
      const id = round.name.split('/').pop();
      const skipped = (round.fields.skipped?.arrayValue?.values || []).map((v) => Number(v.integerValue)).sort((a, b) => a - b);
      const scores = await (await fetch(`${FS_REST}/users/${uid}/rounds/${id}/scores`, { headers: ADMIN })).json();
      const scored = (scores.documents || []).map((d) => Number(d.name.split('/').pop())).sort((a, b) => a - b);
      return { id, skipped, scored, strokes: Object.fromEntries((scores.documents || []).map((d) => [Number(d.name.split('/').pop()), Number(d.fields.strokes.integerValue)])) };
    };

    const password = 'fairway-88'; // test-only, made-up
    const email = `skipcheck.${Date.now()}@example.com`; // made-up
    const signed = await (await fetch(SIGNUP_REST, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J({ email, password, returnSecureToken: true }) })).json();
    const uid = signed.localId;
    await go('/index.html'); await sleep(400);
    await setValue('#email', email); await setValue('#password', password);
    await click('#submit-button');
    await waitFor("!location.pathname.endsWith('index.html')", 'leave sign-in', 20000); await sleep(600);
    await go('/club-setup.html'); await sleep(600);
    await ev(`(async () => { const p = await import('/assets/profile.js'); for (const [n, y] of [['7 Iron',150],['Pitching Wedge',105],['Sand Wedge',85]]) await p.saveClub(${J(uid)}, n, y); })()`);
    await sleep(800);
    // Starts a round (ending any open one) from a page that loads round-logic.js, which rounds.js needs.
    const startRound = async (courseId, startHole) => {
      await go('/history.html'); await sleep(600);
      await ev(`(async () => { const m = await import('/assets/rounds.js'); try { await m.endRound(${J(uid)}); } catch { /* none open */ } await m.startRound(${J(uid)}, ${J(courseId)}, ${startHole}); })()`);
      await sleep(500);
    };

    // ---- AC13, AC7: a round with no skipped list is exactly as before; no Previous hole on the first hole ----
    await step('AC13 AC7 a round started at hole 7 with no skipped list opens on hole 7 with no Previous hole, and a score moves it to hole 8, which has one', async () => {
      await startRound('drumlins', 7);
      await holePage();
      if ((await hole()) !== 7) throw new Error(`opened on hole ${await hole()}`);
      if (!(await isHidden('#prev-hole'))) throw new Error('Previous hole is offered on the first hole');
      await scoreCurrent(5);
      if ((await hole()) !== 8) throw new Error(`after a score: hole ${await hole()}`);
      if (await isHidden('#prev-hole')) throw new Error('no Previous hole on hole 8');
      const href = await ev("document.querySelector('#prev-hole').getAttribute('href')");
      if (href !== 'round.html?hole=7') throw new Error(`Previous hole goes to ${href}`);
      return 'hole 7 (no Previous hole), then hole 8 (Previous hole -> hole 7)';
    });

    // ---- AC1, AC5, AC16: layout on the first hole ----
    await startRound('drumlins', 1);
    await holePage();
    await step('AC1 AC5 AC16 on the first hole Next hole is on the right below Enter score, End round has its own row, no skipped list, no sideways scroll', async () => {
      const [score, next, end] = [await box('#score-link'), await box('#next-hole'), await box('#end-round')];
      const vw = await ev('window.innerWidth');
      const problems = [];
      if (await isHidden('#next-hole')) problems.push('Next hole is hidden');
      if (!(await isHidden('#prev-hole'))) problems.push('Previous hole is offered on the first hole');
      if ((await text('#next-hole')) !== 'Next hole →') problems.push(`label "${await text('#next-hole')}"`);
      if (!(next.top > score.bottom)) problems.push('Next hole is not below Enter score');
      if (next.right < vw * 0.7) problems.push(`Next hole is not on the right (right edge ${Math.round(next.right)} of ${vw})`);
      if (!(end.top >= next.bottom - 4)) problems.push('End round is not on its own row below');
      if (await ev("!!document.querySelector('#skipped-list, #skipped')")) problems.push('a skipped list exists');
      await noSideways('hole page');
      await shot('hole-page-first-hole');
      if (problems.length) throw new Error(problems.join('; '));
      return `Next hole right edge ${Math.round(next.right)} of ${vw}; End round row below`;
    });

    // ---- score hole 1, then the confirm on hole 2 ----
    await scoreCurrent(5);
    await step('AC1 AC2 AC16 on hole 2 Previous hole is left and Next hole right on one row; the confirm asks "Skip hole 2 with no score?" with Skip hole and Cancel on one line', async () => {
      if ((await hole()) !== 2) throw new Error(`on hole ${await hole()}`);
      const [prev, next, end] = [await box('#prev-hole'), await box('#next-hole'), await box('#end-round')];
      const problems = [];
      if (await isHidden('#prev-hole')) problems.push('Previous hole is hidden on hole 2');
      if (!(prev.left < next.left)) problems.push('Previous hole is not left of Next hole');
      if (Math.abs(prev.top - next.top) > 14) problems.push(`not on one row: ${Math.round(prev.top)} vs ${Math.round(next.top)}`);
      if (!(end.top > next.bottom - 4)) problems.push('End round is not below the nav row');
      await shot('hole-page-nav');
      await click('#next-hole');
      const asked = squash(await text('#confirm-skip-text'));
      if (asked !== 'Skip hole 2 with no score?') problems.push(`asked "${asked}"`);
      const [q, yes, no] = [await box('#confirm-skip-text'), await box('#skip-yes'), await box('#skip-no')];
      if (Math.abs(yes.top - no.top) > 2) problems.push(`Skip hole and Cancel are on different lines: ${Math.round(yes.top)} vs ${Math.round(no.top)}`);
      if (!(yes.top >= q.bottom - 1)) problems.push('the question is not above the buttons');
      if (no.right > (await ev('window.innerWidth'))) problems.push('Cancel runs off the screen');
      await noSideways('the confirm'); await shot('confirm');
      if (problems.length) throw new Error(problems.join('; '));
      return 'one row; question above, buttons side by side';
    });
    await step('AC3 Cancel changes nothing: still hole 2, nothing skipped on the server', async () => {
      await click('#skip-no'); await sleep(500);
      if (!(await isHidden('#confirm-skip'))) throw new Error('the confirm is still showing');
      await holePage();
      const r = await serverRound(1);
      if ((await hole()) !== 2 || r.skipped.length) throw new Error(`hole ${await hole()}, skipped ${J(r.skipped)}`);
      return 'hole 2, nothing skipped';
    });
    await step('AC2 AC4 AC5 confirming moves to hole 3 with no list, the standing counts one hole, and no score is written for hole 2', async () => {
      await skipThrough(); await holePage();
      if ((await hole()) !== 3) throw new Error(`on hole ${await hole()}`);
      const s = await standingText();
      if (!/^5 strokes, [+-]?\d+ through 1 hole\.$/.test(s)) throw new Error(`standing "${s}"`);
      if (await ev("!!document.querySelector('#skipped-list, #skipped')")) throw new Error('a skipped list is on the page');
      const r = await serverRound(1);
      if (J(r.skipped) !== '[2]' || J(r.scored) !== '[1]') throw new Error(`skipped ${J(r.skipped)}, scored ${J(r.scored)}`);
      return `${s}; skipped [2], scores for hole 1 only`;
    });

    // ---- AC6, AC7, AC8: Previous hole opens the full hole screen ----
    await step('AC6 AC16 Previous hole opens hole 2 as a full hole screen: marker, Back to hole 3, every tool linked to hole 2, no Next hole', async () => {
      await clickNav('#prev-hole');
      await waitFor("document.querySelector('#hole-number')?.textContent.trim() === '2' && !!document.querySelector('#earlier-marker')", 'the hole 2 screen', 20000); await sleep(1200);
      const marker = squash(await text('#earlier-marker')); const back = squash(await text('#back-to-current'));
      const hrefs = await ev("['#tee-shot-link', '#approach-shot-link', '#short-game-link', '#putting-link', '#score-link'].map((s) => document.querySelector(s).getAttribute('href'))");
      const problems = [];
      if (marker !== 'Playing hole 2 · You were on hole 3 Back to hole 3') problems.push(`marker "${marker}"`);
      if (back !== 'Back to hole 3') problems.push(`back link "${back}"`);
      if (J(hrefs) !== J(['recommend.html?hole=2', 'recommend.html?shot=approach&hole=2', 'short-game.html?hole=2', 'putting.html?hole=2', 'enter-score.html?hole=2'])) problems.push(`links ${J(hrefs)}`);
      if (!(await isHidden('#next-hole'))) problems.push('Next hole is offered on an earlier hole');
      if (await isHidden('#prev-hole')) problems.push('Previous hole is hidden on hole 2');
      await noSideways('an earlier hole screen'); await shot('earlier-hole-screen');
      if (problems.length) throw new Error(problems.join('; '));
      return marker;
    });
    await step('AC6 the tools use hole 2: Recommend a club says hole 2 and its 400 yards, Short game draws hole 2, Read the green and each tool carry the marker and go back to hole 2', async () => {
      await go('/recommend.html?hole=2'); await waitFor("!document.querySelector('#distance-hint')?.hidden", 'the yardage hint', 20000); await sleep(300);
      const hint = squash(await text('#distance-hint'));
      if (!/^Hole 2: 400 yards/.test(hint)) throw new Error(`recommend hint "${hint}"`);
      if (!/^Playing hole 2/.test(squash(await text('#earlier-marker')))) throw new Error('no marker on Recommend a club');
      if ((await ev("document.querySelector('#back-to-hole').getAttribute('href')")) !== 'round.html?hole=2') throw new Error('Recommend a club goes back to the wrong hole');
      await noSideways('Recommend a club');
      await go('/short-game.html?hole=2'); await waitFor("document.querySelectorAll('#green-map *').length > 3 && document.querySelector('#map-legend').textContent.trim() !== ''", 'the map', 20000); await sleep(300);
      const legend = squash(await text('#map-legend'));
      if (!/^Drumlins, hole 2 · /.test(legend)) throw new Error(`short game legend "${legend}"`);
      if (!/^Playing hole 2/.test(squash(await text('#earlier-marker')))) throw new Error('no marker on Short game');
      if ((await ev("document.querySelector('#back-to-hole').getAttribute('href')")) !== 'round.html?hole=2') throw new Error('Short game goes back to the wrong hole');
      await noSideways('Short game');
      await go('/putting.html?hole=2'); await waitFor("!!document.querySelector('#earlier-marker')", 'the putting marker', 20000);
      if ((await ev("document.querySelector('#back-to-hole').getAttribute('href')")) !== 'round.html?hole=2') throw new Error('Read the green goes back to the wrong hole');
      await noSideways('Read the green');
      await clickNav('#back-to-hole');
      await waitFor("document.querySelector('#hole-number')?.textContent.trim() === '2'", 'hole 2 again', 20000);
      // the current hole is still 3
      await go('/round.html'); await waitFor("document.querySelector('#hole-number')?.textContent.trim() !== ''", 'the hole page'); await sleep(800);
      if ((await hole()) !== 3 || !!(await ev("!!document.querySelector('#earlier-marker')"))) throw new Error(`current hole is ${await hole()}`);
      return `${hint}; ${legend}`;
    });
    await step('AC6 AC7 Enter score for hole 2: marker on the score page, a blank score is refused and writes nothing, a score returns to hole 3 and counts', async () => {
      await go('/round.html?hole=2'); await waitFor("document.querySelector('#hole-number')?.textContent.trim() === '2'", 'the hole 2 screen'); await sleep(800);
      await clickNav('#score-link'); await scorePageReady(); await sleep(400);
      if ((await hole()) !== 2) throw new Error(`opened hole ${await hole()}`);
      if (!/^Playing hole 2 · You were on hole 3/.test(squash(await text('#earlier-marker')))) throw new Error('no marker on the score page');
      if ((await ev("document.querySelector('#strokes').value")) !== '') throw new Error('the box is not blank');
      await noSideways('score page for an earlier hole'); await shot('previous-hole-score');
      await click('#save-score'); await sleep(600);
      const msg = squash(await text('#score-error'));
      if (msg !== 'Enter your score as a whole number') throw new Error(`message "${msg}"`);
      let r = await serverRound(1);
      if (J(r.scored) !== '[1]' || J(r.skipped) !== '[2]') throw new Error(`scored ${J(r.scored)}, skipped ${J(r.skipped)}`);
      await setValue('#strokes', '6'); await clickNav('#save-score');
      await waitFor("document.querySelector('#hole-number')?.textContent.trim() !== ''", 'the hole page'); await sleep(1200);
      const s = await standingText();
      if ((await hole()) !== 3 || (await ev("!!document.querySelector('#earlier-marker')"))) throw new Error(`landed on hole ${await hole()}`);
      if (!/^11 strokes, [+-]?\d+ through 2 holes\.$/.test(s)) throw new Error(`standing "${s}"`);
      return `back on hole 3; ${s}`;
    });
    await step('AC8 the chain goes on: hole 2 screen, then hole 1 screen (score shown), where Previous hole is gone; Back to hole 3 returns', async () => {
      await clickNav('#prev-hole'); await waitFor("document.querySelector('#hole-number')?.textContent.trim() === '2'", 'hole 2'); await sleep(900);
      if (await isHidden('#prev-hole')) throw new Error('no Previous hole on hole 2');
      await clickNav('#prev-hole'); await waitFor("document.querySelector('#hole-number')?.textContent.trim() === '1'", 'hole 1'); await sleep(900);
      const marker = squash(await text('#earlier-marker'));
      if (!/^Playing hole 1 · You were on hole 3/.test(marker)) throw new Error(`marker "${marker}"`);
      if (!(await isHidden('#prev-hole'))) throw new Error('Previous hole is offered on the start hole');
      await clickNav('#score-link'); await scorePageReady(); await sleep(400);
      const shown = await ev("document.querySelector('#strokes').value");
      if (shown !== '5') throw new Error(`hole 1 shows "${shown}"`);
      await go('/round.html?hole=1'); await waitFor("document.querySelector('#hole-number')?.textContent.trim() === '1'", 'hole 1'); await sleep(600);
      await clickNav('#back-to-current'); await waitFor("document.querySelector('#hole-number')?.textContent.trim() === '3'", 'hole 3', 20000);
      return 'hole 1 shows 5; Previous hole gone; Back to hole 3 works';
    });
    await step('AC6 AC7 a scored hole can be changed from its screen, and a blank score keeps the old value (never deletes)', async () => {
      await go('/round.html?hole=2'); await waitFor("document.querySelector('#hole-number')?.textContent.trim() === '2'", 'hole 2'); await sleep(800);
      await clickNav('#score-link'); await scorePageReady(); await sleep(400);
      if ((await ev("document.querySelector('#strokes').value")) !== '6') throw new Error('hole 2 does not show 6');
      await setValue('#strokes', ''); await click('#save-score'); await sleep(600);
      if (squash(await text('#score-error')) !== 'Enter your score as a whole number') throw new Error('no message for a blank score');
      let r = await serverRound(1);
      if (r.strokes[2] !== 6) throw new Error(`blank save changed hole 2 to ${r.strokes[2]}`);
      await setValue('#strokes', '4'); await clickNav('#save-score');
      await waitFor("document.querySelector('#hole-number')?.textContent.trim() !== ''", 'the hole page'); await sleep(1200);
      r = await serverRound(1);
      const s = await standingText();
      if (r.strokes[2] !== 4 || !/^9 strokes, [+-]?\d+ through 2 holes\.$/.test(s)) throw new Error(`hole 2 is ${r.strokes[2]}; standing "${s}"`);
      return `hole 2 changed to 4; ${s}`;
    });

    // ---- keep playing: hole 3 scored, hole 4 skipped; then AC15 with no signal ----
    await scoreCurrent(4);
    await skipThrough(); await holePage();
    await step('AC4 holes 1, 2 and 3 are scored and hole 4 is skipped: standing is 13 strokes through 3 holes, current hole 5', async () => {
      const s = await standingText();
      if ((await hole()) !== 5) throw new Error(`on hole ${await hole()}`);
      if (!/^13 strokes, [+-]?\d+ through 3 holes\.$/.test(s)) throw new Error(`standing "${s}"`);
      return s;
    });
    await step('AC15 with no signal, skipping hole 5 still moves to hole 6, Previous hole still works, and the skip reaches the server when the signal is back', async () => {
      await setOffline(true); await sleep(1200);
      try {
        await skipThrough();
        await waitFor("document.querySelector('#hole-number').textContent.trim() === '6'", 'hole 6 offline', 40000);
        if (await isHidden('#prev-hole')) throw new Error('no Previous hole offline');
      } finally { await setOffline(false); }
      await sleep(3000);
      const r = await serverRound(1);
      if (J(r.skipped) !== '[2,4,5]') throw new Error(`server skipped list ${J(r.skipped)}`); // hole 2 stays in the list after it was scored later: the score wins
      return 'server has skipped [2,4,5] (hole 2 was scored later; the score wins)';
    });

    // ---- AC14: two taps in the gap while a skip is saved, and a stale confirm ----
    await step('AC14 a second tap on Next hole while a slow skip is being saved does nothing, and only one hole is skipped', async () => {
      await startRound('drumlins', 1);
      await send('Network.setCacheDisabled', { cacheDisabled: true });
      const original = await (await fetch(`${BASE}/assets/rounds.js`)).text();
      const slow = original.replace('export function skipHole(uid, roundId, hole) {', 'export async function skipHole(uid, roundId, hole) {\n  await new Promise((r) => setTimeout(r, 3000));');
      if (slow === original) throw new Error('could not slow down skipHole for the test');
      await send('Fetch.enable', { patterns: [{ urlPattern: '*assets/rounds.js*', requestStage: 'Request' }] });
      onPaused = (p) => { send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }], body: Buffer.from(slow).toString('base64') }); };
      try {
        await holePage();
        await click('#next-hole'); await click('#skip-yes'); await sleep(400);
        const locked = await ev("document.querySelector('#next-hole').disabled");
        await ev("document.querySelector('#next-hole').click()"); await sleep(200);
        const confirmShown = !(await isHidden('#confirm-skip'));
        if (!locked || confirmShown) throw new Error(`Next hole disabled: ${locked}, a second confirm opened: ${confirmShown}`);
        await waitFor("document.querySelector('#hole-number').textContent.trim() === '2'", 'hole 2', 30000); await sleep(800);
        const r = await serverRound(1);
        if (J(r.skipped) !== '[1]') throw new Error(`skipped ${J(r.skipped)}`);
        if ((await hole()) !== 2) throw new Error(`on hole ${await hole()}`);
      } finally { onPaused = null; await send('Fetch.disable'); await send('Network.setCacheDisabled', { cacheDisabled: false }); }
      return 'Next hole locked during the save; skipped [1]; now on hole 2';
    });
    await step('AC14 a confirm left open while the hole changes elsewhere skips nothing: it asked about hole 2, hole 2 was skipped in the meantime, so hole 3 is not skipped', async () => {
      await holePage();
      await click('#next-hole'); // the confirm now asks about hole 2
      if (squash(await text('#confirm-skip-text')) !== 'Skip hole 2 with no score?') throw new Error('the confirm did not ask about hole 2');
      const r0 = await serverRound(1);
      await ev(`(async () => { const m = await import('/assets/rounds.js'); await m.skipHole(${J(uid)}, ${J(r0.id)}, 2); })()`); // as if another tab skipped it
      await sleep(800);
      await click('#skip-yes'); await sleep(2000);
      const r = await serverRound(1);
      if (J(r.skipped) !== '[1,2]') throw new Error(`skipped ${J(r.skipped)}: the stale confirm skipped another hole`);
      if ((await hole()) !== 3) throw new Error(`on hole ${await hole()}`);
      return 'skipped [1,2]; on hole 3';
    });

    // ---- AC9, AC10: the end of the round (start at 17) ----
    await startRound('drumlins', 17);
    await holePage();
    await scoreCurrent(5);
    await step('AC10 skipping the last hole opens Round complete: total through 1 hole, hole 18 listed, End round there', async () => {
      if ((await hole()) !== 18) throw new Error(`on hole ${await hole()}`);
      if (await isHidden('#prev-hole')) throw new Error('no Previous hole on hole 18');
      await click('#next-hole'); await click('#skip-yes');
      await waitFor("location.pathname.endsWith('enter-score.html')", 'the Round complete page', 20000);
      await waitFor("!document.querySelector('#round-complete').hidden", 'Round complete');
      const strokes = squash(await text('#final-strokes')); const standing = squash(await text('#final-standing'));
      const list = await ev("[...document.querySelectorAll('#complete-skipped-list li')].map((li) => li.textContent.replace(/\\s+/g, ' ').trim())");
      if (strokes !== '5 strokes' || !/through 1 hole\.$/.test(standing)) throw new Error(`${strokes} / ${standing}`);
      if (J(list) !== J(['Hole 18 · Enter score'])) throw new Error(`list ${J(list)}`);
      await noSideways('Round complete'); await shot('round-complete');
      return `${strokes}; ${standing}; ${list[0]}`;
    });
    await step('AC10 scoring hole 18 from the Round complete list: the link is styled like the app\'s other links, and saving returns to Round complete with the total updated and hole 18 off the list', async () => {
      await go('/enter-score.html'); await waitFor("!document.querySelector('#round-complete').hidden", 'Round complete'); await sleep(500);
      const colours = await ev("(() => { const l = document.querySelector('#complete-skipped-list a'); const ref = document.querySelector('#back-to-hole'); const c = (e) => getComputedStyle(e); return { link: c(l).color, ref: c(ref).color, weight: c(l).fontWeight, refWeight: c(ref).fontWeight, underline: c(l).textDecorationLine }; })()");
      if (colours.link !== colours.ref || colours.weight !== colours.refWeight || colours.link === 'rgb(0, 0, 238)') throw new Error(`link style ${J(colours)}`);
      await clickNav('#complete-skipped-list a'); await scorePageReady(); await sleep(400);
      if ((await hole()) !== 18) throw new Error(`opened hole ${await hole()}`);
      if (!/from=complete/.test(await ev('location.search'))) throw new Error('the link does not say it came from Round complete');
      await setValue('#strokes', '4'); await click('#save-score');
      await waitFor("!document.querySelector('#round-complete').hidden", 'Round complete again', 20000); await sleep(500);
      const strokes = squash(await text('#final-strokes')); const standing = squash(await text('#final-standing'));
      const listHidden = await ev("document.querySelector('#complete-skipped').hidden");
      const formHidden = await ev("document.querySelector('#score-form').hidden");
      if (strokes !== '9 strokes' || !/through 2 holes\.$/.test(standing) || !listHidden || !formHidden) throw new Error(`${strokes} / ${standing}; list hidden ${listHidden}; form hidden ${formHidden}`);
      await noSideways('Round complete'); await shot('round-complete-after');
      return `${strokes}; ${standing}; list empty`;
    });
    await step('AC9 on the hole page of a complete round Next hole is not offered, Previous hole is, and the skipped hole 18 can still be scored from the list', async () => {
      await holePage();
      if (!(await isHidden('#next-hole'))) throw new Error('Next hole is offered');
      if (await isHidden('#prev-hole')) throw new Error('Previous hole is hidden');
      return 'Next hole hidden; Previous hole offered';
    });
    await step('AC10 End round works with a gap: no confirm, the dashboard opens', async () => {
      await clickNav('#end-round');
      if (!(await ev("location.pathname.endsWith('dashboard.html')"))) throw new Error(`at ${await ev('location.pathname')}`);
      return 'dashboard';
    });

    // ---- AC11, AC12, AC4: history ----
    await step('AC11 AC4 the history list counts the scored holes only, and the detail lists all 18 holes, holes before the start hole included', async () => {
      await go('/history.html'); await waitFor("document.querySelectorAll('#rounds li').length > 0", 'the rounds list', 20000);
      const rows = await ev("[...document.querySelectorAll('#rounds li')].map((li) => li.textContent.replace(/\\s+/g, ' ').trim())");
      if (!/ 2 holes/.test(rows[0])) throw new Error(`list row "${rows[0]}"`);
      await click('#rounds li button'); await sleep(500);
      const n = await ev("document.querySelectorAll('#holes li').length");
      const boxes = await ev("document.querySelectorAll('#holes li input').length");
      const blank = await ev("[...document.querySelectorAll('#holes li input')].filter((i) => i.value === '').length");
      const summary = squash(await text('#detail-summary'));
      if (n !== 18 || boxes !== 18 || blank !== 16) throw new Error(`${n} rows, ${boxes} boxes, ${blank} blank`);
      if (!/9 strokes, [+-]?\d+ through 2 holes\.$/.test(summary)) throw new Error(`summary "${summary}"`);
      const hole1 = squash(await ev("document.querySelectorAll('#holes li')[0].textContent"));
      if (!/^Hole 1/.test(hole1) || !/No score/.test(hole1)) throw new Error(`hole 1 row "${hole1}"`);
      await noSideways('history detail'); await shot('history-detail');
      return `${n} rows, ${blank} without a score; ${summary}`;
    });
    await step('AC12 a blank score in history shows "Enter your score as a whole number" and keeps the old value', async () => {
      await ev("(() => { const li = document.querySelectorAll('#holes li')[16]; li.querySelector('input').value = ''; li.querySelector('button').click(); })()");
      await sleep(600);
      const msg = squash(await text('#edit-error'));
      const kept = await ev("document.querySelectorAll('#holes li')[16].querySelector('input').value");
      if (msg !== 'Enter your score as a whole number' || kept !== '5') throw new Error(`message "${msg}", hole 17 shows "${kept}"`);
      return `${msg}; hole 17 still 5`;
    });
    await step('AC11 AC4 adding scores in history (holes 1 and 3, both before the start hole) counts them: through 4 holes, 18 strokes', async () => {
      for (const [h, v] of [[1, '4'], [3, '5']]) {
        await ev(`(() => { const li = document.querySelectorAll('#holes li')[${h - 1}]; li.querySelector('input').value = ${J(v)}; li.querySelector('button').click(); })()`);
        await sleep(700);
      }
      const summary = squash(await text('#detail-summary'));
      if (!/18 strokes, [+-]?\d+ through 4 holes\.$/.test(summary)) throw new Error(`summary "${summary}"`);
      const noScore = await ev("[...document.querySelectorAll('#holes li')].filter((li) => /No score/.test(li.textContent)).length");
      if (noScore !== 14) throw new Error(`${noScore} holes still say No score`);
      return summary;
    });
    await step('AC16 no sideways scroll on the history list', async () => {
      await go('/history.html'); await waitFor("document.querySelectorAll('#rounds li').length > 0", 'the rounds list');
      await noSideways('history list');
      return 'ok';
    });
    check('no uncaught error anywhere in the steps above', appErrors().length === 0, appErrors().length ? J(appErrors()) : 'none');
    ws.close();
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
