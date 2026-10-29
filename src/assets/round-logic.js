/**
 * Caddie — pure round and score logic (US03, US08)
 *
 * Course filtering, the current-hole rule, score validation and the
 * running standing. No storage, no network, no globals read: storage
 * lives in rounds.js and scores.js. Pages load this as a plain script and
 * use the functions as globals; Node's test runner requires it through
 * the export block below.
 */

/** Courses whose name contains the query (case-insensitive). A blank query matches nothing. */
function filterCourses(courses, query) {
  const trimmed = String(query).trim().toLowerCase();
  if (!trimmed) return [];
  return courses.filter((c) => c.name.toLowerCase().includes(trimmed));
}

/**
 * The hole a golfer is on: the hole they started at, plus one for every hole
 * already scored, never past the last hole. Advancing is automatic (no
 * confirmation): saving a score is what moves the round forward.
 */
function currentHole(startHole, scoredCount, holes) {
  return Math.min(startHole + scoredCount, holes);
}

/**
 * Validates a typed score. Returns { ok: true, strokes } (a whole number,
 * 0 or more) or { ok: false, message }.
 */
function validateScore(strokesRaw) {
  const text = strokesRaw === null || strokesRaw === undefined ? '' : String(strokesRaw).trim();
  const strokes = Number(text);

  if (text === '' || Number.isNaN(strokes) || strokes < 0) {
    return { ok: false, message: 'Score must be 0 or greater' };
  }

  return { ok: true, strokes: Math.trunc(strokes) };
}

/**
 * Running total for the round so far. `scores` maps hole number to strokes.
 * Per-hole par isn't tracked yet (the course catalog only has an overall
 * par), so "par so far" is a proportional placeholder — holesPlayed/totalHoles
 * share of the course's par — not a real per-hole figure.
 */
function standing(scores, course) {
  const holesPlayed = Object.keys(scores).length;
  const totalStrokes = Object.values(scores).reduce((sum, s) => sum + s, 0);
  const parSoFar = Math.round((course.par / course.holes) * holesPlayed);

  return { holesPlayed, totalStrokes, relativeToPar: totalStrokes - parSoFar };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { filterCourses, currentHole, validateScore, standing };
}
