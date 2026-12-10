#!/usr/bin/env node
/**
 * `npm run emulators` (issue #52): start the Firebase emulators with the saved
 * data (#44), and leave no Firestore emulator running after Ctrl+C.
 *
 *   node scripts/run-emulators.js [-- <firebase arguments>]
 *
 * With no arguments it runs `firebase emulators:start --import=emulator-data
 * --export-on-exit=emulator-data`. The arguments after `--` exist so a check
 * can run a short-lived `emulators:exec` through the same wrapper
 * (scripts/check-emulators-cleanup.js); the golfer never needs them.
 *
 * Before: if any emulator port (8080, 9150, 4400, 4500, 5000, 9099) is in use,
 * it does not start. It prints each port and process ID, and for a Firestore
 * emulator left behind by an earlier stop it prints the command to stop it. It
 * stops nothing and asks nothing, so a program the golfer is using, or their
 * running emulators, are never touched.
 *
 * During: Ctrl+C goes to everything on the console, this wrapper included. The
 * wrapper ignores it and waits, so Firebase can finish saving emulator-data
 * before anything else happens.
 *
 * After: Firebase stops the Firestore emulator's Java launcher only. On Windows
 * the server it started survives, holding 8080 and 9150 (see rules-runner-lib.js).
 * Because those ports were free before the start, what still listens on them is
 * from this run. It is stopped only if its command line is the Firestore
 * emulator jar (shared with `npm run test:rules`, in emulator-ports.js).
 *
 * Exit code: Firebase's own, or 1 if the ports could not be freed. Closing the
 * window or killing the process tree skips both the save and this cleanup.
 */
const { spawn } = require('node:child_process');
const path = require('node:path');
const {
  CHECK_PORTS, EMULATOR_START_ARGS, classifyBusy, startBlockedMessage, quoteArg, staleEmulatorWarning,
} = require('./rules-runner-lib.js');
const { busyPorts, netstatListeners, commandLineOf, cleanUp } = require('./emulator-ports.js');

const ROOT = path.join(__dirname, '..');

function firebaseArgs(argv) {
  if (!argv.length) return EMULATOR_START_ARGS;
  if (argv[0] !== '--' || argv.length < 2) { console.error('Stopped: the only argument is -- followed by the firebase arguments'); process.exit(1); }
  return argv.slice(1);
}

// Who holds the busy ports, as far as this machine can tell (netstat and PowerShell are Windows tools).
function describeBusy(busy) {
  let listeners = {};
  const commandLines = {};
  try {
    listeners = netstatListeners(CHECK_PORTS);
    for (const pid of new Set(Object.values(listeners).flat())) commandLines[pid] = commandLineOf(pid);
  } catch { /* not Windows, or netstat failed: the ports are still named, with the owner not found */ }
  return classifyBusy(busy, listeners, commandLines);
}

async function main() {
  const args = firebaseArgs(process.argv.slice(2));

  const busy = await busyPorts(CHECK_PORTS);
  if (busy.length) {
    console.error(startBlockedMessage(describeBusy(busy)));
    process.exit(1);
  }

  // Ctrl+C also reaches Firebase, which saves and exits; this wrapper waits for it.
  process.on('SIGINT', () => {});

  const command = `firebase ${args.map(quoteArg).join(' ')}`;
  const code = await new Promise((resolve) => {
    const child = spawn(command, { cwd: ROOT, shell: true, stdio: 'inherit' });
    child.on('exit', (c) => resolve(c === null ? 1 : c));
    child.on('error', () => resolve(1));
  });

  const report = await cleanUp();
  if (report.stopped.length) {
    console.log(`\nCleanup: stopped the leftover Firestore emulator (pid ${report.stopped.join(', ')}) that Firebase's shutdown missed.`);
  } else if (!report.left.length && !(report.busy && report.busy.length)) {
    console.log('\nCleanup: nothing left running; ports 8080 and 9150 are free.');
  }
  if (report.busy && report.busy.length) console.error(staleEmulatorWarning(report.busy));
  if (report.left.length) {
    console.error(`\nCleanup failed: something is still listening on 8080 or 9150 (pid ${report.left.join(', ')}). It was left alone unless it is the Firestore emulator.`);
    process.exit(1);
  }
  process.exit(code);
}

main();
