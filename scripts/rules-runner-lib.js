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

// The arguments `npm run emulators` passes to firebase (issue #44): load and save emulator-data/.
/** The warning for a non-Windows system where 8080 or 9150 is still busy after the emulators stopped (issue #104). */
function staleEmulatorWarning(ports) {
  const many = ports.length > 1;
  return `\nWarning: ${many ? 'ports' : 'port'} ${ports.join(' and ')} ${many ? 'are' : 'is'} still in use after the emulators stopped. A Firestore emulator may still be running; stop it by hand (find the process that listens on ${ports.join(' or ')}) before starting the emulators again. This is not a failure of this run.`;
}

const EMULATOR_START_ARGS = ['emulators:start', '--import=emulator-data', '--export-on-exit=emulator-data'];
// If any of these is up, the emulators are running, as opposed to a Firestore emulator left behind.
const RUNNING_MARKER_PORTS = [4400, 5000, 9099];

const PORT_NAMES = { 8080: 'Firestore', 9150: 'Firestore websocket', 4400: 'emulator hub', 4500: 'emulator logging', 5000: 'Hosting', 9099: 'Auth' };

/**
 * Sorts what holds the busy ports into entries { port, pid, kind } (issue #52).
 * kind is 'leftover' for a Firestore emulator on 8080 or 9150 when nothing says the
 * emulators are running (the orphan Firebase leaves behind), 'running' for the same
 * process when they are, and 'other' for anything else, including a port whose owner
 * could not be found (pid null). `listeners` is {port: [pid]}, `commandLines` is {pid: text}.
 */
function classifyBusy(busyPorts, listeners, commandLines) {
  const running = RUNNING_MARKER_PORTS.some((p) => busyPorts.includes(p));
  const entries = [];
  for (const port of [...busyPorts].sort((a, b) => a - b)) {
    const pids = (listeners && listeners[port]) || [];
    if (!pids.length) { entries.push({ port, pid: null, kind: 'other' }); continue; }
    for (const pid of pids) {
      const firestore = isFirestoreEmulatorCommand((commandLines || {})[pid]);
      let kind = 'other';
      if (firestore && LEFTOVER_PORTS.includes(port)) kind = running ? 'running' : 'leftover';
      entries.push({ port, pid, kind });
    }
  }
  return entries;
}

/**
 * The text `npm run emulators` prints instead of starting when a port is taken.
 * It names each port and process ID. For a leftover Firestore emulator it gives the command
 * to stop it; it never stops anything itself and asks nothing.
 */
function startBlockedMessage(entries) {
  const lines = ['Not started: these ports are already in use:'];
  for (const e of entries) {
    const name = PORT_NAMES[e.port] || 'in use';
    const who = e.pid === null ? 'owner not found' : `pid ${e.pid}`;
    const what = e.kind === 'leftover' ? 'a Firestore emulator left behind by an earlier stop'
      : e.kind === 'running' ? 'the Firestore emulator of emulators that are already running'
        : 'not a Firestore emulator';
    lines.push(`  ${e.port} (${name}): ${who}, ${what}`);
  }
  const leftovers = [...new Set(entries.filter((e) => e.kind === 'leftover').map((e) => e.pid))];
  if (leftovers.length) {
    lines.push('To stop the leftover Firestore emulator, run:');
    for (const pid of leftovers) lines.push(`  taskkill /pid ${pid} /T /F`);
    lines.push('then run npm run emulators again.');
  }
  if (entries.some((e) => e.kind === 'running')) lines.push('The emulators look to be running already. Stop them with Ctrl+C in the terminal that started them.');
  if (entries.some((e) => e.kind === 'other')) lines.push('Whatever else holds a port was left alone; stop that program yourself, or free the port, and run this again.');
  lines.push('Nothing was stopped or changed.');
  return lines.join('\n');
}

/** One argument for a shell command line: left as is when plain, otherwise double-quoted. */
function quoteArg(a) {
  const s = String(a);
  return /^[\w.=:/\\-]+$/.test(s) ? s : `"${s.replace(/"/g, '\\"')}"`;
}

/** Only a plain relative or absolute path with no spaces or quotes, because it goes into a shell command. */
function isSafeTestFilePath(p) {
  return typeof p === 'string' && /^[\w./\\:-]+$/.test(p) && !p.includes('..');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    NEEDED_PORTS, GOLFER_PORTS, CHECK_PORTS, LEFTOVER_PORTS,
    listenersByPort, isFirestoreEmulatorCommand, busyMessage, isSafeTestFilePath,
    EMULATOR_START_ARGS, RUNNING_MARKER_PORTS, classifyBusy, startBlockedMessage, quoteArg,
    staleEmulatorWarning,
  };
}
