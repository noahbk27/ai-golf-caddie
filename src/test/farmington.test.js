const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { FARMINGTON_WHITE } = require('../assets/farmington-holes.js');
const { validateFile, holeDistanceWarnings } = require('../../scripts/courses-lib.js');

// Issue #91 (US05c). Totals come from the printed scorecard (white tees).
const sum = (rows, col) => rows.reduce((t, r) => t + r[col], 0);
const front = FARMINGTON_WHITE.holes.slice(0, 9);
const back = FARMINGTON_WHITE.holes.slice(9);

const read = (...p) => fs.readFileSync(path.join(__dirname, '..', '..', ...p), 'utf8');
const COURSES = JSON.parse(read('scripts', 'courses-data.json'));
const FARM = COURSES.find((c) => c.id === 'farmington-woods');
const DRUMLINS = COURSES.find((c) => c.id === 'drumlins');

test('#91 AC2: par adds up to 36 out, 36 in, 72 total', () => {
  assert.equal(sum(front, 1), 36);
  assert.equal(sum(back, 1), 36);
  assert.equal(sum(FARMINGTON_WHITE.holes, 1), 72);
});

test('#91 AC2: yardage adds up to 3003 out, 3116 in, 6119 total', () => {
  assert.equal(sum(front, 3), 3003);
  assert.equal(sum(back, 3), 3116);
  assert.equal(sum(FARMINGTON_WHITE.holes, 3), 6119);
});

test('#91 AC2: 18 holes numbered 1-18, stroke indexes are each of 1-18 once', () => {
  assert.deepEqual(FARMINGTON_WHITE.holes.map((r) => r[0]), Array.from({ length: 18 }, (_, i) => i + 1));
  assert.deepEqual(FARMINGTON_WHITE.holes.map((r) => r[2]).sort((a, b) => a - b), Array.from({ length: 18 }, (_, i) => i + 1));
});

test('#91 AC2: the tee, rating and slope are the ones on the card', () => {
  assert.equal(FARMINGTON_WHITE.tee, 'White');
  assert.equal(FARMINGTON_WHITE.rating, 70.2);
  assert.equal(FARMINGTON_WHITE.slope, 121);
});

test('#91 AC1: courses-data.json holds drumlins and farmington-woods and passes the checks', () => {
  assert.deepEqual(validateFile(COURSES), []);
  assert.deepEqual(COURSES.map((c) => c.id), ['drumlins', 'farmington-woods']);
});

test('#91 AC2: the course entry matches the reference table: name, par, slope, holes, yards and pars in hole order', () => {
  assert.ok(FARM, 'courses-data.json should have the farmington-woods course');
  assert.equal(FARM.name, 'Farmington Woods');
  assert.equal(FARM.holes, 18);
  assert.equal(FARM.par, sum(FARMINGTON_WHITE.holes, 1));
  assert.equal(FARM.slope, FARMINGTON_WHITE.slope);
  assert.deepEqual(FARM.holeYards, FARMINGTON_WHITE.holes.map((r) => r[3]));
  assert.deepEqual(FARM.holePars, FARMINGTON_WHITE.holes.map((r) => r[1]));
});

test('#91: rating, stroke index and tee are not stored on the course document (reference file only)', () => {
  for (const key of ['rating', 'strokeIndex', 'tee', 'tees', 'handicap']) assert.equal(FARM[key], undefined, key);
});

test('#91 AC3: 18 tee and 18 green-center coordinates, valid, and holeYards is the scorecard, not the map', () => {
  assert.equal(FARM.holeTees.length, 18);
  assert.equal(FARM.holeGreens.length, 18);
  for (const p of [...FARM.holeTees, ...FARM.holeGreens]) {
    assert.deepEqual(Object.keys(p).sort(), ['lat', 'lng']);
    assert.ok(p.lat > 41.7 && p.lat < 41.8, 'latitude near Farmington');
    assert.ok(p.lng > -72.92 && p.lng < -72.85, 'longitude near Farmington');
  }
  // Holes 1 and 18 as the owner entered them, unchanged.
  assert.deepEqual(FARM.holeTees[0], { lat: 41.766863, lng: -72.876552 });
  assert.deepEqual(FARM.holeGreens[17], { lat: 41.768137, lng: -72.877599 });
  assert.deepEqual(FARM.holeYards, [335, 390, 450, 182, 282, 464, 353, 145, 402, 351, 387, 512, 142, 366, 371, 372, 139, 476]);
});

test('#91 AC3 (negative): the distance check warns about the dogleg holes 15 and 18 and fails nothing', () => {
  const warned = holeDistanceWarnings(FARM).map((w) => w.hole);
  assert.deepEqual(warned, [15, 18]);
});

test('#91 AC4 (negative): the Drumlins entry is unchanged', () => {
  assert.equal(DRUMLINS.name, 'Drumlins Country Club');
  assert.equal(DRUMLINS.par, 70);
  assert.equal(DRUMLINS.slope, 116);
  assert.equal(DRUMLINS.holeYards.length, 18);
  assert.equal(DRUMLINS.holeShapes.length, 18);
});

test('#91 AC6 (superseded by #94): at #91 the course had no holeShapes; since #94 it has 18, tested in us94.test.js', () => {
  assert.equal(FARM.holeShapes.length, 18);
});

test('#91: the search box placeholder stays "Drumlins" (owner\'s decision)', () => {
  assert.match(read('src', 'start-round.html'), /id="course-query" placeholder="Drumlins" /);
});
