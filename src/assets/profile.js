/**
 * Caddie — golfer profile storage (US02)
 *
 * Same stand-in pattern as auth.js: no backend exists yet (CP-M3 is not
 * started), so handicap and club distances live in localStorage, keyed
 * per signed-in email. Swap this module, not the pages, once a real
 * backend exists.
 *
 * Exported at the bottom for Node's test runner; browsers ignore that
 * block since `module` is undefined there, so pages keep using these
 * as plain globals via <script src="assets/profile.js">.
 */

const PROFILE_PREFIX = 'caddie.profile.';

// The clubs a recreational golfer's bag is built from, in the order
// they'd appear on a yardage book's distance page. No putter — a
// putting line doesn't need a carry range.
const CLUB_CATALOG = [
  'Driver', '3 Wood', '5 Wood', '7 Wood',
  '3 Hybrid', '4 Hybrid', '5 Hybrid',
  '2 Iron', '3 Iron', '4 Iron', '5 Iron', '6 Iron', '7 Iron', '8 Iron', '9 Iron',
  'Pitching Wedge', 'Gap Wedge', 'Sand Wedge', 'Lob Wedge',
];

function profileKey(email) {
  return PROFILE_PREFIX + email.toLowerCase();
}

function getProfile(email) {
  try {
    const raw = localStorage.getItem(profileKey(email));
    return raw ? JSON.parse(raw) : { handicap: null, clubs: [] };
  } catch {
    return { handicap: null, clubs: [] };
  }
}

function saveProfile(email, profile) {
  localStorage.setItem(profileKey(email), JSON.stringify(profile));
}

function saveHandicap(email, handicap) {
  const profile = getProfile(email);
  profile.handicap = handicap;
  saveProfile(email, profile);
}

const HANDICAP_MAX = 54;

/**
 * Handicaps are stored as a signed number, one decimal place, where
 * negative means "plus handicap" (better than scratch). A golfer types
 * either sign to mean the same thing — "+2.3" and "-2.3" both save as
 * -2.3 — because nobody types a double negative. Caps at +54.
 * Returns null if the input doesn't parse.
 */
function parseHandicap(raw) {
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  const isPlus = trimmed.startsWith('+') || trimmed.startsWith('-');
  const magnitude = Math.abs(Number(trimmed.replace(/^[+-]/, '')));
  if (Number.isNaN(magnitude)) return null;

  let value = isPlus ? -magnitude : magnitude;
  if (value > HANDICAP_MAX) value = HANDICAP_MAX;

  return Math.round(value * 10) / 10;
}

/** The reverse of parseHandicap: -2.3 displays as "+2.3", 12 displays as "12.0". */
function formatHandicap(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '';
  return value < 0 ? `+${Math.abs(value).toFixed(1)}` : value.toFixed(1);
}

/**
 * Validates and upserts a club's carry distance.
 * Returns { ok: true } or { ok: false, message }.
 *
 * D08 CRUD test, correction #1: 0, negative numbers, and decimals used
 * to save unchanged (a 150.5-yard club stayed 150.5). Yards under 0 or
 * equal to 0 are rejected, and anything else is rounded to the nearest
 * whole yard before it's saved.
 */
function saveClubDistance(email, name, distanceRaw) {
  const distance = distanceRaw.trim();

  if (!distance) {
    return { ok: false, message: 'Distance is required' };
  }

  const yards = Number(distance);
  if (Number.isNaN(yards)) {
    return { ok: false, message: 'Enter a distance in yards' };
  }

  if (yards <= 0) {
    return { ok: false, message: 'Distance must be greater than 0 yards' };
  }

  const profile = getProfile(email);
  const existing = profile.clubs.find((c) => c.name === name);
  const entry = { name, distance: Math.round(yards) };

  if (existing) {
    Object.assign(existing, entry);
  } else {
    profile.clubs.push(entry);
  }

  saveProfile(email, profile);
  return { ok: true };
}

function removeClub(email, name) {
  const profile = getProfile(email);
  profile.clubs = profile.clubs.filter((c) => c.name !== name);
  saveProfile(email, profile);
}

/**
 * Pre-fills the demo account (see auth.js) with a sample bag, so
 * recommend.html has something to work with right after sign-in
 * instead of demoing an empty-bag state first. Skips only if the demo
 * account already has clubs in it — an earlier visit to club-setup.html
 * (even just touching the handicap field) saves an empty profile, so
 * checking for a profile at all isn't enough to know there's real data
 * worth protecting. A bag someone actually built, though, is left alone.
 */
function seedDemoProfile() {
  const email = 'demo@caddie.app';
  if (getProfile(email).clubs.length > 0) return;

  saveProfile(email, {
    handicap: 14.0,
    clubs: [
      { name: 'Sand Wedge', distance: 80 },
      { name: 'Pitching Wedge', distance: 100 },
      { name: '9 Iron', distance: 120 },
      { name: '8 Iron', distance: 140 },
      { name: '7 Iron', distance: 160 },
      { name: '6 Iron', distance: 180 },
      { name: '5 Iron', distance: 200 },
      { name: '4 Iron', distance: 220 },
      { name: '5 Wood', distance: 240 },
      { name: 'Driver', distance: 260 },
    ],
  });
}

seedDemoProfile();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CLUB_CATALOG,
    getProfile,
    saveHandicap,
    parseHandicap,
    formatHandicap,
    saveClubDistance,
    removeClub,
  };
}
