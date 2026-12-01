/**
 * US08b — view past rounds and scores (#42). One test per acceptance criterion.
 *
 * AC1, AC3 and AC4 and the numbers of AC2 are logic tests. The page wiring
 * (list, tap, empty state, offline, 375 px) is checked by source text, which
 * passes even if the wiring is broken, so the browser check is what proves
 * those end to end. AC5 (another golfer's rounds) is a Firestore rules test
 * in scripts/rules.test.js, plus getPastRounds reading only users/{uid}.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { finishedRounds, summarizeRound, holeRows, relativeLabel } = require('../assets/round-logic.js');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const COURSE = { id: 'pine-hollow', name: 'Pine Hollow Golf Club', holes: 18, par: 72, slope: 128 };
const PARS_COURSE = { id: 'd', name: 'Drumlins', holes: 18, par: 70, holePars: [5, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4] };

test('US08b AC1: finished rounds are listed newest first with course, date, holes, strokes and score against par', () => {
  const rounds = [
    { id: 'old', startedAt: 1000, endedAt: 2000 },
    { id: 'new', startedAt: 9000, endedAt: 9500 },
    { id: 'mid', startedAt: 5000, endedAt: 6000 },
  ];
  assert.deepEqual(finishedRounds(rounds).map((r) => r.id), ['new', 'mid', 'old']);

  const s = summarizeRound({ id: 'r1', startedAt: 9000 }, { 1: 5, 2: 3 }, COURSE); // par 4 each hole (72/18)
  assert.equal(s.courseName, 'Pine Hollow Golf Club');
  assert.equal(s.startedAt, 9000);
  assert.equal(s.holesPlayed, 2);
  assert.equal(s.totalStrokes, 8);
  assert.equal(s.relativeToPar, 0);
  assert.equal(s.relativeLabel, 'E');
  assert.equal(relativeLabel(3), '+3');
  assert.equal(relativeLabel(-2), '-2');
});

test('US08b AC1: score against par uses the real par of each hole when the course has them', () => {
  assert.equal(summarizeRound({ id: 'r' }, { 1: 4, 2: 4 }, PARS_COURSE).relativeToPar, 0); // -1 on par 5, +1 on par 3
});

test('US08b AC2: tapping a round shows the strokes for each hole played, in hole order', () => {
  const rows = holeRows({ 3: 5, 1: 4, 2: 3 }, PARS_COURSE);
  assert.deepEqual(rows, [
    { hole: 1, strokes: 4, par: 5 },
    { hole: 2, strokes: 3, par: 3 },
    { hole: 3, strokes: 5, par: 4 },
  ]);
  assert.equal(holeRows({ 1: 4 }, COURSE)[0].par, null); // placeholder course: no per-hole par
  // page wiring: tapping a row opens the detail view (source check only)
  const page = read('history.html');
  assert.match(page, /addEventListener\('click', \(\) => showDetail\(/);
  assert.match(page, /holeRows\(item\.scores, item\.course\)/);
});

test('US08b AC3 (negative): with no finished round the page says "No finished rounds yet" and links to start one', () => {
  assert.deepEqual(finishedRounds([]), []);
  const page = read('history.html');
  assert.match(page, /No finished rounds yet/);
  assert.match(page, /href="start-round\.html"/);
  assert.match(page, /if \(past\.length === 0\) \{\s*emptyView\.hidden = false;/);
});

test('US08b AC4 (negative): a round in progress is not in the finished list', () => {
  const rounds = [
    { id: 'active-null', startedAt: 3, endedAt: null },
    { id: 'active-missing', startedAt: 2 },
    { id: 'done', startedAt: 1, endedAt: 5 },
  ];
  assert.deepEqual(finishedRounds(rounds).map((r) => r.id), ['done']);
  assert.equal(finishedRounds([{ id: 'zero', startedAt: 1, endedAt: 0 }]).length, 1); // 0 is a time, not "unfinished"
});

test('US08b AC5 (negative): history reads only the signed-in golfer\'s own rounds', () => {
  const module = read('assets/rounds.js');
  const body = module.slice(module.indexOf('export async function getPastRounds'), module.indexOf('export async function endRound'));
  assert.match(body, /collection\(db, 'users', uid, 'rounds'\)/);
  assert.doesNotMatch(body, /collectionGroup/);
  assert.match(read('history.html'), /getPastRounds\(session\.uid\)/);
  // the rules side (user A cannot read user B's rounds or scores) is in scripts/rules.test.js
});

test('US08b AC6: history uses the offline-cached Firestore reads, with no extra network call', () => {
  const page = read('history.html');
  assert.doesNotMatch(page, /fetch\(/);
  assert.doesNotMatch(page, /XMLHttpRequest/);
  assert.match(read('assets/rounds.js'), /getDocs\(collection\(db, 'users', uid, 'rounds'\)\)/);
});

test('US08b AC7: the page has a phone viewport and wraps long text instead of scrolling sideways', () => {
  const page = read('history.html');
  assert.match(page, /name="viewport" content="width=device-width, initial-scale=1"/);
  assert.match(page, /overflow-wrap: anywhere/);
  assert.match(page, /min-width: 0/);
});

test('US08b: the dashboard links to the history page', () => {
  assert.match(read('dashboard.html'), /href="history\.html"/);
});
