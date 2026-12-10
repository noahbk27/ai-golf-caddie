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
const { spawn } = require('node:child_process');
const path = require('node:path');
const { CHECK_PORTS, busyMessage, isSafeTestFilePath, staleEmulatorWarning } = require('./rules-runner-lib.js');
const { busyPorts, cleanUp } = require('./emulator-ports.js');

const ROOT = path.join(__dirname, '..');

function parseArgs(argv) {
  let file = 'scripts/rules.test.js';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--file') file = argv[++i];
    else { console.error(`Stopped: unknown argument ${argv[i]}`); process.exit(1); }
  }
  if (!isSafeTestFilePath(file)) { console.error('Stopped: --file must be a plain path with no spaces or quotes'); process.exit(1); }
  return { file };
}

async function main() {
  const { file } = parseArgs(process.argv.slice(2));

  const busy = await busyPorts(CHECK_PORTS);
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
