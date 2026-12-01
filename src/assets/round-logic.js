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
 * Scorecard yardage (tee to middle of the green) for `hole` on `course`, or
 * null when the course has no hole data (the placeholder courses) or the
 * hole is out of range. Not distance to the pin; the golfer can overwrite it.
 */
function holeYardage(course, hole) {
  const yards = course && Array.isArray(course.holeYards) ? course.holeYards[hole - 1] : undefined;
  return Number.isInteger(yards) && yards > 0 ? yards : null;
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
 * Scorecard par for `hole` on `course`, or null when the course has no
 * per-hole pars (the placeholder courses) or the hole is out of range.
 */
function holePar(course, hole) {
  const par = course && Array.isArray(course.holePars) ? course.holePars[hole - 1] : undefined;
  return Number.isInteger(par) && par > 0 ? par : null;
}

/**
 * Running total for the round so far. `scores` maps hole number to strokes.
 * When the course has per-hole pars, "par so far" is the sum of the real pars
 * of the holes scored. Otherwise (the placeholder courses) it is a
 * proportional placeholder, holesPlayed/totalHoles share of the course's par,
 * not a real per-hole figure.
 */
function standing(scores, course) {
  const holes = Object.keys(scores).map(Number);
  const holesPlayed = holes.length;
  const totalStrokes = Object.values(scores).reduce((sum, s) => sum + s, 0);

  const realPars = holes.map((h) => holePar(course, h));
  const parSoFar = realPars.every((p) => p !== null)
    ? realPars.reduce((sum, p) => sum + p, 0)
    : Math.round((course.par / course.holes) * holesPlayed);

  return { holesPlayed, totalStrokes, relativeToPar: totalStrokes - parSoFar };
}

/** "E" for even, "+3" over par, "-2" under par. */
function relativeLabel(relativeToPar) {
  if (relativeToPar === 0) return 'E';
  return relativeToPar > 0 ? `+${relativeToPar}` : String(relativeToPar);
}

/**
 * Rounds the golfer has finished (US08b), newest first. A round with no
 * `endedAt` is still in progress and is left out.
 */
function finishedRounds(rounds) {
  return rounds
    .filter((r) => r.endedAt !== null && r.endedAt !== undefined)
    .sort((a, b) => b.startedAt - a.startedAt);
}

/**
 * One line of the history list: course, date, holes played, total strokes and
 * score against par. `scores` maps hole number to strokes. The par comparison
 * is the same one the running standing uses (so it is a placeholder on
 * courses without per-hole pars).
 */
function summarizeRound(round, scores, course) {
  const { holesPlayed, totalStrokes, relativeToPar } = standing(scores, course);
  return {
    id: round.id,
    courseName: course.name,
    startedAt: round.startedAt,
    holesPlayed,
    totalStrokes,
    relativeToPar,
    relativeLabel: relativeLabel(relativeToPar),
  };
}

/** Hole-by-hole rows for one round, in hole order: { hole, strokes, par }. par is null when the course has no per-hole pars. */
function holeRows(scores, course) {
  return Object.keys(scores)
    .map(Number)
    .sort((a, b) => a - b)
    .map((hole) => ({ hole, strokes: scores[hole], par: holePar(course, hole) }));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    filterCourses, currentHole, holeYardage, holePar, validateScore, standing,
    relativeLabel, finishedRounds, summarizeRound, holeRows,
  };
}
