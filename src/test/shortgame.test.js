const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  shortGameApproach, readSituation, lieAtPoint, GEOMETRY, CLUB_ORDER,
} = require('../assets/shortgame.js');
const { CLUB_CATALOG } = require('../assets/profile-logic.js');

// Sample bag, synthetic: the wedges the short game uses plus a 7 iron.
const BAG = [
  { name: '7 Iron', distance: 150 },
  { name: 'Pitching Wedge', distance: 105 },
  { name: 'Gap Wedge', distance: 95 },
  { name: 'Sand Wedge', distance: 85 },
  { name: 'Lob Wedge', distance: 70 },
];

// A plain fairway shot with a middling amount of green and no obstacle.
const FAIRWAY = { distance: 15, lie: 'fairway', grade: 0, greenYards: 8, obstacle: false };
const situation = (changes) => ({ ...FAIRWAY, ...changes });

test('the club order in shortgame.js matches CLUB_CATALOG', () => {
  assert.deepEqual(CLUB_ORDER, CLUB_CATALOG);
});

// US05 AC1 — the map is a bird's-eye schematic covering 30 yards around the pin.

test('US05 AC1: the 30-yard area around the pin fits the map', () => {
  assert.equal(GEOMETRY.areaYards, 30);
  assert.equal(GEOMETRY.areaYards * GEOMETRY.scale, GEOMETRY.viewBox.width / 2);
});

// US05 AC2 — tapping places the ball and the distance comes from the tap.

test('US05 AC2: the distance is read from the tapped ball to the pin', () => {
  const pin = GEOMETRY.hole;
  const read = readSituation({ x: pin.x, y: pin.y - 100 }, pin);
  assert.equal(read.distance, 20);
});

// US05 AC3 — one shot, the club, a strength and a reason.

test('US05 AC3: guidance is one shot with a club, a strength percent and a reason', () => {
  const result = shortGameApproach(BAG, FAIRWAY);
  assert.ok(['Putt', 'Bump & run', 'Chip', 'Pitch'].includes(result.shot));
  assert.ok(result.club.name);
  assert.ok(Number.isInteger(result.power) && result.power >= 5 && result.power <= 100);
  assert.ok(result.reason.length > 0);
});

test('US05 AC3: strength is a percent of the club\'s full swing, to the nearest 5', () => {
  // 20 yards, bump & run with the 105-yard Pitching Wedge: 19% rounds to 20.
  const result = shortGameApproach(BAG, situation({ distance: 20 }));
  assert.equal(result.shot, 'Bump & run');
  assert.equal(result.power, 20);
});

test('US05 AC3: strength is never above 100 and never below 5', () => {
  const far = shortGameApproach([{ name: 'Sand Wedge', distance: 20 }], situation({ distance: 30 }));
  assert.equal(far.power, 100);
  const near = shortGameApproach(BAG, situation({ distance: 1 }));
  assert.equal(near.power, 5);
});

test('US05 AC3: each shot uses its own club', () => {
  assert.equal(shortGameApproach(BAG, situation({ distance: 8 })).club.name, 'Gap Wedge'); // chip
  assert.equal(shortGameApproach(BAG, situation({ distance: 15 })).club.name, 'Pitching Wedge'); // bump & run
  assert.equal(shortGameApproach(BAG, situation({ distance: 25 })).club.name, 'Sand Wedge'); // pitch
});

test('US05 AC3: a pitch uses the Lob Wedge when there is no Sand Wedge', () => {
  const bag = BAG.filter((c) => c.name !== 'Sand Wedge');
  assert.equal(shortGameApproach(bag, situation({ distance: 25 })).club.name, 'Lob Wedge');
});

test('US05 AC3: the shot cutoffs are 10 and 20 yards', () => {
  assert.equal(shortGameApproach(BAG, situation({ distance: 10 })).shot, 'Chip');
  assert.equal(shortGameApproach(BAG, situation({ distance: 11 })).shot, 'Bump & run');
  assert.equal(shortGameApproach(BAG, situation({ distance: 20 })).shot, 'Bump & run');
  assert.equal(shortGameApproach(BAG, situation({ distance: 21 })).shot, 'Pitch');
});

// US05 AC4 — the lie changes the answer.

test('US05 AC4: from the fringe it is a putt, with the line in the reason', () => {
  const result = shortGameApproach(BAG, situation({ lie: 'fringe', distance: 4 }));
  assert.equal(result.shot, 'Putt');
  assert.equal(result.club.name, 'Putter');
  assert.equal(result.power, null);
  assert.match(result.reason, /line from your ball to the pin/);
});

test('US05 AC4: from the sand it is the Sand Wedge', () => {
  const result = shortGameApproach(BAG, situation({ lie: 'sand', distance: 12 }));
  assert.equal(result.club.name, 'Sand Wedge');
  assert.equal(result.shot, 'Pitch');
});

test('US05 AC4: rough adds distance, so the swing is lighter than from the fairway', () => {
  // 20 yards, Pitching Wedge 105: fairway 20/105 = 20%; rough 20/1.15 = 17.4 yards, 15%.
  const fairway = shortGameApproach(BAG, situation({ distance: 20 }));
  const rough = shortGameApproach(BAG, situation({ distance: 20, lie: 'rough' }));
  assert.equal(fairway.power, 20);
  assert.equal(rough.power, 15);
  assert.ok(rough.power < fairway.power);
});

test('US05 AC4: the lie is read from where the ball is tapped', () => {
  assert.equal(lieAtPoint({ x: 80, y: 190 }), 'sand');
  assert.equal(lieAtPoint({ x: 135, y: 140 }), 'green');
  assert.equal(lieAtPoint({ x: 193, y: 140 }), 'fringe'); // within a yard of the green
  assert.equal(lieAtPoint({ x: 250, y: 100 }), 'rough');
  assert.equal(lieAtPoint({ x: 50, y: 50 }), 'fairway');
});

// US05 AC5 — slope along the line from the ball to the pin.

test('US05 AC5: uphill adds strength and downhill takes it off, by the size of the slope', () => {
  // Pitch at 60 yards with a 100-yard Sand Wedge: flat is 60%.
  const bag = [{ name: 'Sand Wedge', distance: 100 }];
  const power = (grade) => shortGameApproach(bag, situation({ distance: 60, grade })).power;
  assert.equal(power(0), 60);
  assert.equal(power(0.2), 60); // flat enough to change nothing
  assert.equal(power(1), 65);   // slight uphill, +5%: 63
  assert.equal(power(3), 65);   // moderate uphill, +10%: 66
  assert.equal(power(5), 70);   // steep uphill, +15%: 69
  assert.equal(power(-1), 55);  // slight downhill, -7%: 55.8
  assert.equal(power(-3), 50);  // moderate downhill, -15%: 51
  assert.equal(power(-5), 45);  // steep downhill, -25%: 45
});

test('US05 AC5: the green\'s slope along the line is read from the ball and pin', () => {
  const pin = GEOMETRY.hole;
  const fromAbove = readSituation({ x: pin.x, y: pin.y - 100 }, pin);
  const fromBelow = readSituation({ x: pin.x, y: pin.y + 100 }, pin);
  const fromSide = readSituation({ x: pin.x - 100, y: pin.y }, pin);
  assert.ok(fromAbove.grade < 0, 'rolling the way water runs is downhill');
  assert.ok(fromBelow.grade > 0, 'rolling against it is uphill');
  assert.equal(fromSide.grade, 0);
});

// US05 AC6 — obstacle, short-sided pin, plenty of green.

test('US05 AC6: an obstacle in the way means a Pitch', () => {
  assert.equal(shortGameApproach(BAG, situation({ distance: 5, obstacle: true })).shot, 'Pitch');
});

test('US05 AC6: a short-sided pin means a Pitch', () => {
  assert.equal(shortGameApproach(BAG, situation({ distance: 15, greenYards: 3 })).shot, 'Pitch');
});

test('US05 AC6: plenty of green means a Bump & run, even a long one', () => {
  const result = shortGameApproach(BAG, situation({ distance: 28, greenYards: 14 }));
  assert.equal(result.shot, 'Bump & run');
  assert.equal(result.club.name, 'Pitching Wedge');
});

test('US05 AC6: precedence is sand, then fringe, then obstacle or short-sided, then plenty of green', () => {
  assert.equal(shortGameApproach(BAG, situation({ lie: 'sand', obstacle: true, greenYards: 3 })).club.name, 'Sand Wedge');
  assert.equal(shortGameApproach(BAG, situation({ lie: 'fringe', obstacle: true, greenYards: 3 })).shot, 'Putt');
  assert.equal(shortGameApproach(BAG, situation({ obstacle: true, greenYards: 14 })).shot, 'Pitch');
});

test('US05 AC6: obstacles and green between the ball and pin are read from the map', () => {
  const pin = GEOMETRY.hole;
  // The line from the bottom-left corner crosses the bunker.
  const overBunker = readSituation({ x: 40, y: 230 }, pin);
  assert.equal(overBunker.obstacle, true);
  const clear = readSituation({ x: pin.x, y: pin.y + 100 }, pin);
  assert.equal(clear.obstacle, false);
  // A pin right at the front edge of the green leaves almost no green to work with.
  const frontPin = { x: 150, y: 110 };
  assert.ok(readSituation({ x: 150, y: 40 }, frontPin).greenYards < 5);
  // Coming across the whole green leaves plenty.
  assert.ok(readSituation({ x: 50, y: 150 }, pin).greenYards >= 12);
});

test('US05 AC6: sand the ball sits in is not an obstacle in the way', () => {
  const read = readSituation({ x: 80, y: 190 }, GEOMETRY.hole);
  assert.equal(read.lie, 'sand');
  assert.equal(read.obstacle, false);
});

// US05 AC7 — moving the pin.

test('US05 AC7: a moved pin changes the distance', () => {
  const ball = { x: 150, y: 30 };
  const before = readSituation(ball, GEOMETRY.hole).distance;
  const after = readSituation(ball, { x: 150, y: 110 }).distance;
  assert.equal(before, 20);
  assert.equal(after, 16);
});

// US05 AC8 — a putt never looks in the bag.

test('US05 AC8: a putt from the fringe is recommended even with an empty bag', () => {
  const result = shortGameApproach([], situation({ lie: 'fringe', distance: 3 }));
  assert.equal(result.shot, 'Putt');
  assert.equal(result.club.name, 'Putter');
});

// US05 AC9 — no Sand Wedge.

test('US05 AC9: with no Sand Wedge, sand gets the club with the most loft that is owned', () => {
  const bag = [{ name: '7 Iron', distance: 150 }, { name: 'Pitching Wedge', distance: 105 }, { name: 'Gap Wedge', distance: 95 }];
  const result = shortGameApproach(bag, situation({ lie: 'sand', distance: 12 }));
  assert.equal(result.club.name, 'Gap Wedge');
  assert.match(result.reason, /no Sand Wedge/);
});

// US05 AC10 and AC11 — taps outside the area and on the green.

test('US05 AC10: a tap outside the 30-yard area reads as more than 30 yards', () => {
  const read = readSituation({ x: 0, y: 0 }, GEOMETRY.hole);
  assert.ok(read.distance > GEOMETRY.areaYards);
});

test('US05 AC11: a tap on the green reads as the green, not a short game lie', () => {
  assert.equal(readSituation({ x: 135, y: 140 }, GEOMETRY.hole).lie, 'green');
});

// Never a club the golfer doesn't own (US04 negative AC, applied here).

test('only a club in the bag is recommended, except the putter', () => {
  const bags = [BAG, [{ name: '7 Iron', distance: 150 }], [{ name: 'Lob Wedge', distance: 70 }], []];
  const lies = ['fairway', 'rough', 'sand', 'fringe'];
  bags.forEach((bag) => lies.forEach((lie) => [3, 12, 25].forEach((distance) => {
    const { shot, club } = shortGameApproach(bag, situation({ lie, distance }));
    if (shot === 'Putt') assert.equal(club.name, 'Putter');
    else assert.ok(club === null || bag.some((c) => c.name === club.name), `${lie} ${distance}`);
  })));
});

test('a chip with no Gap Wedge uses the closest club in loft and says so', () => {
  const bag = BAG.filter((c) => c.name !== 'Gap Wedge');
  const result = shortGameApproach(bag, situation({ distance: 8 }));
  assert.equal(result.shot, 'Chip');
  assert.equal(result.club.name, 'Sand Wedge'); // Pitching and Sand Wedge are one step away; more loft wins the tie
  assert.match(result.reason, /closest in loft/);
});

test('with an empty bag a non-putt shot has no club and no strength', () => {
  const result = shortGameApproach([], situation({ distance: 25 }));
  assert.equal(result.shot, 'Pitch');
  assert.equal(result.club, null);
  assert.equal(result.power, null);
});
