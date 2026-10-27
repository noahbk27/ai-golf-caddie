const { test } = require('node:test');
const assert = require('node:assert/strict');
const { recommendClub } = require('../assets/recommend.js');

const BAG = [
  { name: '8 Iron', distance: 140 },
  { name: '7 Iron', distance: 155 },
  { name: '6 Iron', distance: 180 },
];

test('US04 AC1: recommendClub picks the closest club on the fairway', () => {
  const result = recommendClub(BAG, 155, 'fairway');
  assert.equal(result.club.name, '7 Iron');
});

// D08 correction #8 — the exact scenario the finding described: 160 yards
// sits equidistant (20 yards) from 8 Iron (140) and 6 Iron (180), with
// nothing closer in the bag.
const TIE_BAG = [
  { name: '8 Iron', distance: 140 },
  { name: '6 Iron', distance: 180 },
];

test('US04: recommendClub breaks an exact tie by clubbing down', () => {
  const result = recommendClub(TIE_BAG, 160, 'fairway');
  assert.equal(result.club.name, '8 Iron');
  assert.equal(result.club.distance, 140);
});

test('US04 AC4: recommendClub only ever recommends a club the golfer owns', () => {
  const smallBag = [{ name: '7 Iron', distance: 155 }];
  const result = recommendClub(smallBag, 300, 'fairway'); // nothing else is close
  assert.equal(result.club.name, '7 Iron');
});

test('US04 AC4: with 7 Iron removed from the bag, 150 yards does not recommend it', () => {
  const bagWithout7 = BAG.filter((c) => c.name !== '7 Iron');
  const result = recommendClub(bagWithout7, 150, 'fairway');
  assert.notEqual(result.club.name, '7 Iron');
  assert.ok(bagWithout7.includes(result.club));
});

test('US04 AC4: every recommendation, at any distance and lie, is a club in the bag', () => {
  for (const lie of ['fairway', 'rough', 'sand']) {
    for (let yards = 1; yards <= 400; yards++) {
      const result = recommendClub(BAG, yards, lie);
      assert.ok(BAG.includes(result.club), `${yards} yds from ${lie} returned a club not in the bag`);
    }
  }
});

test('US04: recommendClub returns null for an empty bag', () => {
  assert.equal(recommendClub([], 150, 'fairway'), null);
});

test('US04 AC5: recommendClub changes its pick based on lie, not just distance', () => {
  // Fairway: 160 ties 140/180, clubs down to 8 Iron (140).
  // Sand: target becomes 160 / 0.87 ≈ 184, clearly closer to 6 Iron (180).
  const fairway = recommendClub(TIE_BAG, 160, 'fairway');
  const sand = recommendClub(TIE_BAG, 160, 'sand');
  assert.equal(fairway.club.name, '8 Iron');
  assert.equal(sand.club.name, '6 Iron');
});
