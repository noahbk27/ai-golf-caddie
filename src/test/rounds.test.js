const { test } = require('node:test');
const assert = require('node:assert/strict');
const { filterCourses, currentHole, holeYardage } = require('../assets/round-logic.js');

// Synthetic sample courses, same shape as the courses/ documents.
const COURSES = [
  { id: 'pine-hollow', name: 'Pine Hollow Golf Club', holes: 18, par: 72, slope: 128 },
  { id: 'creekside-muni', name: 'Creekside Municipal Golf Course', holes: 18, par: 71, slope: 119 },
  { id: 'stonebridge', name: 'Stonebridge Golf Club', holes: 9, par: 35, slope: 115 },
];

test('US03 AC1: searching by part of a name finds the course, ignoring case', () => {
  assert.deepEqual(filterCourses(COURSES, 'pine').map((c) => c.id), ['pine-hollow']);
  assert.deepEqual(filterCourses(COURSES, '  CREEKSIDE ').map((c) => c.id), ['creekside-muni']);
});

test('US03 AC1: a shared word finds every matching course', () => {
  assert.equal(filterCourses(COURSES, 'golf').length, 3);
});

test('US03 AC4 (negative): an unknown course matches nothing, so the page shows "Course not found"', () => {
  assert.deepEqual(filterCourses(COURSES, 'Augusta'), []);
});

test('a blank search matches nothing', () => {
  assert.deepEqual(filterCourses(COURSES, '   '), []);
});

test('US03 AC2: with nothing scored, the round is on the hole it started at (default 1)', () => {
  assert.equal(currentHole(1, 0, 18), 1);
  assert.equal(currentHole(7, 0, 18), 7);
});

test('US03 AC3: started at hole 7, after scoring hole 7 the round is on hole 8 with no confirmation step', () => {
  assert.equal(currentHole(7, 1, 18), 8);
});

test('the round never advances past the last hole', () => {
  assert.equal(currentHole(1, 18, 18), 18);
  assert.equal(currentHole(9, 5, 9), 9);
});

// Issue #26: scorecard yardage for the tee shot. Synthetic course, same shape as courses/ documents.
const YARDS_COURSE = { id: 'x', name: 'Test', holes: 3, par: 12, slope: 100, holeYards: [400, 150, 520] };

test('#26 AC1: holeYardage gives the yardage for that hole number (1-based)', () => {
  assert.equal(holeYardage(YARDS_COURSE, 1), 400);
  assert.equal(holeYardage(YARDS_COURSE, 3), 520);
});

test('#26 AC4: holeYardage is null with no hole data, no course, or a hole out of range', () => {
  assert.equal(holeYardage(COURSES[0], 1), null);
  assert.equal(holeYardage(null, 1), null);
  assert.equal(holeYardage(YARDS_COURSE, 4), null);
  assert.equal(holeYardage(YARDS_COURSE, 0), null);
});

// ---- #135 (v1.7.5): an invalid starting hole is refused with a message, never clamped ----

const fsHole = require('node:fs');
const pathHole = require('node:path');
const { validateStartingHole } = require('../assets/round-logic.js');

test('US03 AC5 (negative, #135): a starting hole that is not a whole number from 1 to the last hole is "Enter a hole from 1 to N"', () => {
  for (const raw of ['0', '-3', '19', '99', '2.5', 'abc', '1e1', 'Infinity', '1 2', '--1']) {
    const r = validateStartingHole(raw, 18);
    assert.equal(r.ok, false, raw);
    assert.equal(r.message, 'Enter a hole from 1 to 18', raw);
  }
  assert.equal(validateStartingHole('10', 9).message, 'Enter a hole from 1 to 9'); // N is the course's holes
});

test('US03 AC5 (#135): blank means hole 1, and a whole hole from 1 to N is accepted as typed', () => {
  for (const raw of ['', '   ', null, undefined]) assert.deepEqual(validateStartingHole(raw, 18), { ok: true, hole: 1 });
  assert.deepEqual(validateStartingHole('1', 18), { ok: true, hole: 1 });
  assert.deepEqual(validateStartingHole('7', 18), { ok: true, hole: 7 });
  assert.deepEqual(validateStartingHole(' 18 ', 18), { ok: true, hole: 18 });
  assert.deepEqual(validateStartingHole('9', 9), { ok: true, hole: 9 });
  assert.deepEqual(validateStartingHole('3.0', 18), { ok: true, hole: 3 });
});

test('US03 AC5 (page, #135): Begin round validates before startRound, shows the message, and no longer clamps', () => {
  const page = fsHole.readFileSync(pathHole.join(__dirname, '..', 'start-round.html'), 'utf8');
  const handler = page.slice(page.indexOf("getElementById('begin-round')"), page.indexOf("queryInput.addEventListener('input'"));
  assert.ok(handler.indexOf('validateStartingHole(startingHoleInput.value, selectedCourse.holes)') > 0);
  assert.ok(handler.indexOf('validateStartingHole') < handler.indexOf('startRound('), 'validate before starting');
  assert.match(handler, /if \(!check\.ok\) \{[\s\S]*?return;/);
  assert.match(handler, /startRound\(uid, selectedCourse\.id, check\.hole\)/);
  assert.doesNotMatch(handler, /Math\.min|Math\.max/); // the silent clamp
  assert.match(page, /id="hole-error"/);
});

// ---- #136 (v1.7.5): there is no free-text course; an empty or unknown name never starts a round ----

test('US03 AC6 (negative, #136): an empty or whitespace search lists nothing, and the page shows no results and no not-found box', () => {
  for (const q of ['', '   ', '\t', null, undefined]) assert.deepEqual(filterCourses(COURSES, q === null || q === undefined ? '' : q), []);
  const page = fsHole.readFileSync(pathHole.join(__dirname, '..', 'start-round.html'), 'utf8');
  const render = page.slice(page.indexOf('function renderResults()'), page.indexOf('function selectCourse'));
  assert.match(render, /if \(!query\.trim\(\)\) \{\s*resultsList\.hidden = true;\s*notFound\.hidden = true;\s*return;/);
});

test('US03 AC7 (negative, #136): a name that matches nothing shows "Course not found" and the only way to a round is a listed course', () => {
  assert.deepEqual(filterCourses(COURSES, 'no such course'), []);
  const page = fsHole.readFileSync(pathHole.join(__dirname, '..', 'start-round.html'), 'utf8');
  assert.match(page, /Course not found/);
  // The one startRound call uses the selected course's id, and does nothing until a course is selected:
  assert.equal(page.split('startRound(').length - 1, 1); // exactly one call
  assert.match(page, /if \(!selectedCourse\) return;/);
  assert.match(page, /startRound\(uid, selectedCourse\.id, check\.hole\)/);
  // No free-text course: nothing in the page builds a course from what was typed.
  assert.doesNotMatch(page, /name:\s*queryInput\.value|course-name-input|id="free-text/);
});
