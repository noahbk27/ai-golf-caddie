#!/usr/bin/env node
/**
 * Proves issue #50 on a real machine: runs `npm run test:rules` for real and
 * then looks at the ports and the processes. Windows only, because that is
 * where Firebase leaves the emulator behind. Run: npm run test:rules:cleanup
 * (about two minutes: it starts the emulator four times).
 *
 *   AC1  a passing run leaves ports 8080 and 9099 free and no Firestore emulator java.exe
 *   AC2  a failing run does too, and the run still fails
 *   AC3  two runs in a row, the second needs no manual kill
 *   AC4  with something already on 8080, 9099 and 5000 (stand-ins for the golfer's
 *        emulators) the run refuses to start, names the ports, and leaves them listening
 *
 * It will not start if the ports are already in use or a Firestore emulator is
 * already running, and it never stops anything it did not start.
 */
const { spawn, execFileSync } = require('node:child_process');
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(__dirname, '.cleanup-check');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
const run = (args) => new Promise((resolve) => {
  const child = spawn(process.execPath, ['scripts/run-rules-tests.js', ...args], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', (d) => (out += d));
  child.stderr.on('data', (d) => (out += d));
  child.on('exit', (code) => resolve({ code, out }));
});
const decoy = (port) => new Promise((resolve, reject) => {
  const server = net.createServer((c) => c.end());
  server.once('error', reject);
  server.listen(port, '127.0.0.1', () => resolve(server));
});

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

  fs.mkdirSync(TMP, { recursive: true });
  fs.writeFileSync(path.join(TMP, 'failing.test.js'), "require('node:test').test('fails on purpose', () => { throw new Error('on purpose'); });\n");

  try {
    let r = await run([]);
    let s = await afterState();
    check('AC1 a passing run exits 0', r.code === 0, `exit ${r.code}`);
    check('AC1 ports 8080, 9150, 9099, 5000 are free afterwards and no Firestore emulator java.exe is left', !s.busy.length && !s.java.length, `busy: ${s.busy.join(',') || 'none'}; java pids: ${s.java.join(',') || 'none'}`);
    check('AC1 the run says what it cleaned up', /Cleanup: (stopped the leftover Firestore emulator|nothing left running)/.test(r.out), (r.out.match(/Cleanup:[^\n]*/) || [''])[0]);

    r = await run(['--file', 'scripts/.cleanup-check/failing.test.js']);
    s = await afterState();
    check('AC2 a run with a failing test still fails (exit not 0)', r.code !== 0 && /on purpose/.test(r.out), `exit ${r.code}`);
    check('AC2 ports are free afterwards and no Firestore emulator java.exe is left', !s.busy.length && !s.java.length, `busy: ${s.busy.join(',') || 'none'}; java pids: ${s.java.join(',') || 'none'}`);

    r = await run([]);
    check('AC3 a second run straight after needs no manual kill and passes', r.code === 0 && !/Not started/.test(r.out), `exit ${r.code}`);
    s = await afterState();
    check('AC3 and leaves nothing behind either', !s.busy.length && !s.java.length, `busy: ${s.busy.join(',') || 'none'}; java pids: ${s.java.join(',') || 'none'}`);

    const standIns = [];
    try {
      for (const p of [8080, 9099, 5000]) standIns.push(await decoy(p));
      r = await run([]);
      const stillThere = await Promise.all([8080, 9099, 5000].map(portInUse));
      check('AC4 with 8080, 9099 and 5000 in use the run refuses (exit not 0)', r.code !== 0 && /Not started/.test(r.out), `exit ${r.code}`);
      check('AC4 the message names the busy ports', ['5000', '8080', '9099'].every((p) => r.out.includes(p)), (r.out.match(/in use: [^\n]*/) || [''])[0]);
      check('AC4 nothing was started or stopped: no emulator output, and the three ports are still listening', !/Shutting down emulators|emulators:exec|Starting emulators/.test(r.out) && stillThere.every(Boolean) && !emulatorJava().length, `still listening: ${stillThere.join(',')}`);
    } finally {
      for (const server of standIns) server.close();
    }
  } catch (e) {
    // Never crash without printing: for example, a leftover emulator from a broken runner
    // still holds 8080, so the stand-in for the golfer's emulators cannot start.
    check(`the check stopped early (${e.code === 'EADDRINUSE' ? 'something is still listening on 8080, 9099 or 5000' : 'unexpected error'})`, false, String(e.message).split('\n')[0]);
  } finally {
    fs.rmSync(TMP, { recursive: true, force: true });
  }

  const after = await afterState();
  check('at the end nothing of the check is left: ports free, no Firestore emulator java.exe', !after.busy.length && !after.java.length, `busy: ${after.busy.join(',') || 'none'}; java: ${after.java.join(',') || 'none'}`);

  for (const x of results) console.log(`${x.ok ? 'PASS' : 'FAIL'}  ${x.name}${x.note ? `\n      ${x.note}` : ''}`);
  const failed = results.filter((x) => !x.ok).length;
  console.log(`\n${results.length - failed} of ${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
