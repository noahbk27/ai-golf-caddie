/**
 * US04d (#115): separate Tee shot and Approach shot, and Next shot. Numbered as in docs/backlog.md.
 * The address logic is pure (hole-view.js). The pages are checked from their source here, and the real
 * pages are driven at 375 px by `npm run test:shots`.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { holeUrl, shotUrl, shotFromSearch } = require('../assets/hole-view.js');
const { recommendClub } = require('../assets/recommend.js');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const ROUND = read('round.html');
const PAGE = read('recommend.html');
const CURRENT = { hole: 3, earlier: false, current: 3 };
const EARLIER = { hole: 2, earlier: true, current: 3 };

// ---- AC1: the hole screen ----

test('US04d AC1: the hole screen has Tee shot, then Approach shot, then Short game and Read the green; Recommend a club is gone', () => {
  const tee = ROUND.indexOf('id="tee-shot-link">Tee shot</a>');
  const approach = ROUND.indexOf('id="approach-shot-link">Approach shot</a>');
  const shortGame = ROUND.indexOf('id="short-game-link"');
  const putting = ROUND.indexOf('id="putting-link"');
  assert.ok(tee > 0 && tee < approach && approach < shortGame && shortGame < putting, 'order');
  assert.doesNotMatch(ROUND, /Recommend a club/);
  assert.doesNotMatch(ROUND, /recommend-link/);
});

test('US04d AC1: both buttons follow the hole in view, so an earlier hole keeps its ?hole=N', () => {
  assert.equal(shotUrl(CURRENT, 'tee'), 'recommend.html');
  assert.equal(shotUrl(CURRENT, 'approach'), 'recommend.html?shot=approach');
  assert.equal(shotUrl(EARLIER, 'tee'), 'recommend.html?hole=2');
  assert.equal(shotUrl(EARLIER, 'approach'), 'recommend.html?shot=approach&hole=2');
  assert.match(ROUND, /getElementById\('tee-shot-link'\)\.href = shotUrl\(view, 'tee'\)/);
  assert.match(ROUND, /getElementById\('approach-shot-link'\)\.href = shotUrl\(view, 'approach'\)/);
});

test('US04d AC1: the tee shot address is exactly the old Recommend a club address, so existing links keep working', () => {
  assert.equal(shotUrl(CURRENT, 'tee'), holeUrl('recommend.html', CURRENT));
  assert.equal(shotUrl(EARLIER, 'tee'), holeUrl('recommend.html', EARLIER));
  assert.match(ROUND, /href="recommend\.html" id="tee-shot-link"/);
});

// ---- AC2: tee shot as today ----

test('US04d AC2: the tee shot page still fills the hole yardage with its hint and selects Tee', () => {
  assert.match(PAGE, /teeYards = isApproach \? null : holeYardage\(active\.course, view\.hole\);/);
  assert.match(PAGE, /hintText = `Hole \$\{view\.hole\}: \$\{teeYards\} yards from the tee to the middle of the green \(scorecard, blue tees\)\. Change it if you need to\.`;/);
  assert.match(PAGE, /if \(teeYards !== null\) \{[\s\S]*?selectLie\('tee'\);/);
  assert.match(PAGE, /<button type="button" class="pill" data-lie="tee">Tee<\/button>/);
});

// ---- AC3: approach shot ----

test('US04d AC3: the approach shot page selects Fairway, hides the Tee option, and has no yardage to prefill or hint', () => {
  const block = PAGE.slice(PAGE.indexOf('const isApproach = shotType()'), PAGE.indexOf('// Any failure while loading'));
  assert.match(block, /document\.querySelector\('#lie-pills \[data-lie="tee"\]'\)\.hidden = true;/);
  assert.match(block, /selectLie\('fairway'\);/);
  assert.match(PAGE, /teeYards = isApproach \? null : /); // null: selectLie never prefills, and the hint is never written
  assert.doesNotMatch(PAGE, /distanceInput\.value = \d/);
  for (const lie of ['fairway', 'rough', 'deepRough', 'sand']) assert.match(PAGE, new RegExp(`data-lie="${lie}"`), `${lie} stays`);
});

test('US04d AC3: Use my location is not tied to the shot: it is shown by the green coordinates alone', () => {
  const from = PAGE.indexOf('greenPoint = holeGreen(');
  const gps = PAGE.slice(from, PAGE.indexOf('if (teeYards !== null) {', from));
  assert.match(gps, /if \(greenPoint\) \{\s*gpsButton\.hidden = false;/);
  assert.doesNotMatch(gps, /isApproach/);
});

// ---- AC4: Next shot only after a tee shot ----

test('US04d AC4: Next shot → is a link on the result screen, in the bottom row on the right, styled like Next hole →', () => {
  const result = PAGE.slice(PAGE.indexOf('<div id="result"'));
  assert.match(result, /<div class="editor-actions hole-nav">\s*<a class="back-link" href="round\.html" id="back-to-hole">Back to the hole<\/a>/);
  assert.match(result, /<a class="link-btn" href="recommend\.html\?shot=approach" id="next-shot" hidden>Next shot →<\/a>/);
  assert.ok(result.indexOf('id="back-to-hole"') < result.indexOf('id="next-shot"'), 'Next shot is to the right of Back to the hole');
  assert.ok(result.indexOf('id="override-section"') < result.indexOf('id="next-shot"'), 'it is at the bottom');
  const css = read('assets/styles.css');
  assert.match(css, /\.hole-nav \.link-btn \{ margin-left: auto; \}/); // the same rule Next hole uses
  assert.match(ROUND, /<button type="button" class="link-btn" id="next-hole" hidden>Next hole →<\/button>/);
});

test('US04d AC4: it is shown only on the tee shot page, and opens the approach version for the hole in view', () => {
  assert.match(PAGE, /if \(isApproach\) \{[\s\S]*?\} else \{\s*nextShot\.hidden = false;/);
  assert.match(PAGE, /nextShot\.href = shotUrl\(view, 'approach'\);/);
  assert.equal(PAGE.split('nextShot.hidden = false').length - 1, 1, 'only one place shows it');
  assert.equal(shotUrl(EARLIER, 'approach'), 'recommend.html?shot=approach&hole=2'); // a hole opened with Previous hole
});

// ---- AC5: the calculation is the same ----

test('US04d AC5: both versions call the same recommendClub with the typed distance and the chosen lie, and recommend.js is unchanged by shot', () => {
  assert.equal(PAGE.split('recommendClub(').length - 1, 1, 'one call');
  assert.match(PAGE, /const recommendation = recommendClub\(clubs, distance, selectedLie\);/);
  const code = read('assets/recommend.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/shot|approach|tee shot/i.test(code.replace(/'tee'|"tee"|\btee\b/g, '')), 'recommend.js knows nothing about the page version');
  const bag = [['Driver', 250], ['5 Iron', 190], ['7 Iron', 150], ['9 Iron', 125], ['Sand Wedge', 80]].map(([name, distance]) => ({ name, distance }));
  assert.equal(recommendClub(bag, 150, 'fairway').club.name, '7 Iron');
});

// ---- AC6: other values mean the tee shot ----

test('US04d AC6: only shot=approach is the approach shot; no shot, another value or odd casing is the tee shot', () => {
  assert.equal(shotFromSearch('?shot=approach'), 'approach');
  assert.equal(shotFromSearch('?hole=2&shot=approach'), 'approach');
  for (const s of ['', '?hole=2', '?shot=tee', '?shot=', '?shot=Approach', '?shot=approach2', '?shots=approach', '?shot=approach&shot=tee'.replace('approach&shot=tee', 'putt')]) {
    assert.equal(shotFromSearch(s), 'tee', s);
  }
});

test('US04d: the page loads hole-view.js before its script, which provides shotType and shotUrl', () => {
  assert.match(PAGE, /<script src="assets\/hole-view\.js"><\/script>/);
  assert.match(ROUND, /<script src="assets\/hole-view\.js"><\/script>/);
  assert.match(PAGE, /const isApproach = shotType\(\) === 'approach';/);
});
