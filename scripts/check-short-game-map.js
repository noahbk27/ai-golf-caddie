#!/usr/bin/env node
/**
 * Browser check for issue #78 (US05b part 2): the short-game page draws the hole's traced green,
 * bunkers and fairway on Drumlins and keeps the placeholder map everywhere else. Drives the real
 * pages in headless Chrome at 375 px against plain Firebase emulators, over the DevTools
 * protocol. Windows only, like the other end-to-end checks. Run:
 *
 *   npm run test:map        (about two minutes: it starts the emulators)
 *
 * Numbered as in docs/Backlog.md (US05b, issue 2):
 *   AC1   on each of the 18 Drumlins holes the map draws that hole's green, bunkers and fairway ovals
 *   AC2   taps read as sand in a bunker, green on the green, rough in the rough, and Get guidance
 *         gives the sand-wedge Pitch from the traced bunker
 *   AC3   the pin starts at the green centre; Move pin works and refuses a spot off the green
 *   AC4   the legend credits © OpenStreetMap contributors, names the hole and says approximate
 *   AC5   a placeholder course, and a golfer with no round, keep the generic map and legend
 *   AC6   a round that cannot be read gives the generic map and no uncaught error
 *   AC9   no horizontal scroll at 375 px, and the green is on screen, on every Drumlins hole
 *   also  the traced map still loads with no signal after one online visit
 *
 * It does not touch emulator-data: the emulators start plain (no import, no export). It refuses
 * to start if an emulator port is in use, and stops what it started, including the Firestore
 * emulator Firebase leaves behind. Screenshots of a few holes are written to a temporary folder
 * outside the repo and the folder's path is printed. Needs Chrome (CHROME_PATH, or the usual
 * Windows locations) and Node 22+ for the built-in WebSocket. Exit codes: 0 all checks passed,
 * 1 a check failed, 2 not run (nothing was started).
 */
const { spawn, execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { CHECK_PORTS, busyMessage } = require('./rules-runner-lib.js');
const { busyPorts, cleanUp } = require('./emulator-ports.js');
const { geometryFor, lieAtPoint, readSituation, GEOMETRY } = require('../src/assets/shortgame.js');

const ROOT = path.join(__dirname, '..');
const COURSES = JSON.parse(fs.readFileSync(path.join(__dirname, 'courses-data.json'), 'utf8'));
const DRUMLINS = COURSES.find((c) => c.id === 'drumlins');
const FARM = COURSES.find((c) => c.id === 'farmington-woods'); // #94: traced shapes, with water
const BASE = 'http://127.0.0.1:5000';
const FS_REST = 'http://127.0.0.1:8080/v1/projects/demo-ai-golf-caddie/databases/(default)/documents';
const AUTH_REST = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-ai-golf-caddie/accounts:batchGet?maxResults=100';
const SIGNUP_REST = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key';
const ADMIN = { Authorization: 'Bearer owner' }; // the emulator's rules-bypass token; only works on the emulator
const DEBUG_PORT = 9363;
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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'caddie-map-check-'));
  const shots = fs.mkdtempSync(path.join(os.tmpdir(), 'caddie-map-shots-'));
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
    const mapReady = "document.querySelectorAll('#green-map *').length > 3";
    const openMap = async () => { await go('/short-game.html'); await waitFor(mapReady, 'the map to draw', 20000); await sleep(250); };
    const shot = async (name, whole = false) => {
      const clip = whole ? await send('Page.getLayoutMetrics').then((m) => ({ x: 0, y: 0, width: m.result.cssContentSize.width, height: m.result.cssContentSize.height, scale: 1 })) : undefined;
      const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip, captureBeyondViewport: true } : {}) }); fs.writeFileSync(path.join(shots, `${name}.png`), Buffer.from(r.result.data, 'base64')); };
    // The shapes on the page: counts by class, the legend, scrolling, and whether the green sits inside the map.
    const look = () => ev(`(() => {
      const q = (s) => document.querySelectorAll('#green-map ' + s).length;
      const svg = document.querySelector('#green-map').getBoundingClientRect();
      const g = document.querySelector('#green-map ellipse.zone-green')?.getBoundingClientRect();
      const m = document.querySelector('#green-map .hole-marker');
      return {
        water: q('ellipse.zone-water'),
        waterBelowGreen: (() => { const kids = [...document.querySelector('#green-map').children]; const w = kids.findIndex((k) => k.matches('ellipse.zone-water')); return w === -1 || w < kids.findIndex((k) => k.matches('ellipse.zone-green')); })(),
        green: q('ellipse.zone-green'), sand: q('ellipse.zone-sand'), fairwayOvals: q('ellipse.zone-fairway'),
        fairwayRect: q('rect.zone-fairway'), roughRect: q('rect.zone-rough'),
        legend: document.querySelector('#map-legend').textContent.replace(/\\s+/g, ' ').trim(),
        credit: document.querySelector('#map-legend a')?.href || null,
        scroll: document.documentElement.scrollWidth, width: window.innerWidth,
        // The exact extent of the (rotated) green oval inside the 300 by 260 map. The element's bounding box is the turned box round the oval, which
        // overstates a long green turned off the vertical (Farmington Woods hole 4, 46 yards long).
        greenOnScreen: (() => { const e = document.querySelector('#green-map ellipse.zone-green'); if (!e) return false; const n = (k) => Number(e.getAttribute(k)); const m = /rotate\\(([-\\d.]+)/.exec(e.getAttribute('transform') || ''); const r = ((m ? Number(m[1]) : 0) * Math.PI) / 180; const hw = Math.hypot(n('rx') * Math.cos(r), n('ry') * Math.sin(r)); const hh = Math.hypot(n('rx') * Math.sin(r), n('ry') * Math.cos(r)); return n('cx') - hw >= 0 && n('cx') + hw <= 300 && n('cy') - hh >= 0 && n('cy') + hh <= 260 && !!g && g.width > 0 && svg.width > 0; })(),
        pin: m ? [Number(m.getAttribute('cx')), Number(m.getAttribute('cy'))] : null,
      };
    })()`);
    const tap = (x, y) => ev(`(() => { const svg = document.querySelector('#green-map'); const pt = svg.createSVGPoint(); pt.x = ${x}; pt.y = ${y}; const s = pt.matrixTransform(svg.getScreenCTM()); svg.dispatchEvent(new MouseEvent('click', { clientX: s.x, clientY: s.y, bubbles: true })); })()`);
    const readout = async () => squash(`${await text('#map-readout')} ${await text('#map-hint')}`);

    const password = 'fairway-78'; // test-only, made-up
    const email = `mapcheck.${Date.now()}@example.com`; // made-up
    const signed = await (await fetch(SIGNUP_REST, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: J({ email, password, returnSecureToken: true }) })).json();
    const uid = signed.localId;
    await go('/index.html'); await sleep(400);
    await setValue('#email', email); await setValue('#password', password);
    await ev("document.querySelector('#submit-button').click()");
    await waitFor("!location.pathname.endsWith('index.html')", 'leave sign-in', 20000); await sleep(600);
    await go('/club-setup.html'); await sleep(600);
    await ev(`(async () => { const p = await import('/assets/profile.js'); for (const [n, y] of [['7 Iron',150],['Pitching Wedge',105],['Gap Wedge',95],['Sand Wedge',85],['Lob Wedge',70]]) await p.saveClub(${J(uid)}, n, y); })()`);
    await sleep(800);
    // Starts a round (ending any open one) from a page that loads round-logic.js, which rounds.js needs.
    const startRound = async (courseId, hole) => {
      await go('/short-game.html'); await waitFor(mapReady, 'a page to run the round in', 20000);
      await ev(`(async () => { const m = await import('/assets/rounds.js'); try { await m.endRound(${J(uid)}); } catch { /* none open */ } await m.startRound(${J(uid)}, ${J(courseId)}, ${hole}); })()`);
      await sleep(500);
    };

    // ---- AC1, AC4, AC9: every Drumlins hole ----
    for (let hole = 1; hole <= 18; hole += 1) {
      await step(`AC1/AC4/AC9 Drumlins hole ${hole}: green, bunkers and fairway ovals as traced, credit in the legend, no sideways scroll`, async () => {
        await startRound('drumlins', hole);
        await openMap();
        const s = DRUMLINS.holeShapes[hole - 1];
        const seen = await look();
        const problems = [];
        if (seen.green !== 1) problems.push(`${seen.green} greens`);
        if (seen.sand !== s.bunkers.length) problems.push(`${seen.sand} bunkers, expected ${s.bunkers.length}`);
        if (seen.fairwayOvals !== s.fairway.length) problems.push(`${seen.fairwayOvals} fairway ovals, expected ${s.fairway.length}`);
        if (seen.fairwayRect !== 0 || seen.roughRect !== 1) problems.push(`placeholder rectangles: fairway ${seen.fairwayRect}, rough ${seen.roughRect}`);
        if (seen.legend !== `Drumlins, hole ${hole} · Shapes approximate, from © OpenStreetMap contributors · Dashed ring: 30 yards`) problems.push(`legend: ${seen.legend}`);
        if (seen.legend.startsWith('Placeholder')) problems.push('legend still says placeholder');
        if (seen.credit !== 'https://www.openstreetmap.org/copyright') problems.push(`credit link ${seen.credit}`);
        if (seen.scroll > seen.width) problems.push(`scrolls sideways: ${seen.scroll} > ${seen.width}`);
        if (!seen.greenOnScreen) problems.push('green is not inside the map');
        if (!seen.pin || seen.pin[0] !== 150 || seen.pin[1] !== 130) problems.push(`pin starts at ${J(seen.pin)}`);
        if ([2, 4, 14, 15, 18].includes(hole)) await shot(`drumlins-hole${String(hole).padStart(2, '0')}`);
        if (problems.length) throw new Error(problems.join('; '));
        return `${seen.green} green, ${seen.sand} bunker(s), ${seen.fairwayOvals} fairway oval(s)`;
      });
    }

    // ---- #94: every Farmington Woods hole: green, bunkers, fairway (with its collar) and water as traced ----
    for (let hole = 1; hole <= 18; hole += 1) {
      await step(`#94 AC1/AC4/AC8/AC10 Farmington Woods hole ${hole}: green, bunkers, fairway and water ovals as traced, water under the green, legend, no sideways scroll`, async () => {
        await startRound('farmington-woods', hole);
        await openMap();
        const s = FARM.holeShapes[hole - 1];
        const water = (s.water || []).length;
        const seen = await look();
        const problems = [];
        if (seen.green !== 1) problems.push(`${seen.green} greens`);
        if (seen.sand !== s.bunkers.length) problems.push(`${seen.sand} bunkers, expected ${s.bunkers.length}`);
        if (seen.fairwayOvals !== s.fairway.length) problems.push(`${seen.fairwayOvals} fairway ovals, expected ${s.fairway.length}`);
        if (seen.water !== water) problems.push(`${seen.water} water ovals, expected ${water}`);
        if (!seen.waterBelowGreen) problems.push('water is drawn over the green');
        if (seen.fairwayRect !== 0 || seen.roughRect !== 1) problems.push(`placeholder rectangles: fairway ${seen.fairwayRect}, rough ${seen.roughRect}`);
        if (seen.legend !== `Farmington Woods, hole ${hole} · Shapes approximate, from © OpenStreetMap contributors · Dashed ring: 30 yards`) problems.push(`legend: ${seen.legend}`);
        if (seen.credit !== 'https://www.openstreetmap.org/copyright') problems.push(`credit link ${seen.credit}`);
        if (seen.scroll > seen.width) problems.push(`scrolls sideways: ${seen.scroll} > ${seen.width}`);
        if (!seen.greenOnScreen) problems.push('green is not inside the map');
        if (!seen.pin || seen.pin[0] !== 150 || seen.pin[1] !== 130) problems.push(`pin starts at ${J(seen.pin)}`);
        if ([1, 2, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15, 16, 17].includes(hole)) await shot(`farmington-hole${String(hole).padStart(2, '0')}`);
        if (problems.length) throw new Error(problems.join('; '));
        return `${seen.green} green, ${seen.sand} bunker(s), ${seen.fairwayOvals} fairway oval(s), ${seen.water} water oval(s)`;
      });
    }

    // ---- #94 AC5, AC6: taps in and across the pond on hole 15 ----
    await startRound('farmington-woods', 15);
    await openMap();
    const g15 = geometryFor(FARM, 15);
    const yardsFromPin = (p) => Math.hypot(p.x - g15.hole.x, p.y - g15.hole.y) / g15.scale;
    const grid = [];
    for (let x = 6; x < 295; x += 4) for (let y = 6; y < 255; y += 4) grid.push({ x, y });
    const waterPoint = grid.filter((p) => lieAtPoint(p, g15) === 'water' && yardsFromPin(p) <= 22).sort((a, b) => yardsFromPin(a) - yardsFromPin(b))[0];
    await step('#94 AC5 a tap in the pond reads "in the water", and Get guidance says "In the water: take a penalty drop." with no club and no power', async () => {
      if (!waterPoint) throw new Error('no water within 22 yards of the pin on hole 15');
      await tap(waterPoint.x, waterPoint.y);
      const said = await readout();
      if (!/in the water/.test(said)) throw new Error(`readout: "${said}"`);
      await ev("document.querySelector('#get-guidance').click()");
      const approach = await text('#result-approach'); const detail = await text('#result-detail'); const reason = await text('#result-reason');
      if (approach !== 'Penalty drop' || detail !== '' || reason !== 'In the water: take a penalty drop.') throw new Error(`guidance: ${approach} / ${detail} / ${reason}`);
      await shot('farmington-hole15-tap-in-water', true);
      return `${said} -> ${approach}: ${reason}`;
    });
    // On the real maps the water lies against the edge of the 60 by 52 yard window, so a ball with water between it and the pin may have no
    // place to sit. The step looks on every hole with water, and says so when there is none (the rule itself is covered by us94.test.js).
    await step('#94 AC6 a ball with water between it and the pin gets a Pitch because water is in the way (when the real maps have such a spot)', async () => {
      for (const hole of [15, 2, 5, 6, 13]) {
        const gh = geometryFor(FARM, hole);
        const waterOnly = { ...gh, obstacles: gh.obstacles.filter((o) => o.kind === 'water') };
        const pts = [];
        for (let x = 6; x < 295; x += 4) for (let y = 6; y < 255; y += 4) pts.push({ x, y });
        const spot = pts.filter((p) => ['fairway', 'rough'].includes(lieAtPoint(p, gh)) && Math.hypot(p.x - gh.hole.x, p.y - gh.hole.y) / gh.scale <= 28 && readSituation(p, gh.hole, waterOnly).obstacle)[0];
        if (!spot) continue;
        await startRound('farmington-woods', hole); await openMap();
        await tap(spot.x, spot.y);
        const said = await readout();
        await ev("document.querySelector('#get-guidance').click()");
        const approach = await text('#result-approach'); const reason = await text('#result-reason');
        if (approach !== 'Pitch' || !/sand or water in the way/.test(reason)) throw new Error(`hole ${hole}: ${approach} / ${reason}`);
        await shot(`farmington-hole${String(hole).padStart(2, '0')}-over-water`, true);
        return `hole ${hole}: ${said} -> ${approach}`;
      }
      return 'no spot on any Farmington Woods map has water between it and the pin (the water lies on the map edge); the rule is covered by us94.test.js';
    });

    // ---- AC2, AC3: taps on hole 2 (a bunker well off the green) ----
    await startRound('drumlins', 2);
    await openMap();
    const g2 = geometryFor(DRUMLINS, 2);
    const bunker = g2.obstacles[0];
    // A point the traced map reads as rough, within 25 yards of the pin, where the placeholder map would not say rough.
    let roughPoint = null;
    for (let r = 12; r <= 25 && !roughPoint; r += 1) {
      for (let a = 0; a < 360 && !roughPoint; a += 10) {
        const p = { x: g2.hole.x + r * GEOMETRY.scale * Math.cos((a * Math.PI) / 180), y: g2.hole.y + r * GEOMETRY.scale * Math.sin((a * Math.PI) / 180) };
        if (p.x > 5 && p.x < 295 && p.y > 5 && p.y < 255 && lieAtPoint(p, g2) === 'rough' && lieAtPoint(p, GEOMETRY) !== 'rough') roughPoint = p;
      }
    }
    await step('AC2 a tap in the traced bunker reads "in the sand"; Get guidance gives the Pitch with the Sand Wedge', async () => {
      await tap(bunker.cx, bunker.cy);
      const said = await readout();
      if (!/in the sand/.test(said)) throw new Error(`readout: "${said}"`);
      await ev("document.querySelector('#get-guidance').click()");
      const approach = await text('#result-approach'); const detail = await text('#result-detail');
      if (approach !== 'Pitch' || !/Sand Wedge/.test(detail)) throw new Error(`guidance: ${approach} / ${detail}`);
      return `${said} -> ${approach}, ${detail}`;
    });
    await step('AC2 a tap in the rough reads "in the rough" and the guidance says the rough adds distance', async () => {
      if (!roughPoint) throw new Error('no point of the traced map reads as rough');
      await tap(roughPoint.x, roughPoint.y);
      const said = await readout();
      if (!/in the rough/.test(said)) throw new Error(`readout: "${said}"`);
      await ev("document.querySelector('#get-guidance').click()");
      const reason = await text('#result-reason');
      if (!/rough adds distance/.test(reason)) throw new Error(`reason: ${reason}`);
      return said;
    });
    await step('AC2 a tap on the green points to putting guidance, and a tap beyond 30 yards gets a message, not a recommendation', async () => {
      await tap(g2.hole.x + 20, g2.hole.y);
      const onGreen = await readout();
      if (!/on the green/.test(onGreen) || !/putting/.test(onGreen)) throw new Error(`on the green: "${onGreen}"`);
      await tap(2, 2);
      const far = await readout();
      if (!/yards from the pin/.test(far) || !/tap closer/.test(far)) throw new Error(`far: "${far}"`);
      if (await ev("!document.querySelector('#get-guidance').hidden")) throw new Error('Get guidance is offered for a tap beyond 30 yards');
      return 'both messages shown';
    });
    await step('AC3 Move pin: the pin moves to a spot on the green, and a spot off the green is refused', async () => {
      await ev("document.querySelector('#move-pin').click()");
      await tap(g2.hole.x + 25, g2.hole.y + 8);
      const moved = await ev("(() => { const m = document.querySelector('#green-map .hole-marker'); return [Number(m.getAttribute('cx')), Number(m.getAttribute('cy'))]; })()");
      // The tap goes through the screen-to-map conversion, so the pin lands within a map unit of the spot, not exactly on it.
      if (Math.abs(moved[0] - (g2.hole.x + 25)) > 1.5 || Math.abs(moved[1] - (g2.hole.y + 8)) > 1.5) throw new Error(`pin at ${J(moved)}`);
      await ev("document.querySelector('#move-pin').click()");
      await tap(bunker.cx, bunker.cy);
      const refused = await readout();
      if (!/pin has to be on the green/.test(refused)) throw new Error(`off the green: "${refused}"`);
      return `moved to ${J(moved)}; off the green: "${refused}"`;
    });

    // ---- AC5: other courses and no round keep the placeholder map ----
    const generic = async (label) => {
      const seen = await look();
      const problems = [];
      if (seen.green !== 1 || seen.sand !== 1 || seen.fairwayRect !== 1 || seen.roughRect !== 1 || seen.fairwayOvals !== 0) problems.push(`shapes ${J(seen)}`);
      if (!seen.legend.startsWith('Placeholder map, not a real course.') || /OpenStreetMap/.test(seen.legend)) problems.push(`legend: ${seen.legend}`);
      if (seen.scroll > seen.width) problems.push('scrolls sideways');
      if (!seen.pin || seen.pin[0] !== 150 || seen.pin[1] !== 130) problems.push(`pin starts at ${J(seen.pin)}`);
      if (problems.length) throw new Error(`${label}: ${problems.join('; ')}`);
      return `${label}: placeholder map and legend`;
    };
    await step('AC5 a round on a placeholder course (Pine Hollow) shows the generic map and legend', async () => {
      await startRound('pine-hollow', 1); await openMap(); return generic('Pine Hollow');
    });
    await step('AC5 a golfer with no round open shows the generic map and legend', async () => {
      await go('/short-game.html'); await waitFor(mapReady, 'the map', 20000);
      await ev(`(async () => { const m = await import('/assets/rounds.js'); try { await m.endRound(${J(uid)}); } catch { /* none open */ } })()`);
      await sleep(500); await openMap(); return generic('no round');
    });

    // ---- AC6: a round that cannot be read ----
    await step('AC6 a round that cannot be read gives the generic map and no uncaught error', async () => {
      await startRound('drumlins', 2);
      const mark = appErrors().length;
      await send('Network.setCacheDisabled', { cacheDisabled: true });
      await send('Fetch.enable', { patterns: [{ urlPattern: '*assets/rounds.js*', requestStage: 'Request' }] });
      onPaused = (p) => { send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }], body: Buffer.from('export async function getActiveRound() { throw new Error("round unreadable"); }').toString('base64') }); };
      let note;
      try { await openMap(); note = await generic('unreadable round'); } finally { onPaused = null; await send('Fetch.disable'); await send('Network.setCacheDisabled', { cacheDisabled: false }); }
      if (appErrors().slice(mark).length) throw new Error('uncaught: ' + J(appErrors().slice(mark)));
      return note;
    });

    // ---- no signal ----
    await step('the traced map still loads with no signal after one online visit', async () => {
      await startRound('drumlins', 15);
      await openMap(); await sleep(800);
      await setOffline(true); await sleep(1500);
      try {
        await go('/short-game.html'); await waitFor(mapReady, 'the map offline', 20000); await sleep(400);
        const seen = await look();
        if (seen.sand !== 2 || seen.fairwayOvals < 1 || !/hole 15/.test(seen.legend) || !/OpenStreetMap/.test(seen.legend)) throw new Error(`offline: ${J(seen)}`);
        return `hole 15 offline: ${seen.sand} bunkers, ${seen.fairwayOvals} fairway ovals`;
      } finally { await setOffline(false); }
    });
    check('no uncaught error anywhere in the steps above', appErrors().length === 0, appErrors().length ? J(appErrors()) : 'none');
    check('screenshots of Drumlins holes 2, 4, 14, 15 and 18 and of Farmington Woods holes 1, 2, 4, 5, 6, 7, 8, 9, 10, 13, 14, 15, 16 and 17, plus a tap in the pond, were written outside the repo', fs.readdirSync(shots).length >= 20, shots);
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
