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
const { finishedRounds, summarizeRound, holeRows, relativeLabel, validateScore } = require('../assets/round-logic.js');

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
  assert.match(page, /allHoleRows\(current\.scores, current\.course\)/); // US08c: the detail lists every hole, scored or not
});

test('US08b AC3 (negative): with no finished round the page says "No finished rounds yet" and links to start one', () => {
  assert.deepEqual(finishedRounds([]), []);
  const page = read('history.html');
  assert.match(page, /No finished rounds yet/);
  assert.match(page, /href="start-round\.html"/);
  assert.match(page, /emptyView\.hidden = items\.length > 0;/);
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
  assert.match(read('history.html'), /getPastRounds\(uid\)/);
  assert.match(read('history.html'), /const uid = session\.uid;/);
  // the rules side (user A cannot read user B's rounds or scores) is in scripts/rules.test.js
});

test('US08b AC6: history uses the offline-cached Firestore reads, with no extra network call', () => {
  const page = read('history.html');
  assert.doesNotMatch(page, /fetch\(/);
  assert.doesNotMatch(page, /XMLHttpRequest/);
  // readDocs (db.js, #121) is the offline-cached read with a time limit: the server, then the cache.
  assert.match(read('assets/rounds.js'), /readDocs\(collection\(db, 'users', uid, 'rounds'\)\)/);
});

test('US08b AC7: the page has a phone viewport and wraps long text instead of scrolling sideways', () => {
  const page = read('history.html');
  assert.match(page, /name="viewport" content="width=device-width, initial-scale=1"/);
  assert.match(page, /overflow-wrap: anywhere/);
  assert.match(page, /min-width: 0/);
});

test('US08b AC8: changing a hole\'s strokes replaces the old score and the total and score against par update', () => {
  const scores = { 1: 5, 2: 3, 3: 4 }; // PARS_COURSE pars 5, 3, 4: 12 strokes, even
  assert.equal(summarizeRound({ id: 'r' }, scores, PARS_COURSE).relativeToPar, 0);
  scores[2] = 6; // the write saveScore makes: one document per hole, so it replaces
  const after = summarizeRound({ id: 'r' }, scores, PARS_COURSE);
  assert.equal(after.totalStrokes, 15);
  assert.equal(after.relativeToPar, 3);
  assert.equal(after.holesPlayed, 3); // replaced, not added
  // page wiring (source text only): the edit saves through saveScore and redraws
  const page = read('history.html');
  assert.match(page, /await saveScore\(uid, current\.round\.id, hole, check\.strokes\);/);
  assert.match(page, /current\.scores\[hole\] = check\.strokes;/);
});

test('US08b AC9 (negative, #133): a blank, decimal, 0, negative or over-20 edit shows its message and saves nothing', () => {
  const expected = { '': 'Enter your score as a whole number', '   ': 'Enter your score as a whole number', '4.5': 'Enter your score as a whole number', '0': 'Score must be at least 1', '-1': 'Score must be at least 1', '21': "Score can't be more than 20" };
  for (const [raw, message] of Object.entries(expected)) {
    const r = validateScore(raw);
    assert.equal(r.ok, false);
    assert.equal(r.message, message);
  }
  const page = read('history.html');
  const fn = page.slice(page.indexOf('async function saveHole'));
  assert.ok(fn.indexOf('validateScore(raw)') < fn.indexOf('saveScore('), 'validate before saving');
  assert.match(fn, /if \(!check\.ok\) \{\s*showError\(check\.message\);\s*renderDetail\(\);[^\n]*\n\s*return;/);
});

test('US08b AC10: confirming Delete round removes the round and all its scores', () => {
  const rounds = read('assets/rounds.js');
  const body = rounds.slice(rounds.indexOf('export async function deleteRound'), rounds.indexOf('export async function endRound'));
  assert.match(body, /collection\(db, 'users', uid, 'rounds', roundId, 'scores'\)/);
  assert.match(body, /scores\.docs\.map\(\(d\) => deleteDoc\(d\.ref\)\)/);
  assert.match(body, /deleteDoc\(doc\(db, 'users', uid, 'rounds', roundId\)\)/);
  const page = read('history.html');
  assert.match(page, /await deleteRound\(uid, current\.round\.id\);\s*items = items\.filter\(\(i\) => i !== current\);/);
});

test('US08b AC11 (negative): Delete round asks first and Cancel keeps the round', () => {
  const page = read('history.html');
  // tapping Delete round only shows the question; only "Yes, delete" calls deleteRound
  assert.match(page, /'delete-round'\)\.addEventListener\('click', \(\) => \{ confirmRow\.hidden = false; \}\)/);
  assert.match(page, /'confirm-no'\)\.addEventListener\('click', \(\) => \{ confirmRow\.hidden = true; \}\)/);
  assert.equal(page.split('await deleteRound(').length - 1, 1, 'deleteRound is called from exactly one place');
});

test('US08b AC12 (negative): the page only acts on the signed-in uid (the refusal itself is a rules test)', () => {
  const page = read('history.html');
  assert.doesNotMatch(page, /users\//); // no hand-built paths: every write goes through the modules with the session uid
});

test('US08b: the dashboard links to the history page', () => {
  assert.match(read('dashboard.html'), /href="history\.html"/);
});
