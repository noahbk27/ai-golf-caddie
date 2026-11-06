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

test('#24 AC1/AC3: the seeded course entry matches the hole table', () => {
  const seed = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'seed-demo-user.js'), 'utf8');
  const expected = `['drumlins', 'Drumlins Country Club', 18, ${sum(DRUMLINS_BLUE.holes, 1)}, ${DRUMLINS_BLUE.slope}, DRUMLINS_HOLE_YARDS, DRUMLINS_HOLE_PARS]`;
  assert.ok(seed.includes(expected), `seed-demo-user.js should contain ${expected}`);
  assert.equal(DRUMLINS_BLUE.holes.length, 18);
});

test('#26 AC1: the seeded holeYards are the blue-tee yardages from the hole table, in hole order', () => {
  const seed = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'seed-demo-user.js'), 'utf8');
  const match = seed.match(/const DRUMLINS_HOLE_YARDS = \[([^\]]+)\]/);
  assert.ok(match, 'seed-demo-user.js should define DRUMLINS_HOLE_YARDS');
  const seeded = match[1].split(',').map((s) => Number(s.trim()));
  assert.deepEqual(seeded, DRUMLINS_BLUE.holes.map((r) => r[3]));
});

test('#27 AC4: the seeded holePars are the pars from the hole table, in hole order, and sum to 36 / 34 / 70', () => {
  const seed = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'seed-demo-user.js'), 'utf8');
  const match = seed.match(/const DRUMLINS_HOLE_PARS = \[([^\]]+)\]/);
  assert.ok(match, 'seed-demo-user.js should define DRUMLINS_HOLE_PARS');
  const seeded = match[1].split(',').map((s) => Number(s.trim()));
  assert.deepEqual(seeded, DRUMLINS_BLUE.holes.map((r) => r[1]));
  assert.equal(seeded.slice(0, 9).reduce((a, b) => a + b, 0), 36);
  assert.equal(seeded.slice(9).reduce((a, b) => a + b, 0), 34);
  assert.equal(seeded.reduce((a, b) => a + b, 0), 70);
});
