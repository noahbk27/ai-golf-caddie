// US04 · Request a club recommendation (docs/backlog.md)
// One test per acceptance criterion, named "US04 AC1" to "US04 AC5".
//
// How much each test proves (checked by breaking a copy of the code on purpose):
//    Call recommendClub() and check its answer. Breaking the recommendation logic makes them fail.
//  These 2 tests still pass after the code is broken:
// | AC2 | US04 AC2: asks clarifying questions | Get recommendation button never wired up | Passes |
//   | AC3 | US04 AC3: pick a different club from my bag | Override buttons never added to the page | Passes |
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { recommendClub } = require('../assets/recommend.js');

const PAGE = fs.readFileSync(path.join(__dirname, '..', 'recommend.html'), 'utf8');

const BAG = [
  { name: '8 Iron', distance: 140 },
  { name: '7 Iron', distance: 155 },
  { name: '6 Iron', distance: 180 },
];

test('US04 AC1: when I request a recommendation, the system displays a recommended club', () => {
  const result = recommendClub(BAG, 155, 'fairway');
  assert.equal(result.club.name, '7 Iron');
  assert.ok(PAGE.includes('resultClub.textContent = club ? club.name'), 'page shows the club name');
});

test('US04 AC2: with no distance or lie, it asks "Distance to pin?" or "Are you in the fairway?"', () => {
  assert.match(PAGE, /if \(!raw\) \{\s*showAskError\('Distance to pin\?'\)/);
  assert.match(PAGE, /if \(!selectedLie\) \{\s*showAskError\('Are you in the fairway\?'\)/);
});

test('US04 AC3: when I think a different club is better, I can select one from my bag', () => {
  // The override buttons are built from the golfer's own clubs, one per club.
  assert.match(PAGE, /clubs\.forEach\(\(c\) => \{[\s\S]*?pill\.textContent = c\.name;/);
  assert.match(PAGE, /usingClub\.textContent = `Using \$\{c\.name\}\.`/);
});

test('US04 AC4 (negative): it only recommends clubs I actually own', () => {
  const bagWithout7 = BAG.filter((c) => c.name !== '7 Iron');
  for (const lie of ['tee', 'fairway', 'rough', 'deepRough', 'sand']) {
    for (let yards = 1; yards <= 400; yards++) {
      const result = recommendClub(bagWithout7, yards, lie);
      assert.ok(
        result.club === null || bagWithout7.includes(result.club),
        `${yards} yds from ${lie} returned a club not in the bag`
      );
    }
  }
  assert.notEqual(recommendClub(bagWithout7, 155, 'fairway').club.name, '7 Iron');
});

test('US04 AC5: off the fairway, the suggestion accounts for my lie', () => {
  // Same distance, two lies, two different bags: the lie changes the club.
  // (Sand is not used here: beyond 50 yards it is capped at a 7 iron, which
  // can land on the same club as the fairway.)
  assert.equal(recommendClub(BAG, 150, 'fairway').club.name, '7 Iron');
  assert.equal(recommendClub(BAG, 150, 'rough').club.name, '6 Iron');

  const wedgeBag = [
    { name: '9 Iron', distance: 90 },
    { name: '8 Iron', distance: 100 },
  ];
  assert.equal(recommendClub(wedgeBag, 92, 'fairway').club.name, '9 Iron');
  assert.equal(recommendClub(wedgeBag, 92, 'rough').club.name, '8 Iron');
});

// ---- #134 (v1.7.5): the distance to the pin is checked before a recommendation is made ----

const { validateDistance, DISTANCE_MESSAGES } = require('../assets/recommend.js');
const fsDist = require('node:fs');
const pathDist = require('node:path');

test('US04 AC6 (negative, #134): 0, a negative, non-numeric or over 700 yards is "Enter a distance from 1 to 700 yards"', () => {
  for (const raw of ['0', '-50', '-1', '0.5', 'abc', 'Infinity', '1e3', '701', '5000', '12.3.4', '1 0']) {
    const r = validateDistance(raw);
    assert.equal(r.ok, false, raw);
    assert.equal(r.message, 'Enter a distance from 1 to 700 yards', raw);
  }
});

test('US04 AC6 (#134): blank still asks "Distance to pin?" and 1 to 700 is accepted', () => {
  for (const raw of ['', '   ', null, undefined]) {
    assert.deepEqual(validateDistance(raw), { ok: false, message: DISTANCE_MESSAGES.blank });
  }
  assert.equal(DISTANCE_MESSAGES.blank, 'Distance to pin?');
  assert.deepEqual(validateDistance('1'), { ok: true, yards: 1 });
  assert.deepEqual(validateDistance(' 150 '), { ok: true, yards: 150 });
  assert.deepEqual(validateDistance('700'), { ok: true, yards: 700 });
  assert.deepEqual(validateDistance('150.5'), { ok: true, yards: 150.5 });
});

test('US04 AC6 (page, #134): the page validates the distance before choosing a club, and recommendClub is unchanged and pure', () => {
  const page = fsDist.readFileSync(pathDist.join(__dirname, '..', 'recommend.html'), 'utf8');
  const click = page.slice(page.indexOf("getElementById('get-recommendation')"));
  assert.ok(click.indexOf('validateDistance(raw)') > 0);
  assert.ok(click.indexOf('validateDistance(raw)') < click.indexOf('recommendClub('), 'validate before recommending');
  assert.match(click, /if \(!check\.ok\) \{\s*showAskError\(check\.message\);[\s\S]*?return;/);
  assert.match(click, /recommendClub\(clubs, distance, selectedLie\)/);
  const src = fsDist.readFileSync(pathDist.join(__dirname, '..', 'assets', 'recommend.js'), 'utf8');
  assert.doesNotMatch(src, /fetch\(|localStorage|XMLHttpRequest|firebase/i);
});
