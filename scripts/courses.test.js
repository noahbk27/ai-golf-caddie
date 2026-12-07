/**
 * Tests for the course upsert (issue #11): the checks, the comparison and the
 * promises made about scripts/upsert-courses.js. Run: npm run test:scripts
 *
 * The live behavior (a real write, a re-run, a course not in the file left
 * alone, no user data touched) is checked by running the script against the
 * Firestore emulator; the results are in docs/test-plan.md. The source-text
 * tests below pass even if the script misbehaves, so that run is what proves it.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateCourse, validateFile, toData, planChanges } = require('./courses-lib.js');
const { DRUMLINS_BLUE } = require('../src/assets/drumlins-holes.js');

const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, 'courses-data.json'), 'utf8'));
const SCRIPT = fs.readFileSync(path.join(__dirname, 'upsert-courses.js'), 'utf8');
const LIB = fs.readFileSync(path.join(__dirname, 'courses-lib.js'), 'utf8');
const GOOD = { id: 'test-course', name: 'Test Course', holes: 9, par: 36, slope: 120 };

test('the data file passes the checks and publishes Drumlins only', () => {
  assert.deepEqual(validateFile(DATA), []);
  assert.deepEqual(DATA.map((c) => c.id), ['drumlins']);
});

test('the Drumlins entry matches the app\'s own Drumlins table (pars, yards, slope)', () => {
  const d = DATA[0];
  assert.equal(d.name, DRUMLINS_BLUE.name);
  assert.equal(d.slope, DRUMLINS_BLUE.slope);
  assert.deepEqual(d.holePars, DRUMLINS_BLUE.holes.map((h) => h[1]));
  assert.deepEqual(d.holeYards, DRUMLINS_BLUE.holes.map((h) => h[3]));
});

test('an id that could reach outside courses/ is refused', () => {
  for (const id of ['', 'Drumlins', 'a/b', '../users/x', 'users/abc', 'a b', '-a', 'a-', 'a--b', 'a_b', undefined, 5]) {
    assert.ok(validateCourse({ ...GOOD, id }).some((p) => /^id /.test(p)), `id ${JSON.stringify(id)} should be refused`);
  }
  assert.deepEqual(validateCourse({ ...GOOD, id: 'a-1-b' }), []);
});

test('a field the app does not read is refused, so nothing else can be written', () => {
  assert.ok(validateCourse({ ...GOOD, admin: true }).includes('unknown field "admin"'));
  assert.ok(validateCourse({ ...GOOD, handicap: 5 }).includes('unknown field "handicap"'));
});

test('missing or bad numbers are refused', () => {
  assert.ok(validateCourse({ ...GOOD, name: ' ' }).includes('name is required'));
  assert.ok(validateCourse({ ...GOOD, holes: 0 }).some((p) => /holes/.test(p)));
  assert.ok(validateCourse({ ...GOOD, holes: 19 }).some((p) => /holes/.test(p)));
  assert.ok(validateCourse({ ...GOOD, par: 36.5 }).some((p) => /par/.test(p)));
  assert.ok(validateCourse({ ...GOOD, slope: 200 }).some((p) => /slope/.test(p)));
  assert.ok(validateCourse(null).length > 0);
});

test('hole lists must match the hole count and the pars must add up to par', () => {
  const nine = { ...GOOD, holePars: [4, 4, 4, 4, 4, 4, 4, 4, 4], holeYards: [300, 300, 300, 300, 300, 300, 300, 300, 300] };
  assert.deepEqual(validateCourse(nine), []);
  assert.ok(validateCourse({ ...nine, holePars: [4, 4, 4] }).some((p) => /holePars/.test(p)));
  assert.ok(validateCourse({ ...nine, holeYards: [300] }).some((p) => /holeYards/.test(p)));
  assert.ok(validateCourse({ ...nine, holePars: [5, 4, 4, 4, 4, 4, 4, 4, 4] }).includes('holePars must add up to par'));
});

test('a file with no courses, a non-list, or a repeated id is refused', () => {
  assert.ok(validateFile([]).length > 0);
  assert.ok(validateFile({}).length > 0);
  assert.ok(validateFile([GOOD, GOOD]).some((p) => /appears twice/.test(p)));
});

test('toData keeps the known fields and drops the id', () => {
  assert.deepEqual(toData({ ...GOOD, admin: true }), { name: 'Test Course', holes: 9, par: 36, slope: 120 });
});

test('a course not stored yet is planned as add', () => {
  const plan = planChanges({}, [GOOD]);
  assert.equal(plan[0].action, 'add');
  assert.equal(plan[0].id, 'test-course');
});

test('a stored course that matches is unchanged, whatever order its fields were stored in', () => {
  const stored = { 'test-course': { slope: 120, par: 36, holes: 9, name: 'Test Course' } };
  assert.equal(planChanges(stored, [GOOD])[0].action, 'unchanged');
});

test('a stored course that differs is planned as update and names the fields that differ', () => {
  const stored = { 'test-course': { name: 'Test Course', holes: 9, par: 36, slope: 111 } };
  const p = planChanges(stored, [GOOD])[0];
  assert.equal(p.action, 'update');
  assert.deepEqual(p.changed, ['slope']);
});

test('a stored course missing from the file is not in the plan, so it is never removed', () => {
  const stored = { 'other-course': { name: 'Other', holes: 18, par: 72, slope: 130 } };
  const plan = planChanges(stored, [GOOD]);
  assert.deepEqual(plan.map((p) => p.id), ['test-course']);
  assert.ok(!plan.some((p) => p.action === 'delete'));
});

test('running twice never duplicates: after the first run everything is unchanged', () => {
  let stored = {};
  const first = planChanges(stored, DATA);
  assert.ok(first.every((p) => p.action === 'add'));
  for (const p of first) stored = { ...stored, [p.id]: p.data };
  const second = planChanges(stored, DATA);
  assert.ok(second.every((p) => p.action === 'unchanged'));
  assert.equal(Object.keys(stored).length, DATA.length);
});

test('the script has no way to delete and only addresses the courses collection', () => {
  assert.doesNotMatch(SCRIPT + LIB, /\.delete\(|deleteDoc|recursiveDelete|bulkWriter|\.remove\(|deleteUser|auth\(\)/);
  const collections = [...SCRIPT.matchAll(/\.collection\(\s*['"`]([^'"`]+)['"`]/g)].map((m) => m[1]);
  assert.ok(collections.length > 0);
  assert.ok(collections.every((c) => c === 'courses'), 'collections used: ' + collections.join(', '));
  assert.doesNotMatch(SCRIPT, /\busers\b\s*['"`/]|collectionGroup|\.listCollections|\.doc\(\s*['"`]users/);
});

test('every write goes through writeCourse, which checks the id first', () => {
  const writes = SCRIPT.match(/\.(set|update|create)\(/g) || [];
  assert.equal(writes.length, 1, 'exactly one write call');
  assert.match(SCRIPT, /async function writeCourse\(db, id, data\) \{\s*if \(!ID_PATTERN\.test\(id\)\) throw[\s\S]*?\.collection\('courses'\)\.doc\(id\)\.set\(data\)/);
});

test('the key path comes from --key, is never written into the script, and its contents are never printed', () => {
  assert.match(SCRIPT, /'--key'/);
  assert.doesNotMatch(SCRIPT + LIB, /[A-Za-z]:[\\/]|Users[\\/]|adminsdk/i);
  assert.doesNotMatch(SCRIPT, /private_key|client_email|console\.(log|error)\([^)]*(credential|args\.key)/);
});

test('it stops rather than guess: a dry run is the default, the target must be named, emulator and live cannot be mixed', () => {
  assert.match(SCRIPT, /apply: false/);
  assert.match(SCRIPT, /if \(!args\.apply\) \{[\s\S]*Dry run: nothing written/);
  assert.match(SCRIPT, /--project <project id> is required/);
  assert.match(SCRIPT, /FIRESTORE_EMULATOR_HOST is set, so this would write to the emulator/);
  assert.match(SCRIPT, /--emulator only works with a demo- project/);
  assert.match(SCRIPT, /if \(credential\.projectId !== args\.project\) \{\s*fail\(`the key belongs to project/);
});

// ---- Course-only seed (issue #55): the local placeholder file and the REST conversion ----
const { readLocalFile, seedList, toRestFields } = require('./courses-lib.js');
const LOCAL = JSON.parse(fs.readFileSync(path.join(__dirname, 'local-courses.json'), 'utf8'));

test('#55 AC5: the local file is placeholder data in an object, passes the checks, and shares no id with the live list', () => {
  const r = readLocalFile(LOCAL);
  assert.deepEqual(r.problems, []);
  assert.equal(r.courses.length, 8);
  assert.match(LOCAL.note, /LOCAL ONLY, PLACEHOLDER DATA/);
  assert.deepEqual(seedList(DATA, r.courses).problems, []);
  assert.equal(seedList(DATA, r.courses).courses.length, 9);
  assert.ok(r.courses.every((c) => c.holeYards === undefined && c.holePars === undefined), 'placeholders have no per-hole data');
});

test('#55 AC5 (negative): the live upsert refuses the local file, because it is not a list', () => {
  assert.ok(validateFile(LOCAL).length > 0);
  assert.match(validateFile(LOCAL)[0], /must be a list/);
});

test('#55: the local file reader refuses a list, a missing placeholder note, and a bad course', () => {
  assert.ok(readLocalFile([GOOD]).problems.length > 0);
  assert.ok(readLocalFile({ courses: [GOOD] }).problems.some((p) => /placeholder/.test(p)));
  assert.ok(readLocalFile({ note: 'Placeholder data', courses: [{ ...GOOD, par: 3 }] }).problems.length > 0);
  assert.ok(readLocalFile(null).problems.length > 0);
});

test('#55: an id in both the live and the local list is reported', () => {
  const r = seedList([GOOD], [GOOD]);
  assert.match(r.problems[0], /test-course.*both/);
});

test('#55 AC2: a course becomes Firestore REST fields: strings, whole numbers and lists of whole numbers, and nothing else', () => {
  assert.deepEqual(toRestFields({ name: 'A', holes: 9, holeYards: [100, 200] }), {
    name: { stringValue: 'A' },
    holes: { integerValue: '9' },
    holeYards: { arrayValue: { values: [{ integerValue: '100' }, { integerValue: '200' }] } },
  });
  assert.throws(() => toRestFields({ par: 3.5 }), /unsupported/);
  assert.throws(() => toRestFields({ x: { a: 1 } }), /unsupported/);
  // The id is never a field: toData drops it before the conversion.
  assert.equal(toRestFields(toData(DATA[0])).id, undefined);
});
