/**
 * DEV · Live on Firebase Hosting (#11). One test per acceptance criterion,
 * numbered as in docs/Backlog.md.
 *
 * These are source-text and file checks: they prove the repo is set up the way
 * the live deploy needs, and they pass even if the deployed site misbehaves.
 * The live behavior (create account, offline, two accounts, 375 px) was checked
 * in a browser against https://ai-golf-caddie-281e1.web.app; see
 * docs/test-plan.md. The rules themselves are tested in scripts/rules.test.js,
 * and the course script in scripts/courses.test.js.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');

// Every file Hosting would serve: all of src/ except test/ (firebase.json ignores it).
function deployedFiles(dir = path.join(ROOT, 'src'), out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (path.relative(path.join(ROOT, 'src'), full) === 'test') continue;
      deployedFiles(full, out);
    } else out.push(full);
  }
  return out;
}

test('#11 AC1: on any address except localhost the app uses the real project, and the live alias exists', () => {
  const fb = read('src', 'assets', 'firebase.js');
  assert.match(fb, /useEmulators \? emulatorConfig : liveConfig/);
  assert.match(fb, /\['localhost', '127\.0\.0\.1'\]\.includes\(window\.location\.hostname\)/);
  assert.match(fb, /projectId: 'ai-golf-caddie-281e1'/);
  const rc = JSON.parse(read('.firebaserc'));
  assert.equal(rc.projects.live, 'ai-golf-caddie-281e1');
  assert.equal(rc.projects.default, 'demo-ai-golf-caddie', 'the default stays the demo project, so tests and emulators never touch the real one');
});

test('#11 AC1: the emulator is only wired up on localhost, never on the live site', () => {
  assert.match(read('src', 'assets', 'auth.js'), /if \(useEmulators\) \{\s*connectAuthEmulator/);
  assert.match(read('src', 'assets', 'db.js'), /if \(useEmulators\) \{\s*connectFirestoreEmulator/);
});

test('#11 AC2 (negative): no demo login, password value or mock auth appears in any file Hosting serves', () => {
  const files = deployedFiles();
  assert.ok(files.length >= 20, 'found the deployable files');
  for (const f of files) {
    if (!/\.(html|js|css|md|json)$/.test(f)) continue;
    const text = fs.readFileSync(f, 'utf8');
    const rel = path.relative(ROOT, f);
    assert.doesNotMatch(text, /birdie18/, `${rel}: demo password`);
    assert.doesNotMatch(text, /demo@caddie\.app/, `${rel}: demo email`);
    assert.doesNotMatch(text, /Demo access/, `${rel}: demo note`);
    if (/\.(html|js)$/.test(f)) assert.doesNotMatch(text, /mock auth|mockAuth|localStorage|sessionStorage/i, `${rel}: mock auth or browser storage`);
    assert.doesNotMatch(text, /<input[^>]*type="password"[^>]*\svalue=/i, `${rel}: password input with a value`);
    assert.doesNotMatch(text, /private_key|client_email|adminsdk/i, `${rel}: key material`);
  }
});

test('#11 AC2 (negative): Hosting does not publish tests, scripts, config files or dotfiles', () => {
  const ignore = JSON.parse(read('firebase.json')).hosting.ignore;
  for (const pattern of ['test/**', '**/.*', '**/node_modules/**', 'firebase.json', '**/*.md']) assert.ok(ignore.includes(pattern), pattern);
  assert.equal(JSON.parse(read('firebase.json')).hosting.public, 'src', 'only src/ is served, so scripts/ and docs/ are not');
});

test('#11 AC2 (negative): no key file or key path is tracked, and the key pattern is ignored', () => {
  assert.match(read('.gitignore'), /^\*admin\*\.json$/m);
  assert.match(read('scripts', 'upsert-courses.js'), /'--key'/);
  for (const doc of ['README.md', 'docs/test-plan.md', 'docs/changelog.md', 'docs/Backlog.md', 'CLAUDE.md']) {
    assert.doesNotMatch(read(...doc.split('/')), /[A-Za-z]:[\\/]+Users[\\/]+[^\s`'"]*\.json|adminsdk-[a-z0-9]+-[0-9a-f]+/i, `${doc} names a key path`);
  }
});

test('#11 AC2: the seed can only reach the emulators, so it can never write to the live project', () => {
  const seed = read('scripts', 'seed-courses.js');
  assert.match(seed, /const FIRESTORE = 'http:\/\/127\.0\.0\.1:8080\/v1\/projects\/demo-ai-golf-caddie/);
  assert.doesNotMatch(seed, /ai-golf-caddie-281e1|firebaseio|googleapis\.com\/v1\/projects\/ai-golf/);
});

test('#11 AC3: offline persistence is on, so a golfer who signed in once keeps clubs, courses and score saving without signal', () => {
  const db = read('src', 'assets', 'db.js');
  assert.match(db, /persistentLocalCache\(\{ tabManager: persistentMultipleTabManager\(\) \}\)/);
  assert.match(db, /export function writeWithoutBlocking/);
});

test('#11 AC4: the course data file publishes Drumlins and Farmington Woods (the second since #91)', () => {
  const data = JSON.parse(read('scripts', 'courses-data.json'));
  assert.deepEqual(data.map((c) => c.id), ['drumlins', 'farmington-woods']);
  assert.equal(data[1].name, 'Farmington Woods');
  assert.equal(data[0].name, 'Drumlins Country Club');
});

test('#11 AC5 (negative): one account never sees another (the rule is in firestore.rules and tested in scripts/rules.test.js)', () => {
  assert.match(read('firestore.rules'), /match \/users\/\{uid\}\/\{document=\*\*\} \{\s*allow read, write: if request\.auth != null && request\.auth\.uid == uid;/);
  assert.doesNotMatch(read('firestore.rules'), /allow read, write: if true/);
  assert.match(read('scripts', 'rules.test.js'), /US01b AC7 \(negative\)/);
});
