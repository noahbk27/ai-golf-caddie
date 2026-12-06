/**
 * Pure helpers for scripts/run-rules-tests.js (issue #50): reading netstat,
 * recognising the Firestore emulator by its command line, and wording the
 * refusal. No processes, no network, no globals read.
 *
 * Why the runner exists: Firebase starts the Firestore emulator as two Java
 * processes, a launcher that starts the real server. When `emulators:exec`
 * finishes it sends SIGINT to the launcher only. On Windows that ends the
 * launcher without reaching the server, which keeps running with no parent and
 * keeps ports 8080 and 9150 until someone kills it.
 */

// What `emulators:exec --only firestore` binds: Firestore, its websocket, the hub and the logging emulator.
const NEEDED_PORTS = [8080, 9150, 4400, 4500];
// The golfer's own Hosting and Auth emulators. Not bound by the rules test, but if
// they are up the golfer's emulators are running, and the test must not start beside them.
const GOLFER_PORTS = [5000, 9099];
const CHECK_PORTS = [...NEEDED_PORTS, ...GOLFER_PORTS];
// Where the Firestore emulator listens; what is left after a run is found here.
const LEFTOVER_PORTS = [8080, 9150];

/** {port: [pid, ...]} for the ports that have a listener in `netstat -ano -p tcp` output. */
function listenersByPort(netstatText, ports) {
  const found = {};
  for (const line of String(netstatText).split(/\r?\n/)) {
    const m = line.match(/^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$/);
    if (!m) continue;
    const port = Number(m[1]);
    const pid = Number(m[2]);
    if (!ports.includes(port) || pid === 0) continue;
    found[port] = found[port] || [];
    if (!found[port].includes(pid)) found[port].push(pid);
  }
  return found;
}

/** True only for the Firestore emulator's Java command line (the jar Firebase downloads). */
function isFirestoreEmulatorCommand(commandLine) {
  const c = String(commandLine || '');
  return /java(\.exe)?["']?\s/i.test(c) && /cloud-firestore-emulator-[\w.]+\.jar/.test(c);
}

/** The message shown when the test refuses to start; names the ports and says nothing was touched. */
function busyMessage(busyPorts) {
  const names = { 8080: 'Firestore', 9150: 'Firestore websocket', 4400: 'emulator hub', 4500: 'emulator logging', 5000: 'Hosting', 9099: 'Auth' };
  const list = busyPorts.map((p) => `${p} (${names[p] || 'in use'})`).join(', ');
  return [
    `Not started: these ports are already in use: ${list}.`,
    'The Firebase emulators may be running, and the rules test starts its own Firestore emulator on 8080.',
    'Nothing was stopped or changed. Stop the emulators (Ctrl+C in the terminal that started them), then run this again.',
  ].join('\n');
}

/** Only a plain relative or absolute path with no spaces or quotes, because it goes into a shell command. */
function isSafeTestFilePath(p) {
  return typeof p === 'string' && /^[\w./\\:-]+$/.test(p) && !p.includes('..');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    NEEDED_PORTS, GOLFER_PORTS, CHECK_PORTS, LEFTOVER_PORTS,
    listenersByPort, isFirestoreEmulatorCommand, busyMessage, isSafeTestFilePath,
  };
}
