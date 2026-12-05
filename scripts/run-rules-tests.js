#!/usr/bin/env node
/**
 * `npm run test:rules` (issue #50): run the Firestore rules tests against a
 * short-lived emulator, and leave nothing running afterwards.
 *
 *   node scripts/run-rules-tests.js [--file <test file>]
 *
 * Before: it refuses to start if any port the run needs (8080, 9150, 4400,
 * 4500) or a port of the golfer's own emulators (5000, 9099) is already in
 * use. It stops nothing in that case, so the golfer's emulators are never
 * touched.
 *
 * After: `firebase emulators:exec` stops the emulator by sending SIGINT to the
 * Java launcher only. On Windows that leaves the real server running, orphaned,
 * holding 8080 and 9150 (see rules-runner-lib.js). Because the ports were free
 * before the run, anything still listening on 8080 or 9150 afterwards is from
 * this run. It is stopped only if its command line is the Firestore emulator
 * jar. Anything else on those ports is reported and left alone.
 *
 * Exit code: the test run's own, or 1 if the ports could not be freed.
 */
const { spawn, execFileSync } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const {
  CHECK_PORTS, LEFTOVER_PORTS, listenersByPort, isFirestoreEmulatorCommand, busyMessage, isSafeTestFilePath,
} = require('./rules-runner-lib.js');

const ROOT = path.join(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseArgs(argv) {
  let file = 'scripts/rules.test.js';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--file') file = argv[++i];
    else { console.error(`Stopped: unknown argument ${argv[i]}`); process.exit(1); }
  }
  if (!isSafeTestFilePath(file)) { console.error('Stopped: --file must be a plain path with no spaces or quotes'); process.exit(1); }
  return { file };
}

// A port is in use if something accepts a connection on it.
function portInUse(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    const done = (busy) => { socket.destroy(); resolve(busy); };
    socket.setTimeout(700, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}
async function busyPorts() {
  const busy = [];
  for (const p of CHECK_PORTS) if (await portInUse(p)) busy.push(p);
  return busy;
}

function netstatListeners() {
  const text = execFileSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8' });
  return listenersByPort(text, LEFTOVER_PORTS);
}
function commandLineOf(pid) {
  if (!/^\d+$/.test(String(pid))) return '';
  try {
    return execFileSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`], { encoding: 'utf8' }).trim();
  } catch { return ''; }
}

// Waits a few seconds for a clean exit, then stops what the run left behind. Returns a report.
async function cleanUp() {
  for (let i = 0; i < 10; i++) {
    if (!(await portInUse(8080)) && !(await portInUse(9150))) return { stopped: [], left: [] };
    await sleep(500);
  }
  // The orphan only happens on Windows, where this knows how to find and stop it.
  if (process.platform !== 'win32') return { stopped: [], left: ['(not Windows: stop it by hand)'] };

  const stopped = [];
  for (const pid of new Set(Object.values(netstatListeners()).flat())) {
    if (pid !== process.pid && isFirestoreEmulatorCommand(commandLineOf(pid))) {
      execFileSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' });
      stopped.push(pid);
    }
  }
  await sleep(1000);
  // Whatever still listens now is not the Firestore emulator (or could not be stopped).
  return { stopped, left: [...new Set(Object.values(netstatListeners()).flat())] };
}

async function main() {
  const { file } = parseArgs(process.argv.slice(2));

  const busy = await busyPorts();
  if (busy.length) {
    console.error(busyMessage(busy));
    process.exit(1);
  }

  const command = `firebase emulators:exec --only firestore "node --test ${file}"`;
  const code = await new Promise((resolve) => {
    const child = spawn(command, { cwd: ROOT, shell: true, stdio: 'inherit' });
    child.on('exit', (c) => resolve(c === null ? 1 : c));
    child.on('error', () => resolve(1));
  });

  const report = await cleanUp();
  if (report.stopped.length) {
    console.log(`\nCleanup: stopped the leftover Firestore emulator (pid ${report.stopped.join(', ')}) that Firebase's shutdown missed.`);
  } else if (!report.left.length) {
    console.log('\nCleanup: nothing left running; ports 8080 and 9150 are free.');
  }
  if (report.left.length) {
    console.error(`\nCleanup failed: something is still listening on 8080 or 9150 (pid ${report.left.join(', ')}). It was left alone unless it is the Firestore emulator.`);
    process.exit(1);
  }
  process.exit(code);
}

main();
