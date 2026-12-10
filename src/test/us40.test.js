/**
 * US04c (#40): "Use my location" on the recommendation page. Numbered as in docs/backlog.md.
 * The logic is pure (geo.js). The page's wiring is checked from its source here, and the real
 * page is driven with Chrome's location override by `npm run test:gps`.
 * Test positions are made from the Drumlins hole 1 green by moving north: one degree of latitude is
 * 121,610 yards (6,371,008.8 m x pi / 180 x 1.0936133).
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  distanceYards, gpsFill, errorMessage, holeGreen, weakMessage, MAX_ACCURACY_YARDS, MAX_DISTANCE_YARDS, MESSAGES,
} = require('../assets/geo.js');

const ROOT = path.join(__dirname, '..', '..');
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'courses-data.json'), 'utf8'));
const DRUMLINS = DATA.find((c) => c.id === 'drumlins');
const PLACEHOLDER = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'local-courses.json'), 'utf8')).courses[0];
const PAGE = fs.readFileSync(path.join(ROOT, 'src', 'recommend.html'), 'utf8');
const GEO = fs.readFileSync(path.join(ROOT, 'src', 'assets', 'geo.js'), 'utf8');
const RECOMMEND = fs.readFileSync(path.join(ROOT, 'src', 'assets', 'recommend.js'), 'utf8');

const YARDS_PER_DEGREE_LAT = 121610;
const GREEN = DRUMLINS.holeGreens[0];
/** A position `yards` due north of the hole 1 green, with the given accuracy in meters. */
const fix = (yards, accuracyMeters = 5) => ({ lat: GREEN.lat + yards / YARDS_PER_DEGREE_LAT, lng: GREEN.lng, accuracyMeters });
const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

// The page script, from the "Use my location" block to the end of the file.
const PAGE_GPS = PAGE.slice(PAGE.indexOf('// "Use my location" (US04c)'));

test('US04c: distanceYards is the haversine in yards: 0.002 degrees of latitude is about 243 yards', () => {
  near(distanceYards({ lat: 43, lng: -76.1 }, { lat: 43.002, lng: -76.1 }), 243.2, 1);
  assert.equal(distanceYards(GREEN, GREEN), 0);
});

// ---- AC1: the button, and nothing fills until the golfer taps ----

test('US04c AC1: the page has a "Use my location" button next to the distance field, hidden until the page shows it', () => {
  assert.match(PAGE, /<button type="button" class="gps-btn" id="use-location" hidden>Use my location<\/button>/);
  const row = PAGE.slice(PAGE.indexOf('<div class="handicap-row">'), PAGE.indexOf('<p class="section-hint" id="distance-hint"'));
  assert.ok(row.includes('id="distance"') && row.includes('id="use-location"'), 'the button is in the same row as the distance field');
});

test('US04c AC1: the browser is asked for a location only inside the button\'s click handler, never on load', () => {
  assert.equal(PAGE.split('getCurrentPosition').length - 1, 1);
  assert.equal(PAGE.split('watchPosition').length - 1, 0);
  const inFunction = PAGE.slice(PAGE.indexOf('function useLocation'), PAGE.indexOf('// Optional conditions'));
  assert.ok(inFunction.includes('getCurrentPosition'));
  assert.match(PAGE, /gpsButton\.addEventListener\('click', \(\) => useLocation\(view\)\)/);
});

// ---- AC2: fills in whole yards with the accuracy; editable ----

test('US04c AC2: a good fix 100 yards from the green fills 100 yards and reports the accuracy in whole yards', () => {
  const r = gpsFill(fix(100, 7.3), GREEN);
  assert.equal(r.yards, 100);
  assert.equal(r.accuracyYards, 8); // 7.3 m = 7.98 yds
  assert.equal(r.weak, undefined);
  assert.equal(r.tooFar, undefined);
});

test('US04c AC2: the distance is whole yards (rounded), whatever the exact distance', () => {
  const r = gpsFill(fix(151.4), GREEN);
  assert.ok(Number.isInteger(r.yards));
  assert.equal(r.yards, 151);
  assert.equal(gpsFill(fix(151.6), GREEN).yards, 152);
});

test('US04c AC2: a fix of exactly 30 yards still fills; the limit is "worse than 30"', () => {
  assert.equal(MAX_ACCURACY_YARDS, 30);
  assert.equal(gpsFill(fix(100, 27), GREEN).accuracyYards, 30); // 27 m = 29.5 yds, shown as 30
  assert.equal(gpsFill(fix(100, 27), GREEN).yards, 100);
});

test('US04c AC2: the field stays editable and typing clears the accuracy note', () => {
  assert.doesNotMatch(PAGE, /id="distance"[^>]*readonly/);
  assert.match(PAGE, /distanceInput\.addEventListener\('input', \(\) => \{ distancePrefilled = false; clearGpsFill\(\)/);
  assert.match(PAGE, /gpsAccuracy\.textContent = `±\$\{result\.accuracyYards\} yds`/);
});

// ---- AC3: the hole in view, including an earlier hole ----

test('US04c AC3: the green is the one for the hole in view, so hole 5 measures to hole 5', () => {
  assert.deepEqual(holeGreen(DRUMLINS, 1), GREEN);
  assert.deepEqual(holeGreen(DRUMLINS, 5), DRUMLINS.holeGreens[4]);
  assert.notDeepEqual(holeGreen(DRUMLINS, 5), holeGreen(DRUMLINS, 1));
  const at5 = DRUMLINS.holeGreens[4];
  assert.equal(gpsFill({ lat: at5.lat, lng: at5.lng, accuracyMeters: 4 }, holeGreen(DRUMLINS, 5)).yards, 0);
  // Standing on the hole 5 green, measured to hole 1's green, the answer is the distance between the two greens (about 466 yards).
  assert.equal(gpsFill({ lat: at5.lat, lng: at5.lng, accuracyMeters: 4 }, holeGreen(DRUMLINS, 1)).yards, Math.round(distanceYards(at5, GREEN)));
  assert.ok(Math.round(distanceYards(at5, GREEN)) > 400);
});

test('US04c AC3: the page takes the green from viewedHole(), the same hole the scorecard prefill uses', () => {
  assert.match(PAGE, /const view = viewedHole\(active\)/);
  assert.match(PAGE, /greenPoint = holeGreen\(active\.course, view\.hole\)/);
});

// ---- AC4: no coordinates, no button ----

test('US04c AC4: holeGreen is null for a placeholder course, no course, a short list, or a bad point', () => {
  assert.equal(PLACEHOLDER.holeGreens, undefined);
  assert.equal(holeGreen(PLACEHOLDER, 1), null);
  assert.equal(holeGreen(null, 1), null);
  assert.equal(holeGreen(undefined, 1), null);
  assert.equal(holeGreen(DRUMLINS, 19), null);
  assert.equal(holeGreen(DRUMLINS, 0), null);
  assert.equal(holeGreen({ holeGreens: [{ lat: 'x', lng: 1 }] }, 1), null);
  assert.equal(holeGreen({ holeGreens: [{ lat: 91, lng: 1 }] }, 1), null);
});

test('US04c AC4: the button is shown only when there is a green point and an active round', () => {
  assert.match(PAGE, /if \(greenPoint\) \{\s*gpsButton\.hidden = false;/);
  assert.equal(PAGE.split('gpsButton.hidden = false').length - 1, 1);
});

// ---- AC5: denied, off, unsupported, timeout ----

test('US04c AC5: each way the browser can fail has its own short message, and each says to enter the distance by hand or how to fix it', () => {
  assert.equal(errorMessage(1), MESSAGES.denied);
  assert.equal(errorMessage(2), MESSAGES.unavailable);
  assert.equal(errorMessage(3), MESSAGES.timeout);
  assert.equal(errorMessage(0), MESSAGES.unsupported);
  assert.equal(errorMessage(undefined), MESSAGES.unsupported);
  assert.equal(new Set([1, 2, 3, 0].map(errorMessage)).size, 4);
  for (const m of [MESSAGES.denied, MESSAGES.unavailable, MESSAGES.unsupported]) assert.match(m, /by hand/);
  assert.match(MESSAGES.timeout, /by hand/);
});

test('US04c AC5: the page waits about 5 seconds for a fix, and a failure only shows a message', () => {
  assert.match(PAGE, /\{ enableHighAccuracy: true, timeout: 5000, maximumAge: 0 \}/);
  assert.match(PAGE, /\(error\) => \{ done\(\); showGpsError\(errorMessage\(error\.code\)\); \}/);
  assert.match(PAGE, /if \(!navigator\.geolocation\) \{ showGpsError\(errorMessage\(0\)\); return; \}/);
});

test('US04c AC5: an unusable position or green fills nothing', () => {
  for (const bad of [null, {}, { lat: NaN, lng: 0, accuracyMeters: 5 }, { lat: 43, lng: -76, accuracyMeters: -1 }, { lat: 43, lng: -76 }, { lat: 43, lng: -76, accuracyMeters: NaN }]) {
    const r = gpsFill(bad, GREEN);
    assert.equal(r.unavailable, true);
    assert.equal(r.yards, undefined);
  }
  assert.equal(gpsFill(fix(100), null).unavailable, true);
});

// ---- AC6: not on this hole ----

test('US04c AC6: over 600 yards shows "You don\'t seem to be on this hole" and gives no distance; exactly 600 fills', () => {
  assert.equal(MAX_DISTANCE_YARDS, 600);
  assert.equal(gpsFill(fix(600), GREEN).yards, 600);
  const far = gpsFill(fix(601), GREEN);
  assert.equal(far.tooFar, true);
  assert.equal(far.yards, undefined);
  assert.equal(far.message, "You don't seem to be on this hole.");
  assert.equal(gpsFill({ lat: 40.7, lng: -74, accuracyMeters: 5 }, GREEN).tooFar, true); // New York
});

// ---- AC7: weak fix ----

test('US04c AC7: a fix worse than ±30 yards fills nothing and shows the exact weak-signal message with the accuracy', () => {
  const r = gpsFill(fix(100, 28), GREEN); // 28 m = 30.6 yds, shown as 31
  assert.equal(r.weak, true);
  assert.equal(r.accuracyYards, 31);
  assert.equal(r.yards, undefined);
  assert.equal(r.message, "GPS signal too weak (±31 yds). Enter the distance by hand, or make sure Precise Location is on for your browser in your phone's location settings.");
  assert.equal(weakMessage(55), "GPS signal too weak (±55 yds). Enter the distance by hand, or make sure Precise Location is on for your browser in your phone's location settings.");
});

test('US04c AC7: a weak fix is reported before the distance, even when far away', () => {
  assert.equal(gpsFill(fix(5000, 100), GREEN).weak, true);
});

test('US04c AC7: the page shows the weak message and only fills when a distance came back', () => {
  assert.match(PAGE, /if \(result\.yards === undefined\) \{ showGpsError\(result\.message\); return; \}/);
});

// ---- AC8: no network ----

test('US04c AC8: geo.js makes no network call, reads no storage and does not touch the browser\'s location', () => {
  const code = GEO.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const word of ['fetch', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'localStorage', 'sessionStorage', 'indexedDB', 'navigator', 'import ', 'require(', 'document', 'window']) {
    assert.ok(!code.includes(word), `geo.js uses ${word}`);
  }
});

test('US04c AC8: the GPS code in the page makes no request, and recommendClub knows nothing about GPS', () => {
  const code = PAGE_GPS.slice(0, PAGE_GPS.indexOf('document.getElementById(\'get-recommendation\')'));
  assert.ok(code.length > 500);
  for (const word of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'sendBeacon', 'import(']) assert.ok(!code.includes(word), `the page's GPS code uses ${word}`);
  const recommendCode = RECOMMEND.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''); // comments aside
  assert.ok(!/gps|geo|location|navigator/i.test(recommendCode), 'recommendClub does not use GPS');
  assert.match(PAGE, /const recommendation = recommendClub\(clubs, distance, selectedLie\);/);
});

test('US04c AC8: the page loads geo.js as a plain script, like the other pure modules', () => {
  assert.match(PAGE, /<script src="assets\/geo\.js"><\/script>/);
});

// ---- AC9: a tap never clears anything ----

test('US04c AC9: a result that is not a good fix has no yards, so the page cannot fill the field from it', () => {
  for (const r of [gpsFill(fix(100, 40), GREEN), gpsFill(fix(900), GREEN), gpsFill(null, GREEN)]) assert.equal(r.yards, undefined);
});

test('US04c AC9: the distance field is written in exactly one place in the GPS code, after the check for a distance', () => {
  const gps = PAGE.slice(PAGE.indexOf('function fillFromPosition'), PAGE.indexOf('// Optional conditions'));
  assert.equal(gps.split('distanceInput.value =').length - 1, 1);
  assert.ok(gps.indexOf('distanceInput.value =') > gps.indexOf('if (result.yards === undefined)'));
  assert.ok(!/\.value = ''/.test(gps), 'no GPS path clears the field');
});
