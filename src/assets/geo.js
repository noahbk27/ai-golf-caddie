/**
 * Caddie — distance from the phone's GPS to the middle of the green (US04c, #40)
 *
 * Pure: a position and a green go in, a result comes out. No network, no
 * storage, no globals, and no call to the browser's geolocation (the page makes
 * that call and hands the position here). The recommendation never sees any of
 * this: the page only puts the number in the distance field, which the golfer
 * can still edit.
 *
 * Pages load this as a plain script; Node's test runner requires it through the
 * export block at the bottom.
 */

const YARDS_PER_METER = 1.0936133;
const EARTH_RADIUS_YARDS = 6371008.8 * YARDS_PER_METER;

/** A fix worse than this many yards does not fill the field (owner, 2026-12-10). */
const MAX_ACCURACY_YARDS = 30;
/** Farther than this from the green means the golfer is not on this hole. */
const MAX_DISTANCE_YARDS = 600;

const MESSAGES = {
  tooFar: "You don't seem to be on this hole.",
  denied: 'Location is blocked for this site. Allow it in your browser settings, or enter the distance by hand.',
  unavailable: "Couldn't get your location. Turn on location services, or enter the distance by hand.",
  timeout: 'No GPS fix yet. Enter the distance by hand, or try again with a clear view of the sky.',
  unsupported: "This browser can't share its location. Enter the distance by hand.",
};

/** Straight-line yards between two { lat, lng } points (haversine). */
function distanceYards(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_YARDS * Math.asin(Math.min(1, Math.sqrt(h)));
}

const validPoint = (p) => Boolean(p) && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;

/** The text under the field when the fix is too weak to use. */
function weakMessage(accuracyYards) {
  return `GPS signal too weak (±${accuracyYards} yds). Enter the distance by hand, or make sure Precise Location is on for your browser in your phone's location settings.`;
}

/**
 * Turns a fix and a green into what the page shows. `position` is
 * { lat, lng, accuracyMeters } (the page copies it from the browser's
 * coords); `green` is the hole's { lat, lng } from the course data. Returns one of:
 *   { yards, accuracyYards }       fill the field with `yards`, show "±accuracyYards yds"
 *   { weak: true, accuracyYards, message }   fix worse than ±30 yards: fill nothing
 *   { tooFar: true, message }      over 600 yards from the green: fill nothing
 *   { unavailable: true, message } no usable position or green: fill nothing
 * A weak fix is reported before distance, because a fix that poor cannot say
 * whether the golfer is on the hole. Exactly ±30 yards and exactly 600 yards fill.
 */
function gpsFill(position, green) {
  if (!validPoint(position) || !validPoint(green) || !Number.isFinite(position.accuracyMeters) || position.accuracyMeters < 0) {
    return { unavailable: true, message: MESSAGES.unavailable };
  }
  const accuracyYards = Math.round(position.accuracyMeters * YARDS_PER_METER);
  if (accuracyYards > MAX_ACCURACY_YARDS) return { weak: true, accuracyYards, message: weakMessage(accuracyYards) };
  const yards = Math.round(distanceYards(position, green));
  if (yards > MAX_DISTANCE_YARDS) return { tooFar: true, message: MESSAGES.tooFar };
  return { yards, accuracyYards };
}

/** The message for a failed browser location request: code 1 denied, 2 unavailable, 3 timeout, anything else (or 0) unsupported. */
function errorMessage(code) {
  if (code === 1) return MESSAGES.denied;
  if (code === 2) return MESSAGES.unavailable;
  if (code === 3) return MESSAGES.timeout;
  return MESSAGES.unsupported;
}

/** The green { lat, lng } for `hole` (1-based) on `course`, or null when the course has no valid coordinates for it. */
function holeGreen(course, hole) {
  const green = course && Array.isArray(course.holeGreens) ? course.holeGreens[hole - 1] : undefined;
  return validPoint(green) ? { lat: green.lat, lng: green.lng } : null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { distanceYards, gpsFill, errorMessage, holeGreen, weakMessage, MAX_ACCURACY_YARDS, MAX_DISTANCE_YARDS, MESSAGES };
}
