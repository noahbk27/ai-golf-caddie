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

test('the data file passes the checks and publishes Drumlins and Farmington Woods (#91)', () => {
  assert.deepEqual(validateFile(DATA), []);
  assert.deepEqual(DATA.map((c) => c.id), ['drumlins', 'farmington-woods']);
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
  assert.equal(seedList(DATA, r.courses).courses.length, 10); // 2 real (Drumlins, Farmington Woods since #91) + 8 placeholders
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

test('#55 AC2: a course becomes Firestore REST fields: text, numbers, lists and maps, and nothing else', () => {
  assert.deepEqual(toRestFields({ name: 'A', holes: 9, holeYards: [100, 200] }), {
    name: { stringValue: 'A' },
    holes: { integerValue: '9' },
    holeYards: { arrayValue: { values: [{ integerValue: '100' }, { integerValue: '200' }] } },
  });
  // #78 lifts the old limit to flat lists of whole numbers: maps and decimals are written, so what a
  // course may hold is decided by validateCourse. What has no Firestore form is still refused.
  assert.throws(() => toRestFields({ x: true }), /unsupported/);
  assert.throws(() => toRestFields({ x: null }), /unsupported/);
  assert.throws(() => toRestFields({ x: undefined }), /unsupported/);
  assert.throws(() => toRestFields({ x: [[1, 2]] }), /unsupported/, 'Firestore has no list inside a list');
  assert.throws(() => toRestFields({ x: [{ a: true }] }), /unsupported/);
  // The id is never a field: toData drops it before the conversion.
  assert.equal(toRestFields(toData(DATA[0])).id, undefined);
});

// ---- Drumlins tee and green-center coordinates (issue #75, US05b part 1) ----
const { holeDistanceWarnings, lineYards } = require('./courses-lib.js');

const pt = (lat, lng) => ({ lat, lng });
const NINE_TEES = Array.from({ length: 9 }, (_, i) => pt(43 + i / 1000, -76.1));
const NINE_GREENS = Array.from({ length: 9 }, (_, i) => pt(43.002 + i / 1000, -76.1));
const WITH_POINTS = {
  ...GOOD,
  holeYards: Array(9).fill(240),
  holeTees: NINE_TEES,
  holeGreens: NINE_GREENS,
};

test('#75 AC1: a course with valid holeTees and holeGreens has no problems', () => {
  assert.deepEqual(validateCourse(WITH_POINTS), []);
});

test('#75 AC2 (negative): a wrong length, missing or text value, out-of-range value or extra key is named', () => {
  const bad = (list) => validateCourse({ ...WITH_POINTS, holeTees: list });
  assert.ok(bad(NINE_TEES.slice(0, 8)).some((p) => /holeTees must list one/.test(p)));
  assert.ok(bad('nope').some((p) => /holeTees must list one/.test(p)));
  assert.ok(bad([{ lng: -76.1 }, ...NINE_TEES.slice(1)]).some((p) => /hole 1: lat must be/.test(p)));
  assert.ok(bad([{ lat: 43 }, ...NINE_TEES.slice(1)]).some((p) => /hole 1: lng must be/.test(p)));
  assert.ok(bad([pt('43.0', -76.1), ...NINE_TEES.slice(1)]).some((p) => /hole 1: lat must be/.test(p)));
  assert.ok(bad([pt(91, -76.1), ...NINE_TEES.slice(1)]).some((p) => /hole 1: lat must be/.test(p)));
  assert.ok(bad([pt(43, -181), ...NINE_TEES.slice(1)]).some((p) => /hole 1: lng must be/.test(p)));
  assert.ok(bad([pt(NaN, -76.1), ...NINE_TEES.slice(1)]).some((p) => /hole 1: lat must be/.test(p)));
  assert.ok(bad([{ lat: 43, lng: -76.1, alt: 100 }, ...NINE_TEES.slice(1)]).some((p) => /unknown key "alt"/.test(p)));
  assert.ok(bad([null, ...NINE_TEES.slice(1)]).some((p) => /hole 1 must be/.test(p)));
  assert.ok(validateCourse({ ...WITH_POINTS, holeGreens: [] }).some((p) => /holeGreens must list one/.test(p)));
});

test('#75 AC3: a course with neither list is still valid, so the placeholder courses are untouched', () => {
  assert.deepEqual(validateCourse(GOOD), []);
  assert.ok(readLocalFile(LOCAL).courses.every((c) => c.holeTees === undefined && c.holeGreens === undefined));
});

test('#75 AC4: decimals become doubleValue, whole numbers stay integerValue, and a list of maps becomes an arrayValue of mapValue', () => {
  const fields = toRestFields({ holeTees: [pt(43.019235, -76.106222), pt(43, -76)] });
  assert.deepEqual(fields, {
    holeTees: { arrayValue: { values: [
      { mapValue: { fields: { lat: { doubleValue: 43.019235 }, lng: { doubleValue: -76.106222 } } } },
      { mapValue: { fields: { lat: { integerValue: '43' }, lng: { integerValue: '-76' } } } },
    ] } },
  });
  // Round trip: the JSON that goes to Firestore and comes back keeps every digit.
  const back = JSON.parse(JSON.stringify(fields)).holeTees.arrayValue.values[0].mapValue.fields;
  assert.equal(back.lat.doubleValue, 43.019235);
  assert.equal(back.lng.doubleValue, -76.106222);
  // A wrong point is refused by the validator before anything is written (AC2), not by the converter.
  assert.ok(validateCourse({ ...WITH_POINTS, holeTees: [{ lat: 1, lng: 2, alt: 3 }, ...NINE_TEES.slice(1)] }).length > 0);
  assert.ok(validateCourse({ ...WITH_POINTS, holeTees: [{ lat: 'a', lng: 2 }, ...NINE_TEES.slice(1)] }).length > 0);
});

test('#75 AC5: a hole more than 10% from its scorecard yards is listed with both numbers; one within 10% is not', () => {
  // 0.002 degrees of latitude is about 244 yards.
  assert.ok(Math.abs(lineYards(pt(43, -76.1), pt(43.002, -76.1)) - 243.7) < 1);
  const w = holeDistanceWarnings({ ...WITH_POINTS, holeYards: [240, 300, 240, 240, 240, 240, 240, 200, 240] });
  assert.deepEqual(w.map((x) => x.hole), [2, 8]);
  assert.equal(w[0].card, 300);
  assert.equal(w[0].line, 243);
  assert.match(w[0].message, /hole 2: scorecard 300 yards, tee to green on the map 243 yards \(-19%\)/);
  assert.match(w[1].message, /\(\+22%\)/);
  assert.deepEqual(holeDistanceWarnings(GOOD), []);
  assert.deepEqual(holeDistanceWarnings(null), []);
});

test('#75 AC6 (negative): warnings are output, not errors: the checks, the plan and the seed accept a course with warnings', () => {
  const far = { ...WITH_POINTS, holeYards: Array(9).fill(100) };
  assert.equal(holeDistanceWarnings(far).length, 9);
  assert.deepEqual(validateCourse(far), []);
  assert.equal(planChanges({}, [far])[0].action, 'add');
  const SEED = fs.readFileSync(path.join(__dirname, 'seed-courses.js'), 'utf8');
  assert.match(SCRIPT, /holeDistanceWarnings\(course\)\) console\.log\(`Warning/);
  assert.match(SEED, /holeDistanceWarnings\(course\)\) console\.log\(`Warning/);
  assert.doesNotMatch(SCRIPT + SEED, /holeDistanceWarnings[^\n]*(throw|process\.exit|fail\()/);
});

test('#75 AC7: Drumlins has a tee and a green-center coordinate for each of its 18 holes, and holeYards is still the scorecard', () => {
  const d = DATA[0];
  assert.equal(d.holeTees.length, 18);
  assert.equal(d.holeGreens.length, 18);
  assert.deepEqual(validateCourse(d), []);
  // Every point is near Drumlins (Syracuse, NY): a typo in a digit would land well outside this box.
  for (const p of [...d.holeTees, ...d.holeGreens]) {
    assert.ok(p.lat > 43.01 && p.lat < 43.02 && p.lng > -76.115 && p.lng < -76.104, JSON.stringify(p));
  }
  // The yards the app shows are the scorecard's, never derived from the coordinates.
  assert.deepEqual(d.holeYards, DRUMLINS_BLUE.holes.map((h) => h[3]));
  assert.doesNotMatch(LIB, /holeYards\s*=[^=]|holeYards\.(push|splice|fill)|\.holeYards\s*=[^=]/);
});

test('#75: the owner-reviewed warnings for Drumlins are exactly holes 1, 2, 6, 13, 16 and 18, and they fail nothing', () => {
  // Reviewed and accepted by the owner on 2026-12-09: doglegs read short on the straight line, hole 18 is steeply downhill.
  assert.deepEqual(holeDistanceWarnings(DATA[0]).map((w) => w.hole), [1, 2, 6, 13, 16, 18]);
});

test('#75 AC8: the seeded document for Drumlins carries the new fields as REST fields', () => {
  const rest = toRestFields(toData(DATA[0]));
  assert.equal(rest.holeTees.arrayValue.values.length, 18);
  assert.equal(rest.holeGreens.arrayValue.values.length, 18);
  assert.equal(rest.holeYards.arrayValue.values.length, 18);
});

test('#75 AC7 (negative): what is written for Drumlins carries the scorecard yards, whatever the coordinates say', () => {
  const scorecard = DRUMLINS_BLUE.holes.map((h) => h[3]);
  assert.deepEqual(toData(DATA[0]).holeYards, scorecard);
  const rest = toRestFields(toData(DATA[0])).holeYards.arrayValue.values.map((v) => Number(v.integerValue));
  assert.deepEqual(rest, scorecard);
  // Coordinates that disagree with the card change nothing that is written.
  const moved = { ...DATA[0], holeGreens: DATA[0].holeGreens.map((g) => ({ lat: g.lat + 0.01, lng: g.lng })) };
  assert.deepEqual(toData(moved).holeYards, scorecard);
});

// ---- Drumlins green, bunker and fairway ovals (issue #78, US05b part 2) ----
const { SHAPE_LIMITS } = require('./courses-lib.js');

const SHAPE9 = { green: { width: 22, depth: 28, rotation: 40 }, bunkers: [{ x: 12, y: -4, width: 8, depth: 14, rotation: 90 }], fairway: [{ x: 0, y: -15, width: 22, depth: 40, rotation: 170.5 }] };
const WITH_SHAPES = { ...GOOD, holeShapes: Array(9).fill(SHAPE9) };
const withShape = (changes) => ({ ...GOOD, holeShapes: [{ ...SHAPE9, ...changes }, ...Array(8).fill(SHAPE9)] });

test('#78 AC1: a course with valid holeShapes has no problems, and one with none is still valid', () => {
  assert.deepEqual(validateCourse(WITH_SHAPES), []);
  assert.deepEqual(validateCourse(GOOD), []);
  assert.deepEqual(validateCourse(withShape({ bunkers: [], fairway: [] })), [], 'a hole may have no bunker and no fairway');
});

test('#78 AC8 (negative): a wrong length, a missing green, a bad number or an extra key in holeShapes is named', () => {
  const has = (course, re) => assert.ok(validateCourse(course).some((p) => re.test(p)), re.toString());
  has({ ...GOOD, holeShapes: [SHAPE9] }, /holeShapes must list one/);
  has({ ...GOOD, holeShapes: 'x' }, /holeShapes must list one/);
  has(withShape({ green: undefined }), /green must be an oval/);
  has(withShape({ green: { width: 22, depth: 28 } }), /green: rotation must be/);
  has(withShape({ green: { width: -3, depth: 28, rotation: 0 } }), /green: width must be/);
  has(withShape({ green: { width: 22, depth: 61, rotation: 0 } }), /green: depth must be/);
  has(withShape({ green: { width: 22, depth: 28, rotation: 180 } }), /green: rotation must be/);
  has(withShape({ green: { width: 22, depth: 28, rotation: -1 } }), /green: rotation must be/);
  has(withShape({ green: { width: '22', depth: 28, rotation: 0 } }), /green: width must be/);
  has(withShape({ green: { x: 1, width: 22, depth: 28, rotation: 0 } }), /unknown key "x"/);
  has(withShape({ bunkers: [{ ...SHAPE9.bunkers[0], x: 101 }] }), /bunkers 1: x must be/);
  has(withShape({ bunkers: [{ ...SHAPE9.bunkers[0], y: NaN }] }), /bunkers 1: y must be/);
  has(withShape({ bunkers: [{ ...SHAPE9.bunkers[0], width: 81 }] }), /bunkers 1: width must be/);
  has(withShape({ bunkers: [{ ...SHAPE9.bunkers[0], depth: 0 }] }), /bunkers 1: depth must be/);
  has(withShape({ bunkers: [{ ...SHAPE9.bunkers[0], z: 1 }] }), /unknown key "z"/);
  has(withShape({ bunkers: Array(SHAPE_LIMITS.bunkersMax + 1).fill(SHAPE9.bunkers[0]) }), /bunkers must be a list of at most 8/);
  has(withShape({ fairway: Array(SHAPE_LIMITS.fairwayMax + 1).fill(SHAPE9.fairway[0]) }), /fairway must be a list of at most 3/);
  has(withShape({ fairway: 'x' }), /fairway must be a list/);
  has(withShape({ elevation: 3 }), /unknown key "elevation"/);
  has({ ...GOOD, holeShapes: [null, ...Array(8).fill(SHAPE9)] }, /hole 1 must be/);
});

test('#78: holeShapes goes through toData and toRestFields as nested maps and lists, with no digit lost', () => {
  assert.deepEqual(toData(WITH_SHAPES).holeShapes, WITH_SHAPES.holeShapes);
  const rest = toRestFields({ holeShapes: [SHAPE9] }).holeShapes.arrayValue.values[0].mapValue.fields;
  assert.deepEqual(rest.green.mapValue.fields.rotation, { integerValue: '40' });
  assert.deepEqual(rest.fairway.arrayValue.values[0].mapValue.fields.rotation, { doubleValue: 170.5 });
  assert.equal(rest.bunkers.arrayValue.values[0].mapValue.fields.y.integerValue, '-4');
  assert.deepEqual(toRestFields({ holeShapes: [{ ...SHAPE9, bunkers: [] }] }).holeShapes.arrayValue.values[0].mapValue.fields.bunkers, { arrayValue: { values: [] } });
});

test('#78 AC8: the real Drumlins holeShapes pass the checks and sit beside the unchanged holeYards, tees and greens', () => {
  const d = DATA[0];
  assert.deepEqual(validateCourse(d), []);
  assert.equal(d.holeShapes.length, 18);
  assert.deepEqual(d.holeYards, DRUMLINS_BLUE.holes.map((h) => h[3]));
  assert.equal(d.holeTees.length, 18);
  assert.deepEqual(holeDistanceWarnings(d).map((w) => w.hole), [1, 2, 6, 13, 16, 18], 'the owner-reviewed warnings are unchanged');
  assert.deepEqual(toData(d).holeYards, DRUMLINS_BLUE.holes.map((h) => h[3]));
});

test('#78 AC11: a plan against a stored copy that lacks holeShapes updates only holeShapes, and holeYards is never in the changes', () => {
  const { holeShapes, ...stored } = toData(DATA[0]);
  const plan = planChanges({ drumlins: stored }, DATA)[0];
  assert.equal(plan.action, 'update');
  assert.deepEqual(plan.changed, ['holeShapes']);
  assert.ok(!plan.changed.includes('holeYards'));
  assert.equal(planChanges({ drumlins: toData(DATA[0]) }, DATA)[0].action, 'unchanged');
});
