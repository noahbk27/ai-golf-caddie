/**
 * Tests for the rules-test runner (issue #50): the helpers in rules-runner-lib.js
 * and the promises made by scripts/run-rules-tests.js. Run: npm run test:scripts
 *
 * The source-text checks pass even if the runner misbehaves. What proves it is
 * scripts/check-rules-cleanup.js (npm run test:rules:cleanup), which runs the
 * real command on Windows and then looks at the ports and processes.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  NEEDED_PORTS, GOLFER_PORTS, CHECK_PORTS, LEFTOVER_PORTS,
  listenersByPort, isFirestoreEmulatorCommand, busyMessage, isSafeTestFilePath,
} = require('./rules-runner-lib.js');

const RUNNER = fs.readFileSync(path.join(__dirname, 'run-rules-tests.js'), 'utf8');
// The port and process helpers moved here in #52, shared with scripts/run-emulators.js.
const PORTS = fs.readFileSync(path.join(__dirname, 'emulator-ports.js'), 'utf8');
const PKG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));

const NETSTAT = [
  '  Proto  Local Address          Foreign Address        State           PID',
  '  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       1304',
  '  TCP    127.0.0.1:4400         0.0.0.0:0              LISTENING       27776',
  '  TCP    127.0.0.1:8080         0.0.0.0:0              LISTENING       1012',
  '  TCP    127.0.0.1:9150         0.0.0.0:0              LISTENING       1012',
  '  TCP    [::1]:5000             [::]:0                 LISTENING       16520',
  '  TCP    127.0.0.1:8080         127.0.0.1:50321        ESTABLISHED     1012',
  '  TCP    127.0.0.1:50321        127.0.0.1:8080         ESTABLISHED     9999',
  '  TCP    0.0.0.0:80800          0.0.0.0:0              LISTENING       4242',
].join('\r\n');

test('netstat: listeners on the ports asked about are found, with their pids', () => {
  assert.deepEqual(listenersByPort(NETSTAT, [8080, 9150]), { 8080: [1012], 9150: [1012] });
  assert.deepEqual(listenersByPort(NETSTAT, [4400, 5000]), { 4400: [27776], 5000: [16520] });
});

test('netstat: established connections, other ports and a longer port number are not mistaken for a listener', () => {
  assert.deepEqual(listenersByPort(NETSTAT, [50321]), {});
  assert.deepEqual(listenersByPort(NETSTAT, [8080]), { 8080: [1012] }); // not 80800, not the ESTABLISHED row
  assert.deepEqual(listenersByPort('', [8080]), {});
});

test('the Firestore emulator is recognised only by its Java command line', () => {
  const real = '"C:\\Program Files\\Java\\jdk-21\\bin\\java.exe" -Dgoogle.cloud_firestore.debug_log_level=FINE -Duser.language=en -jar C:\\Users\\x\\.cache\\firebase\\emulators\\cloud-firestore-emulator-v1.22.0.jar --host 127.0.0.1 --port 8080';
  assert.equal(isFirestoreEmulatorCommand(real), true);
  assert.equal(isFirestoreEmulatorCommand('java -Dgoogle.cloud_firestore.debug_log_level=FINE -jar C:\\x\\cloud-firestore-emulator-v1.22.0.jar'), true);
  for (const other of ['', undefined, 'node server.js --port 8080', '"C:\\Program Files\\nodejs\\node.exe" cloud-firestore-emulator-v1.jar',
    'java -jar some-other-app.jar --port 8080', 'notepad.exe cloud-firestore-emulator-v1.22.0.jar']) {
    assert.equal(isFirestoreEmulatorCommand(other), false, String(other));
  }
});

test('#50 AC4: the refusal names every busy port and says nothing was stopped', () => {
  const m = busyMessage([5000, 8080, 9099]);
  for (const s of ['5000 (Hosting)', '8080 (Firestore)', '9099 (Auth)', 'Not started', 'Nothing was stopped or changed', 'Ctrl+C']) assert.ok(m.includes(s), s);
});

test('the ports checked before the run include the ones the test binds and the golfer\'s own emulators', () => {
  for (const p of [8080, 9150, 4400, 4500, 5000, 9099]) assert.ok(CHECK_PORTS.includes(p), String(p));
  assert.deepEqual(NEEDED_PORTS, [8080, 9150, 4400, 4500]);
  assert.deepEqual(GOLFER_PORTS, [5000, 9099]);
  assert.deepEqual(LEFTOVER_PORTS, [8080, 9150]);
});

test('a test file path with a space, a quote, a parent folder or a shell character is refused', () => {
  assert.equal(isSafeTestFilePath('scripts/rules.test.js'), true);
  assert.equal(isSafeTestFilePath('C:\\repo\\scripts\\x.test.js'), true);
  for (const bad of ['a b.js', 'a"b.js', '../x.js', 'x.js; rm -rf /', 'x.js && y', '$(x).js', '', undefined, 5]) assert.equal(isSafeTestFilePath(bad), false, String(bad));
});

test('npm run test:rules goes through the runner, and the runner is in the scripts tests', () => {
  assert.equal(PKG.scripts['test:rules'], 'node scripts/run-rules-tests.js');
  assert.match(PKG.scripts['test:scripts'], /rules-runner\.test\.js/);
  assert.equal(PKG.scripts['test:rules:cleanup'], 'node scripts/check-rules-cleanup.js');
});

test('#50 AC4: the runner checks the ports and refuses before it starts anything', () => {
  const check = RUNNER.indexOf('const busy = await busyPorts(CHECK_PORTS);');
  const start = RUNNER.indexOf("spawn(command");
  assert.ok(check > -1 && start > -1 && check < start, 'the port check comes before the emulator starts');
  assert.match(RUNNER, /if \(busy\.length\) \{\s*console\.error\(busyMessage\(busy\)\);\s*process\.exit\(1\);/);
});

test('#50 AC1/AC2: cleanup runs after the tests finish, whether they passed or failed', () => {
  assert.match(RUNNER, /const code = await new Promise[\s\S]*?const report = await cleanUp\(\);/);
  assert.match(RUNNER, /process\.exit\(code\);/); // the test run's own exit code is kept, so a failure still fails
});

test('the runner only stops a process on 8080 or 9150 whose command line is the Firestore emulator, and never itself', () => {
  assert.match(PORTS, /if \(pid !== process\.pid && isFirestoreEmulatorCommand\(commandLineOf\(pid\)\)\) \{\s*execFileSync\('taskkill'/);
  assert.equal((PORTS.match(/taskkill/g) || []).length, 1, 'exactly one place that stops a process');
  assert.doesNotMatch(PORTS, /taskkill['"],\s*\[[^\]]*'\/IM'|Stop-Process -Name|killall|pkill|process\.kill\(/);
  assert.match(PORTS, /\/\^\\d\+\$\/\.test\(String\(pid\)\)/); // a pid is checked to be a number before it reaches PowerShell
});

test('the runner waits for a clean exit before force-stopping anything', () => {
  assert.match(PORTS, /for \(let i = 0; i < 10; i\+\+\) \{\s*if \(!\(await portInUse\(8080\)\) && !\(await portInUse\(9150\)\)\) return \{ stopped: \[\], left: \[\] \};\s*await sleep\(500\);/);
});

// ---- issue #104: off Windows, ports still busy after a stop are a warning, never a failure ----

const net = require('node:net');
const { cleanUp } = require('./emulator-ports.js');
const { staleEmulatorWarning } = require('./rules-runner-lib.js');

function listen(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(null));
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

test('#104 AC1: off Windows, ports 8080 and 9150 still busy after the wait come back as busy, with nothing stopped and nothing left (so no failure)', async (t) => {
  const servers = [await listen(8080), await listen(9150)];
  if (servers.some((s) => !s)) { servers.forEach((s) => s && s.close()); t.skip('8080 or 9150 is in use on this machine'); return; }
  try {
    for (const platform of ['darwin']) { // 'linux' takes the same branch (anything but win32)
      const report = await cleanUp(platform);
      assert.deepEqual(report, { stopped: [], left: [], busy: [8080, 9150] }, platform);
    }
  } finally {
    servers.forEach((s) => s.close());
  }
});

test('#104 AC2: off Windows with both ports free, cleanUp finds nothing left and nothing busy', async (t) => {
  const probes = [await listen(8080), await listen(9150)];
  probes.forEach((s) => s && s.close());
  if (probes.some((s) => !s)) { t.skip('8080 or 9150 is in use on this machine'); return; }
  assert.deepEqual(await cleanUp('darwin'), { stopped: [], left: [] });
});

test('#104 AC1: the warning names the busy ports, says to stop the process by hand, and says it is not a failure', () => {
  const text = staleEmulatorWarning([8080, 9150]);
  assert.match(text, /ports 8080 and 9150 are still in use/);
  assert.match(text, /stop it by hand/);
  assert.match(text, /not a failure/);
  assert.doesNotMatch(text, /taskkill|Cleanup failed/);
  assert.match(staleEmulatorWarning([9150]), /port 9150 is still in use/);
  assert.match(staleEmulatorWarning([8080]), /port 8080 is still in use/);
  assert.doesNotMatch(staleEmulatorWarning([8080]), /ports|are still/);
});

test('#104 AC1/AC3: both runners print the warning, keep the Windows failure message, and still exit with the run\'s own code', () => {
  for (const [name, source] of [['run-emulators.js', fs.readFileSync(path.join(__dirname, 'run-emulators.js'), 'utf8')], ['run-rules-tests.js', RUNNER]]) {
    assert.match(source, /if \(report\.busy && report\.busy\.length\) console\.error\(staleEmulatorWarning\(report\.busy\)\);/, name);
    assert.match(source, /Cleanup failed: something is still listening on 8080 or 9150/, name);
    assert.match(source, /process\.exit\(code\);/, name);
    assert.doesNotMatch(source, /not Windows: stop it by hand/, name);
  }
  assert.doesNotMatch(PORTS, /not Windows: stop it by hand/);
});

// ---- issue #108: the browser checks' temp-profile cleanup retries, then warns, and never throws ----

const { removeTempDir } = require('./emulator-ports.js');

test('#108 AC1: the helper asks fs.rmSync to retry (maxRetries and retryDelay) and reports success', () => {
  const calls = [];
  assert.equal(removeTempDir('C:/tmp/profile', (dir, opts) => calls.push([dir, opts])), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'C:/tmp/profile');
  assert.equal(calls[0][1].recursive, true);
  assert.equal(calls[0][1].force, true);
  assert.ok(calls[0][1].maxRetries >= 5, 'several retries');
  assert.ok(calls[0][1].retryDelay >= 100, 'a pause between them');
});

test('#108 AC1: a real folder is deleted', () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'caddie-108-'));
  fs.writeFileSync(path.join(dir, 'a.txt'), 'x');
  assert.equal(removeTempDir(dir), true);
  assert.equal(fs.existsSync(dir), false);
});

test('#108 AC2: a folder that cannot be deleted gives a warning naming it, returns false and does not throw', () => {
  const warned = [];
  const original = console.warn;
  console.warn = (m) => warned.push(String(m));
  try {
    const err = Object.assign(new Error('EPERM, Permission denied'), { code: 'EPERM' });
    assert.equal(removeTempDir('C:/tmp/caddie-club-check-xyz', () => { throw err; }), false);
  } finally {
    console.warn = original;
  }
  assert.equal(warned.length, 1);
  assert.match(warned[0], /caddie-club-check-xyz/);
  assert.match(warned[0], /EPERM/);
});

test('#108 AC3: none of the five browser checks calls a bare fs.rmSync on its profile folder', () => {
  for (const name of ['check-club-setup', 'check-offline-recommend', 'check-password-reset', 'check-short-game-map', 'check-skip-hole']) {
    const source = fs.readFileSync(path.join(__dirname, name + '.js'), 'utf8');
    assert.doesNotMatch(source, /fs\.rmSync\(profile/, name);
    assert.match(source, /removeTempDir\(profile\);/, name);
    assert.match(source, /const \{ busyPorts, cleanUp, removeTempDir \} = require\('\.\/emulator-ports\.js'\);/, name);
  }
});
