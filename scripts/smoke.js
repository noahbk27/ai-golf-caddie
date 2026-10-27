/**
 * Firebase emulator smoke test (issue #6)
 *
 * Starts the Auth, Firestore and Hosting emulators, checks each answers,
 * checks Hosting serves src/index.html, then stops everything. Exits 0
 * only if every check passed. Plain Node, no dependencies, no login
 * (the project ID in .firebaserc starts with "demo-").
 *
 * Run from the repo root: node scripts/smoke.js
 */
const { spawn, spawnSync } = require('node:child_process');
const net = require('node:net');
const http = require('node:http');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PORTS = { Auth: 9099, Firestore: 8080, Hosting: 5000 };
const START_TIMEOUT_MS = 90000;

const results = [];
function record(name, ok, detail = '') {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' - ' + detail : ''}`);
}

function portOpen(port) {
  return new Promise((resolve) => {
    const sock = net.connect({ port, host: '127.0.0.1' });
    sock.once('connect', () => { sock.destroy(); resolve(true); });
    sock.once('error', () => resolve(false));
  });
}

async function waitForPorts() {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const open = await Promise.all(Object.values(PORTS).map(portOpen));
    if (open.every(Boolean)) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function get(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

// On Windows the emulators are a tree of child processes (cmd -> node -> java),
// so killing only the parent leaves them running. taskkill /T takes the tree.
function stopTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

async function main() {
  const preexisting = (await Promise.all(Object.values(PORTS).map(portOpen))).some(Boolean);
  if (preexisting) {
    console.error('A port in use already (9099, 8080 or 5000). Stop other emulators first.');
    process.exit(2);
  }

  // shell: true so Windows resolves firebase.cmd
  const emulators = spawn('firebase emulators:start', { cwd: ROOT, shell: true, stdio: 'ignore' });
  let exitCode = 1;
  try {
    const up = await waitForPorts();
    record('emulators start and open ports 9099, 8080, 5000', up);
    if (up) {
      for (const [name, port] of Object.entries(PORTS)) {
        record(`${name} emulator answers on ${port}`, await portOpen(port));
      }
      const page = await get(`http://127.0.0.1:${PORTS.Hosting}/index.html`);
      record(
        'Hosting serves src/index.html',
        page.status === 200 && page.body.includes('<html'),
        `HTTP ${page.status}`
      );
    }
    exitCode = results.every(Boolean) ? 0 : 1;
  } catch (err) {
    record('smoke script ran without error', false, err.message);
  } finally {
    stopTree(emulators);
    await new Promise((r) => setTimeout(r, 1500));
    const stillOpen = (await Promise.all(Object.values(PORTS).map(portOpen))).some(Boolean);
    record('emulators stopped, ports released', !stillOpen);
    if (stillOpen) exitCode = 1;
  }
  process.exit(exitCode);
}

main();
