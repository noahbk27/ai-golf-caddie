/**
 * DEV · Seed courses only (#55). One test per acceptance criterion, numbered as
 * in docs/Backlog.md. Source-text and file checks: they prove the repo is set up
 * as the story says. The seed's real behavior (9 courses, 0 accounts, a re-run
 * that changes nothing) was checked by running it against the emulators; see
 * docs/test-plan.md. The data and the REST conversion are unit-tested in
 * scripts/courses.test.js.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const exists = (...p) => fs.existsSync(path.join(ROOT, ...p));
const SEED = read('scripts', 'seed-courses.js');
// The script without its comments: the header says what it does NOT do ("no clubs"), which is not code.
const CODE = SEED.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// Files that are not tests and not history: the scripts, the READMEs, CLAUDE.md and the pages.
function liveFiles(dir, out = []) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) { if (e.name !== 'test') liveFiles(rel, out); } else if (!/\.test\.js$/.test(e.name) && !/\.(png|ico|jpg)$/.test(e.name)) out.push(rel);
  }
  return out;
}

test('#55 AC1: the demo seed is gone, seed-courses.js exists, and it writes no account, user or club', () => {
  assert.equal(exists('scripts', 'seed-demo-user.js'), false);
  assert.equal(exists('scripts', 'seed-courses.js'), true);
  assert.doesNotMatch(CODE, /9099|signUp|signInWithPassword|identitytoolkit|\/users\/|clubs|handicap|password/i);
  // The only write goes to courses/.
  const targets = [...CODE.matchAll(/\$\{FIRESTORE\}\/(\w+)/g)].map((m) => m[1]);
  assert.ok(targets.length >= 2, 'the seed reads and writes through FIRESTORE');
  assert.ok(targets.every((t) => t === 'courses'), `every Firestore path starts with courses/, found: ${targets.join(', ')}`);
});

test('#55 AC2: the seed loads the live file and the local file and writes every course in them', () => {
  assert.match(SEED, /readJson\('courses-data\.json'\)/);
  assert.match(SEED, /readJson\('local-courses\.json'\)/);
  assert.match(SEED, /toRestFields\(toData\(course\)\)/);
  const live = JSON.parse(read('scripts', 'courses-data.json'));
  const local = JSON.parse(read('scripts', 'local-courses.json')).courses;
  assert.equal(live.length + local.length, 10); // 2 real (Drumlins, and Farmington Woods since #91) + 8 placeholders
});

test('#55 AC3 (negative): the seed writes only when courses/ is empty and says so otherwise', () => {
  assert.match(SEED, /if \(existing\.documents && existing\.documents\.length > 0\) \{\s*console\.log\('Courses already seeded; left as is\.'\);\s*return;/);
  const check = SEED.indexOf("existing.documents && existing.documents.length > 0");
  const write = SEED.indexOf("method: 'PATCH'");
  assert.ok(check > -1 && write > check, 'the empty check comes before any write');
});

test('#55 AC4: the seed has no copy of the Drumlins data', () => {
  assert.doesNotMatch(CODE, /drumlins|farmington|holeYards\s*[:=]\s*\[|holePars\s*[:=]\s*\[|\[\s*475\s*,/i);
});

test('#55 AC5 (negative): the live upsert still defaults to the live file and never names the local file', () => {
  const upsert = read('scripts', 'upsert-courses.js');
  assert.match(upsert, /courses-data\.json/);
  assert.doesNotMatch(upsert, /local-courses/);
  assert.deepEqual(JSON.parse(read('scripts', 'courses-data.json')).map((c) => c.id), ['drumlins', 'farmington-woods']);
});

test('#55 AC6 (negative): no script, README, CLAUDE.md or served file contains the demo login', () => {
  const files = [...liveFiles('scripts'), ...liveFiles('src'), 'README.md', 'CLAUDE.md'];
  assert.ok(files.length > 20, 'the search covers real files');
  for (const f of files) {
    const text = read(...f.split('/'));
    assert.doesNotMatch(text, /birdie18/, `${f}: demo password`);
    assert.doesNotMatch(text, /demo@caddie\.app/, `${f}: demo email`);
  }
});

test('#55 AC7: the README tells a new golfer to create an account and add a few clubs, with no demo account', () => {
  const readme = read('README.md');
  assert.match(readme, /Create account/);
  assert.match(readme, /three or four clubs/);
  assert.match(readme, /node scripts\/seed-courses\.js/);
  assert.doesNotMatch(readme, /seed-demo-user|demo account|demo sign-in|sign in with the demo/i);
});

test('#55 AC8 (negative): when the emulators are down the seed says to run npm run emulators, and it only reaches the emulators', () => {
  assert.match(SEED, /Start them first: npm run emulators/);
  assert.match(SEED, /const FIRESTORE = 'http:\/\/127\.0\.0\.1:8080\/v1\/projects\/demo-ai-golf-caddie/);
  assert.doesNotMatch(SEED, /ai-golf-caddie-281e1|firebaseio|googleapis\.com/);
});

test('#55 AC9: the demo-login note is gone from the backlog, with a line saying why', () => {
  const backlog = read('docs', 'Backlog.md');
  assert.doesNotMatch(backlog, /Low priority note · Demo login failed/);
  assert.match(backlog, /demo user was removed in #55/);
});
