/**
 * US08c (#88): skip a hole without a score. Numbered as in docs/Backlog.md.
 * The logic is pure (round-logic.js); the pages are checked from their source, and the
 * real pages are driven by `npm run test:skip`.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  currentHole, roundProgress, standing, summarizeRound, holeRows, allHoleRows, validateScore,
} = require('../assets/round-logic.js');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const range = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
const PARS = [4, 5, 3, 4, 4, 5, 3, 4, 4, 4, 5, 3, 4, 4, 5, 3, 4, 4];
const COURSE = { name: 'Real', holes: 18, par: 72, holePars: PARS };
const PLACEHOLDER = { name: 'Pine Hollow', holes: 18, par: 72 };

// ---- AC11: every existing round lands on the same hole as before ----

test('US08c AC11: with no skips, roundProgress gives the same current hole as the old rule, for every start hole, course length and number of scored holes', () => {
  let checked = 0;
  for (const holes of [9, 18]) {
    for (let start = 1; start <= holes; start += 1) {
      for (let count = 0; count <= holes - start + 1; count += 1) {
        const scored = range(start, start + count - 1); // scores are contiguous from the start hole in every round saved so far
        const now = roundProgress(start, holes, scored, undefined);
        assert.equal(now.currentHole, currentHole(start, count, holes), `start ${start}, ${count} scored, ${holes} holes`);
        assert.equal(now.complete, count >= holes - start + 1);
        assert.deepEqual(now.skippedHoles, []);
        checked += 1;
      }
    }
  }
  assert.ok(checked > 200);
});

test('US08c AC11: scores read back from Firestore are text keys; the same hole comes out', () => {
  assert.equal(roundProgress(1, 18, ['1', '2', '3'], []).currentHole, 4);
  assert.equal(roundProgress(10, 18, ['10', '11'], null).currentHole, 12);
});

test('US08c AC11: a round with no `skipped` field (saved before this feature) means no skips', () => {
  assert.deepEqual(roundProgress(5, 18, [5, 6], undefined), { currentHole: 7, skippedHoles: [], complete: false });
  const rounds = read('assets/rounds.js');
  assert.match(rounds, /roundProgress\(round\.startHole, course\.holes, scored, round\.skipped\)/);
});

// ---- AC2, AC5: skipping moves the round on ----

test('US08c AC2: a skipped hole is passed over: the round moves to the next hole', () => {
  assert.deepEqual(roundProgress(1, 18, [1, 2, 3], [4]), { currentHole: 5, skippedHoles: [4], complete: false });
  assert.deepEqual(roundProgress(1, 18, [1], [2, 3]), { currentHole: 4, skippedHoles: [2, 3], complete: false });
  assert.equal(roundProgress(1, 18, [], [1]).currentHole, 2);
});

test('US08c AC5: scoring a skipped hole later takes it off the list and does not move the current hole', () => {
  const before = roundProgress(1, 18, [1, 2, 3, 5, 6], [4]);
  assert.deepEqual(before, { currentHole: 7, skippedHoles: [4], complete: false });
  const after = roundProgress(1, 18, [1, 2, 3, 4, 5, 6], [4]); // the skipped list keeps 4; the score wins
  assert.deepEqual(after, { currentHole: 7, skippedHoles: [], complete: false });
});

test('US08c AC5: skipped holes are listed in hole order, only inside the round, once each', () => {
  assert.deepEqual(roundProgress(3, 18, [3], [9, 5, 5, 1, 40]).skippedHoles, [5, 9]); // hole 1 is before the start hole, 40 is off the course
});

// ---- AC7, AC8: the end of the round ----

test('US08c AC7: the round is complete only when every hole through the last is scored or skipped; the current hole then stays on the last hole', () => {
  assert.equal(roundProgress(1, 18, range(1, 17), []).complete, false);
  assert.equal(roundProgress(1, 18, range(1, 17), [18]).complete, true);
  assert.equal(roundProgress(1, 18, range(1, 17), [18]).currentHole, 18);
  assert.equal(roundProgress(1, 18, range(1, 18), []).complete, true);
  assert.equal(roundProgress(1, 18, range(1, 16), [17]).complete, false); // hole 18 is still to play
  assert.equal(roundProgress(1, 18, range(1, 16), [17]).currentHole, 18);
});

test('US08c AC8: with the last hole skipped, the skipped list still holds it so the golfer can score it', () => {
  assert.deepEqual(roundProgress(1, 9, range(1, 7), [8, 9]).skippedHoles, [8, 9]);
  assert.equal(roundProgress(1, 9, range(1, 7), [8, 9]).complete, true);
});

// ---- AC4: skipped holes count for nothing ----

test('US08c AC4: totals, par so far and "through N holes" count only scored holes', () => {
  const scores = { 1: 4, 2: 6, 3: 3, 5: 4 }; // hole 4 skipped, holes 6 on never reached
  const s = standing(scores, COURSE);
  assert.equal(s.holesPlayed, 4);
  assert.equal(s.totalStrokes, 17);
  assert.equal(s.relativeToPar, 17 - (4 + 5 + 3 + 4)); // pars of holes 1, 2, 3 and 5 only
  const placeholder = standing(scores, PLACEHOLDER);
  assert.equal(placeholder.holesPlayed, 4);
  assert.equal(placeholder.relativeToPar, 17 - Math.round((72 / 18) * 4));
  const line = summarizeRound({ id: 'r', startedAt: 1 }, scores, COURSE);
  assert.equal(line.holesPlayed, 4);
  assert.equal(line.totalStrokes, 17);
});

test('US08c AC4: skipping writes no score: skipHole touches only the round document', () => {
  const rounds = read('assets/rounds.js');
  const fn = rounds.slice(rounds.indexOf('export function skipHole'));
  assert.match(fn, /arrayUnion\(hole\)/);
  assert.match(fn, /doc\(db, 'users', uid, 'rounds', roundId\)/);
  assert.doesNotMatch(fn.slice(0, fn.search(/\r?\n}\r?\n/)), /scores|saveScore|strokes/);
});

// ---- AC9, AC10: history lists every hole ----

test('US08c AC9: allHoleRows lists every hole on the course, with the score or null, holes before the start hole included', () => {
  const rows = allHoleRows({ 10: 5, 11: 4 }, COURSE); // a round started at hole 10
  assert.equal(rows.length, 18);
  assert.deepEqual(rows.map((r) => r.hole), range(1, 18));
  assert.deepEqual(rows[9], { hole: 10, strokes: 5, par: 4 });
  assert.deepEqual(rows[0], { hole: 1, strokes: null, par: 4 });
  assert.equal(allHoleRows({}, PLACEHOLDER)[0].par, null);
  assert.equal(allHoleRows({ '3': 4 }, COURSE)[2].strokes, 4); // text keys from Firestore
  assert.equal(allHoleRows({}, { name: 'Nine', holes: 9, par: 36 }).length, 9);
});

test('US08c AC9: holeRows (scored holes only) is unchanged', () => {
  assert.deepEqual(holeRows({ 3: 5, 1: 4 }, COURSE).map((r) => r.hole), [1, 3]);
});

test('US08c AC9/AC10: the history detail uses allHoleRows, saves with the same validation, and a blank score is refused', () => {
  const page = read('history.html');
  assert.match(page, /allHoleRows\(current\.scores, current\.course\)/);
  assert.match(page, /validateScore\(raw\)/);
  assert.equal(validateScore('').ok, false);
  assert.equal(validateScore('').message, 'Score must be 0 or greater');
  assert.equal(validateScore('-1').message, 'Score must be 0 or greater');
  assert.match(page, /'No score'/);
});

// ---- AC1, AC2, AC3, AC5, AC6, AC7, AC8: the pages ----

test('US08c AC1: on the hole page Next hole sits below Enter score, on the End round row, End round first (left) and Next hole after it (right)', () => {
  const page = read('round.html');
  const score = page.indexOf('id="score-link"');
  const row = page.indexOf('class="editor-actions hole-actions"');
  const end = page.indexOf('id="end-round"');
  const next = page.indexOf('id="next-hole"');
  assert.ok(score > 0 && score < row && row < end && end < next, 'order: Enter score, row, End round, Next hole');
  assert.ok(next < page.indexOf('</div>', row), 'Next hole is inside the End round row');
  assert.match(page, /\.hole-actions \{ justify-content: space-between; \}/);
  assert.match(page, /<button type="button" class="link-btn" id="next-hole" hidden>Next hole<\/button>/);
});

test('US08c AC2/AC3: Next hole asks first ("Skip hole N with no score?"), skips only on yes, and Cancel does nothing', () => {
  const page = read('round.html');
  assert.match(page, /Skip hole \$\{shown\.currentHole\} with no score\?/);
  const yes = page.slice(page.indexOf("getElementById('skip-yes')"));
  assert.match(yes, /await skipHole\(uid, shown\.id, hole\)/);
  const no = page.slice(page.indexOf("getElementById('skip-no')"), page.indexOf("getElementById('skip-yes')"));
  assert.doesNotMatch(no, /skipHole/);
  const nextClick = page.slice(page.indexOf("nextHole.addEventListener('click'"), page.indexOf("getElementById('skip-no')"));
  assert.doesNotMatch(nextClick, /skipHole/);
});

test('US08c AC1: End round is unchanged: no confirm, still ends the round and goes to the dashboard', () => {
  const page = read('round.html');
  const end = page.slice(page.indexOf("getElementById('end-round').addEventListener"));
  assert.match(end.slice(0, 260), /await endRound\(uid\);\s+window\.location\.href = 'dashboard\.html'/);
  assert.doesNotMatch(end.slice(0, 260), /confirm/i);
});

test('US08c AC7: Next hole is hidden once the round is complete', () => {
  assert.match(read('round.html'), /nextHole\.hidden = active\.complete/);
});

test('US08c AC5: the hole page lists the skipped holes with an Enter score link to enter-score.html?hole=N', () => {
  const page = read('round.html');
  assert.match(page, /enter-score\.html\?hole=\$\{hole\}/);
  assert.match(page, /active\.skippedHoles\.forEach/);
  assert.match(page, /skippedBox\.hidden = active\.skippedHoles\.length === 0/);
});

test('US08c AC5/AC6: enter-score opens a skipped hole from ?hole=N only if it is skipped, saves with the usual validation, and returns to the hole page', () => {
  const page = read('enter-score.html');
  assert.match(page, /active\.skippedHoles\.includes\(asked\)/);
  assert.match(page, /const result = validateScore\(strokesInput\.value\);\s+if \(!result\.ok\) \{\s+showError\(result\.message\);\s+return;/);
  assert.match(page, /if \(revisit\) \{[^}]*window\.location\.href = 'round\.html';/);
  assert.match(page, /saveScore\(uid, active\.id, target, result\.strokes\)/);
});

test('US08c AC8: with the last hole skipped, enter-score opens on Round complete, with the total through scored holes and the skipped list', () => {
  const page = read('enter-score.html');
  assert.match(page, /active\.complete && \(await getScore\(uid, active\.id, active\.currentHole\)\) === null/);
  assert.match(page, /through \$\{holesPlayed\} hole/);
  assert.doesNotMatch(page, /through \$\{active\.course\.holes\} holes/);
  assert.match(page, /id="complete-skipped-list"/);
  assert.match(page, /id="finish-round"/);
});

test('US08c AC12: the recommendation path has no network call and the logic file reads no storage', () => {
  const logic = read('assets/round-logic.js');
  assert.doesNotMatch(logic, /fetch\(|XMLHttpRequest|localStorage|indexedDB|firebase/);
});
