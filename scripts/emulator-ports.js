/**
 * Shared by scripts/run-rules-tests.js (#50) and scripts/run-emulators.js (#52):
 * finding what holds the emulator ports and stopping the Firestore emulator
 * that Firebase leaves behind on Windows. Moved here from run-rules-tests.js
 * unchanged in behavior. The pure parts are in rules-runner-lib.js.
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const {
  CHECK_PORTS, LEFTOVER_PORTS, listenersByPort, isFirestoreEmulatorCommand,
} = require('./rules-runner-lib.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
async function busyPorts(ports = CHECK_PORTS) {
  const busy = [];
  for (const p of ports) if (await portInUse(p)) busy.push(p);
  return busy;
}

/** {port: [pid]} for the given ports, from netstat (Windows). */
function netstatListeners(ports = LEFTOVER_PORTS) {
  const text = execFileSync('netstat', ['-ano', '-p', 'tcp'], { encoding: 'utf8' });
  return listenersByPort(text, ports);
}
function commandLineOf(pid) {
  if (!/^\d+$/.test(String(pid))) return '';
  try {
    return execFileSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`], { encoding: 'utf8' }).trim();
  } catch { return ''; }
}

/**
 * Waits a few seconds for a clean exit, then stops what the run left behind,
 * but only a process whose command line is the Firestore emulator jar.
 * Returns { stopped: [pid], left: [pid], busy: [port] }. `busy` is set only off Windows, where the
 * leftover cannot be found or stopped here: the ports still in use, for a warning (not a failure).
 * `platform` is a parameter so the non-Windows path can be tested.
 */
async function cleanUp(platform = process.platform) {
  for (let i = 0; i < 10; i++) {
    if (!(await portInUse(8080)) && !(await portInUse(9150))) return { stopped: [], left: [] };
    await sleep(500);
  }
  // The orphan only happens on Windows, where this knows how to find and stop it. Elsewhere it is not a
  // failure of the run: report which ports are still busy so the caller can warn.
  if (platform !== 'win32') {
    const busy = [];
    for (const p of [8080, 9150]) if (await portInUse(p)) busy.push(p);
    return { stopped: [], left: [], busy };
  }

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

/**
 * Deletes a temporary folder (a browser check's Chrome profile) and never throws (issue #108). Chrome can
 * hold a file for a moment after it is stopped, which made fs.rmSync fail with EPERM and crash the check
 * before its results printed. It retries (maxRetries and retryDelay), and if the folder still cannot be
 * removed it prints a warning naming the folder and returns false. `rm` is a parameter for the tests.
 */
function removeTempDir(dir, rm = fs.rmSync) {
  try {
    rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    return true;
  } catch (e) {
    console.warn(`Warning: could not delete the temporary folder ${dir} (${e.code || e.message}). It is safe to delete by hand; the results above are not affected.`);
    return false;
  }
}

module.exports = { sleep, portInUse, busyPorts, netstatListeners, commandLineOf, cleanUp, removeTempDir };
