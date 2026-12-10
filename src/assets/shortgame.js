/**
 * Caddie — short game guidance (US05)
 *
 * No live GPS exists yet, so the "bird's-eye view" is a schematic: a generic
 * green surround, or, for a hole whose course has traced shapes (Drumlins,
 * issue #78; Farmington Woods, issue #94; see geometryFor), ovals traced from
 * OpenStreetMap, with water where the hole has it. Distance, lie,
 * slope and obstacles are read from where the golfer taps the ball and the
 * pin on it rather than from a live position fix.
 *
 * The rules are the product owner's own, recorded in
 * docs/decisions/short-game-own-rules.md. Every number below is a
 * placeholder, not measured, so output is illustrative.
 *
 * Two halves, so the second stays pure and testable:
 *   readSituation(ball, pin)        reads the schematic map (GEOMETRY is the
 *                                   seam to swap for a real course map)
 *   shortGameApproach(clubs, situation)
 *                                   takes plain values, returns a shot
 *
 * Exported at the bottom for Node's test runner; browsers ignore that
 * block since `module` is undefined there, so pages keep using these as
 * plain globals via <script src="assets/shortgame.js">.
 */

// All positions are SVG viewBox units; scale converts them to yards. The
// 30-yard ring needs to actually fit the canvas — at 5 units/yard a 30-yard
// radius is 150 units, which just spans a 300-wide viewBox centered on it.
const GEOMETRY = {
  viewBox: { width: 300, height: 260 },
  scale: 5, // viewBox units per yard
  hole: { x: 150, y: 130 }, // where the pin starts; the golfer can move it
  green: { cx: 135, cy: 140, rx: 55, ry: 40 },
  // Sand or water between the ball and the pin. The placeholder map has sand only; a traced hole may
  // also list water ovals (kind 'water', issue #94).
  obstacles: [{ kind: 'sand', cx: 80, cy: 190, rx: 30, ry: 18 }],
  rough: { x1: 220, y1: 0, x2: 300, y2: 260 },
  fringeYards: 1, // a ball this close to the green counts as on the fringe
  areaYards: 30,
  // Placeholder: the green's fall line (the way water runs) and its grade.
  // Rolling toward the bottom of the map is downhill.
  slope: { fallX: 0, fallY: 1, gradePercent: 5 },
};

// Placeholder numbers; see the decision record.
const SHORT_SIDED_YARDS = 5;   // less green than this between ball and pin
const PLENTY_OF_GREEN_YARDS = 12; // at least this much green between them
const FLAT_GRADE = 0.5;        // below this grade the line counts as flat
const SLIGHT_GRADE = 2;        // up to here is slight, then moderate
const MODERATE_GRADE = 4;      // up to here is moderate, then steep
const CHIP_MAX_YARDS = 10;
const BUMP_AND_RUN_MAX_YARDS = 20;
const ROUGH_FACTOR = 1.15;     // rough adds distance around the green
const MIN_POWER = 5;
const SAMPLES = 200;           // points checked along the ball-to-pin line

// Fraction of the target added (uphill) or removed (downhill) by slope.
const SLOPE_ADJUST = {
  uphill: { slight: 0.05, moderate: 0.10, steep: 0.15 },
  downhill: { slight: -0.07, moderate: -0.15, steep: -0.25 },
};

// Longest club to shortest, same order as CLUB_CATALOG in profile-logic.js.
// Later in the list means more loft.
const CLUB_ORDER = [
  'Driver', '3 Wood', '5 Wood', '7 Wood',
  '3 Hybrid', '4 Hybrid', '5 Hybrid',
  '2 Iron', '3 Iron', '4 Iron', '5 Iron', '6 Iron', '7 Iron', '8 Iron', '9 Iron',
  'Pitching Wedge', 'Gap Wedge', 'Sand Wedge', 'Lob Wedge',
];

// The club each shot wants, in order of preference.
const SHOT_CLUBS = {
  'Bump & run': ['Pitching Wedge'],
  Chip: ['Gap Wedge'],
  Pitch: ['Sand Wedge', 'Lob Wedge'],
};

const SHOT_NOTE = {
  'Bump & run': 'Low loft: land it short and let it roll the rest of the way.',
  Chip: 'Medium loft: a balance of carry and roll.',
  Pitch: 'High loft: carry it nearly all the way and stop it fast.',
};

// ---- the schematic map ----------------------------------------------------

// An ellipse may carry `rot`, degrees clockwise on the screen (SVG's rotate). The test is the same
// ellipse test, run in the ellipse's own frame: the point is turned back by `rot` first.
function inEllipse(point, ellipse) {
  const { cx, cy, rx, ry, rot = 0 } = ellipse;
  let dx = point.x - cx;
  let dy = point.y - cy;
  if (rot) {
    const angle = (rot * Math.PI) / 180;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    [dx, dy] = [dx * c + dy * s, -dx * s + dy * c];
  }
  return dx ** 2 / rx ** 2 + dy ** 2 / ry ** 2 <= 1;
}

function inRect(point, rect) {
  return point.x >= rect.x1 && point.x <= rect.x2 && point.y >= rect.y1 && point.y <= rect.y2;
}

function distanceInYards(from, to, scale = GEOMETRY.scale) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return Math.round(Math.sqrt(dx * dx + dy * dy) / scale);
}

/**
 * Returns 'sand', 'green', 'fringe', 'water', 'rough', or 'fairway' for a tapped point.
 * `geometry` defaults to the generic placeholder map. A traced hole (see geometryFor) lists its
 * fairway ovals: a point in none of them, and not on the green, fringe, sand or water, is rough. The
 * placeholder map has a rough rectangle instead and reads everything else as fairway. Water comes
 * after the fringe, so an approximate water oval that clips a green's edge never makes a putt read
 * water, and before the fairway, so water wins over the collar (issue #94).
 */
function lieAtPoint(point, geometry = GEOMETRY) {
  const { green, fringeYards, scale } = geometry;
  if (geometry.obstacles.some((o) => o.kind === 'sand' && inEllipse(point, o))) return 'sand';
  if (inEllipse(point, green)) return 'green';
  const band = fringeYards * scale;
  if (inEllipse(point, { ...green, rx: green.rx + band, ry: green.ry + band })) return 'fringe';
  if (geometry.obstacles.some((o) => o.kind === 'water' && inEllipse(point, o))) return 'water';
  if (geometry.fairway) return geometry.fairway.some((o) => inEllipse(point, o)) ? 'fairway' : 'rough';
  if (inRect(point, geometry.rough)) return 'rough';
  return 'fairway';
}

/** The bearing in degrees clockwise from north, 0 up to under 360, from a tee to a green ({ lat, lng } each). */
function bearingBetween(from, to) {
  const north = to.lat - from.lat;
  const east = (to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180);
  return ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
}

/**
 * The map for one hole of a course that has traced shapes (course.holeShapes, issue #78), in the
 * same form as GEOMETRY, or null when the course or the hole has none (the page then uses the
 * generic placeholder map). Pure: it only reads the course it is given.
 *
 * The shapes are in yards east and north of the green's centre. The map is drawn play-up: the line
 * of play (the bearing from holeTees to holeGreens, 0 when they are missing) points up the screen,
 * which changes nothing about distances or lies. The pin starts at the green's centre, which is the
 * centre of the viewBox. Slope stays the placeholder from GEOMETRY.
 */
function geometryFor(course, hole) {
  const shape = course && Array.isArray(course.holeShapes) ? course.holeShapes[hole - 1] : undefined;
  if (!shape || !shape.green) return null;
  const { viewBox, scale, fringeYards, areaYards, slope } = GEOMETRY;
  const centre = { x: viewBox.width / 2, y: viewBox.height / 2 };
  const tee = Array.isArray(course.holeTees) ? course.holeTees[hole - 1] : undefined;
  const greenPoint = Array.isArray(course.holeGreens) ? course.holeGreens[hole - 1] : undefined;
  const play = tee && greenPoint ? bearingBetween(tee, greenPoint) : 0;
  const a = (play * Math.PI) / 180;
  // World (east, north) yards to the map: play-up, so screen-right is the bearing play + 90.
  const place = (east, north) => ({
    x: centre.x + scale * (east * Math.cos(a) - north * Math.sin(a)),
    y: centre.y - scale * (east * Math.sin(a) + north * Math.cos(a)),
  });
  // width runs across the oval, depth along its bearing; before rotating, depth is the up-down axis.
  const toEllipse = (o, east, north) => {
    const at = place(east, north);
    return { cx: at.x, cy: at.y, rx: (o.width / 2) * scale, ry: (o.depth / 2) * scale, rot: o.rotation - play };
  };
  return {
    viewBox,
    scale,
    hole: { ...centre },
    green: toEllipse(shape.green, 0, 0),
    obstacles: [
      ...(shape.bunkers || []).map((o) => ({ kind: 'sand', ...toEllipse(o, o.x, o.y) })),
      ...(shape.water || []).map((o) => ({ kind: 'water', ...toEllipse(o, o.x, o.y) })),
    ],
    fairway: (shape.fairway || []).map((o) => toEllipse(o, o.x, o.y)),
    fringeYards,
    areaYards,
    slope,
    traced: true,
  };
}

/**
 * Reads the map for a ball and a pin. Returns
 * { distance, lie, grade, greenYards, obstacle }:
 *   distance    yards from ball to pin
 *   lie         'sand' | 'green' | 'fringe' | 'water' | 'rough' | 'fairway'
 *   grade       percent along the line from ball to pin; positive is uphill
 *   greenYards  yards of green between the ball and the pin
 *   obstacle    true when sand or water lies between them
 */
function readSituation(ball, pin, geometry = GEOMETRY) {
  const dx = pin.x - ball.x;
  const dy = pin.y - ball.y;
  const length = Math.sqrt(dx * dx + dy * dy);

  // Obstacles the ball is already sitting in don't count as in the way.
  const inWay = geometry.obstacles.filter((o) => !inEllipse(ball, o));
  let greenSamples = 0;
  let obstacle = false;
  for (let i = 0; i <= SAMPLES; i += 1) {
    const point = { x: ball.x + (dx * i) / SAMPLES, y: ball.y + (dy * i) / SAMPLES };
    if (inEllipse(point, geometry.green)) greenSamples += 1;
    // A water oval that clips the green does not count where the point is on the green (green wins, as in lieAtPoint).
    if (inWay.some((o) => inEllipse(point, o) && !(o.kind === 'water' && inEllipse(point, geometry.green)))) obstacle = true;
  }

  // Going the way the water runs is downhill, so the uphill grade is negated.
  const { fallX, fallY, gradePercent } = geometry.slope;
  const along = length === 0 ? 0 : (dx * fallX + dy * fallY) / length;

  return {
    distance: distanceInYards(ball, pin, geometry.scale),
    lie: lieAtPoint(ball, geometry),
    grade: Math.round(-gradePercent * along * 10) / 10 + 0, // + 0 turns -0 into 0
    greenYards: Math.round(((length * greenSamples) / (SAMPLES + 1)) / geometry.scale),
    obstacle,
  };
}

// ---- the recommendation ---------------------------------------------------

function rank(club) {
  return CLUB_ORDER.indexOf(club.name);
}

// The golfer's club for a shot: the preferred one if owned, else the owned
// club nearest in loft (the more lofted one on a tie). Null for an empty bag.
function clubFor(shot, clubs) {
  const wanted = SHOT_CLUBS[shot];
  const owned = wanted.map((name) => clubs.find((c) => c.name === name)).find(Boolean);
  if (owned) return { club: owned, substitute: false };

  const candidates = clubs.filter((c) => c.name !== 'Driver' && rank(c) !== -1);
  if (!candidates.length) return { club: null, substitute: false };
  const target = CLUB_ORDER.indexOf(wanted[0]);
  const nearest = candidates.reduce((best, c) => {
    const gap = Math.abs(rank(c) - target);
    const bestGap = Math.abs(rank(best) - target);
    return gap < bestGap || (gap === bestGap && rank(c) > rank(best)) ? c : best;
  });
  return { club: nearest, substitute: true };
}

function slopeBand(grade) {
  const size = Math.abs(grade);
  if (size < FLAT_GRADE) return null;
  const band = size <= SLIGHT_GRADE ? 'slight' : size <= MODERATE_GRADE ? 'moderate' : 'steep';
  return { direction: grade > 0 ? 'uphill' : 'downhill', band };
}

// Percent of a full swing, to the nearest 5, from MIN_POWER to 100.
function powerFor(target, club) {
  return Math.max(MIN_POWER, Math.min(100, Math.round((target / club.distance) * 100 / 5) * 5));
}

function pickShot(situation) {
  const { distance, lie, greenYards, obstacle } = situation;
  if (lie === 'water') return { shot: 'Penalty drop', why: 'In the water: take a penalty drop.' };
  if (lie === 'sand') return { shot: 'Pitch', why: 'You are in the sand, so it is a Pitch with the Sand Wedge.' };
  if (lie === 'fringe' || lie === 'green') return { shot: 'Putt', why: 'You are on the fringe, so putt it.' };
  if (obstacle) return { shot: 'Pitch', why: `${distance} yards with sand or water in the way, so it needs height.` };
  if (greenYards < SHORT_SIDED_YARDS) {
    return { shot: 'Pitch', why: `${distance} yards and the pin is short-sided, so it needs a high, soft shot.` };
  }
  if (greenYards >= PLENTY_OF_GREEN_YARDS) {
    return { shot: 'Bump & run', why: `${distance} yards with plenty of green, so keep it low and let it run.` };
  }
  const shot = distance <= CHIP_MAX_YARDS ? 'Chip' : distance <= BUMP_AND_RUN_MAX_YARDS ? 'Bump & run' : 'Pitch';
  return { shot, why: `${distance} yards.` };
}

/**
 * clubs: the golfer's own saved clubs, [{ name, distance }].
 * situation: { distance, lie, grade, greenYards, obstacle } from readSituation.
 * Returns { shot, club, power, reason }: shot is 'Putt', 'Bump & run',
 * 'Chip', 'Pitch' or, for a ball in the water, 'Penalty drop' (no club, no power); power is the percent of a full swing (null for a putt);
 * club is null when the bag has nothing to use. The putter is never checked
 * against the bag.
 */
function shortGameApproach(clubs, situation) {
  const { shot, why } = pickShot(situation);

  // A ball in the water is not a shot: no club, no power, just the penalty (issue #94).
  if (shot === 'Penalty drop') return { shot, club: null, power: null, reason: why };

  if (shot === 'Putt') {
    return {
      shot,
      club: { name: 'Putter' },
      power: null,
      reason: `${why} Aim along the line from your ball to the pin, ${situation.distance} yards.`,
    };
  }

  let club;
  let substitute = false;
  if (situation.lie === 'sand') {
    // Sand Wedge, or the most loft the golfer owns.
    club = clubs.find((c) => c.name === 'Sand Wedge') || clubs.reduce(
      (best, c) => (!best || rank(c) > rank(best) ? c : best),
      null,
    );
    substitute = Boolean(club) && club.name !== 'Sand Wedge';
  } else {
    ({ club, substitute } = clubFor(shot, clubs));
  }

  if (!club) {
    return { shot, club: null, power: null, reason: `${why} ${SHOT_NOTE[shot]} There is no club in your bag to use.` };
  }

  let target = situation.distance;
  const notes = [];
  if (situation.lie === 'rough') {
    target /= ROUGH_FACTOR;
    notes.push('The rough adds distance here, so the swing is lighter.');
  }
  const slope = slopeBand(situation.grade);
  if (slope) {
    target *= 1 + SLOPE_ADJUST[slope.direction][slope.band];
    notes.push(`The green plays ${slope.band}ly ${slope.direction}, so the swing is ${slope.direction === 'uphill' ? 'a little firmer' : 'softer'}.`);
  }

  const power = powerFor(target, club);
  if (substitute) notes.unshift(`You have no ${situation.lie === 'sand' ? 'Sand Wedge' : SHOT_CLUBS[shot][0]}, so this is the closest in loft.`);
  const reason = [why, SHOT_NOTE[shot], ...notes, power < 100 ? `Swing at about ${power}% power.` : 'Full swing.']
    .filter(Boolean).join(' ');
  return { shot, club, power, reason };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    shortGameApproach, readSituation, lieAtPoint, distanceInYards, geometryFor, bearingBetween, inEllipse, GEOMETRY, CLUB_ORDER,
  };
}
