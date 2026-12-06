#!/usr/bin/env node
/**
 * Proves issue #52 on a real machine: runs `node scripts/run-emulators.js` (the
 * command behind `npm run emulators`) for real and looks at the ports and the
 * processes. Windows only, because that is where Firebase leaves the emulator
 * behind. Run: npm run test:emulators:cleanup (a few minutes: it starts the
 * emulator several times).
 *
 * A script cannot send Ctrl+C, so the emulators are started the way that leaves
 * the same leftover: `-- emulators:exec --only firestore "node -e 0"` through the
 * same wrapper (Firebase stops the Firestore emulator the same way at the end of
 * `emulators:exec` as on Ctrl+C). What this does NOT prove: the save on Ctrl+C
 * (AC2) and the wrapper's wait on a real Ctrl+C. That is the owner's Ctrl+C test.
 *
 *   AC1  after a stop nothing listens on 5000, 8080, 9099 or 9150 and no Firestore emulator java.exe is left
 *   AC3  a leftover Firestore emulator makes the start refuse, naming its pid and the command to stop it;
 *        it is not stopped and nothing is asked
 *   AC4  a second start straight after a stop works with no manual kill
 *   AC5  a program on a port is named by port and pid, and left listening
 *
 * It will not start if the ports are in use or a Firestore emulator is already
 * running, and it stops only the leftover emulator it made itself.
 */
const { spawn, execFileSync } = require('node:child_process');
const net = require('node:net');

const ROOT = require('node:path').join(__dirname, '..');

if (process.platform !== 'win32') {
  console.log('This check is for Windows, where the leftover emulator happens. Nothing was run.');
  process.exit(0);
}

const portInUse = (port) => new Promise((resolve) => {
  const s = net.connect({ port, host: '127.0.0.1' });
  const done = (busy) => { s.destroy(); resolve(busy); };
  s.setTimeout(700, () => done(false));
  s.once('connect', () => done(true));
  s.once('error', () => done(false));
});
const emulatorJava = () => execFileSync('powershell', ['-NoProfile', '-Command',
  "Get-CimInstance Win32_Process -Filter \"Name='java.exe'\" | Where-Object { $_.CommandLine -match 'cloud-firestore-emulator' } | ForEach-Object { $_.ProcessId }"],
{ encoding: 'utf8' }).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
// Runs a command with stdin closed, so a prompt would hang until it is killed: the check would then fail on the timeout.
const run = (file, args, timeoutMs = 120000) => new Promise((resolve) => {
  const child = spawn(file, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  const timer = setTimeout(() => { out += '\n(timed out)'; child.kill(); }, timeoutMs);
  child.on('exit', (code) => { clearTimeout(timer); resolve({ code, out }); });
});
const wrapper = (...args) => run(process.execPath, ['scripts/run-emulators.js', ...args]);
const SHORT = ['--', 'emulators:exec', '--only', 'firestore', 'node -e 0'];
const decoy = (port) => new Promise((resolve, reject) => {
  const server = net.createServer((c) => c.end());
  server.once('error', reject);
  server.listen(port, '127.0.0.1', () => resolve(server));
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (name, ok, note = '') => results.push({ name, ok, note });
async function afterState() {
  const busy = (await Promise.all([8080, 9099, 9150, 5000].map(async (p) => ((await portInUse(p)) ? p : null)))).filter(Boolean);
  return { busy, java: emulatorJava() };
}

(async () => {
  const before = await afterState();
  if (before.busy.length || before.java.length) {
    console.error(`Not run: ports in use (${before.busy.join(', ') || 'none'}) or a Firestore emulator is already running (pid ${before.java.join(', ') || 'none'}). Stop them first; this check never stops what it did not start.`);
    process.exit(2);
  }

  try {
    let r = await wrapper(...SHORT);
    let s = await afterState();
    check('AC1 a start and stop through the wrapper exits 0', r.code === 0, `exit ${r.code}`);
    check('AC1 ports 5000, 8080, 9099, 9150 are free afterwards and no Firestore emulator java.exe is left', !s.busy.length && !s.java.length, `busy: ${s.busy.join(',') || 'none'}; java pids: ${s.java.join(',') || 'none'}`);
    check('AC1 the wrapper says it stopped the leftover Firestore emulator Firebase missed', /Cleanup: stopped the leftover Firestore emulator \(pid \d+\)/.test(r.out), (r.out.match(/Cleanup:[^\n]*/) || [''])[0]);

    r = await wrapper(...SHORT);
    s = await afterState();
    check('AC4 a second start straight after needs no manual kill and exits 0', r.code === 0 && !/Not started/.test(r.out), `exit ${r.code}`);
    check('AC4 and leaves nothing behind either', !s.busy.length && !s.java.length, `busy: ${s.busy.join(',') || 'none'}; java pids: ${s.java.join(',') || 'none'}`);

    // AC3: make a leftover on purpose, by running Firebase directly (no wrapper, so no cleanup).
    await run('cmd', ['/c', 'firebase', 'emulators:exec', '--only', 'firestore', '"node -e 0"']);
    await sleep(1500);
    const leftover = emulatorJava();
    check('AC3 setup: running Firebase directly leaves a Firestore emulator behind (the bug)', leftover.length > 0, `java pids: ${leftover.join(',') || 'none'}`);
    r = await wrapper();
    const stillLeftover = emulatorJava();
    check('AC3 the start refuses (exit not 0) and nothing starts', r.code !== 0 && /Not started/.test(r.out) && !/Starting emulators/.test(r.out), `exit ${r.code}`);
    check('AC3 it names the leftover pid and the command to stop it', leftover.length > 0 && leftover.every((pid) => r.out.includes(`pid ${pid}`)) && leftover.some((pid) => r.out.includes(`taskkill /pid ${pid} /T /F`)), (r.out.match(/8080[^\n]*/) || [''])[0]);
    check('AC3 it did not stop the leftover, and asked nothing (it finished with no input and no timeout)', stillLeftover.length === leftover.length && !/\(timed out\)/.test(r.out), `java pids still running: ${stillLeftover.join(',') || 'none'}`);
    for (const pid of leftover) execFileSync('taskkill', ['/pid', pid, '/T', '/F'], { stdio: 'ignore' });
    await sleep(1500);
    s = await afterState();
    check('AC3 teardown: the leftover made for this check is stopped and the ports are free', !s.busy.length && !s.java.length, `busy: ${s.busy.join(',') || 'none'}; java: ${s.java.join(',') || 'none'}`);

    // AC5: stand-ins for another program on 5000 and on 8080 (a node process, not the Firestore emulator).
    const standIns = [];
    try {
      for (const p of [5000, 8080]) standIns.push(await decoy(p));
      r = await wrapper();
      const stillThere = await Promise.all([5000, 8080].map(portInUse));
      check('AC5 with 5000 and 8080 held by another program the start refuses (exit not 0)', r.code !== 0 && /Not started/.test(r.out), `exit ${r.code}`);
      check('AC5 it names each port with a process ID and says it is not a Firestore emulator', /5000 \(Hosting\): pid \d+, not a Firestore emulator/.test(r.out) && /8080 \(Firestore\): pid \d+, not a Firestore emulator/.test(r.out), (r.out.match(/5000[^\n]*/) || [''])[0]);
      check('AC5 it offers no stop command, started nothing, and both ports are still listening', !/taskkill/.test(r.out) && !/Starting emulators/.test(r.out) && stillThere.every(Boolean), `still listening: ${stillThere.join(',')}`);
    } finally {
      for (const server of standIns) server.close();
    }
  } catch (e) {
    // Never crash without printing: a leftover from a broken wrapper still holds 8080, for example.
    check(`the check stopped early (${e.code === 'EADDRINUSE' ? 'something is still listening on 5000 or 8080' : 'unexpected error'})`, false, String(e.message).split('\n')[0]);
  }

  const after = await afterState();
  check('at the end nothing of the check is left: ports free, no Firestore emulator java.exe', !after.busy.length && !after.java.length, `busy: ${after.busy.join(',') || 'none'}; java: ${after.java.join(',') || 'none'}`);

  for (const x of results) console.log(`${x.ok ? 'PASS' : 'FAIL'}  ${x.name}${x.note ? `\n      ${x.note}` : ''}`);
  const failed = results.filter((x) => !x.ok).length;
  console.log(`\n${results.length - failed} of ${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
