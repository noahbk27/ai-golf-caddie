const { test } = require('node:test');
const assert = require('node:assert/strict');
const { recommendClub } = require('../assets/recommend.js');

const BAG = [
  { name: '8 Iron', distance: 140 },
  { name: '7 Iron', distance: 155 },
  { name: '6 Iron', distance: 180 },
];

test('recommendClub picks the closest club on the fairway', () => {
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

test('recommendClub breaks an exact tie by clubbing down', () => {
  const result = recommendClub(TIE_BAG, 160, 'fairway');
  assert.equal(result.club.name, '8 Iron');
  assert.equal(result.club.distance, 140);
});

test('recommendClub only ever recommends a club the golfer owns', () => {
  const smallBag = [{ name: '7 Iron', distance: 155 }];
  const result = recommendClub(smallBag, 300, 'fairway'); // nothing else is close
  assert.equal(result.club.name, '7 Iron');
});

test('recommendClub returns null for an empty bag', () => {
  assert.equal(recommendClub([], 150, 'fairway'), null);
});

test('recommendClub changes its pick based on lie, not just distance', () => {
  // Fairway: 160 ties 140/180, clubs down to 8 Iron (140).
  // Sand: target becomes 160 / 0.87 ≈ 184, clearly closer to 6 Iron (180).
  const fairway = recommendClub(TIE_BAG, 160, 'fairway');
  const sand = recommendClub(TIE_BAG, 160, 'sand');
  assert.equal(fairway.club.name, '8 Iron');
  assert.equal(sand.club.name, '6 Iron');
});
