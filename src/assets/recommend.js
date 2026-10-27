/**
 * Caddie — club recommendation (US04)
 *
 * Matches the golfer's own saved clubs against the shot at hand. No
 * GPS or course database is wired up yet, so distance and lie come
 * from the golfer's own input — which is also why the page asks for
 * them as clarifying questions instead of failing silently.
 *
 * Exported at the bottom for Node's test runner; browsers ignore that
 * block since `module` is undefined there, so pages keep using this
 * as a plain global via <script src="assets/recommend.js">.
 */

// How lie changes which club actually reaches the pin:
// - Rough often "flies" an iron (less backspin off wet grass between
//   club and ball), so the ball carries farther than a clean strike —
//   golfers compensate by dropping to a shorter club.
// - Sand costs distance to resistance, so golfers go up a club.
const LIE_CARRY_FACTOR = {
  fairway: 1,
  rough: 1.1,
  sand: 0.87,
};

const LIE_REASON = {
  fairway: (yards) => `Closest match for ${yards} yards from the fairway.`,
  rough: (yards) => `Sized down from ${yards} yards — rough tends to fly the ball farther.`,
  sand: (yards) => `Sized up from ${yards} yards — sand costs distance.`,
};

/**
 * clubs: the golfer's own saved clubs, [{ name, distance }] — never the
 * full catalog, so the suggestion can only ever be a club they own.
 * Returns { club, reason } or null if the bag is empty.
 *
 * D08 CRUD test, correction #8: when a distance sits exactly between two
 * clubs, the shorter one wins — "club down" on a tie is the standard
 * advice (more control, easier to commit to a full swing) and gives a
 * documented, deterministic result instead of whichever happened to be
 * added to the bag first.
 */
function recommendClub(clubs, distanceToPin, lie) {
  if (!clubs.length) return null;

  const factor = LIE_CARRY_FACTOR[lie] || 1;
  const target = distanceToPin / factor;

  const closest = clubs.reduce((best, club) => {
    const diff = Math.abs(club.distance - target);
    if (diff < best.diff) return { club, diff };
    if (diff === best.diff && club.distance < best.club.distance) return { club, diff };
    return best;
  }, { club: null, diff: Infinity }).club;

  return { club: closest, reason: LIE_REASON[lie](distanceToPin) };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { recommendClub };
}
