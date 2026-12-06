/**
 * Tests for `npm run emulators` (issue #52): the pure helpers in
 * scripts/rules-runner-lib.js and the promises written into
 * scripts/run-emulators.js. One test per acceptance criterion where a unit test
 * can show it, numbered as in docs/Backlog.md ("Stopping the emulators leaves
 * no Firestore emulator running").
 *
 * AC1, AC2 and AC4 need real emulators: `npm run test:emulators:cleanup`
 * (Windows, a few minutes) covers AC1, AC3, AC4 and AC5 end to end, and AC2
 * (the save on Ctrl+C) is the owner's Ctrl+C test, because a script cannot
 * send Ctrl+C. Run: npm run test:scripts
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  EMULATOR_START_ARGS, classifyBusy, startBlockedMessage, quoteArg,
} = require('./rules-runner-lib.js');

const read = (...p) => fs.readFileSync(path.join(__dirname, ...p), 'utf8');
const WRAPPER = read('run-emulators.js');
const PKG = JSON.parse(read('..', 'package.json'));

const JAVA = '"C:\\Program Files\\Java\\jdk-21\\bin\\java.exe" -jar C:\\Users\\x\\.cache\\firebase\\emulators\\cloud-firestore-emulator-v1.20.2.jar --port 8080';
const NODE = '"C:\\Program Files\\nodejs\\node.exe" C:\\Users\\x\\firebase-tools\\lib\\bin\\firebase.js emulators:start';

test('the default arguments load and save emulator-data/ (#44 still holds)', () => {
  assert.deepEqual(EMULATOR_START_ARGS, ['emulators:start', '--import=emulator-data', '--export-on-exit=emulator-data']);
  assert.equal(PKG.scripts.emulators, 'node scripts/run-emulators.js');
  assert.equal(PKG.scripts['emulators:save'], 'firebase emulators:export emulator-data --force');
});

test('#52 AC3: a Firestore emulator alone on 8080 and 9150 is a leftover, named with its process ID and the command to stop it', () => {
  const entries = classifyBusy([8080, 9150], { 8080: [4242], 9150: [4242] }, { 4242: JAVA });
  assert.deepEqual(entries.map((e) => e.kind), ['leftover', 'leftover']);
  const text = startBlockedMessage(entries);
  assert.match(text, /8080 \(Firestore\): pid 4242, a Firestore emulator left behind/);
  assert.match(text, /9150 \(Firestore websocket\): pid 4242/);
  assert.match(text, /taskkill \/pid 4242 \/T \/F/);
  assert.equal((text.match(/taskkill/g) || []).length, 1, 'one command for one process, listed once');
  assert.match(text, /Nothing was stopped or changed\./);
  assert.doesNotMatch(text, /\?|\(y\/n\)|press|confirm/i, 'it asks nothing');
});

test('#52 AC3/AC5: emulators that are already running are not offered as something to kill', () => {
  const entries = classifyBusy([4400, 5000, 8080, 9099, 9150], { 4400: [1], 5000: [1], 9099: [1], 8080: [2], 9150: [2] }, { 1: NODE, 2: JAVA });
  assert.deepEqual(entries.filter((e) => e.port === 8080 || e.port === 9150).map((e) => e.kind), ['running', 'running']);
  const text = startBlockedMessage(entries);
  assert.doesNotMatch(text, /taskkill/);
  assert.match(text, /already running/);
  assert.match(text, /Ctrl\+C/);
});

test('#52 AC5: any other program on a port is named by port and pid, with no stop command', () => {
  const entries = classifyBusy([5000], { 5000: [777] }, { 777: '"C:\\Python\\python.exe" -m http.server 5000' });
  assert.deepEqual(entries, [{ port: 5000, pid: 777, kind: 'other' }]);
  const text = startBlockedMessage(entries);
  assert.match(text, /5000 \(Hosting\): pid 777, not a Firestore emulator/);
  assert.doesNotMatch(text, /taskkill/);
  assert.match(text, /left alone/);
});

test('#52 AC5: a Firestore-looking jar on a port that is not 8080 or 9150 is "other", and so is an unknown owner', () => {
  assert.equal(classifyBusy([9099], { 9099: [9] }, { 9: JAVA })[0].kind, 'other');
  const unknown = classifyBusy([8080], {}, {});
  assert.deepEqual(unknown, [{ port: 8080, pid: null, kind: 'other' }]);
  assert.match(startBlockedMessage(unknown), /8080 \(Firestore\): owner not found/);
});

test('#52 AC3: a leftover next to a different program on another port is still only a command for the leftover', () => {
  const entries = classifyBusy([4500, 8080], { 4500: [31], 8080: [4242] }, { 31: 'node.exe other.js', 4242: JAVA });
  const text = startBlockedMessage(entries);
  assert.match(text, /taskkill \/pid 4242 \/T \/F/);
  assert.doesNotMatch(text, /taskkill \/pid 31/);
});

test('arguments are quoted for the shell only when they need it', () => {
  assert.equal(quoteArg('--import=emulator-data'), '--import=emulator-data');
  assert.equal(quoteArg('emulators:exec'), 'emulators:exec');
  assert.equal(quoteArg('node -e 0'), '"node -e 0"');
  assert.equal(quoteArg('say "hi"'), '"say \\"hi\\""');
});

test('#52 AC3/AC5: the wrapper checks the ports and refuses before it starts anything, and asks nothing', () => {
  const check = WRAPPER.indexOf('const busy = await busyPorts(CHECK_PORTS);');
  const start = WRAPPER.indexOf('spawn(command');
  assert.ok(check > -1 && start > -1 && check < start);
  assert.match(WRAPPER, /if \(busy\.length\) \{\s*console\.error\(startBlockedMessage\(describeBusy\(busy\)\)\);\s*process\.exit\(1\);/);
  assert.doesNotMatch(WRAPPER, /readline|prompt\(|process\.stdin|inquirer/);
});

test('#52 AC1/AC2: the wrapper ignores Ctrl+C before it starts Firebase and waits for it, then cleans up', () => {
  const ignore = WRAPPER.indexOf("process.on('SIGINT', () => {});");
  const start = WRAPPER.indexOf('spawn(command');
  assert.ok(ignore > -1 && ignore < start, 'SIGINT is ignored before Firebase starts');
  assert.match(WRAPPER, /const code = await new Promise[\s\S]*?const report = await cleanUp\(\);/);
  assert.match(WRAPPER, /process\.exit\(code\);/);
  assert.doesNotMatch(WRAPPER, /child\.kill|process\.kill\(/, 'it never signals Firebase itself, so the save is not interrupted');
});

test('#52 AC3/AC5: the wrapper has no way to stop a process before the start; the only stop is the shared Firestore-jar cleanup', () => {
  assert.doesNotMatch(WRAPPER, /taskkill|Stop-Process|killall|pkill|process\.kill\(/);
  const ports = read('emulator-ports.js');
  assert.equal((ports.match(/taskkill/g) || []).length, 1);
  assert.match(WRAPPER, /require\('\.\/emulator-ports\.js'\)/);
});

test('the new runner and its end-to-end check are in package.json', () => {
  assert.match(PKG.scripts['test:scripts'], /emulators-runner\.test\.js/);
  assert.equal(PKG.scripts['test:emulators:cleanup'], 'node scripts/check-emulators-cleanup.js');
});

test('the seed script tells you to start the emulators with npm run emulators, so the wrapper and the save on exit are used', () => {
  const seed = read('seed-demo-user.js');
  assert.match(seed, /Start them first: npm run emulators/);
  assert.doesNotMatch(seed, /Start them first: firebase emulators:start/);
});
