/**
 * Caddie — club recommendation (US04, US04b)
 *
 * Matches the golfer's own saved clubs against the shot at hand. This
 * function takes the distance and lie it is given and uses no GPS, course
 * data, network or storage. The page fills the distance by typing (the
 * default), the scorecard yardage on the tee, or the optional "Use my
 * location" button (US04c, geo.js); the golfer can edit it either way. That
 * is also why the page asks for them as clarifying questions instead of
 * failing silently.
 *
 * The selection rules are the product owner's own, recorded in
 * docs/decisions/club-selection-own-rules.md. Every factor below is a
 * placeholder, not measured, so output is illustrative.
 *
 * Exported at the bottom for Node's test runner; browsers ignore that
 * block since `module` is undefined there, so pages keep using this
 * as a plain global via <script src="assets/recommend.js">.
 */

// Longest club to shortest, same order as CLUB_CATALOG in
// profile-logic.js (a test keeps the two in step). Kept here so this
// file stays standalone and pure. Position doubles as the club's loft
// rank: later in the list means more loft.
const CLUB_ORDER = [
  'Driver', '3 Wood', '5 Wood', '7 Wood',
  '3 Hybrid', '4 Hybrid', '5 Hybrid',
  '2 Iron', '3 Iron', '4 Iron', '5 Iron', '6 Iron', '7 Iron', '8 Iron', '9 Iron',
  'Pitching Wedge', 'Gap Wedge', 'Sand Wedge', 'Lob Wedge',
];

// The target is the distance divided by the factor, so a factor under 1
// clubs up. Rough and sand rob distance; deep rough robs more. Placeholders.
const LIE_CARRY_FACTOR = {
  tee: 1,
  fairway: 1,
  rough: 0.92,
  deepRough: 0.85,
  sand: 0.87,
};

// Sand this close to the pin is a greenside bunker shot.
const GREENSIDE_YARDS = 50;

// From deep rough and distant sand, nothing longer than this.
const LONGEST_CLUB_WHEN_STUCK = '7 Iron';

// If the target is less than this share of the gap above the shorter
// club, take the shorter club at a full swing instead of easing off the
// longer one.
const SHORTER_CLUB_SHARE = 0.25;

const LIE_REASON = {
  tee: (yards) => `Off the tee, ${yards} yards.`,
  fairway: (yards) => `${yards} yards from the fairway.`,
  rough: (yards) => `${yards} yards from the rough — rough costs distance, so the club is sized up.`,
  deepRough: (yards) => `${yards} yards from deep rough — deep rough costs a lot of distance, so the club is sized up and nothing longer than a ${LONGEST_CLUB_WHEN_STUCK.toLowerCase()} is used.`,
  sand: (yards) => `${yards} yards from the sand — sand costs distance, so the club is sized up.`,
};

function rank(club) {
  return CLUB_ORDER.indexOf(club.name);
}

// Clubs the lie's rules allow. A club the order list doesn't know about
// (rank -1) is never excluded by the cap.
function allowedClubs(clubs, lie, distanceToPin) {
  const capped = lie === 'deepRough' || (lie === 'sand' && distanceToPin > GREENSIDE_YARDS);
  const capRank = CLUB_ORDER.indexOf(LONGEST_CLUB_WHEN_STUCK);
  return clubs.filter((club) => {
    if (club.name === 'Driver' && lie !== 'tee') return false;
    if (capped && rank(club) !== -1 && rank(club) < capRank) return false;
    return true;
  });
}

// Percent of full power, to the nearest 5, never above 100.
function powerFor(target, club) {
  return Math.min(100, Math.round((target / club.distance) * 100 / 5) * 5);
}

function swingNote(power) {
  return power < 100 ? ` Swing at about ${power}% power.` : '';
}

// Greenside sand is always a sand wedge, or the most loft the golfer has.
function greensideSandPick(clubs, distanceToPin) {
  const sandWedge = clubs.find((c) => c.name === 'Sand Wedge');
  if (sandWedge) {
    return {
      club: sandWedge,
      power: 100,
      reason: `Sand ${distanceToPin} yards from the pin — Sand Wedge.`,
    };
  }
  const mostLoft = clubs.reduce((best, club) => (rank(club) > rank(best) ? club : best));
  return {
    club: mostLoft,
    power: 100,
    reason: `Sand ${distanceToPin} yards from the pin, and there's no Sand Wedge in your bag — the club with the most loft.`,
  };
}

// Which club, and how hard to swing it, for a lie-adjusted target.
// options: the allowed clubs, shortest first, never empty. No wording here.
function pickClub(options, target) {
  const shortest = options[0];
  const longest = options[options.length - 1];

  if (target <= shortest.distance) {
    return { club: shortest, power: powerFor(target, shortest) };
  }
  if (target >= longest.distance) {
    return { club: longest, power: 100 };
  }

  // Strictly between the shortest and longest club: find the pair around it.
  const upperIndex = options.findIndex((c) => c.distance > target);
  const upper = options[upperIndex];
  const lower = options[upperIndex - 1];

  const share = (target - lower.distance) / (upper.distance - lower.distance);
  if (share < SHORTER_CLUB_SHARE) {
    return { club: lower, power: 100 };
  }

  return { club: upper, power: powerFor(target, upper) };
}

/**
 * clubs: the golfer's own saved clubs, [{ name, distance }] — never the
 * full catalog, so the suggestion can only ever be a club they own.
 * Returns { club, power, reason }, where power is the percent of a full
 * swing (100 = full). Returns null if the bag is empty. Returns a null
 * club with a reason if the lie's rules leave no club in the bag.
 *
 * Between two clubs the longer one wins with a lighter swing, unless the
 * lie-adjusted target is within 25% of the gap above the shorter club.
 * This replaces D08 correction #8 ("club down on a tie").
 */
function recommendClub(clubs, distanceToPin, lie) {
  if (!clubs.length) return null;

  const factor = LIE_CARRY_FACTOR[lie] || 1;
  const target = distanceToPin / factor;
  const reasonFor = LIE_REASON[lie] || LIE_REASON.fairway;

  if (lie === 'sand' && distanceToPin <= GREENSIDE_YARDS) {
    return greensideSandPick(clubs, distanceToPin);
  }

  const options = allowedClubs(clubs, lie, distanceToPin)
    .slice()
    .sort((a, b) => a.distance - b.distance);

  if (!options.length) {
    return {
      club: null,
      power: null,
      reason: 'No club in your bag fits this lie. Pick one from your bag.',
    };
  }

  const { club, power } = pickClub(options, target);
  return { club, power, reason: reasonFor(distanceToPin) + swingNote(power) };
}

const DISTANCE_MIN_YARDS = 1;
const DISTANCE_MAX_YARDS = 700;
const DISTANCE_MESSAGES = {
  blank: 'Distance to pin?',
  range: 'Enter a distance from 1 to 700 yards',
};

/**
 * Checks the distance to the pin as typed (#134). Pure: no network, no storage.
 * Returns { ok: true, yards } or { ok: false, message }. Blank asks "Distance to pin?"; anything that is
 * not a number, is under 1 (0, negatives, 0.5) or is over 700 yards is "Enter a distance from 1 to 700 yards".
 * recommendClub is unchanged: the page calls this first.
 */
function validateDistance(raw) {
  const text = raw === null || raw === undefined ? '' : String(raw).trim();
  if (!text) return { ok: false, message: DISTANCE_MESSAGES.blank };
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(text)) return { ok: false, message: DISTANCE_MESSAGES.range };
  const yards = Number(text);
  if (yards < DISTANCE_MIN_YARDS || yards > DISTANCE_MAX_YARDS) return { ok: false, message: DISTANCE_MESSAGES.range };
  return { ok: true, yards };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { recommendClub, validateDistance, DISTANCE_MESSAGES, DISTANCE_MIN_YARDS, DISTANCE_MAX_YARDS, CLUB_ORDER };
}
