/**
 * Caddie — score entry and standing (US08)
 *
 * Same stand-in pattern as the other modules: no backend exists yet
 * (CP-M3's target is Firestore under `users/{uid}/rounds/{roundId}/scores/{hole}`
 * — see docs/03-architecture.md §3), so scores live in localStorage here,
 * keyed per signed-in email and per round. Swap this module, not the
 * pages, once a real backend exists.
 *
 * Exported at the bottom for Node's test runner; browsers ignore that
 * block since `module` is undefined there, so pages keep using these
 * as plain globals via <script src="assets/scores.js">.
 */

const SCORES_PREFIX = 'caddie.scores.';

function scoresKey(email) {
  return SCORES_PREFIX + email.toLowerCase();
}

/** A round has no stable id of its own yet — courseId + startedAt stands in for one. */
function roundId(round) {
  return `${round.courseId}-${round.startedAt}`;
}

function getAllScores(email) {
  try {
    return JSON.parse(localStorage.getItem(scoresKey(email))) || {};
  } catch {
    return {};
  }
}

function saveAllScores(email, all) {
  localStorage.setItem(scoresKey(email), JSON.stringify(all));
}

/** The strokes already saved for this hole in this round, or null. */
function getScore(email, round, hole) {
  const scores = getAllScores(email)[roundId(round)] || {};
  return scores[hole] !== undefined ? scores[hole] : null;
}

function getScoresForRound(email, round) {
  return getAllScores(email)[roundId(round)] || {};
}

/**
 * Validates and saves (or replaces) the score for a hole.
 * Returns { ok: true } or { ok: false, message }.
 */
function saveScore(email, round, hole, strokesRaw) {
  const strokes = Number(strokesRaw);

  if (strokesRaw === '' || strokesRaw === null || strokesRaw === undefined || Number.isNaN(strokes) || strokes < 0) {
    return { ok: false, message: 'Score must be 0 or greater' };
  }

  const all = getAllScores(email);
  const rid = roundId(round);
  if (!all[rid]) all[rid] = {};
  all[rid][hole] = Math.trunc(strokes); // replaces any existing score for this hole
  saveAllScores(email, all);

  return { ok: true };
}

/**
 * Running total for the round so far. Per-hole par isn't tracked yet
 * (the course catalog only has an overall par), so "par so far" is a
 * proportional placeholder — holesPlayed/totalHoles share of the
 * course's par — not a real per-hole figure.
 */
function standing(email, round, course) {
  const scores = getScoresForRound(email, round);
  const holesPlayed = Object.keys(scores).length;
  const totalStrokes = Object.values(scores).reduce((sum, s) => sum + s, 0);
  const parSoFar = Math.round((course.par / course.holes) * holesPlayed);

  return { holesPlayed, totalStrokes, relativeToPar: totalStrokes - parSoFar };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { roundId, getScore, getScoresForRound, saveScore, standing };
}
