/**
 * DEV · Emulator data survives a restart (#44). Source-text checks for the
 * safety rule: emulator-data/ holds the emulators' Auth accounts with
 * plain-text passwords (made-up, demo-only), so it must never be committed
 * or deployed. The save-and-reload behavior itself was checked by hand
 * against the real emulators; see docs/test-plan.md.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');

test('#44 AC6: .gitignore ignores emulator-data/', () => {
  const lines = read('.gitignore').split(/\r?\n/).map((l) => l.trim());
  assert.ok(lines.includes('emulator-data/'));
});

test('#44 negative: Hosting publishes only src/, and emulator-data/ is not inside it', () => {
  const hosting = JSON.parse(read('firebase.json')).hosting;
  assert.equal(hosting.public, 'src');
  assert.equal(fs.existsSync(path.join(ROOT, 'src', 'emulator-data')), false);
});

test('#44 negative: the README warns the folder holds plain-text emulator passwords', () => {
  const readme = read('README.md');
  assert.match(readme, /plain text/i);
  assert.match(readme, /git add -f|force-add/i);
});

// Since #52 `npm run emulators` goes through scripts/run-emulators.js, which starts
// Firebase with the arguments in EMULATOR_START_ARGS (scripts/rules-runner-lib.js).
test('#44: npm run emulators loads and saves emulator-data/', () => {
  const scripts = JSON.parse(read('package.json')).scripts;
  assert.equal(scripts.emulators, 'node scripts/run-emulators.js');
  const { EMULATOR_START_ARGS } = require(path.join(ROOT, 'scripts', 'rules-runner-lib.js'));
  assert.ok(EMULATOR_START_ARGS.includes('--import=emulator-data'));
  assert.ok(EMULATOR_START_ARGS.includes('--export-on-exit=emulator-data'));
  assert.match(read('scripts', 'run-emulators.js'), /return EMULATOR_START_ARGS;/, 'the wrapper uses them when no arguments are given');
});
