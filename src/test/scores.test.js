const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateScore, standing, holePar } = require('../assets/round-logic.js');

const COURSE = { id: 'pine-hollow', name: 'Pine Hollow Golf Club', holes: 18, par: 72, slope: 128 };

// US08 AC7 — a valid score is accepted as a whole number of strokes.
test('US08 AC7: validateScore accepts a valid score', () => {
  assert.deepEqual(validateScore('4'), { ok: true, strokes: 4 });
});

// US08 AC8 (negative) — 0 and negatives get the at-least-1 message (#133: a hole always takes a stroke;
// picked-up or skipped holes use Next hole, not 0).
test('US08 AC8 (negative, #133): 0 and a negative score are rejected with "Score must be at least 1"', () => {
  for (const raw of ['0', '-1', '-20', '00', '+0']) {
    const result = validateScore(raw);
    assert.equal(result.ok, false, raw);
    assert.equal(result.message, 'Score must be at least 1', raw);
  }
});

test('US08 AC10 (negative, #133): blank, non-numeric and decimal scores are rejected with "Enter your score as a whole number"', () => {
  for (const raw of ['', '   ', 'abc', null, undefined, '4.5', '4.9', '-1.5', '1e1', 'NaN', 'Infinity', '4 5']) {
    const result = validateScore(raw);
    assert.equal(result.ok, false, `expected "${raw}" to be rejected`);
    assert.equal(result.message, 'Enter your score as a whole number', String(raw));
  }
});

test('US08 AC11 (negative, #133): a score over 20 is rejected with "Score can\'t be more than 20"', () => {
  for (const raw of ['21', '99', '1000']) {
    const result = validateScore(raw);
    assert.equal(result.ok, false, raw);
    assert.equal(result.message, "Score can't be more than 20", raw);
  }
});

test('US08 AC7 (#133): 1 and 20 are the limits that are accepted, and 4.0 reads as 4', () => {
  assert.deepEqual(validateScore('1'), { ok: true, strokes: 1 });
  assert.deepEqual(validateScore('20'), { ok: true, strokes: 20 });
  assert.deepEqual(validateScore(' 7 '), { ok: true, strokes: 7 });
  assert.deepEqual(validateScore('4.0'), { ok: true, strokes: 4 });
});

// US08 AC7 — "the standing is updated." `scores` maps hole number to strokes.
test('US08 AC7: standing totals strokes and tracks holes played', () => {
  const result = standing({ 1: 5, 2: 3 }, COURSE);
  assert.equal(result.holesPlayed, 2);
  assert.equal(result.totalStrokes, 8);
  // par-so-far is a proportional placeholder (no per-hole par data yet):
  // 72 / 18 holes * 2 holes played = 8
  assert.equal(result.relativeToPar, 0);
});

// US08 AC9 — a replaced score is one entry for the hole, so the standing counts it once.
test('US08 AC9: a corrected score counts once in the standing', () => {
  const result = standing({ 5: 4 }, COURSE); // hole 5 re-entered as 4 replaces the earlier 6
  assert.equal(result.holesPlayed, 1);
  assert.equal(result.totalStrokes, 4);
});

test('standing is zeroed out with no scores yet', () => {
  assert.deepEqual(standing({}, COURSE), { holesPlayed: 0, totalStrokes: 0, relativeToPar: 0 });
});

// Issue #27: score against the real par of each hole. Synthetic course, same shape as the courses/ documents.
const PARS_COURSE = { id: 'x', name: 'Test', holes: 3, par: 12, slope: 100, holePars: [5, 3, 4] };

test('#27 AC1: standing uses the real par of each hole scored', () => {
  assert.equal(standing({ 1: 4 }, PARS_COURSE).relativeToPar, -1); // 4 on a par 5
  assert.equal(standing({ 2: 4 }, PARS_COURSE).relativeToPar, 1);  // 4 on a par 3
  assert.equal(standing({ 1: 5, 2: 3, 3: 4 }, PARS_COURSE).relativeToPar, 0);
});

test('#27 AC1: skipped holes only count the holes actually scored', () => {
  assert.equal(standing({ 3: 5 }, PARS_COURSE).relativeToPar, 1);
});

test('#27 AC2: a course without holePars keeps the proportional placeholder', () => {
  const result = standing({ 1: 5, 2: 3 }, COURSE); // 72 / 18 = 4 per hole
  assert.equal(result.relativeToPar, 0);
});

test('#27 AC2: holePar is null with no pars, no course, or a hole out of range', () => {
  assert.equal(holePar(COURSE, 1), null);
  assert.equal(holePar(null, 1), null);
  assert.equal(holePar(PARS_COURSE, 4), null);
  assert.equal(holePar(PARS_COURSE, 2), 3);
});
