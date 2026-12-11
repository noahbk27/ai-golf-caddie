/**
 * Caddie — pure profile logic (US02)
 *
 * Club catalog, handicap parsing and formatting, and club-distance
 * validation. No storage, no network, no globals read: storage lives in
 * profile.js. Pages load this as a plain script and use the functions as
 * globals; Node's test runner requires it through the export block below.
 */

// The clubs a recreational golfer's bag is built from, in the order
// they'd appear on a yardage book's distance page. No putter — a
// putting line doesn't need a carry range.
const CLUB_CATALOG = [
  'Driver', '3 Wood', '5 Wood', '7 Wood',
  '3 Hybrid', '4 Hybrid', '5 Hybrid',
  '2 Iron', '3 Iron', '4 Iron', '5 Iron', '6 Iron', '7 Iron', '8 Iron', '9 Iron',
  'Pitching Wedge', 'Gap Wedge', 'Sand Wedge', 'Lob Wedge',
];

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
  if (Math.abs(value) > HANDICAP_MAX) value = Math.sign(value) * HANDICAP_MAX; // a plus handicap caps at +54 too (#132)

  return Math.round(value * 10) / 10;
}

const HANDICAP_MESSAGES = {
  blank: 'Enter a handicap, or leave it unchanged',
  notNumber: 'Enter a handicap as a number, like 14.2 or +2.3',
  capped: "Handicap can't be more than 54, so it was set to 54",
};

/**
 * What the handicap field does with what was typed (#132). Pure.
 * Returns { ok: true, value, message } (message is '' unless the value was capped to 54 and the
 * golfer must be told), or { ok: false, message } meaning: save nothing and keep the saved handicap.
 * Blank is rejected, never saved as "no handicap"; a saved handicap can be changed but not cleared.
 * Only digits with an optional decimal point and one optional leading + or - are numbers, so
 * "abc", "Infinity", "1e3" and "0x10" are rejected.
 */
function checkHandicapInput(raw) {
  const text = String(raw === null || raw === undefined ? '' : raw).trim();
  if (!text) return { ok: false, message: HANDICAP_MESSAGES.blank };
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(text)) return { ok: false, message: HANDICAP_MESSAGES.notNumber };
  const magnitude = Math.abs(Number(text.replace(/^[+-]/, '')));
  return { ok: true, value: parseHandicap(text), message: magnitude > HANDICAP_MAX ? HANDICAP_MESSAGES.capped : '' };
}

/** The reverse of parseHandicap: -2.3 displays as "+2.3", 12 displays as "12.0". */
function formatHandicap(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '';
  return value < 0 ? `+${Math.abs(value).toFixed(1)}` : value.toFixed(1);
}

/**
 * Validates a club's carry distance as typed.
 * Returns { ok: true, yards } (a whole number) or { ok: false, message }.
 *
 * D08 CRUD test, correction #1: 0, negative numbers, and decimals used
 * to save unchanged (a 150.5-yard club stayed 150.5). Yards under 0 or
 * equal to 0 are rejected, and anything else is rounded to the nearest
 * whole yard.
 */
function validateClubDistance(distanceRaw) {
  const distance = String(distanceRaw).trim();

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

  return { ok: true, yards: Math.round(yards) };
}

/**
 * The bag list reads longest to shortest: highest yardage at the top.
 * Two clubs with the same yardage keep catalog order (7 Iron before 8
 * Iron). Returns a new array; the input is left alone.
 */
function sortClubsByDistance(clubs) {
  return clubs.slice().sort((a, b) => (
    b.distance - a.distance
    || CLUB_CATALOG.indexOf(a.name) - CLUB_CATALOG.indexOf(b.name)
  ));
}

/**
 * A club name must be a non-blank string. Returns { ok: true } or
 * { ok: false, message } (#57 AC7: a missing name used to reach the
 * database call, or throw a TypeError on the page).
 */
function checkClubName(name) {
  if (typeof name !== 'string' || !name.trim()) {
    return { ok: false, message: 'Pick a club before saving' };
  }
  return { ok: true };
}

/**
 * True when a Firestore read failed only because there is no signal and the
 * document was never cached (#65): the SDK reports "Failed to get document
 * because the client is offline" (code "unavailable"). getProfile reads that
 * for the profile document as "no handicap". Any other error is not a miss.
 */
function isOfflineMiss(error) {
  if (!error) return false;
  return error.code === 'unavailable' || /client is offline/i.test(String(error.message || ''));
}

/** The editor closes after a save only if it is still showing the club that was saved (#57 AC2). */
function shouldCloseEditor(activeClub, savedClub) {
  return activeClub !== null && activeClub === savedClub;
}

/** A new club list with `name` set to `distance` (added or replaced). The input is left alone. */
function withClub(clubs, name, distance) {
  return clubs.filter((c) => c.name !== name).concat([{ name, distance }]);
}

/** A new club list without `name`. The input is left alone. */
function withoutClub(clubs, name) {
  return clubs.filter((c) => c.name !== name);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    checkClubName,
    isOfflineMiss,
    shouldCloseEditor,
    withClub,
    withoutClub,
    CLUB_CATALOG,
    parseHandicap,
    checkHandicapInput,
    HANDICAP_MESSAGES,
    formatHandicap,
    validateClubDistance,
    sortClubsByDistance,
  };
}
