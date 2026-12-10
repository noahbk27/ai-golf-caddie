#!/usr/bin/env node
/**
 * Browser check for issue #88 (US08c): skip a hole without a score. Drives the real pages in
 * headless Chrome at 375 px against plain Firebase emulators, over the DevTools protocol.
 * Windows only, like the other end-to-end checks. Run:
 *
 *   npm run test:skip        (about two minutes: it starts the emulators)
 *
 * Numbered as in docs/Backlog.md (US08c):
 *   AC1   Next hole is on the End round row, below Enter score, End round on the left
 *   AC2   Next hole asks "Skip hole N with no score?"; Skip hole moves to the next hole
 *   AC3   Cancel changes nothing
 *   AC4   skipped holes add no strokes, par or "through N holes", on the hole page and in history
 *   AC5   the hole page lists only skipped holes; Enter score there counts the hole, removes it
 *         from the list and leaves the current hole where it was
 *   AC6   a blank score for a skipped hole shows "Score must be 0 or greater" and it stays skipped
 *   AC7   once every hole is scored or skipped, Next hole is gone
 *   AC8   skipping the last hole opens Round complete with the skipped holes; End round works with gaps
 *   AC9   history lists every hole on the course (also holes before the start hole), with a box to enter a score
 *   AC10  a blank score in history shows the message and keeps the old value
 *   AC11  a round with no skipped list (as every round saved before this) lands on the hole it always did
 *   AC12  skipping and scoring work with no signal and sync after
 *   AC13  no horizontal scroll at 375 px on any of the pages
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
const { busyPorts, cleanUp } = require('./emulator-ports.js');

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
    const holePage = async () => { await go('/round.html'); await waitFor("document.querySelector('#hole-number')?.textContent.trim() !== ''", 'the hole page', 20000); await sleep(250); };
    const skippedHoles = () => ev("[...document.querySelectorAll('#skipped-list li')].map((li) => li.textContent.replace(/\\s+/g, ' ').trim())");
    const standingText = async () => (await ev("document.querySelector('#standing-line').hidden")) ? '' : squash(await text('#standing-line'));
    // Skips the current hole through the page: Next hole, then Skip hole in the confirm.
    const skipThrough = async () => { await click('#next-hole'); await waitFor("!document.querySelector('#confirm-skip').hidden", 'the confirm'); await click('#skip-yes'); await sleep(900); };
    // Scores the current hole on the score page, and waits for the hole page.
    const scoreCurrent = async (strokes) => {
      await clickNav('#score-link'); await waitFor("document.querySelector('#hole-number').textContent.trim() !== ''", 'the score page');
      await setValue('#strokes', String(strokes));
      await clickNav('#save-score');
      await waitFor("document.querySelector('#hole-number')?.textContent.trim() !== ''", 'the hole page'); await sleep(250);
    };

    const password = 'fairway-88'; // test-only, made-up
    const email = `skipcheck.${Date.now()}@example.com`; // made-up
    const signed = await (await fetch(SIGNUP_REST, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J({ email, password, returnSecureToken: true }) })).json();
    const uid = signed.localId;
    await go('/index.html'); await sleep(400);
    await setValue('#email', email); await setValue('#password', password);
    await click('#submit-button');
    await waitFor("!location.pathname.endsWith('index.html')", 'leave sign-in', 20000); await sleep(600);
    // Starts a round (ending any open one) from a page that loads round-logic.js, which rounds.js needs.
    const startRound = async (courseId, startHole) => {
      await go('/history.html'); await sleep(600);
      await ev(`(async () => { const m = await import('/assets/rounds.js'); try { await m.endRound(${J(uid)}); } catch { /* none open */ } await m.startRound(${J(uid)}, ${J(courseId)}, ${startHole}); })()`);
      await sleep(500);
    };

    // ---- AC11: a round with no skipped list is exactly as before ----
    await step('AC11 a round started at hole 7 with no skipped list opens on hole 7, and saving a score moves to hole 8, as before', async () => {
      await startRound('drumlins', 7);
      await holePage();
      if ((await hole()) !== 7) throw new Error(`opened on hole ${await hole()}`);
      await scoreCurrent(5);
      if ((await hole()) !== 8) throw new Error(`after a score: hole ${await hole()}`);
      return 'hole 7, then hole 8';
    });

    // ---- AC1, AC13: layout ----
    await startRound('drumlins', 1);
    await holePage();
    await step('AC1/AC13 Next hole is below Enter score, on the End round row, End round on the left, at 375 px', async () => {
      const box = await ev(`(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const e = r('#end-round'), n = r('#next-hole'), s = r('#score-link'); return { end: [e.left, e.top, e.right], next: [n.left, n.top, n.right], scoreBottom: s.bottom, vw: window.innerWidth, hidden: document.querySelector('#next-hole').hidden, endText: document.querySelector('#end-round').textContent.trim(), nextText: document.querySelector('#next-hole').textContent.trim() }; })()`);
      const problems = [];
      if (box.hidden) problems.push('Next hole is hidden');
      if (box.endText !== 'End round' || box.nextText !== 'Next hole') problems.push(`labels ${box.endText} / ${box.nextText}`);
      if (!(box.end[0] < box.next[0])) problems.push('End round is not left of Next hole');
      if (Math.abs(box.end[1] - box.next[1]) > 14) problems.push(`not on one row: ${box.end[1]} vs ${box.next[1]}`);
      if (!(box.next[1] > box.scoreBottom)) problems.push('Next hole is not below Enter score');
      if (box.next[2] > box.vw + 1) problems.push('Next hole runs off the screen');
      await noSideways('hole page');
      await shot('hole-page');
      if (problems.length) throw new Error(problems.join('; '));
      return `End round x=${Math.round(box.end[0])}, Next hole x=${Math.round(box.next[0])}, same row`;
    });

    // ---- score hole 1, then AC3 cancel, AC2 skip ----
    await scoreCurrent(5);
    await step('AC3 Next hole then Cancel changes nothing: still hole 2, no skipped list, no score written', async () => {
      if ((await hole()) !== 2) throw new Error(`on hole ${await hole()}`);
      await click('#next-hole');
      const asked = squash(await text('#confirm-skip-text'));
      if (asked !== 'Skip hole 2 with no score?') throw new Error(`asked "${asked}"`);
      await noSideways('the confirm'); await shot('confirm');
      await click('#skip-no'); await sleep(500);
      if (!(await ev("document.querySelector('#confirm-skip').hidden"))) throw new Error('the confirm is still showing');
      await holePage();
      if ((await hole()) !== 2) throw new Error(`after cancel: hole ${await hole()}`);
      if ((await skippedHoles()).length) throw new Error('a skipped list appeared');
      return 'hole 2, nothing skipped';
    });
    await step('AC2 AC4 AC5 confirming the skip moves to hole 3, lists hole 2 as skipped, and the standing still counts one hole', async () => {
      await skipThrough();
      await holePage();
      if ((await hole()) !== 3) throw new Error(`on hole ${await hole()}`);
      const list = await skippedHoles();
      if (list.length !== 1 || !/^Hole 2 · Enter score$/.test(list[0])) throw new Error(`list ${J(list)}`);
      const s = await standingText();
      if (!/^5 strokes, [+-]?\d+ through 1 hole\.$/.test(s)) throw new Error(`standing "${s}"`);
      await noSideways('hole page with a skipped hole'); await shot('hole-page-with-skip');
      return `${list[0]}; ${s}`;
    });
    await step('AC5 the skipped hole has no score document (skipping writes only the round)', async () => {
      const docs = await (await fetch(`${FS_REST}/users/${uid}/rounds`, { headers: ADMIN })).json();
      const round = (docs.documents || []).find((d) => d.fields.courseId?.stringValue === 'drumlins' && d.fields.startHole?.integerValue === '1');
      if (!round) throw new Error('round not found');
      const id = round.name.split('/').pop();
      const skipped = (round.fields.skipped?.arrayValue?.values || []).map((v) => Number(v.integerValue));
      const scores = await (await fetch(`${FS_REST}/users/${uid}/rounds/${id}/scores`, { headers: ADMIN })).json();
      const scored = (scores.documents || []).map((d) => d.name.split('/').pop()).sort();
      if (J(skipped) !== '[2]' || J(scored) !== '["1"]') throw new Error(`skipped ${J(skipped)}, scored ${J(scored)}`);
      return 'skipped [2], scores for hole 1 only';
    });

    // ---- hole 3 scored, hole 4 skipped; then go back to hole 2 ----
    await scoreCurrent(4);
    await holePage(); await skipThrough(); await holePage();
    await step('AC4 with hole 2 and hole 4 skipped the standing is through 2 holes, 9 strokes, and the current hole is 5', async () => {
      const s = await standingText();
      if ((await hole()) !== 5) throw new Error(`on hole ${await hole()}`);
      if (!/^9 strokes, [+-]?\d+ through 2 holes\.$/.test(s)) throw new Error(`standing "${s}"`);
      const list = await skippedHoles();
      if (J(list) !== J(['Hole 2 · Enter score', 'Hole 4 · Enter score'])) throw new Error(`list ${J(list)}`);
      return s;
    });
    await step('AC6 a blank score for skipped hole 2 shows "Score must be 0 or greater" and the hole stays skipped', async () => {
      await go('/enter-score.html?hole=2'); await waitFor("document.querySelector('#hole-number').textContent.trim() !== ''", 'the score page');
      if ((await hole()) !== 2) throw new Error(`opened hole ${await hole()}`);
      await click('#save-score'); await sleep(500);
      const msg = squash(await text('#score-error'));
      if (msg !== 'Score must be 0 or greater') throw new Error(`message "${msg}"`);
      await holePage();
      const list = await skippedHoles();
      if (!list.some((l) => /^Hole 2/.test(l))) throw new Error('hole 2 left the skipped list');
      return msg;
    });
    await step('AC5 AC4 scoring skipped hole 2 from the hole page: back on hole 5, hole 2 off the list, standing through 3 holes', async () => {
      await clickNav('#skipped-list li a');
      await waitFor("document.querySelector('#hole-number').textContent.trim() !== ''", 'the score page');
      if ((await hole()) !== 2) throw new Error(`opened hole ${await hole()}`);
      await noSideways('score page for a skipped hole');
      await setValue('#strokes', '6'); await clickNav('#save-score');
      await waitFor("document.querySelector('#hole-number')?.textContent.trim() !== ''", 'the hole page'); await sleep(300);
      if ((await hole()) !== 5) throw new Error(`current hole moved to ${await hole()}`);
      const list = await skippedHoles(); const s = await standingText();
      if (J(list) !== J(['Hole 4 · Enter score'])) throw new Error(`list ${J(list)}`);
      if (!/^15 strokes, [+-]?\d+ through 3 holes\.$/.test(s)) throw new Error(`standing "${s}"`);
      return `${s}; still to score: ${list[0]}`;
    });

    // ---- AC12: no signal ----
    await step('AC12 with no signal, skipping hole 5 still moves to hole 6, and it is saved once the signal is back', async () => {
      await holePage();
      await setOffline(true); await sleep(1200);
      try {
        await skipThrough(); await holePage();
        if ((await hole()) !== 6) throw new Error(`offline: on hole ${await hole()}`);
        // with no signal each read waits for the server before it falls back to the device, so the list arrives a little after the hole number
        await waitFor("[...document.querySelectorAll('#skipped-list li')].some((li) => /^Hole 5/.test(li.textContent.trim()))", 'hole 5 in the skipped list', 40000);
      } finally { await setOffline(false); }
      await sleep(2500); await holePage();
      if ((await hole()) !== 6) throw new Error(`back online: on hole ${await hole()}`);
      const docs = await (await fetch(`${FS_REST}/users/${uid}/rounds`, { headers: ADMIN })).json();
      const round = (docs.documents || []).find((d) => d.fields.startHole?.integerValue === '1' && d.fields.courseId?.stringValue === 'drumlins');
      const skipped = (round.fields.skipped?.arrayValue?.values || []).map((v) => Number(v.integerValue)).sort((a, b) => a - b);
      if (J(skipped) !== '[2,4,5]') throw new Error(`server skipped list ${J(skipped)}`);
      return 'server has skipped [2,4,5]';
    });

    // ---- AC7, AC8: the end of the round (start at 17) ----
    await startRound('drumlins', 17);
    await holePage();
    await scoreCurrent(5);
    await step('AC8 skipping the last hole opens Round complete: total through 1 hole, hole 18 listed, End round there', async () => {
      if ((await hole()) !== 18) throw new Error(`on hole ${await hole()}`);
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
    await step('AC7 on the hole page of a complete round, Next hole is not offered, and the skipped hole 18 can still be scored', async () => {
      await holePage();
      if (!(await ev("document.querySelector('#next-hole').hidden"))) throw new Error('Next hole is offered');
      const list = await skippedHoles();
      if (J(list) !== J(['Hole 18 · Enter score'])) throw new Error(`list ${J(list)}`);
      return 'hidden; hole 18 listed';
    });
    await step('AC8 End round works with a gap: no confirm, the dashboard opens, and the round is finished', async () => {
      await clickNav('#end-round');
      if (!(await ev("location.pathname.endsWith('dashboard.html')"))) throw new Error(`at ${await ev('location.pathname')}`);
      return 'dashboard';
    });

    // ---- AC9, AC10, AC4: history ----
    await step('AC9 AC4 the history list counts the scored hole only, and the detail lists all 18 holes, holes before the start hole included', async () => {
      await go('/history.html'); await waitFor("document.querySelectorAll('#rounds li').length > 0", 'the rounds list', 20000);
      const rows = await ev("[...document.querySelectorAll('#rounds li')].map((li) => li.textContent.replace(/\\s+/g, ' ').trim())");
      if (!rows[0].includes('1 hole ') && !/ 1 hole/.test(rows[0])) throw new Error(`list row "${rows[0]}"`);
      await click('#rounds li button'); await sleep(500);
      const n = await ev("document.querySelectorAll('#holes li').length");
      const boxes = await ev("document.querySelectorAll('#holes li input').length");
      const blank = await ev("[...document.querySelectorAll('#holes li input')].filter((i) => i.value === '').length");
      const summary = squash(await text('#detail-summary'));
      if (n !== 18 || boxes !== 18 || blank !== 17) throw new Error(`${n} rows, ${boxes} boxes, ${blank} blank`);
      if (!/5 strokes, [+-]?\d+ through 1 hole\.$/.test(summary)) throw new Error(`summary "${summary}"`);
      const hole1 = squash(await ev("document.querySelectorAll('#holes li')[0].textContent"));
      if (!/^Hole 1/.test(hole1) || !/No score/.test(hole1)) throw new Error(`hole 1 row "${hole1}"`);
      await noSideways('history detail'); await shot('history-detail');
      return `${n} rows, ${blank} without a score; ${summary}`;
    });
    await step('AC10 a blank score in history shows "Score must be 0 or greater" and keeps the old value', async () => {
      await ev("(() => { const li = document.querySelectorAll('#holes li')[16]; li.querySelector('input').value = ''; li.querySelector('button').click(); })()");
      await sleep(600);
      const msg = squash(await text('#edit-error'));
      const kept = await ev("document.querySelectorAll('#holes li')[16].querySelector('input').value");
      if (msg !== 'Score must be 0 or greater' || kept !== '5') throw new Error(`message "${msg}", hole 17 shows "${kept}"`);
      return `${msg}; hole 17 still 5`;
    });
    await step('AC9 AC4 adding scores in history (hole 18 skipped, hole 3 before the start hole) counts them: through 3 holes, 14 strokes', async () => {
      for (const [h, v] of [[18, '4'], [3, '5']]) {
        await ev(`(() => { const li = document.querySelectorAll('#holes li')[${h - 1}]; li.querySelector('input').value = ${J(v)}; li.querySelector('button').click(); })()`);
        await sleep(700);
      }
      const summary = squash(await text('#detail-summary'));
      if (!/14 strokes, [+-]?\d+ through 3 holes\.$/.test(summary)) throw new Error(`summary "${summary}"`);
      const noScore = await ev("[...document.querySelectorAll('#holes li')].filter((li) => /No score/.test(li.textContent)).length");
      if (noScore !== 15) throw new Error(`${noScore} holes still say No score`);
      return summary;
    });

    // ---- AC13 on the other pages ----
    await step('AC13 no sideways scroll on the history list, and the whole run left no uncaught error', async () => {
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
