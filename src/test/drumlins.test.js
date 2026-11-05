const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DRUMLINS_BLUE } = require('../assets/drumlins-holes.js');

// Issue #24. Totals come from the printed scorecard (blue tees).
const sum = (rows, col) => rows.reduce((t, r) => t + r[col], 0);
const front = DRUMLINS_BLUE.holes.slice(0, 9);
const back = DRUMLINS_BLUE.holes.slice(9);

test('#24 AC2: par adds up to 36 out, 35 in, 71 total', () => {
  assert.equal(sum(front, 1), 36);
  assert.equal(sum(back, 1), 35);
  assert.equal(sum(DRUMLINS_BLUE.holes, 1), 71);
});

test('#24 AC2: yardage adds up to 3213 out, 3000 in, 6213 total', () => {
  assert.equal(sum(front, 3), 3213);
  assert.equal(sum(back, 3), 3000);
  assert.equal(sum(DRUMLINS_BLUE.holes, 3), 6213);
});

test('#24 AC2: 18 holes numbered 1-18, handicaps are each of 1-18 once', () => {
  assert.deepEqual(DRUMLINS_BLUE.holes.map((r) => r[0]), Array.from({ length: 18 }, (_, i) => i + 1));
  assert.deepEqual(DRUMLINS_BLUE.holes.map((r) => r[2]).sort((a, b) => a - b), Array.from({ length: 18 }, (_, i) => i + 1));
});

test('#24 AC1/AC3: the seeded course entry matches the hole table', () => {
  const seed = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'seed-demo-user.js'), 'utf8');
  const expected = `['drumlins', 'Drumlins Country Club', 18, ${sum(DRUMLINS_BLUE.holes, 1)}, ${DRUMLINS_BLUE.slope}]`;
  assert.ok(seed.includes(expected), `seed-demo-user.js should contain ${expected}`);
  assert.equal(DRUMLINS_BLUE.holes.length, 18);
});
