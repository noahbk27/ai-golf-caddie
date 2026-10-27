const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { installLocalStorage } = require('../test-support/localStorage');

installLocalStorage();
const { saveScore, getScore, standing, roundId } = require('../src/assets/scores.js');

const EMAIL = 'demo@caddie.app';
const ROUND = { courseId: 'pine-hollow', currentHole: 3, startedAt: 1700000000000 };
const COURSE = { id: 'pine-hollow', name: 'Pine Hollow Golf Club', holes: 18, par: 72, slope: 128 };

beforeEach(() => {
  global.localStorage.clear();
});

// US08 AC3 — saving a valid score records it.
test('saveScore records a valid score and getScore reads it back', () => {
  const result = saveScore(EMAIL, ROUND, 1, '4');
  assert.equal(result.ok, true);
  assert.equal(getScore(EMAIL, ROUND, 1), 4);
});

// US08 AC4 — negative score shows the exact backlog wording and is not saved.
test('saveScore rejects a negative score with the exact backlog message', () => {
  const result = saveScore(EMAIL, ROUND, 1, '-1');
  assert.equal(result.ok, false);
  assert.equal(result.message, 'Score must be 0 or greater');
  assert.equal(getScore(EMAIL, ROUND, 1), null);
});

// Zero is a legal score (a hole-in-one on a par 3, or just AC4's own boundary: "0 or greater").
test('saveScore accepts zero', () => {
  const result = saveScore(EMAIL, ROUND, 1, '0');
  assert.equal(result.ok, true);
  assert.equal(getScore(EMAIL, ROUND, 1), 0);
});

// Blank input isn't a number the AC allows through either.
test('saveScore rejects a blank score', () => {
  const result = saveScore(EMAIL, ROUND, 1, '');
  assert.equal(result.ok, false);
  assert.equal(result.message, 'Score must be 0 or greater');
});

// US08 AC5 — re-entering a score replaces the old one, it doesn't duplicate.
test('saveScore replaces an existing score for the same hole', () => {
  saveScore(EMAIL, ROUND, 5, '6');
  assert.equal(getScore(EMAIL, ROUND, 5), 6);

  saveScore(EMAIL, ROUND, 5, '4');
  assert.equal(getScore(EMAIL, ROUND, 5), 4);
});

// Scores for one hole don't bleed into another.
test('scores are tracked per hole', () => {
  saveScore(EMAIL, ROUND, 1, '4');
  saveScore(EMAIL, ROUND, 2, '5');
  assert.equal(getScore(EMAIL, ROUND, 1), 4);
  assert.equal(getScore(EMAIL, ROUND, 2), 5);
});

// Two different rounds (different startedAt) never share scores, even on the same course.
test('scores are isolated per round, not just per course', () => {
  const earlierRound = { ...ROUND, startedAt: 1600000000000 };
  saveScore(EMAIL, ROUND, 1, '4');
  saveScore(EMAIL, earlierRound, 1, '9');

  assert.equal(getScore(EMAIL, ROUND, 1), 4);
  assert.equal(getScore(EMAIL, earlierRound, 1), 9);
  assert.notEqual(roundId(ROUND), roundId(earlierRound));
});

// US08 AC3 — "the standing is updated."
test('standing totals strokes and tracks holes played', () => {
  saveScore(EMAIL, ROUND, 1, '5'); // par 4 hole, +1
  saveScore(EMAIL, ROUND, 2, '3'); // par 4 hole, -1

  const result = standing(EMAIL, ROUND, COURSE);
  assert.equal(result.holesPlayed, 2);
  assert.equal(result.totalStrokes, 8);
  // par-so-far is a proportional placeholder (no per-hole par data yet):
  // 72 / 18 holes * 2 holes played = 8
  assert.equal(result.relativeToPar, 0);
});

test('standing is zeroed out with no scores yet', () => {
  const result = standing(EMAIL, ROUND, COURSE);
  assert.deepEqual(result, { holesPlayed: 0, totalStrokes: 0, relativeToPar: 0 });
});
