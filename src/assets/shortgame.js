/**
 * Caddie — short game guidance (US05)
 *
 * No real GPS or course map exists yet (CP-M3 is not started), so the
 * "bird's-eye view" is a schematic of a generic green surround, and
 * distance, lie, slope and obstacles are read from where the golfer taps
 * the ball and the pin on it rather than from a live position fix.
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
  // Sand or water between the ball and the pin. Only sand is drawn today.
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

function inEllipse(point, ellipse) {
  const { cx, cy, rx, ry } = ellipse;
  return (point.x - cx) ** 2 / rx ** 2 + (point.y - cy) ** 2 / ry ** 2 <= 1;
}

function inRect(point, rect) {
  return point.x >= rect.x1 && point.x <= rect.x2 && point.y >= rect.y1 && point.y <= rect.y2;
}

function distanceInYards(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return Math.round(Math.sqrt(dx * dx + dy * dy) / GEOMETRY.scale);
}

/** Returns 'sand', 'green', 'fringe', 'rough', or 'fairway' for a tapped point. */
function lieAtPoint(point) {
  const { green, fringeYards, scale } = GEOMETRY;
  if (GEOMETRY.obstacles.some((o) => o.kind === 'sand' && inEllipse(point, o))) return 'sand';
  if (inEllipse(point, green)) return 'green';
  const band = fringeYards * scale;
  if (inEllipse(point, { cx: green.cx, cy: green.cy, rx: green.rx + band, ry: green.ry + band })) return 'fringe';
  if (inRect(point, GEOMETRY.rough)) return 'rough';
  return 'fairway';
}

/**
 * Reads the map for a ball and a pin. Returns
 * { distance, lie, grade, greenYards, obstacle }:
 *   distance    yards from ball to pin
 *   lie         'sand' | 'green' | 'fringe' | 'rough' | 'fairway'
 *   grade       percent along the line from ball to pin; positive is uphill
 *   greenYards  yards of green between the ball and the pin
 *   obstacle    true when sand or water lies between them
 */
function readSituation(ball, pin) {
  const dx = pin.x - ball.x;
  const dy = pin.y - ball.y;
  const length = Math.sqrt(dx * dx + dy * dy);

  // Obstacles the ball is already sitting in don't count as in the way.
  const inWay = GEOMETRY.obstacles.filter((o) => !inEllipse(ball, o));
  let greenSamples = 0;
  let obstacle = false;
  for (let i = 0; i <= SAMPLES; i += 1) {
    const point = { x: ball.x + (dx * i) / SAMPLES, y: ball.y + (dy * i) / SAMPLES };
    if (inEllipse(point, GEOMETRY.green)) greenSamples += 1;
    if (inWay.some((o) => inEllipse(point, o))) obstacle = true;
  }

  // Going the way the water runs is downhill, so the uphill grade is negated.
  const { fallX, fallY, gradePercent } = GEOMETRY.slope;
  const along = length === 0 ? 0 : (dx * fallX + dy * fallY) / length;

  return {
    distance: distanceInYards(ball, pin),
    lie: lieAtPoint(ball),
    grade: Math.round(-gradePercent * along * 10) / 10 + 0, // + 0 turns -0 into 0
    greenYards: Math.round(((length * greenSamples) / (SAMPLES + 1)) / GEOMETRY.scale),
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
 * 'Chip' or 'Pitch'; power is the percent of a full swing (null for a putt);
 * club is null when the bag has nothing to use. The putter is never checked
 * against the bag.
 */
function shortGameApproach(clubs, situation) {
  const { shot, why } = pickShot(situation);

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
    shortGameApproach, readSituation, lieAtPoint, distanceInYards, GEOMETRY, CLUB_ORDER,
  };
}
