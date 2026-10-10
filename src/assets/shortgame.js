/**
 * Caddie — short game guidance (US05)
 *
 * No real GPS or course map exists yet (CP-M3 is not started), so the
 * "bird's-eye view" is a schematic of a generic green surround, and
 * distance/lie come from where the golfer taps on it rather than a
 * live position fix.
 *
 * GEOMETRY and lieAtPoint are the seam to swap for a real course map
 * later — distanceInYards and recommendApproach don't need to change,
 * same pattern as recommend.js.
 */

// All positions are SVG viewBox units; scale converts them to yards. The
// 30-yard ring needs to actually fit the canvas — at 5 units/yard a 30-yard
// radius is 150 units, which just spans a 300-wide viewBox centered on it.
const GEOMETRY = {
  viewBox: { width: 300, height: 260 },
  scale: 5, // viewBox units per yard
  hole: { x: 150, y: 130 },
  green: { cx: 135, cy: 140, rx: 55, ry: 40 },
  bunker: { cx: 80, cy: 190, rx: 30, ry: 18 },
  rough: { x1: 220, y1: 0, x2: 300, y2: 260 },
  ringYards: 30,
};

function distanceInYards(point) {
  const dx = point.x - GEOMETRY.hole.x;
  const dy = point.y - GEOMETRY.hole.y;
  return Math.round(Math.sqrt(dx * dx + dy * dy) / GEOMETRY.scale);
}

function inEllipse(point, ellipse) {
  const { cx, cy, rx, ry } = ellipse;
  return (point.x - cx) ** 2 / rx ** 2 + (point.y - cy) ** 2 / ry ** 2 <= 1;
}

function inRect(point, rect) {
  return point.x >= rect.x1 && point.x <= rect.x2 && point.y >= rect.y1 && point.y <= rect.y2;
}

/** Returns 'green', 'sand', 'rough', or 'fairway' for a tapped point. */
function lieAtPoint(point) {
  if (inEllipse(point, GEOMETRY.bunker)) return 'sand';
  if (inRect(point, GEOMETRY.rough)) return 'rough';
  if (inEllipse(point, GEOMETRY.green)) return 'green';
  return 'fairway';
}

// Three approaches, ordered from least to most airborne. Distance picks a
// starting tier; a tougher lie moves it toward the more lofted end.
const APPROACH_BY_TIER = ['Chip', 'Pitch and run', 'Pitch'];

const APPROACH_REASON = {
  Chip: () => 'Short enough to chip — land it quickly and let it run to the hole.',
  'Pitch and run': () => 'Enough green to work with — land it short and let it release toward the hole.',
  Pitch: () => 'Carry most of the way through the air and stop it near the hole.',
};

const LIE_NOTE = {
  fairway: '',
  rough: ' Out of the rough, a running shot is less predictable, so this gets more air under it.',
  sand: ' From the sand, get it up quickly to clear the lip.',
};

/**
 * distance: yards to the hole. lie: 'fairway' | 'rough' | 'sand'.
 * Returns { approach, reason }.
 */
function recommendApproach(distance, lie) {
  let tier = distance <= 10 ? 0 : distance <= 20 ? 1 : 2;
  if (lie === 'rough') tier = Math.min(tier + 1, 2);
  if (lie === 'sand') tier = 2;

  const approach = APPROACH_BY_TIER[tier];
  const reason = APPROACH_REASON[approach]() + (LIE_NOTE[lie] || '');
  return { approach, reason };
}
