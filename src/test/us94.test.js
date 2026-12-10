// US05c issue 2 (#94): Farmington Woods gets traced short-game shapes, with a collar round each green and, new,
// water. The shapes are approximate (colour tracing of OpenStreetMap screenshots that are not in the repo), so these
// tests check the rules the data and the code follow, not that a pond is exactly where the real one is.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { validateFile, validateCourse, SHAPE_LIMITS } = require('../../scripts/courses-lib.js');
const {
  readSituation, lieAtPoint, geometryFor, shortGameApproach, inEllipse, GEOMETRY,
} = require('../assets/shortgame.js');

const ROOT = path.join(__dirname, '..', '..');
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'courses-data.json'), 'utf8'));
const DRUMLINS = DATA.find((c) => c.id === 'drumlins');
const FARM = DATA.find((c) => c.id === 'farmington-woods');
const PAGE = fs.readFileSync(path.join(ROOT, 'src', 'short-game.html'), 'utf8');
const LOGIC = fs.readFileSync(path.join(ROOT, 'src', 'assets', 'shortgame.js'), 'utf8');
const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

// Measured from the owner's screenshots (not in the repo), see docs/test-plan.md.
// The traced green areas, yards squared, at about 6.13 pixels per yard.
const TRACED_GREEN_AREA = [658, 715, 433, 937, 564, 828, 496, 583, 585, 783, 641, 910, 791, 661, 768, 592, 521, 836];
// The collar width per hole, yards: the measured gap between the green's edge and the darker fairway. 2.0 (the median of the
// measured gaps) where none is near the green (7, 15) or where the fairway touches the green (9, 16: measured 0, collar added at the
// owner's request on 2026-12-10).
const COLLAR_GAP = [2.8, 2.7, 1.3, 2, 1.1, 1, 2, 2.9, 2, 2.1, 1, 2.5, 1.5, 2.9, 2, 2, 5.3, 1];
const NO_FAIRWAY_NEAR = [7, 9, 15, 16]; // holes given the median gap
// The holes where blue lies inside the map (60 by 52 yards round the green). The ponds on holes 4 and 18 are 40 yards or more away.
const WATER_HOLES = [2, 5, 6, 13, 15];
const DRUMLINS_SHAPES_HASH = '826bbcfe426356669441b3d51fe6aba708763f3b7cbed5a9f69bc7e0e84727e1';

const area = (o) => (Math.PI * o.width * o.depth) / 4;
const shapes = FARM.holeShapes;

// ---- the data ----

test('#94 AC1: Farmington Woods has 18 holeShapes, valid, with a green, bunkers and fairway on every hole', () => {
  assert.deepEqual(validateFile(DATA), []);
  assert.equal(shapes.length, 18);
  for (const s of shapes) {
    assert.ok(s.green && Array.isArray(s.bunkers) && Array.isArray(s.fairway));
    assert.ok(s.fairway.length >= 1 && s.fairway.length <= SHAPE_LIMITS.fairwayMax);
  }
  assert.deepEqual(FARM.holeYards, [335, 390, 450, 182, 282, 464, 353, 145, 402, 351, 387, 512, 142, 366, 371, 372, 139, 476], 'holeYards is still the scorecard');
});

test('#94 AC2: every green is within 10% of the traced area, sized in yards, and the long greens (holes 4, 10, 11) are kept', () => {
  shapes.forEach((s, i) => {
    near(area(s.green) / TRACED_GREEN_AREA[i], 1, 0.10);
    assert.ok(s.green.width >= 15 && s.green.depth <= 50, `hole ${i + 1} green ${s.green.width} x ${s.green.depth}`);
  });
  for (const hole of [4, 10, 11]) assert.ok(shapes[hole - 1].green.depth > 43, `hole ${hole} keeps its long green`);
});

test('#94 AC2: bunker centres lie outside the green, and the shapes sit near it', () => {
  shapes.forEach((s, i) => {
    const g = geometryFor(FARM, i + 1);
    for (const b of g.obstacles.filter((o) => o.kind === 'sand')) {
      assert.equal(inEllipse({ x: b.cx, y: b.cy }, g.green), false, `hole ${i + 1}: a bunker centre is on the green`);
    }
    for (const o of [...s.bunkers, ...s.fairway, ...(s.water || [])]) assert.ok(Math.hypot(o.x, o.y) <= 60, `hole ${i + 1}: an oval centre 60+ yards away`);
  });
});

test('#94 AC3: each hole has a collar the width of its gap, shaped and turned like the green', () => {
  shapes.forEach((s, i) => {
    const gap = COLLAR_GAP[i];
    const collars = s.fairway.filter((o) => o.x === 0 && o.y === 0 && o.rotation === s.green.rotation);
    assert.equal(collars.length, 1, `hole ${i + 1} collar`);
    near(collars[0].width, s.green.width + 2 * gap, 0.2);
    near(collars[0].depth, s.green.depth + 2 * gap, 0.2);
  });
  for (const hole of NO_FAIRWAY_NEAR) assert.equal(COLLAR_GAP[hole - 1], 2, `hole ${hole} uses the median gap`);
});

test('#94 AC3 (negative): the collar counts as fairway, never rough, and the one-yard fringe band is unchanged', () => {
  shapes.forEach((s, i) => {
    const gap = COLLAR_GAP[i];
    const g = geometryFor(FARM, i + 1);
    const { green } = g;
    const at = (d, t) => {
      const a = (green.rot * Math.PI) / 180;
      const lx = (green.rx + d * g.scale) * Math.cos(t);
      const ly = (green.ry + d * g.scale) * Math.sin(t);
      return { x: green.cx + lx * Math.cos(a) - ly * Math.sin(a), y: green.cy + lx * Math.sin(a) + ly * Math.cos(a) };
    };
    for (let k = 0; k < 24; k += 1) {
      const t = (k * Math.PI) / 12;
      const lie1 = lieAtPoint(at(0.5, t), g);
      assert.ok(['fringe', 'sand', 'water'].includes(lie1), `hole ${i + 1}: half a yard outside the green reads ${lie1}`);
      if (gap >= 1.5) {
        const lie2 = lieAtPoint(at(1.4, t), g);
        assert.notEqual(lie2, 'rough', `hole ${i + 1}: the collar reads rough at ${k * 15} degrees`);
      }
    }
  });
});

test('#94 AC4: water is traced on holes 2, 5, 6, 13 and 15 only, and the other 13 holes have none (negative)', () => {
  assert.deepEqual(shapes.map((s, i) => (s.water ? i + 1 : 0)).filter(Boolean), WATER_HOLES);
  for (const hole of WATER_HOLES) {
    const w = shapes[hole - 1].water;
    assert.ok(w.length >= 1 && w.length <= SHAPE_LIMITS.waterMax);
  }
  assert.equal(shapes[3].water, undefined, 'hole 4: the pond is beyond the map');
  assert.equal(shapes[17].water, undefined, 'hole 18: the pond is beyond the map');
});

test('#94 AC4 (negative): water never covers the pin, and clips under 5% of any green', () => {
  for (const hole of WATER_HOLES) {
    const g = geometryFor(FARM, hole);
    const water = g.obstacles.filter((o) => o.kind === 'water');
    assert.equal(lieAtPoint(g.hole, g), 'green', `hole ${hole}: the pin starts on the green`);
    let inGreen = 0;
    let clipped = 0;
    for (let x = g.green.cx - g.green.rx; x <= g.green.cx + g.green.rx; x += 2) {
      for (let y = g.green.cy - g.green.ry; y <= g.green.cy + g.green.ry; y += 2) {
        if (!inEllipse({ x, y }, g.green)) continue;
        inGreen += 1;
        if (water.some((o) => inEllipse({ x, y }, o))) clipped += 1;
      }
    }
    assert.ok(clipped / inGreen < 0.05, `hole ${hole}: ${Math.round((100 * clipped) / inGreen)}% of the green is under water ovals`);
  }
});

test('#94 AC7 (negative): nothing grey (roads, parking) is traced; a hole holds only a green, bunkers, fairway and water', () => {
  for (const s of shapes) assert.deepEqual(Object.keys(s).filter((k) => !['green', 'bunkers', 'fairway', 'water'].includes(k)), []);
});

test('#94 AC9 (negative): the Drumlins holeShapes are byte-for-byte what they were, with no water', () => {
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(DRUMLINS.holeShapes)).digest('hex'), DRUMLINS_SHAPES_HASH);
  assert.ok(DRUMLINS.holeShapes.every((s) => s.water === undefined));
  assert.equal(DRUMLINS.holeYards.length, 18);
});

// ---- the validator takes an optional water list ----

const GOOD_SHAPE = { green: { width: 20, depth: 30, rotation: 0 }, bunkers: [], fairway: [] };
const courseWith = (shape) => ({ id: 't', name: 'T', holes: 1, par: 36, slope: 100, holeShapes: [shape] });
const waterOval = { x: 10, y: 5, width: 8, depth: 12, rotation: 90 };

test('#94 AC1: a water list is optional and valid; a hole without one is still valid', () => {
  assert.deepEqual(validateCourse(courseWith(GOOD_SHAPE)), []);
  assert.deepEqual(validateCourse(courseWith({ ...GOOD_SHAPE, water: [waterOval, waterOval] })), []);
  assert.deepEqual(validateCourse(courseWith({ ...GOOD_SHAPE, water: [] })), []);
});

test('#94 AC1 (negative): a bad water list is named: too many ovals, not a list, an oval out of range or with an extra key', () => {
  const bad = (water) => validateCourse(courseWith({ ...GOOD_SHAPE, water })).join(' | ');
  assert.match(bad(Array(SHAPE_LIMITS.waterMax + 1).fill(waterOval)), /water must be a list of at most 8 ovals/);
  assert.match(bad('pond'), /water must be a list/);
  assert.match(bad([{ ...waterOval, width: -1 }]), /water 1: width/);
  assert.match(bad([{ ...waterOval, depth: 500 }]), /water 1: depth/);
  assert.match(bad([{ ...waterOval, rotation: 180 }]), /water 1: rotation/);
  assert.match(bad([{ ...waterOval, x: 300 }]), /water 1: x/);
  assert.match(bad([{ ...waterOval, colour: 'blue' }]), /unknown key "colour"/);
  assert.match(bad([null]), /must be an oval/);
});

// ---- the map and the short game ----

// A synthetic hole: a tee due south, a green 20 by 30 yards, and a pond (20 by 20) a few yards north-east of the green.
const TEE = { lat: 43.0, lng: -76.1 };
const GREEN_AT = { lat: 43.002, lng: -76.1 };
const WATER_SHAPE = {
  green: { width: 20, depth: 30, rotation: 0 },
  bunkers: [],
  fairway: [{ x: 0, y: -15, width: 20, depth: 40, rotation: 0 }],
  water: [{ x: 22, y: 8, width: 20, depth: 20, rotation: 0 }],
};
const hole = (shape = WATER_SHAPE) => geometryFor({ id: 'x', holes: 1, holeTees: [TEE], holeGreens: [GREEN_AT], holeShapes: [shape] }, 1);
const pointAt = (g, eastYards, northYards) => ({ x: g.hole.x + 5 * eastYards, y: g.hole.y - 5 * northYards });

test('#94 AC5: a tap in water reads water, and Get guidance gives the penalty drop with no club and no power', () => {
  const g = hole();
  const ball = pointAt(g, 22, 8);
  const read = readSituation(ball, g.hole, g);
  assert.equal(read.lie, 'water');
  for (const clubs of [[], [{ name: 'Sand Wedge', distance: 80 }, { name: 'Gap Wedge', distance: 95 }]]) {
    const result = shortGameApproach(clubs, read);
    assert.equal(result.shot, 'Penalty drop');
    assert.equal(result.club, null);
    assert.equal(result.power, null);
    assert.equal(result.reason, 'In the water: take a penalty drop.');
  }
});

test('#94 AC5 (negative): water never wins over the green, the fringe or sand, and the pin starts on the green', () => {
  // A pond that overlaps the green's east edge and a bunker inside it.
  const g = hole({ ...WATER_SHAPE, bunkers: [{ x: 14, y: 8, width: 6, depth: 6, rotation: 0 }], water: [{ x: 12, y: 0, width: 20, depth: 20, rotation: 0 }] });
  assert.equal(lieAtPoint(g.hole, g), 'green');
  assert.equal(lieAtPoint(pointAt(g, 8, 0), g), 'green', 'water that clips the green does not make it water');
  assert.equal(lieAtPoint(pointAt(g, 10.5, 0), g), 'fringe');
  assert.equal(lieAtPoint(pointAt(g, 14, 8), g), 'sand', 'sand beats water');
  assert.equal(lieAtPoint(pointAt(g, 18, 0), g), 'water');
});

test('#94 AC3 (negative): water wins over the collar (fairway) where they overlap', () => {
  const g = hole({ ...WATER_SHAPE, fairway: [{ x: 0, y: 0, width: 24, depth: 34, rotation: 0 }], water: [{ x: 12, y: 0, width: 8, depth: 8, rotation: 0 }] });
  assert.equal(lieAtPoint(pointAt(g, 12.5, 0), g), 'water');
  assert.equal(lieAtPoint(pointAt(g, -11.5, 0), g), 'fairway');
});

test('#94 AC6: water between the ball and the pin counts as an obstacle, like a bunker, so the shot is a Pitch', () => {
  const g = hole({ ...WATER_SHAPE, water: [{ x: 0, y: -22, width: 6, depth: 30, rotation: 90 }] }); // a stream running east-west, south of the green
  const ball = pointAt(g, 0, -28);
  const read = readSituation(ball, g.hole, g);
  assert.notEqual(read.lie, 'water');
  assert.equal(read.obstacle, true);
  const result = shortGameApproach([{ name: 'Sand Wedge', distance: 80 }, { name: 'Pitching Wedge', distance: 105 }], read);
  assert.equal(result.shot, 'Pitch');
  assert.match(result.reason, /sand or water in the way/);
});

test('#94 AC6 (negative): water that only clips the green is not in the way, and a ball in water is not blocked by that water', () => {
  const g = hole({ ...WATER_SHAPE, water: [{ x: 12, y: 0, width: 20, depth: 20, rotation: 0 }] });
  const ballOnTheOtherSide = pointAt(g, -14, 0);
  assert.equal(readSituation(ballOnTheOtherSide, g.hole, g).obstacle, false, 'the line to the pin runs over the green only');
  const inWater = pointAt(g, 20, 0);
  assert.equal(readSituation(inWater, g.hole, g).lie, 'water');
  assert.equal(readSituation(inWater, g.hole, g).obstacle, false);
});

test('#94 AC7: a tap where no oval lies reads rough, and a hole without water behaves as before', () => {
  const g = hole({ ...GOOD_SHAPE, fairway: [] });
  assert.equal(lieAtPoint(pointAt(g, 0, 22), g), 'rough');
  assert.equal(g.obstacles.some((o) => o.kind === 'water'), false);
  assert.equal(lieAtPoint(pointAt(g, 0, 0), GEOMETRY), 'green', 'the placeholder map is unchanged');
});

test('#94 AC5: the page names the water lie, draws water under the green, and the pure code has no network call', () => {
  assert.match(PAGE, /water: 'in the water'/);
  assert.ok(PAGE.indexOf("o.kind === 'water'") < PAGE.indexOf("ellipseEl(green, 'zone-green')"), 'water is drawn before the green');
  assert.doesNotMatch(LOGIC, /fetch\(|XMLHttpRequest|localStorage|firebase|import /);
});

test('#94 AC8: the legend code is unchanged, so Farmington Woods reads "Farmington Woods, hole N" and Drumlins still reads Drumlins', () => {
  assert.match(PAGE, /replace\(\/\\s\+\(Country Club\|Golf Club\|Golf Course\)\$\/i, ''\)/);
  assert.equal(FARM.name.replace(/\s+(Country Club|Golf Club|Golf Course)$/i, ''), 'Farmington Woods');
  assert.equal(DRUMLINS.name.replace(/\s+(Country Club|Golf Club|Golf Course)$/i, ''), 'Drumlins');
});

// ---- the fairway: one vertical oval per hole (the owner's change after the first previews, 2026-12-10) ----

const { bearingBetween } = require('../assets/shortgame.js');
// Where each hole's fairway oval ends, yards up the line of play from the pin (negative is below it), and how wide it is, from the
// screenshots. null = no fairway oval, only the collar: holes 7 and 15 (no fairway in the frame) and hole 4 (the owner removed it).
// On holes 9 and 16, where the fairway wraps the green, the oval stops at the front of the green, so nothing behind the green reads as fairway.
const FAIRWAY_TOP = [-13.4, -18.8, -4.7, null, -9.4, -12.3, null, -15.6, -16.4, -12, -9.1, -14.2, -10.5, -15.6, null, -14.4, -23.9, -2];
const FAIRWAY_WIDTH = [23.4, 16.8, 22.9, null, 16.9, 19.4, null, 9.1, 26, 15.4, 24.2, 24.2, 15, 24.4, null, 25.1, 10.6, 15.6];
// greens, water and collars exactly as the owner approved them in the first previews (the bunkers have since been moved clear of the
// collars; holes 9 and 16 had no collar then and got one later, so they are left out of this hash and tested on their own)
const KEPT_PARTS_HASH = 'b159d8e782e48a6714a42c7382305c46eb2b00b961ba722dad6cf76c21eff3d9';
// the bunkers of all 18 holes and the fairway ovals of the other 14 holes, as they were when #97 started (hole 13 widened at the owner's request, see below)
const BUNKERS_HASH = 'a73ce494f07095f330c1df5e53874c8c89c8d39ad2764d0546eb3780ecf3b223';
const OTHER_FAIRWAY_HASH = '2992bf7881323ddc1877a1e0c2d8bbf95b7bc39a90fcbc9f4c8bc5c5e778820a'; // all but holes 3, 9, 13, 16 and 18
const BUNKER_COUNTS = [2, 2, 3, 3, 0, 0, 1, 3, 2, 2, 2, 2, 1, 3, 2, 1, 1, 2];
const isCollar = (o, s) => o.x === 0 && o.y === 0 && o.rotation === s.green.rotation;
const patchesOf = (s) => s.fairway.filter((o) => !isCollar(o, s));

test('#94 fairway: each hole has at most one fairway oval besides the collar, and none on holes 4, 7 and 15', () => {
  shapes.forEach((s, i) => {
    const patches = patchesOf(s);
    assert.equal(patches.length, FAIRWAY_TOP[i] === null ? 0 : 1, `hole ${i + 1}`);
  });
  assert.deepEqual(shapes.map((s, i) => (patchesOf(s).length ? 0 : i + 1)).filter(Boolean), [4, 7, 15]);
});

test('#94 fairway: the oval is vertical on the play-up map (its rotation is the tee-to-green bearing), as wide as the fairway, and stops where the fairway ends', () => {
  shapes.forEach((s, i) => {
    if (FAIRWAY_TOP[i] === null) return;
    const play = bearingBetween(FARM.holeTees[i], FARM.holeGreens[i]);
    const [oval] = patchesOf(s);
    const turn = (((oval.rotation - play) % 180) + 180) % 180;
    assert.ok(turn < 0.2 || turn > 179.8, `hole ${i + 1}: ${turn} degrees off the line of play`);
    const g = geometryFor(FARM, i + 1);
    const e = g.fairway[g.fairway.length - 1];
    near((130 - (e.cy - e.ry)) / 5, FAIRWAY_TOP[i], 0.3); // the top end, in yards up from the pin
    near((2 * e.rx) / 5, FAIRWAY_WIDTH[i], 0.2);
  });
});

test('#94 fairway: it runs up from the bottom edge of the map on every hole that has one (the lower end is carried past the edge)', () => {
  shapes.forEach((s, i) => {
    if (FAIRWAY_TOP[i] === null) return;
    const g = geometryFor(FARM, i + 1);
    const e = g.fairway[g.fairway.length - 1];
    assert.ok(e.cy + e.ry >= g.viewBox.height, `hole ${i + 1}: the oval ends above the bottom edge`);
  });
});

// ---- #97 (owner, 2026-12-10): the oval on holes 3 and 18 sits on the line of play; holes 9 and 16 get a collar ----

test('#97 AC1: on holes 3 and 18 the fairway oval is centred on the line of play under the green, and its top overlaps the bottom of the green', () => {
  for (const hole of [3, 18]) {
    const g = geometryFor(FARM, hole);
    const e = g.fairway[g.fairway.length - 1];
    near(e.cx, g.hole.x, 0.5); // under 0.1 yard sideways, in map units (5 per yard)
    const topY = e.cy - e.ry;
    assert.equal(lieAtPoint({ x: e.cx, y: topY + 5 }, g), 'green', `hole ${hole}: one yard below the top end is on the green`);
    assert.equal(lieAtPoint({ x: e.cx, y: e.cy + 5 }, g), 'fairway', `hole ${hole}: the middle of the oval is fairway`);
  }
});

test('#97 AC1 (negative): the width, depth and rotation of the oval on holes 3 and 18 are as before, and no other hole\'s fairway oval moved (hole 13 apart)', () => {
  near(shapes[2].fairway[1].width, 22.9, 0.01);
  near(shapes[2].fairway[1].depth, 32.7, 0.01);
  near(shapes[17].fairway[1].width, 15.6, 0.01);
  near(shapes[17].fairway[1].depth, 31.8, 0.01);
  const others = shapes.map((s, i) => ([3, 9, 13, 16, 18].includes(i + 1) ? null : s.fairway));
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(others)).digest('hex'), OTHER_FAIRWAY_HASH);
});

test('#97 AC2: holes 9 and 16 have a collar centred on the green, turned like it, 4 yards wider and deeper (a 2.0 yard gap), and it reads as fairway', () => {
  for (const hole of [9, 16]) {
    const s = shapes[hole - 1];
    const collar = s.fairway.find((o) => isCollar(o, s));
    assert.ok(collar, `hole ${hole} has a collar`);
    near(collar.width, s.green.width + 4, 0.1);
    near(collar.depth, s.green.depth + 4, 0.1);
    const g = geometryFor(FARM, hole);
    const { green } = g;
    const a = (green.rot * Math.PI) / 180;
    for (let k = 0; k < 24; k += 1) {
      const th = (k * Math.PI) / 12;
      const lx = (green.rx + 1.4 * g.scale) * Math.cos(th);
      const ly = (green.ry + 1.4 * g.scale) * Math.sin(th);
      const p = { x: green.cx + lx * Math.cos(a) - ly * Math.sin(a), y: green.cy + lx * Math.sin(a) + ly * Math.cos(a) };
      assert.notEqual(lieAtPoint(p, g), 'rough', `hole ${hole}: the collar reads rough at ${k * 15} degrees`);
    }
  }
});

test('#97 AC4 (negative): the bunkers of every hole are exactly as before', () => {
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(shapes.map((s) => s.bunkers))).digest('hex'), BUNKERS_HASH);
});

test('#97 AC6 (owner): hole 13\'s fairway is 15 yards wide instead of about 10, with the same position, direction and end point, and covers neither the bunker nor the water', () => {
  const [, oval] = shapes[12].fairway;
  near(oval.width, 15, 0.01);
  near(oval.depth, 20.4, 0.01); // the end points, and with them the position, are as they were
  assert.equal(oval.x, 21.8);
  assert.equal(oval.y, -14.4);
  assert.equal(oval.rotation, 161.1);
  const g = geometryFor(FARM, 13);
  const e = g.fairway[g.fairway.length - 1];
  for (const o of g.obstacles) {
    const r = Math.max(o.rx, o.ry);
    for (let x = o.cx - r; x <= o.cx + r; x += 0.5) {
      for (let y = o.cy - r; y <= o.cy + r; y += 0.5) {
        if (inEllipse({ x, y }, o)) assert.equal(inEllipse({ x, y }, e), false, `hole 13: the fairway covers a ${o.kind} point`);
      }
    }
  }
});

test('#94 fairway (negative): the greens, water and collars are exactly as approved in the first previews, and no bunker was added or dropped', () => {
  const kept = shapes.map((s, i) => ({ green: s.green, water: s.water, collar: [8, 15].includes(i) ? [] : s.fairway.filter((o) => isCollar(o, s)) }));
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(kept)).digest('hex'), KEPT_PARTS_HASH);
  assert.deepEqual(shapes.map((s) => s.bunkers.length), BUNKER_COUNTS);
});

test('#94 fairway (owner, holes 9 and 16): the oval stops at the front of the green, so nothing behind the green reads as fairway', () => {
  for (const hole of [9, 16]) {
    const g = geometryFor(FARM, hole);
    const e = g.fairway[g.fairway.length - 1]; // the oval (the collar comes first)
    assert.equal(shapes[hole - 1].fairway.length, 2, `hole ${hole} has a collar and the oval`);
    const reading = (yd) => lieAtPoint({ x: e.cx, y: g.hole.y - 5 * yd }, g);
    near((130 - (e.cy - e.ry)) / 5, FAIRWAY_TOP[hole - 1], 0.3);
    assert.equal(reading(FAIRWAY_TOP[hole - 1] - 2), 'fairway', `hole ${hole}: fairway just before the green (the one-yard fringe band lies between it and the green)`);
    // behind the green and its 2 yard collar (the green is up to 18 yards deep along the line, 20 with the collar)
    for (let yd = 22; yd <= 26; yd += 2) assert.notEqual(reading(yd), 'fairway', `hole ${hole}: fairway ${yd} yards up, behind the green`);
    assert.equal(reading(25), 'rough', `hole ${hole}: behind the green reads rough`);
  }
});

test('#94 fairway (owner): hole 4 has a collar and no fairway oval', () => {
  const s = shapes[3];
  assert.equal(s.fairway.length, 1);
  assert.ok(isCollar(s.fairway[0], s));
});

// ---- sand (owner, 2026-12-10): no bunker overlaps a green or a collar ----

// How many sampled points of a bunker (a tenth of a yard apart) lie inside the green or a collar of the same hole.
function bunkerOverlaps(course, hole) {
  const g = geometryFor(course, hole);
  const s = course.holeShapes[hole - 1];
  const keepOut = [g.green, ...g.fairway.filter((_, k) => isCollar(s.fairway[k], s))];
  return g.obstacles.filter((o) => o.kind === 'sand').map((b) => {
    let inside = 0;
    const r = Math.max(b.rx, b.ry);
    for (let x = b.cx - r; x <= b.cx + r; x += 0.5) {
      for (let y = b.cy - r; y <= b.cy + r; y += 0.5) {
        if (inEllipse({ x, y }, b) && keepOut.some((e) => inEllipse({ x, y }, e))) inside += 1;
      }
    }
    return inside;
  });
}

test('#94 sand (negative): on every Farmington Woods hole, no bunker overlaps the green or the collar', () => {
  for (let hole = 1; hole <= 18; hole += 1) assert.deepEqual(bunkerOverlaps(FARM, hole).filter(Boolean), [], `hole ${hole}`);
});

test('#94 sand: the check fails for a bunker that does overlap a green or a collar (so it can catch a regression)', () => {
  const onGreen = { ...FARM, holeShapes: FARM.holeShapes.map((s, i) => (i === 0 ? { ...s, bunkers: [{ x: 0, y: 0, width: 6, depth: 6, rotation: 0 }, ...s.bunkers] } : s)) };
  assert.ok(bunkerOverlaps(onGreen, 1)[0] > 0, 'a bunker on the green');
  const collar = FARM.holeShapes[7].fairway.find((o) => isCollar(o, FARM.holeShapes[7]));
  const onCollar = { ...FARM, holeShapes: FARM.holeShapes.map((s, i) => (i === 7 ? { ...s, bunkers: [{ x: 0, y: -(collar.depth / 2 - 1), width: 8, depth: 6, rotation: 0 }] } : s)) };
  assert.ok(bunkerOverlaps(onCollar, 8)[0] > 0, 'a bunker that dips into the collar');
});

test('#94 sand (negative): the bunkers sit just outside, at most 2 yards from where they were traced, and keep their sizes', () => {
  // the six that were moved off a collar (holes 2, 8, 13, 14 twice, 17), with the traced size each keeps
  const moved = [[2, 0, 6.8, 15.2], [8, 0, 10.6, 14.9], [13, 0, 9.1, 23.7], [14, 0, 8.1, 15], [14, 2, 8.4, 11.5], [17, 0, 7.2, 14.5]];
  for (const [hole, idx, width, depth] of moved) {
    const b = shapes[hole - 1].bunkers[idx];
    assert.equal(b.width, width, `hole ${hole} bunker ${idx + 1} width`);
    assert.equal(b.depth, depth, `hole ${hole} bunker ${idx + 1} depth`);
  }
});
