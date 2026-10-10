/**
 * Caddie — club recommendation (US04)
 *
 * Matches the golfer's own saved clubs against the shot at hand. No
 * GPS or course database is wired up yet, so distance and lie come
 * from the golfer's own input — which is also why the page asks for
 * them as clarifying questions instead of failing silently.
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
 */
function recommendClub(clubs, distanceToPin, lie) {
  if (!clubs.length) return null;

  const factor = LIE_CARRY_FACTOR[lie] || 1;
  const target = distanceToPin / factor;

  const closest = clubs.reduce((best, club) => {
    const diff = Math.abs(club.distance - target);
    return diff < best.diff ? { club, diff } : best;
  }, { club: null, diff: Infinity }).club;

  return { club: closest, reason: LIE_REASON[lie](distanceToPin) };
}
