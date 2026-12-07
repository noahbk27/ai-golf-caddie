const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DRUMLINS_BLUE } = require('../assets/drumlins-holes.js');

// Issue #24. Totals come from the printed scorecard (blue tees).
const sum = (rows, col) => rows.reduce((t, r) => t + r[col], 0);
const front = DRUMLINS_BLUE.holes.slice(0, 9);
const back = DRUMLINS_BLUE.holes.slice(9);

test('#24 AC2: par adds up to 36 out, 34 in, 70 total', () => {
  assert.equal(sum(front, 1), 36);
  assert.equal(sum(back, 1), 34);
  assert.equal(sum(DRUMLINS_BLUE.holes, 1), 70);
});

test('#24 AC2: yardage adds up to 3084 out, 2946 in, 6030 total', () => {
  assert.equal(sum(front, 3), 3084);
  assert.equal(sum(back, 3), 2946);
  assert.equal(sum(DRUMLINS_BLUE.holes, 3), 6030);
});

test('#24 AC2: 18 holes numbered 1-18, handicaps are each of 1-18 once', () => {
  assert.deepEqual(DRUMLINS_BLUE.holes.map((r) => r[0]), Array.from({ length: 18 }, (_, i) => i + 1));
  assert.deepEqual(DRUMLINS_BLUE.holes.map((r) => r[2]).sort((a, b) => a - b), Array.from({ length: 18 }, (_, i) => i + 1));
});

// Since #55 the emulator seed and the live publish read one file, scripts/courses-data.json, so these
// tests check that file against the scorecard (before, they read the seed script's source text).
const COURSES = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'courses-data.json'), 'utf8'));
const DRUMLINS = COURSES.find((c) => c.id === 'drumlins');

test('#24 AC1/AC3: the course entry in courses-data.json matches the hole table', () => {
  assert.ok(DRUMLINS, 'courses-data.json should have the drumlins course');
  assert.equal(DRUMLINS.name, 'Drumlins Country Club');
  assert.equal(DRUMLINS.holes, 18);
  assert.equal(DRUMLINS.par, sum(DRUMLINS_BLUE.holes, 1));
  assert.equal(DRUMLINS.slope, DRUMLINS_BLUE.slope);
  assert.equal(DRUMLINS_BLUE.holes.length, 18);
});

test('#26 AC1: the holeYards in courses-data.json are the blue-tee yardages from the hole table, in hole order', () => {
  assert.deepEqual(DRUMLINS.holeYards, DRUMLINS_BLUE.holes.map((r) => r[3]));
});

test('#27 AC4: the holePars in courses-data.json are the pars from the hole table, in hole order, and sum to 36 / 34 / 70', () => {
  assert.deepEqual(DRUMLINS.holePars, DRUMLINS_BLUE.holes.map((r) => r[1]));
  assert.equal(DRUMLINS.holePars.slice(0, 9).reduce((x, y) => x + y, 0), 36);
  assert.equal(DRUMLINS.holePars.slice(9).reduce((x, y) => x + y, 0), 34);
  assert.equal(DRUMLINS.holePars.reduce((x, y) => x + y, 0), 70);
});
