// US06 · Putting guidance with slope and line (docs/backlog.md)
// One test per acceptance criterion, named "US06 AC1" to "US06 AC6".
// The AC text is verbatim from docs/backlog.md.
//
// What each test proves:
//  AC3, AC4, AC5 call the putting functions and check their answers, so they
//    fail if the logic is broken.
//  AC1, AC2 and AC6 are about the page (the map, tapping, moving the marker).
//    They check the page source plus the logic behind it. A source check
//    passes even if the wiring is broken, so only a browser check at 375 px
//    proves those three end to end.
//
// Checked by breaking a copy of the code on purpose (9 breaks, all caught):
//  | Break                                          | Failed test |
//  | speed boundary Soft/Medium moved from 6 to 10  | AC5 |
//  | slope along the putt ignored for speed         | AC5 |
//  | line bows toward the break, not away           | AC4 |
//  | slope re-rolled on every visit                 | AC3 |
//  | "right" and "left" break words swapped         | AC3 |
//  | feet-per-map-unit scale changed                | AC2 |
//  | tap handler never wired up                     | AC2 |
//  | a new marker added on every tap                | AC6 |
//  | old putting line never removed                 | AC6 |
//  The three page breaks are caught only because the test matches the page
//  source text. That shows the wiring is written, not that it works in a browser.
//
// The slope is SYNTHETIC (no real green data exists), so the tests check how
// the slope is used, not that it describes a real green.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  PUTT_GEOMETRY, slopeForHole, distanceInFeet, puttingLine, describeBreak, recommendSpeed,
} = require('../assets/putting.js');

const PAGE = fs.readFileSync(path.join(__dirname, '..', 'putting.html'), 'utf8');

const HOLE = PUTT_GEOMETRY.hole; // { x: 170, y: 150 }, scale 4 units per foot

// A ball 20 feet due west of the hole; the putt runs east (+x).
const BALL = { x: HOLE.x - 80, y: HOLE.y };

test('US06 AC1: when I open the putting guidance feature, it displays a bird\'s-eye view of the green', () => {
  // Page check: the map exists and the green is drawn on it.
  assert.match(PAGE, /<svg id="putt-map" viewBox="0 0 300 300"/);
  assert.ok(PAGE.includes("class: 'zone-green'"), 'page draws the green');
  assert.ok(PAGE.includes("class: 'hole-marker'"), 'page draws the hole');
  // Logic check: the green and the hole sit inside the map.
  const { viewBox, green, hole } = PUTT_GEOMETRY;
  assert.ok(green.cx - green.r >= 0 && green.cx + green.r <= viewBox.width);
  assert.ok(green.cy - green.r >= 0 && green.cy + green.r <= viewBox.height);
  assert.ok(Math.hypot(hole.x - green.cx, hole.y - green.cy) < green.r, 'hole is on the green');
});

test('US06 AC2: when I tap on the map where my ball is located, it marks my ball position', () => {
  // Page check: a tap places the ball marker at the tapped point.
  assert.ok(PAGE.includes("svg.addEventListener('click'"));
  assert.ok(PAGE.includes("ballMarker = el('circle', { r: 6, class: 'ball-marker' })"));
  assert.ok(PAGE.includes("ballMarker.setAttribute('cx', point.x)"));
  // Logic check: the tapped point is what the distance is measured from.
  assert.equal(distanceInFeet({ x: HOLE.x - 80, y: HOLE.y }), 20);
  assert.equal(distanceInFeet({ x: HOLE.x, y: HOLE.y + 40 }), 10);
  assert.equal(distanceInFeet(HOLE), 0);
});

test('US06 AC3: when the map displays, it shows arrows indicating the slope direction and where the ball will break', () => {
  // Slope arrows: page draws them from the slope, and the slope is stable per hole.
  assert.ok(PAGE.includes("class: 'slope-arrow'"));
  const slope = slopeForHole('drumlins', 7);
  assert.deepEqual(slopeForHole('drumlins', 7), slope, 'same hole reads the same way every visit');
  assert.ok(slope.angle >= 0 && slope.angle < 360);
  assert.ok(slope.severity >= 0.3 && slope.severity < 1);
  assert.notDeepEqual(slopeForHole('drumlins', 8), slope, 'a different hole has its own slope');

  // Where the ball breaks: slope falling to the +y side of an eastward putt
  // pushes one way, falling to -y pushes the other, and the words say so.
  const toPlusY = puttingLine(BALL, { angle: 90, severity: 0.8 });
  const toMinusY = puttingLine(BALL, { angle: 270, severity: 0.8 });
  assert.ok(toPlusY.sidePush > 0.9 && toMinusY.sidePush < -0.9);
  assert.equal(describeBreak(toPlusY.sidePush, 0.8), 'Breaks toward your right.');
  assert.equal(describeBreak(toMinusY.sidePush, 0.8), 'Breaks toward your left.');
  assert.equal(describeBreak(0.9, 0.2), 'A fairly straight putt.', 'a flat green reads straight');
  assert.equal(describeBreak(0.05, 0.9), 'A fairly straight putt.', 'a slope along the putt does not break it');
});

test('US06 AC4: when I look at the map, it shows the optimal putting line from my ball to the hole', () => {
  // Page check: the line is drawn from the ball to the hole through the control point.
  assert.ok(PAGE.includes('M ${ballPoint.x} ${ballPoint.y} Q ${controlPoint.x} ${controlPoint.y} ${PUTT_GEOMETRY.hole.x} ${PUTT_GEOMETRY.hole.y}'));

  // Flat across the putt: the line is straight, so the control point is the midpoint.
  const along = puttingLine(BALL, { angle: 0, severity: 0.8 });
  assert.ok(Math.abs(along.controlPoint.x - (BALL.x + HOLE.x) / 2) < 1e-9);
  assert.ok(Math.abs(along.controlPoint.y - (BALL.y + HOLE.y) / 2) < 1e-9);

  // Across the putt: the line bows to the side opposite the break, and bows
  // further when the slope is more severe.
  const mild = puttingLine(BALL, { angle: 90, severity: 0.4 });
  const steep = puttingLine(BALL, { angle: 90, severity: 0.9 });
  const midY = (BALL.y + HOLE.y) / 2;
  assert.ok(mild.sidePush > 0 && mild.controlPoint.y < midY, 'breaks toward +y, so the aim is toward -y');
  assert.ok(steep.controlPoint.y < mild.controlPoint.y, 'steeper slope, wider aim');
  const opposite = puttingLine(BALL, { angle: 270, severity: 0.9 });
  assert.ok(opposite.controlPoint.y > midY, 'breaks toward -y, so the aim is toward +y');
});

test('US06 AC5: when I view the recommendation, it displays how hard to hit the putt (soft, medium, firm)', () => {
  // Only the three allowed words, with the boundaries at 6 and 20 feet on flat ground.
  assert.equal(recommendSpeed(3, 0.5, 0).label, 'Soft');
  assert.equal(recommendSpeed(6, 0.5, 0).label, 'Soft');
  assert.equal(recommendSpeed(7, 0.5, 0).label, 'Medium');
  assert.equal(recommendSpeed(20, 0.5, 0).label, 'Medium');
  assert.equal(recommendSpeed(21, 0.5, 0).label, 'Firm');
  for (let feet = 0; feet <= 60; feet++) {
    assert.ok(['Soft', 'Medium', 'Firm'].includes(recommendSpeed(feet, 0.9, 1).label));
    assert.ok(['Soft', 'Medium', 'Firm'].includes(recommendSpeed(feet, 0.9, -1).label));
  }
  // The gauge: grows with distance and stops at full.
  assert.ok(recommendSpeed(10, 0.5, 0).intensity < recommendSpeed(30, 0.5, 0).intensity);
  assert.equal(recommendSpeed(100, 0.5, 0).intensity, 1);
  // The slope along the putt changes the call: downhill plays shorter, uphill longer.
  assert.equal(recommendSpeed(20, 0.9, 0).label, 'Medium');
  assert.equal(recommendSpeed(20, 0.9, 1).label, 'Soft', '20 ft straight downhill plays like 5.6 ft');
  assert.ok(recommendSpeed(20, 0.9, 1).intensity < recommendSpeed(20, 0.9, 0).intensity);
  assert.equal(recommendSpeed(20, 0.9, -1).label, 'Firm');
  assert.match(recommendSpeed(20, 0.9, 1).elevationNote, /falls toward the hole/);
  assert.match(recommendSpeed(20, 0.9, -1).elevationNote, /climbs to the hole/);
  assert.equal(recommendSpeed(20, 0.9, 0).elevationNote, '', 'no note when the slope does not run along the putt');
  // Page check: the label is what the page shows.
  assert.ok(PAGE.includes('speedName.textContent = label'));
});

test('US06 AC6 (undo): when I tap the ball marker, I can move it to the correct position', () => {
  // Page check: a tap moves the one existing marker instead of adding another,
  // and the line and speed are redrawn for the new spot.
  assert.ok(PAGE.includes('if (!ballMarker) {'), 'the marker is created once');
  assert.ok(PAGE.includes('svg.removeChild(puttLine)'), 'the old line is removed');
  assert.match(PAGE, /ballPoint = point;\s*if \(!ballMarker\)/);
  assert.match(PAGE, /ballMarker\.setAttribute\('cy', point\.y\);\s*renderLineAndSpeed\(\)/);
  // Logic check: a corrected position gives a different distance and a different line.
  const slope = { angle: 90, severity: 0.8 };
  const wrong = { x: HOLE.x - 80, y: HOLE.y };
  const right = { x: HOLE.x - 20, y: HOLE.y + 30 };
  assert.notEqual(distanceInFeet(wrong), distanceInFeet(right));
  assert.notDeepEqual(puttingLine(wrong, slope).controlPoint, puttingLine(right, slope).controlPoint);
});

// ---- #137 (v1.7.5): short game and putting open in practice mode with no round; round pages redirect ----

test('US05 and US06 practice mode (#137): short game and putting never redirect without a round; the hole screen and enter score do', () => {
  const page = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  for (const f of ['short-game.html', 'putting.html']) {
    assert.doesNotMatch(page(f), /window\.location\.href\s*=\s*'start-round\.html'/, `${f} must open in practice mode`);
    assert.match(page(f), /getActiveRound\(/); // it still looks for a round and uses it when there is one
    assert.match(page(f), /active \? /); // and copes with there being none
  }
  for (const f of ['round.html', 'enter-score.html']) {
    assert.match(page(f), /window\.location\.href\s*=\s*'start-round\.html'/, `${f} sends the golfer to start a round`);
  }
  assert.match(page('putting.html'), /'practice'/); // the placeholder slope key
});
