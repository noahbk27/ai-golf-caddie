// US05b part 2 (#78): the Drumlins short-game map is drawn from traced ovals; every other course keeps the placeholder map.
// The traced shapes are approximate (colour tracing of OpenStreetMap screenshots), so these tests check the rules the
// page and the pure functions follow, and the data's own consistency, not that a green is exactly where the real one is.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  readSituation, lieAtPoint, geometryFor, bearingBetween, inEllipse, GEOMETRY,
} = require('../assets/shortgame.js');

const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'courses-data.json'), 'utf8'));
const DRUMLINS = DATA[0];
const PAGE = fs.readFileSync(path.join(__dirname, '..', 'short-game.html'), 'utf8');
const LOGIC = fs.readFileSync(path.join(__dirname, '..', 'assets', 'shortgame.js'), 'utf8');

// A small synthetic course: a tee due south of the green, so the line of play is north and the map is not turned.
const TEE_SOUTH = { lat: 43.0, lng: -76.1 };
const GREEN_NORTH = { lat: 43.002, lng: -76.1 };
const SHAPE = {
  green: { width: 20, depth: 30, rotation: 0 },
  bunkers: [{ x: 10, y: 5, width: 8, depth: 12, rotation: 90 }],
  fairway: [{ x: 0, y: -15, width: 20, depth: 40, rotation: 0 }],
};
const course = (changes = {}) => ({
  id: 'x', holes: 1, holeTees: [TEE_SOUTH], holeGreens: [GREEN_NORTH], holeShapes: [SHAPE], ...changes,
});
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

// ---- the rotation in the ellipse test (AC2, AC7) ----

test('#78 AC2: inEllipse with no rotation behaves as before', () => {
  const e = { cx: 100, cy: 100, rx: 20, ry: 10 };
  assert.equal(inEllipse({ x: 115, y: 100 }, e), true);
  assert.equal(inEllipse({ x: 100, y: 115 }, e), false);
  assert.equal(inEllipse({ x: 100, y: 109 }, e), true);
});

test('#78 AC2: a rotated ellipse is tested in its own frame, clockwise on the screen', () => {
  const e = { cx: 100, cy: 100, rx: 10, ry: 30, rot: 90 }; // the long axis, up-down before turning, now lies left-right
  assert.equal(inEllipse({ x: 125, y: 100 }, e), true);
  assert.equal(inEllipse({ x: 100, y: 125 }, e), false);
  const slanted = { cx: 100, cy: 100, rx: 5, ry: 30, rot: 45 }; // turned clockwise 45 degrees: the long axis, up before, now leans to the upper right
  assert.equal(inEllipse({ x: 100 + 15, y: 100 - 15 }, slanted), true, 'up-right is along the long axis');
  assert.equal(inEllipse({ x: 100 - 15, y: 100 - 15 }, slanted), false, 'up-left is across it');
});

// ---- geometryFor: which holes get a traced map (AC1, AC5, AC6) ----

test('#78 AC5/AC6 (negative): no course, no shapes, a missing hole or a shape without a green gives null, so the generic map shows', () => {
  assert.equal(geometryFor(null, 1), null);
  assert.equal(geometryFor(undefined, 1), null);
  assert.equal(geometryFor({ id: 'pine-hollow', holes: 18, par: 72, slope: 128 }, 1), null);
  assert.equal(geometryFor(course({ holeShapes: [] }), 1), null);
  assert.equal(geometryFor(course(), 2), null);
  assert.equal(geometryFor(course({ holeShapes: [{ bunkers: [], fairway: [] }] }), 1), null);
  assert.equal(geometryFor(course({ holeShapes: 'x' }), 1), null);
});

test('#78: the placeholder courses seeded for the emulators have no shapes, so none gets a traced map', () => {
  const local = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'local-courses.json'), 'utf8'));
  for (const c of local.courses) assert.equal(geometryFor(c, 1), null, c.id);
});

// ---- the map the golfer sees (AC1, AC3) ----

test('#78 AC3: the pin starts at the green centre, which is the centre of the map, and the 30-yard ring fits the map', () => {
  const g = geometryFor(course(), 1);
  assert.deepEqual(g.hole, { x: GEOMETRY.viewBox.width / 2, y: GEOMETRY.viewBox.height / 2 });
  near(g.green.cx, g.hole.x);
  near(g.green.cy, g.hole.y);
  assert.equal(g.areaYards * g.scale, g.viewBox.width / 2);
  assert.equal(g.traced, true);
});

test('#78 AC1: sizes are yards times the map scale, and offsets are east and north of the green centre (line of play north)', () => {
  const g = geometryFor(course(), 1);
  assert.equal(bearingBetween(TEE_SOUTH, GREEN_NORTH), 0);
  assert.equal(g.green.rx, 10 * GEOMETRY.scale); // width 20 is across: rx is half of it
  assert.equal(g.green.ry, 15 * GEOMETRY.scale); // depth 30 is along: ry is half of it
  const b = g.obstacles[0];
  assert.equal(b.kind, 'sand');
  near(b.cx, g.hole.x + 10 * GEOMETRY.scale); // 10 yards east is to the right
  near(b.cy, g.hole.y - 5 * GEOMETRY.scale); // 5 yards north is up
  near(g.fairway[0].cy, g.hole.y + 15 * GEOMETRY.scale); // 15 yards south is down
});

test('#78: the map is drawn play-up: with the tee to the west the line of play is east and north turns to the left', () => {
  const west = { lat: 43.0, lng: -76.103 };
  const east = { lat: 43.0, lng: -76.1 };
  near(bearingBetween(west, east), 90);
  const g = geometryFor(course({ holeTees: [west], holeGreens: [east] }), 1);
  const b = g.obstacles[0]; // 10 east, 5 north: east is now up, north is now to the left
  near(b.cx, g.hole.x - 5 * GEOMETRY.scale);
  near(b.cy, g.hole.y - 10 * GEOMETRY.scale);
  // The oval's own turn is its bearing minus the line of play: 90 - 90.
  near(b.rot, 0);
  near(g.green.rot, -90); // rotation 0 (north) minus the line of play (east)
});

test('#78: with no tee or green coordinates the map is north-up', () => {
  const g = geometryFor(course({ holeTees: undefined, holeGreens: undefined }), 1);
  near(g.obstacles[0].cx, g.hole.x + 10 * GEOMETRY.scale);
});

test('#78: bearingBetween is clockwise from north', () => {
  const o = { lat: 43.0, lng: -76.1 };
  near(bearingBetween(o, { lat: 43.001, lng: -76.1 }), 0);
  near(bearingBetween(o, { lat: 43.0, lng: -76.099 }), 90);
  near(bearingBetween(o, { lat: 42.999, lng: -76.1 }), 180);
  near(bearingBetween(o, { lat: 43.0, lng: -76.101 }), 270);
});

// ---- the lies (AC2) ----

test('#78 AC2: green, fringe, sand, fairway and rough are read from the traced ovals', () => {
  const g = geometryFor(course(), 1);
  const at = (east, north) => ({ x: g.hole.x + east * GEOMETRY.scale, y: g.hole.y - north * GEOMETRY.scale });
  assert.equal(lieAtPoint(at(0, 0), g), 'green');
  assert.equal(lieAtPoint(at(0, 15.5), g), 'fringe', 'half a yard past the green end is within the one-yard fringe');
  assert.equal(lieAtPoint(at(10, 5), g), 'sand');
  assert.equal(lieAtPoint(at(0, -25), g), 'fairway');
  assert.equal(lieAtPoint(at(-25, 20), g), 'rough', 'outside the green, fringe, bunkers and fairway is rough');
});

test('#78 AC2: a hole with no fairway oval reads everything outside the green, fringe and bunkers as rough', () => {
  const g = geometryFor(course({ holeShapes: [{ ...SHAPE, fairway: [] }] }), 1);
  assert.equal(lieAtPoint({ x: g.hole.x + 100, y: g.hole.y }, g), 'rough');
  assert.equal(lieAtPoint({ x: g.hole.x, y: g.hole.y }, g), 'green');
});

test('#78 AC2: the rotation turns the oval the lie test uses: a bunker lying east-west is hit along east-west only', () => {
  const g = geometryFor(course(), 1); // bunker 8 across by 12 along, bearing 90 (east): long axis east-west
  const b = g.obstacles[0];
  assert.equal(lieAtPoint({ x: b.cx + 5 * GEOMETRY.scale, y: b.cy }, g), 'sand'); // 5 yards along: inside (half of 12 is 6)
  assert.notEqual(lieAtPoint({ x: b.cx, y: b.cy + 5 * GEOMETRY.scale }, g), 'sand'); // 5 yards across: outside (half of 8 is 4)
});

test('#78 AC2: a ball with a bunker between it and the pin reads as an obstacle, and one in the bunker does not', () => {
  const g = geometryFor(course(), 1);
  const b = g.obstacles[0];
  const behind = { x: b.cx + 12 * GEOMETRY.scale, y: b.cy }; // beyond the bunker, on the far side from the pin
  const read = readSituation(behind, g.hole, g);
  assert.equal(read.obstacle, true);
  assert.equal(readSituation({ x: b.cx, y: b.cy }, g.hole, g).obstacle, false, 'the bunker the ball sits in is not in the way');
  assert.equal(readSituation({ x: b.cx, y: b.cy }, g.hole, g).lie, 'sand');
});

test('#78: distance uses the map scale, and readSituation with no geometry is the old placeholder map', () => {
  const g = geometryFor(course(), 1);
  assert.equal(readSituation({ x: g.hole.x, y: g.hole.y - 100 }, g.hole, g).distance, 20);
  assert.deepEqual(readSituation({ x: 80, y: 190 }, GEOMETRY.hole), readSituation({ x: 80, y: 190 }, GEOMETRY.hole, GEOMETRY));
});

// ---- the real Drumlins data (AC8, AC11) ----

const inOvalYards = (o, x, y) => { // an oval in yards: depth along bearing rotation, width across; (x, y) east and north of the green centre
  const r = (o.rotation * Math.PI) / 180;
  const ox = o.x || 0; const oy = o.y || 0;
  const along = (x - ox) * Math.sin(r) + (y - oy) * Math.cos(r);
  const across = (x - ox) * Math.cos(r) - (y - oy) * Math.sin(r);
  return (along / (o.depth / 2)) ** 2 + (across / (o.width / 2)) ** 2 <= 1;
};

test('#78 AC8: every Drumlins hole has a green 15 to 35 yards across and long, and bunkers whose centres are outside it', () => {
  assert.equal(DRUMLINS.holeShapes.length, 18);
  DRUMLINS.holeShapes.forEach((s, i) => {
    assert.ok(s.green.width >= 15 && s.green.width <= 35 && s.green.depth >= 15 && s.green.depth <= 35, `hole ${i + 1} green ${s.green.width} x ${s.green.depth}`);
    for (const b of s.bunkers) assert.equal(inOvalYards(s.green, b.x, b.y), false, `hole ${i + 1} bunker centre is inside the green`);
  });
});

test('#78: the traced bunkers are the eight on holes 1, 2, 3, 4 (two), 14 and 15 (two); hole 18 has none (its building is not a bunker)', () => {
  const counts = DRUMLINS.holeShapes.map((s) => s.bunkers.length);
  assert.deepEqual(counts, [1, 1, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 0, 0, 0]);
  assert.equal(counts.reduce((a, b) => a + b, 0), 8);
});

test('#78: hole 4 has no fairway in its frame; every other hole has one to three fairway ovals', () => {
  DRUMLINS.holeShapes.forEach((s, i) => {
    if (i === 3) assert.equal(s.fairway.length, 0);
    else assert.ok(s.fairway.length >= 1 && s.fairway.length <= 3, `hole ${i + 1}`);
  });
});

// #82: the owner checked every hole on a phone; holes 10 and 16 were redrawn and the other sixteen stay as they were.
test('#82 AC1 (amended by #85): no fairway oval on hole 10 is a thin line; every oval is at least 10 yards wide', () => {
  for (const hole of [10, 16]) assert.ok(DRUMLINS.holeShapes[hole - 1].fairway.every((o) => o.width >= 10), `hole ${hole}`);
});

// #85: a fairway collar of the green's own shape, centered on it, so the green has fairway on every side.
const containsPoint = (o, px, py) => {
  const b = (o.rotation * Math.PI) / 180;
  const dx = px - o.x; const dy = py - o.y;
  const along = dx * Math.sin(b) + dy * Math.cos(b); const across = dx * Math.cos(b) - dy * Math.sin(b);
  return (along / (o.depth / 2)) ** 2 + (across / (o.width / 2)) ** 2 <= 1;
};

test('#85 AC1: holes 10 and 16 each have a fairway collar centered on the green, with its rotation, 2 to 6 yards larger both ways', () => {
  for (const hole of [10, 16]) {
    const { green, fairway } = DRUMLINS.holeShapes[hole - 1];
    const collars = fairway.filter((o) => o.x === 0 && o.y === 0);
    assert.equal(collars.length, 1, `hole ${hole}`);
    const [c] = collars;
    assert.equal(c.rotation, green.rotation);
    assert.ok(c.width - green.width >= 2 && c.width - green.width <= 6, `hole ${hole} width`);
    assert.ok(c.depth - green.depth >= 2 && c.depth - green.depth <= 6, `hole ${hole} depth`);
    // every point on the green's edge is inside the collar: no gap behind it, no point sticking out
    for (let deg = 0; deg < 360; deg += 5) {
      const t = (deg * Math.PI) / 180; const b = (green.rotation * Math.PI) / 180;
      const u = (green.depth / 2) * Math.cos(t); const v = (green.width / 2) * Math.sin(t);
      assert.ok(containsPoint(c, u * Math.sin(b) + v * Math.cos(b), u * Math.cos(b) - v * Math.sin(b)), `hole ${hole} edge ${deg}`);
    }
  }
});

test('#85 AC2: hole 10 approach strip points along the tee-to-green line and its axis runs through the green center', () => {
  const strip = DRUMLINS.holeShapes[9].fairway.find((o) => o.depth > 40);
  const bearing = bearingBetween(DRUMLINS.holeTees[9], DRUMLINS.holeGreens[9]) % 180;
  assert.ok(Math.abs(strip.rotation - bearing) <= 0.5, `rotation ${strip.rotation} bearing ${bearing}`);
  const b = (strip.rotation * Math.PI) / 180;
  const across = strip.x * Math.cos(b) - strip.y * Math.sin(b); // sideways distance of the strip's center from the line through the green
  assert.ok(Math.abs(across) <= 1, `off the line by ${across}`);
  assert.ok(strip.y > 0, 'the strip runs out toward the tee, not past the green');
});

test('#85 AC3: on hole 16 each outer fairway piece overlaps the collar outside the green, so the pieces join up behind the green', () => {
  const { green, fairway } = DRUMLINS.holeShapes[15];
  const collar = fairway.find((o) => o.x === 0 && o.y === 0);
  const pieces = fairway.filter((o) => o !== collar);
  assert.equal(pieces.length, 2);
  const inGreen = (px, py) => containsPoint({ x: 0, y: 0, ...green }, px, py);
  for (const piece of pieces) {
    let shared = 0;
    for (let x = -20; x <= 20; x += 0.5) for (let y = -20; y <= 20; y += 0.5) {
      if (containsPoint(collar, x, y) && containsPoint(piece, x, y) && !inGreen(x, y)) shared += 1;
    }
    assert.ok(shared > 20, `piece at (${piece.x}, ${piece.y}) shares ${shared} points with the collar`);
  }
});

test('#82 AC2: hole 16 green is within 10% of round, about 25 yards across (the traced surface is about 491 square yards)', () => {
  const g = DRUMLINS.holeShapes[15].green;
  assert.ok(Math.abs(g.width - g.depth) <= 0.1 * Math.max(g.width, g.depth));
  const area = Math.PI * (g.width / 2) * (g.depth / 2);
  assert.ok(Math.abs(area - 491) <= 0.1 * 491, `area ${area}`);
  assert.ok(g.width >= 24 && g.width <= 26);
});

test('#82 AC3: the shapes of the other 16 holes are unchanged', () => {
  const others = DRUMLINS.holeShapes.filter((_, i) => i !== 9 && i !== 15);
  assert.equal(others.length, 16);
  const hash = require('node:crypto').createHash('sha256').update(JSON.stringify(others)).digest('hex');
  assert.equal(hash, 'bcb3ec7ca83948eb06403755dc389a87ac5448b63294a687686d5a3bfe03aab5');
});

test('#78 AC3: on every Drumlins hole the pin starts on the green, and a tap at the green centre reads green', () => {
  for (let hole = 1; hole <= 18; hole += 1) {
    const g = geometryFor(DRUMLINS, hole);
    assert.ok(g, `hole ${hole}`);
    assert.equal(lieAtPoint(g.hole, g), 'green', `hole ${hole}`);
    near(g.green.cx, g.hole.x);
    near(g.green.cy, g.hole.y);
    assert.equal(g.fairway.length, DRUMLINS.holeShapes[hole - 1].fairway.length);
  }
});

test('#78: the line of play for each Drumlins hole points up: the tee end of a fairway oval is below the green', () => {
  // On most holes the fairway runs back toward the tee, so its centre should sit below the green on the map.
  let below = 0;
  for (let hole = 1; hole <= 18; hole += 1) {
    const g = geometryFor(DRUMLINS, hole);
    if (g.fairway.length && g.fairway[0].cy > g.hole.y) below += 1;
  }
  assert.ok(below >= 12, `${below} of the holes with a fairway have it below the green`);
});

test('#78 AC11: the scorecard yards are untouched by the shapes', () => {
  assert.deepEqual(DRUMLINS.holeYards, [475, 400, 359, 135, 307, 425, 178, 455, 350, 190, 549, 155, 380, 545, 165, 415, 397, 150]);
});

// ---- no polygons, no network, the page (AC4, AC5, AC6, AC7) ----

test('#78 AC7 (negative): the shape code uses ellipse tests only, and the pure module has no network, storage or polygon code', () => {
  assert.doesNotMatch(LOGIC, /polygon|Path2D|pointInPolygon|fetch\(|XMLHttpRequest|localStorage|sessionStorage|import\s/i);
  assert.match(LOGIC, /function inEllipse\(point, ellipse\)/);
  assert.doesNotMatch(PAGE, /<polygon|<path d="M [^"]*" class="zone-/);
});

test('#78 AC4: the page credits © OpenStreetMap contributors, links the copyright page, and says approximate and no longer a placeholder for Drumlins', () => {
  assert.match(PAGE, /© OpenStreetMap contributors/);
  assert.match(PAGE, /https:\/\/www\.openstreetmap\.org\/copyright/);
  assert.match(PAGE, /Shapes approximate, from /);
  assert.match(PAGE, /Dashed ring: \$\{geo\.areaYards\} yards/);
  assert.match(PAGE, /\$\{courseName\}, hole \$\{active\.currentHole\} · /);
  // The colour and fringe explanations were dropped on purpose (owner, 2026-12-09).
  assert.doesNotMatch(PAGE.slice(PAGE.indexOf('function showTracedLegend')), /putting surface|counts as on the fringe|darker green/);
  assert.match(PAGE, /target = '_blank';\s*credit\.rel = 'noopener'/);
});

test('#78 AC5 (negative): the generic legend, "Placeholder map, not a real course", is still the default text', () => {
  assert.match(PAGE, /<p class="map-legend" id="map-legend">Placeholder map, not a real course\./);
  // The traced legend is only set from showTracedLegend, which only runs when geometryFor found a shape.
  assert.match(PAGE, /if \(traced\) \{[\s\S]*?showTracedLegend\(active\);[\s\S]*?\}/);
});

test('#78 AC6 (negative): an unreadable round falls back to the generic map and never throws out of the page', () => {
  assert.match(PAGE, /try \{\s*const active = await getActiveRound\(session\.uid\);[\s\S]*?\} catch \{\s*geo = GEOMETRY;\s*\}\s*drawMap\(\);/);
});

test('#78: the page reads the round through the rounds module and loads round-logic.js first, like the other pages', () => {
  assert.match(PAGE, /import \{ getActiveRound \} from '\.\/assets\/rounds\.js';/);
  assert.ok(PAGE.indexOf('assets/round-logic.js') > -1 && PAGE.indexOf('assets/round-logic.js') < PAGE.indexOf('<script type="module">'));
  assert.doesNotMatch(PAGE, /firebase\/firestore|getDoc\(|getDocs\(|localStorage/);
});

test('#78: every lie and distance the page asks for goes through the map in use (geo), never the placeholder constant', () => {
  const body = PAGE.slice(PAGE.indexOf('<script type="module">'));
  const lines = body.split('\n').filter((l) => /readSituation\(|lieAtPoint\(/.test(l) && !/function /.test(l));
  assert.equal(lines.length, 3, "readSituation twice and lieAtPoint once");
  for (const l of lines) assert.match(l, /geo\)/, l.trim());
});

test('#78 AC10 (negative): no OSM screenshot, tracing tool or key file is among the served files or the scripts', () => {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full); else files.push(path.relative(path.join(__dirname, '..', '..'), full).replace(/\\/g, '/'));
    }
  };
  walk(path.join(__dirname, '..'));
  walk(path.join(__dirname, '..', '..', 'scripts'));
  assert.deepEqual(files.filter((f) => /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i.test(f)), [], 'no image files under src/ or scripts/');
  assert.deepEqual(files.filter((f) => /hole\d\d|trace|png\.js|adminsdk|serviceaccount/i.test(path.basename(f))), [], 'no screenshot, tracer or key by name');
  const firebase = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'firebase.json'), 'utf8'));
  assert.equal(firebase.hosting.public, 'src', 'Hosting serves src/ only, which has none of them');
});
