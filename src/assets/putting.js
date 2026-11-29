/**
 * Caddie — putting guidance (US06)
 *
 * No real green-contour data exists yet (CP-M3 is not started), so
 * each hole gets a deterministic "slope" derived from the course and
 * hole number — the same hole always reads the same way, which is
 * what a real green does, even though the number itself is invented.
 * Swap slopeForHole for real elevation data later; puttingLine and
 * recommendSpeed don't need to change.
 */

const PUTT_GEOMETRY = {
  viewBox: { width: 300, height: 300 },
  scale: 4, // viewBox units per foot
  hole: { x: 170, y: 150 },
  green: { cx: 150, cy: 150, r: 140 },
};

function hashSeed(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

/** Same hole, same slope, every time — not re-rolled on every visit. */
function slopeForHole(courseId, hole) {
  const seed = hashSeed(`${courseId}-${hole}`);
  return {
    angle: seed % 360, // downhill direction, degrees
    severity: 0.3 + ((seed >>> 8) % 70) / 100, // 0.3–0.99, how pronounced
  };
}

function distanceInFeet(point) {
  const dx = point.x - PUTT_GEOMETRY.hole.x;
  const dy = point.y - PUTT_GEOMETRY.hole.y;
  return Math.round(Math.hypot(dx, dy) / PUTT_GEOMETRY.scale);
}

/**
 * Bows the ball-to-hole line toward the "aim" side — opposite whichever
 * way the slope breaks the ball — so the curve shows what it actually
 * means to play the break: start wide on the high side, let the slope
 * carry it back down into the hole. Also reports how much that same
 * slope runs with or against the putt.
 * Returns { controlPoint, sidePush, forwardPush }:
 *   - sidePush: -1..1, which way the ball breaks (left/right) — the
 *     line bows toward -sidePush, the opposite side.
 *   - forwardPush: -1..1, positive means the green falls toward the
 *     hole (downhill putt), negative means it climbs (uphill putt).
 */
function puttingLine(ball, slope) {
  const hole = PUTT_GEOMETRY.hole;
  const dx = hole.x - ball.x;
  const dy = hole.y - ball.y;
  const dist = Math.hypot(dx, dy) || 1;

  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy; // perpendicular to the ball-to-hole line
  const py = ux;

  const rad = (slope.angle * Math.PI) / 180;
  const sx = Math.cos(rad);
  const sy = Math.sin(rad);

  const sidePush = px * sx + py * sy; // -1..1
  const forwardPush = ux * sx + uy * sy; // -1..1
  const bow = -sidePush * slope.severity * dist * 0.35; // aim opposite the break

  return {
    controlPoint: {
      x: (ball.x + hole.x) / 2 + px * bow,
      y: (ball.y + hole.y) / 2 + py * bow,
    },
    sidePush,
    forwardPush,
  };
}

function describeBreak(sidePush, severity) {
  if (severity < 0.35 || Math.abs(sidePush) < 0.15) return 'A fairly straight putt.';
  return sidePush > 0 ? 'Breaks toward your right.' : 'Breaks toward your left.';
}

// How far uphill/downhill shifts the distance used to pick a speed — a
// severe, directly-downhill green can make a putt play a lot shorter
// than its raw distance, and a severe uphill one a lot longer.
const ELEVATION_WEIGHT = 0.8;

// The gauge caps out here — a putt at or past this effective distance
// reads as "fully firm" on the meter, not just past the Firm boundary.
const SPEED_GAUGE_MAX = 40;

/**
 * distanceFeet + slope severity + forwardPush → a speed call.
 * Returns { label, intensity, elevationNote }:
 *   - label: exactly 'Soft' | 'Medium' | 'Firm' (the only three words
 *     the backlog's AC allows — see the break-test note on US06).
 *   - intensity: 0..1, position on a continuous gauge. Two putts can
 *     share a label and still show a different intensity, which is how
 *     a 35 ft slightly-downhill putt and a 20 ft steeply-uphill one stop
 *     looking identical even when they land in the same tier.
 *   - elevationNote: a plain-language reason, or '' if the slope barely
 *     runs with or against the putt.
 */
function recommendSpeed(distanceFeet, severity, forwardPush) {
  const effectiveFeet = Math.max(
    0,
    distanceFeet * (1 - forwardPush * severity * ELEVATION_WEIGHT)
  );

  const label = effectiveFeet <= 6 ? 'Soft' : effectiveFeet <= 20 ? 'Medium' : 'Firm';
  const intensity = Math.min(effectiveFeet / SPEED_GAUGE_MAX, 1);

  let elevationNote = '';
  if (Math.abs(forwardPush) * severity > 0.15) {
    elevationNote = forwardPush > 0
      ? " This green falls toward the hole, so it'll run — don't overcook it."
      : ' This putt climbs to the hole, so give it extra pace.';
  }

  return { label, intensity, elevationNote };
}

// Lets the tests load this file with require(); a browser ignores it.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PUTT_GEOMETRY, slopeForHole, distanceInFeet, puttingLine, describeBreak, recommendSpeed,
  };
}
