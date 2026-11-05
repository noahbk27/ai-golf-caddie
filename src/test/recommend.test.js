const { test } = require('node:test');
const assert = require('node:assert/strict');
const { recommendClub, CLUB_ORDER } = require('../assets/recommend.js');
const { CLUB_CATALOG } = require('../assets/profile-logic.js');

const LIES = ['tee', 'fairway', 'rough', 'deepRough', 'sand'];

const BAG = [
  { name: '8 Iron', distance: 140 },
  { name: '7 Iron', distance: 155 },
  { name: '6 Iron', distance: 180 },
];

test('US04 AC1: recommendClub picks the matching club on the fairway', () => {
  const result = recommendClub(BAG, 155, 'fairway');
  assert.equal(result.club.name, '7 Iron');
  assert.equal(result.power, 100);
});

test('US04: recommendClub returns null for an empty bag', () => {
  assert.equal(recommendClub([], 150, 'fairway'), null);
});

// US04b — the golfer's own rules, docs/decisions/club-selection-own-rules.md

test('US04b: the club order in recommend.js matches CLUB_CATALOG', () => {
  assert.deepEqual(CLUB_ORDER, CLUB_CATALOG);
});

test('US04b AC1: between two clubs, the longer club with a lighter swing', () => {
  const bag = [
    { name: '8 Iron', distance: 140 },
    { name: '7 Iron', distance: 160 },
  ];
  const result = recommendClub(bag, 150, 'fairway');
  assert.equal(result.club.name, '7 Iron');
  assert.equal(result.power, 95); // 150 / 160 = 93.75%, nearest 5
  assert.match(result.reason, /95% power/);
});

test('US04b AC2: within 25% of the gap above the shorter club, the shorter club at full swing', () => {
  const irons = [
    { name: '8 Iron', distance: 140 },
    { name: '7 Iron', distance: 160 },
  ];
  const short = recommendClub(irons, 143, 'fairway'); // 3 / 20 = 15%
  assert.equal(short.club.name, '8 Iron');
  assert.equal(short.power, 100);

  const woods = [
    { name: '5 Wood', distance: 240 },
    { name: '3 Wood', distance: 250 },
  ];
  const long = recommendClub(woods, 244, 'fairway'); // 4 / 10 = 40%
  assert.equal(long.club.name, '3 Wood');
});

test('US04b AC2: exactly 25% of the gap goes to the longer club', () => {
  const irons = [
    { name: '8 Iron', distance: 140 },
    { name: '7 Iron', distance: 160 },
  ];
  const result = recommendClub(irons, 145, 'fairway'); // 5 / 20 = 25%
  assert.equal(result.club.name, '7 Iron');
  assert.equal(result.power, 90);
});

test('US04b AC3: each lie divides the distance by its own factor', () => {
  const bag = [
    { name: '9 Iron', distance: 90 },
    { name: '8 Iron', distance: 100 },
  ];
  // Fairway and tee (1.0): 92 / 1.0 is 2 / 10 = 20% above the 9 iron.
  assert.equal(recommendClub(bag, 92, 'fairway').club.name, '9 Iron');
  assert.equal(recommendClub(bag, 92, 'tee').club.name, '9 Iron');
  // Rough (0.92): 92 / 0.92 = 100.
  assert.equal(recommendClub(bag, 92, 'rough').club.name, '8 Iron');
  // Deep rough (0.85): 85 / 0.85 = 100.
  assert.equal(recommendClub(bag, 85, 'deepRough').club.name, '8 Iron');
  // Sand beyond 50 yards (0.87): 87 / 0.87 = 100.
  assert.equal(recommendClub(bag, 87, 'sand').club.name, '8 Iron');
});

test('US04b AC3: lie changes the pick, not just the distance', () => {
  // Fairway: 150 is 10 / 15 = 67% above the 8 iron, so the 7 iron.
  // Rough: 150 / 0.92 = 163, 8 / 25 = 32% above the 7 iron, so the 6 iron.
  assert.equal(recommendClub(BAG, 150, 'fairway').club.name, '7 Iron');
  assert.equal(recommendClub(BAG, 150, 'rough').club.name, '6 Iron');
});

test('US04b AC4: driver only off the tee', () => {
  const bag = [
    { name: 'Driver', distance: 250 },
    { name: '7 Iron', distance: 160 },
  ];
  assert.equal(recommendClub(bag, 250, 'tee').club.name, 'Driver');
  for (const lie of LIES.filter((l) => l !== 'tee')) {
    for (let yards = 51; yards <= 400; yards++) {
      const result = recommendClub(bag, yards, lie);
      assert.notEqual(result.club && result.club.name, 'Driver', `${yards} yds from ${lie} returned the driver`);
    }
  }
});

test('US04b AC5: nothing longer than a 7 iron from deep rough or sand beyond 50 yards', () => {
  const bag = [
    { name: '5 Iron', distance: 190 },
    { name: '6 Iron', distance: 180 },
    { name: '7 Iron', distance: 155 },
    { name: '8 Iron', distance: 140 },
  ];
  assert.equal(recommendClub(bag, 200, 'fairway').club.name, '5 Iron');
  assert.equal(recommendClub(bag, 200, 'deepRough').club.name, '7 Iron');
  assert.equal(recommendClub(bag, 200, 'sand').club.name, '7 Iron');
  assert.equal(recommendClub(bag, 51, 'sand').club.name, '8 Iron');

  const allowed = ['7 Iron', '8 Iron'];
  for (const [lie, from] of [['deepRough', 1], ['sand', 51]]) {
    for (let yards = from; yards <= 400; yards++) {
      const result = recommendClub(bag, yards, lie);
      assert.ok(allowed.includes(result.club.name), `${yards} yds from ${lie} returned ${result.club.name}`);
    }
  }
});

test('US04b AC5: 8 iron, 9 iron and wedges are allowed from deep rough', () => {
  const bag = [
    { name: '9 Iron', distance: 120 },
    { name: 'Pitching Wedge', distance: 100 },
  ];
  assert.equal(recommendClub(bag, 100, 'deepRough').club.name, '9 Iron');
});

test('US04b AC6: sand within 50 yards of the pin is always the Sand Wedge', () => {
  const bag = [
    { name: 'Lob Wedge', distance: 60 },
    { name: 'Sand Wedge', distance: 80 },
    { name: 'Pitching Wedge', distance: 100 },
    { name: '9 Iron', distance: 120 },
  ];
  for (let yards = 1; yards <= 50; yards++) {
    const result = recommendClub(bag, yards, 'sand');
    assert.equal(result.club.name, 'Sand Wedge', `${yards} yds from sand`);
    assert.equal(result.power, 100);
  }
  assert.notEqual(recommendClub(bag, 51, 'sand').club.name, 'Sand Wedge');
});

test('US04b AC6: with no Sand Wedge, the club with the most loft', () => {
  const withLob = [
    { name: 'Pitching Wedge', distance: 100 },
    { name: 'Lob Wedge', distance: 60 },
    { name: '9 Iron', distance: 120 },
  ];
  assert.equal(recommendClub(withLob, 30, 'sand').club.name, 'Lob Wedge');

  const noWedges = [
    { name: '9 Iron', distance: 120 },
    { name: 'Pitching Wedge', distance: 100 },
  ];
  const result = recommendClub(noWedges, 30, 'sand');
  assert.equal(result.club.name, 'Pitching Wedge');
  assert.match(result.reason, /no Sand Wedge/);
});

test('US04b AC7: only ever recommends a club the golfer owns, in any lie and at any distance', () => {
  const bag = [
    { name: 'Driver', distance: 250 },
    { name: '5 Iron', distance: 190 },
    { name: '7 Iron', distance: 155 },
    { name: 'Sand Wedge', distance: 80 },
  ];
  for (const owned of [BAG, bag]) {
    for (const lie of LIES) {
      for (let yards = 1; yards <= 400; yards++) {
        const result = recommendClub(owned, yards, lie);
        assert.ok(
          result.club === null || owned.includes(result.club),
          `${yards} yds from ${lie} returned a club not in the bag`
        );
      }
    }
  }
});

test('US04b AC7: with 7 Iron removed from the bag, 155 yards does not recommend it', () => {
  const bagWithout7 = BAG.filter((c) => c.name !== '7 Iron');
  const result = recommendClub(bagWithout7, 155, 'fairway');
  assert.notEqual(result.club.name, '7 Iron');
  assert.ok(bagWithout7.includes(result.club));
});

test('US04b AC8: no club in the bag fits the lie, so no club and a reason', () => {
  const onlyDriver = [{ name: 'Driver', distance: 250 }];
  const fairway = recommendClub(onlyDriver, 200, 'fairway');
  assert.equal(fairway.club, null);
  assert.equal(fairway.power, null);
  assert.match(fairway.reason, /Pick one from your bag/);

  const onlyWoods = [{ name: '3 Wood', distance: 230 }];
  assert.equal(recommendClub(onlyWoods, 200, 'deepRough').club, null);
  assert.equal(recommendClub(onlyWoods, 200, 'tee').club.name, '3 Wood');
});

test('US04b: below the shortest club, that club with a lighter swing; above the longest, full swing', () => {
  const low = recommendClub(BAG, 100, 'fairway');
  assert.equal(low.club.name, '8 Iron');
  assert.equal(low.power, 70); // 100 / 140 = 71%, nearest 5

  const high = recommendClub(BAG, 300, 'fairway');
  assert.equal(high.club.name, '6 Iron');
  assert.equal(high.power, 100);
});

// Slope and stance conditions are collected on recommend.html for later
// storage and must never reach the recommendation.
test('recommendation takes only bag, distance and lie, so slope and stance cannot change it', () => {
  assert.equal(recommendClub.length, 3);
  LIES.forEach((lie) => {
    assert.deepEqual(recommendClub(BAG, 150, lie, 'uphill', 'ballAboveFeet'), recommendClub(BAG, 150, lie));
  });
});
