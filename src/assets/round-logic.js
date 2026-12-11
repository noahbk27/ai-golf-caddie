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
 * Where a round stands once holes can be skipped (US08c). `scoredHoles` and
 * `skipped` are lists of hole numbers (numbers or numeric text). The current
 * hole is the first hole from `startHole` to the last that is neither scored
 * nor skipped, so for a round with no skips it is the same hole as
 * currentHole() gives (start hole plus scored count). When every hole is
 * scored or skipped the round is complete and the current hole stays on the
 * last hole. `skippedHoles` are the skipped holes in the round (start hole
 * to the last) that still have no score, in hole order.
 */
function roundProgress(startHole, holes, scoredHoles, skipped) {
  const scored = new Set((scoredHoles || []).map(Number));
  const skips = new Set((skipped || []).map(Number));
  let first = null;
  const skippedHoles = [];
  for (let hole = startHole; hole <= holes; hole += 1) {
    if (scored.has(hole)) continue;
    if (skips.has(hole)) skippedHoles.push(hole);
    else if (first === null) first = hole;
  }
  return { currentHole: first === null ? holes : first, skippedHoles, complete: first === null };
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
 * Checks the starting hole as typed on the start-round screen (#135). Pure.
 * Blank means hole 1 (the screen says so). Otherwise it must be a whole number from 1 to the course's
 * holes: anything else (0, -3, 99, 2.5, text) returns { ok: false, message: "Enter a hole from 1 to N" }
 * instead of being clamped to a hole the golfer did not ask for.
 */
function validateStartingHole(raw, holes) {
  const text = raw === null || raw === undefined ? '' : String(raw).trim();
  if (text === '') return { ok: true, hole: 1 };
  const hole = Number(text);
  if (!/^\+?\d+(\.0*)?$/.test(text) || hole < 1 || hole > holes) {
    return { ok: false, message: `Enter a hole from 1 to ${holes}` };
  }
  return { ok: true, hole };
}

const SCORE_MIN = 1; // a hole always takes at least one stroke; a hole picked up or skipped uses Next hole, not 0 (#133)
const SCORE_MAX = 20;
const SCORE_MESSAGES = {
  wholeNumber: 'Enter your score as a whole number',
  tooLow: 'Score must be at least 1',
  tooHigh: "Score can't be more than 20",
};

/**
 * Validates a typed score (#133). Returns { ok: true, strokes } (a whole number from 1 to 20) or
 * { ok: false, message }. Blank, non-numeric and decimal input (4.5 is rejected, not cut to 4) get the
 * whole-number message; 0 and negatives get the at-least-1 message; over 20 gets the too-high message.
 */
function validateScore(strokesRaw) {
  const text = strokesRaw === null || strokesRaw === undefined ? '' : String(strokesRaw).trim();
  if (!/^[+-]?\d+(\.\d+)?$/.test(text)) return { ok: false, message: SCORE_MESSAGES.wholeNumber };

  const strokes = Number(text);
  if (!Number.isInteger(strokes)) return { ok: false, message: SCORE_MESSAGES.wholeNumber };
  if (strokes < SCORE_MIN) return { ok: false, message: SCORE_MESSAGES.tooLow };
  if (strokes > SCORE_MAX) return { ok: false, message: SCORE_MESSAGES.tooHigh };

  return { ok: true, strokes };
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

/**
 * The hole before `currentHole` on the score page's Previous hole link, or null
 * on the hole the round started at (there is nothing before it to open).
 */
function previousHole(startHole, currentHole) {
  return currentHole > startHole ? currentHole - 1 : null;
}

/**
 * Whether the score page may open `hole` as an earlier hole of the active round: a
 * hole from the start hole up to the one before the current hole, or a hole
 * skipped with no score yet (the last hole, once the round is complete).
 */
function canOpenHole(startHole, currentHole, skippedHoles, hole) {
  if (!Number.isInteger(hole)) return false;
  return (hole >= startHole && hole < currentHole) || skippedHoles.includes(hole);
}

/**
 * Which hole a page shows (US08c): `rawParam` is the page address's ?hole=N. An
 * earlier hole the golfer may open (see canOpenHole) is shown as an earlier
 * hole; anything else, or no parameter, shows the current hole.
 * Returns { hole, earlier, current }.
 */
function holeInView(startHole, currentHole, skippedHoles, rawParam) {
  const text = rawParam === null || rawParam === undefined ? '' : String(rawParam).trim();
  const asked = text === '' ? NaN : Number(text);
  if (asked !== currentHole && canOpenHole(startHole, currentHole, skippedHoles, asked)) {
    return { hole: asked, earlier: true, current: currentHole };
  }
  return { hole: currentHole, earlier: false, current: currentHole };
}

/**
 * Every hole on the course in order, for the history detail (US08c): { hole, strokes, par }.
 * `strokes` is null for a hole with no score (skipped, picked up or never reached,
 * holes before the start hole included). par is null when the course has no per-hole pars.
 */
function allHoleRows(scores, course) {
  const rows = [];
  for (let hole = 1; hole <= course.holes; hole += 1) {
    const strokes = scores[hole];
    rows.push({ hole, strokes: strokes === undefined ? null : strokes, par: holePar(course, hole) });
  }
  return rows;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    filterCourses, currentHole, roundProgress, previousHole, canOpenHole, holeInView, holeYardage, holePar, validateStartingHole, validateScore, SCORE_MESSAGES, SCORE_MIN, SCORE_MAX, standing,
    relativeLabel, finishedRounds, summarizeRound, holeRows, allHoleRows,
  };
}
