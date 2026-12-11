/**
 * US08c (#88): skip a hole without a score. Numbered as in docs/backlog.md.
 * The logic is pure (round-logic.js); the pages are checked from their source, and the
 * real pages are driven by `npm run test:skip`.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  currentHole, roundProgress, previousHole, canOpenHole, holeInView, standing, summarizeRound, holeRows, allHoleRows, validateScore,
} = require('../assets/round-logic.js');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const range = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
const PARS = [4, 5, 3, 4, 4, 5, 3, 4, 4, 4, 5, 3, 4, 4, 5, 3, 4, 4];
const COURSE = { name: 'Real', holes: 18, par: 72, holePars: PARS };
const PLACEHOLDER = { name: 'Pine Hollow', holes: 18, par: 72 };

// ---- AC11: every existing round lands on the same hole as before ----

test('US08c AC13: with no skips, roundProgress gives the same current hole as the old rule, for every start hole, course length and number of scored holes', () => {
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

test('US08c AC13: scores read back from Firestore are text keys; the same hole comes out', () => {
  assert.equal(roundProgress(1, 18, ['1', '2', '3'], []).currentHole, 4);
  assert.equal(roundProgress(10, 18, ['10', '11'], null).currentHole, 12);
});

test('US08c AC13: a round with no `skipped` field (saved before this feature) means no skips', () => {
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

test('US08c AC6: scoring a skipped hole later takes it off the list and does not move the current hole', () => {
  const before = roundProgress(1, 18, [1, 2, 3, 5, 6], [4]);
  assert.deepEqual(before, { currentHole: 7, skippedHoles: [4], complete: false });
  const after = roundProgress(1, 18, [1, 2, 3, 4, 5, 6], [4]); // the skipped list keeps 4; the score wins
  assert.deepEqual(after, { currentHole: 7, skippedHoles: [], complete: false });
});

test('US08c AC6: skipped holes are listed in hole order, only inside the round, once each', () => {
  assert.deepEqual(roundProgress(3, 18, [3], [9, 5, 5, 1, 40]).skippedHoles, [5, 9]); // hole 1 is before the start hole, 40 is off the course
});

// ---- AC7, AC8: the end of the round ----

test('US08c AC9: the round is complete only when every hole through the last is scored or skipped; the current hole then stays on the last hole', () => {
  assert.equal(roundProgress(1, 18, range(1, 17), []).complete, false);
  assert.equal(roundProgress(1, 18, range(1, 17), [18]).complete, true);
  assert.equal(roundProgress(1, 18, range(1, 17), [18]).currentHole, 18);
  assert.equal(roundProgress(1, 18, range(1, 18), []).complete, true);
  assert.equal(roundProgress(1, 18, range(1, 16), [17]).complete, false); // hole 18 is still to play
  assert.equal(roundProgress(1, 18, range(1, 16), [17]).currentHole, 18);
});

test('US08c AC10: with the last hole skipped, the skipped list still holds it so the golfer can score it', () => {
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

test('US08c AC11: allHoleRows lists every hole on the course, with the score or null, holes before the start hole included', () => {
  const rows = allHoleRows({ 10: 5, 11: 4 }, COURSE); // a round started at hole 10
  assert.equal(rows.length, 18);
  assert.deepEqual(rows.map((r) => r.hole), range(1, 18));
  assert.deepEqual(rows[9], { hole: 10, strokes: 5, par: 4 });
  assert.deepEqual(rows[0], { hole: 1, strokes: null, par: 4 });
  assert.equal(allHoleRows({}, PLACEHOLDER)[0].par, null);
  assert.equal(allHoleRows({ '3': 4 }, COURSE)[2].strokes, 4); // text keys from Firestore
  assert.equal(allHoleRows({}, { name: 'Nine', holes: 9, par: 36 }).length, 9);
});

test('US08c AC11: holeRows (scored holes only) is unchanged', () => {
  assert.deepEqual(holeRows({ 3: 5, 1: 4 }, COURSE).map((r) => r.hole), [1, 3]);
});

test('US08c AC11/AC12: the history detail uses allHoleRows, saves with the same validation, and a blank score is refused', () => {
  const page = read('history.html');
  assert.match(page, /allHoleRows\(current\.scores, current\.course\)/);
  assert.match(page, /validateScore\(raw\)/);
  assert.equal(validateScore('').ok, false);
  assert.equal(validateScore('').message, 'Enter your score as a whole number'); // #133: separate messages
  assert.equal(validateScore('-1').message, 'Score must be at least 1');
  assert.match(page, /'No score'/);
});

// ---- AC14: the current hole is never one that is already skipped or scored (the stale-page bug) ----

test('US08c AC14: unless the round is complete, the current hole is never a scored or a skipped hole (every combination on a 9-hole course)', () => {
  let cases = 0;
  for (let start = 1; start <= 9; start += 1) {
    const span = 9 - start + 1;
    for (let scoredMask = 0; scoredMask < (1 << span); scoredMask += 1) {
      for (let skipMask = 0; skipMask < (1 << span); skipMask += 1) {
        const scored = []; const skipped = [];
        for (let i = 0; i < span; i += 1) {
          if ((scoredMask >> i) & 1) scored.push(start + i);
          else if ((skipMask >> i) & 1) skipped.push(start + i);
        }
        const p = roundProgress(start, 9, scored, skipped);
        cases += 1;
        if (!p.complete) {
          assert.ok(!scored.includes(p.currentHole) && !skipped.includes(p.currentHole), `start ${start}, scored ${scored}, skipped ${skipped} -> hole ${p.currentHole}`);
        }
      }
    }
  }
  assert.ok(cases > 50000);
});

test('US08c AC14: the hole page drops stale refreshes, locks Next hole while a skip is saved, and skips only the hole the confirm named', () => {
  const page = read('round.html');
  assert.match(page, /const mine = \+\+renderSeq;/);
  assert.equal((page.match(/if \(mine !== renderSeq\) return;/g) || []).length, 2, 'both awaits are checked');
  assert.match(page, /if \(skipping\) return;\s+skipping = true;/);
  assert.match(page, /nextHole\.disabled = true;/);
  assert.match(page, /nextHole\.disabled = false;/);
  // the skip re-reads the round and acts only if the asked hole is still the open current hole
  assert.match(page, /fresh && !fresh\.complete && fresh\.currentHole === asked/);
  assert.match(page, /skipHole\(uid, fresh\.id, asked\)/);
  assert.doesNotMatch(page, /skipHole\(uid, shown/);
  // never offered on a hole that is already skipped
  assert.match(page, /nextHole\.hidden = view\.earlier \|\| active\.complete \|\| active\.skippedHoles\.includes\(active\.currentHole\)/);
});

// ---- AC6 to AC8: Previous hole ----

test('US08c AC7: previousHole is null on the hole the round started at, and the hole before otherwise', () => {
  assert.equal(previousHole(1, 1), null);
  assert.equal(previousHole(10, 10), null);
  assert.equal(previousHole(1, 2), 1);
  assert.equal(previousHole(10, 14), 13);
  assert.equal(previousHole(7, 18), 17);
});

test('US08c AC6/AC8: the score page opens only holes from the start hole to the one before the current hole, or a skipped hole', () => {
  assert.equal(canOpenHole(1, 6, [], 5), true);
  assert.equal(canOpenHole(1, 6, [], 1), true);
  assert.equal(canOpenHole(1, 6, [], 6), false); // the current hole is the normal page, not a revisit
  assert.equal(canOpenHole(1, 6, [], 7), false);
  assert.equal(canOpenHole(10, 14, [], 9), false); // before the start hole: Round history only
  assert.equal(canOpenHole(1, 18, [18], 18), true); // last hole skipped, round complete
  assert.equal(canOpenHole(1, 6, [], 0), false);
  assert.equal(canOpenHole(1, 6, [], NaN), false);
  assert.equal(canOpenHole(1, 6, [], 2.5), false);
});

test('US08c AC8: stepping Previous hole from the current hole reaches every hole back to the start hole, and stops there', () => {
  let hole = 9; const seen = [];
  while (hole !== null) { seen.push(hole); hole = previousHole(4, hole); }
  assert.deepEqual(seen, [9, 8, 7, 6, 5, 4]);
  for (const h of seen.slice(1)) assert.equal(canOpenHole(4, 9, [], h), true);
});

// ---- the pages ----

test('US08c AC1: on the hole page the nav row (Previous hole left, Next hole right) sits below Enter score, and End round has its own row below', () => {
  const page = read('round.html');
  const score = page.indexOf('id="score-link"');
  const nav = page.indexOf('class="editor-actions hole-nav"');
  const prev = page.indexOf('id="prev-hole"');
  const next = page.indexOf('id="next-hole"');
  const confirm = page.indexOf('id="confirm-skip"');
  const endRow = page.indexOf('class="editor-actions hole-end"');
  const end = page.indexOf('id="end-round"');
  assert.ok(score > 0 && score < nav && nav < prev && prev < next && next < confirm && confirm < endRow && endRow < end, 'order');
  assert.ok(next < page.indexOf('</div>', nav), 'both links are inside the nav row');
  assert.match(page, /← Previous hole<\/a>/);
  assert.match(page, /<button type="button" class="link-btn" id="next-hole" hidden>Next hole →<\/button>/);
  // The nav-row rules moved to the shared stylesheet (#115), so the recommendation page's Next shot looks the same.
  const css = read('assets/styles.css');
  assert.match(css, /\.hole-nav \{ justify-content: space-between; \}/);
  assert.match(css, /\.hole-nav \.link-btn \{ margin-left: auto; \}/); // Next hole stays on the right when Previous hole is hidden
  assert.doesNotMatch(page, /\.link-btn \{/, 'round.html no longer has its own copy');
});

test('US08c AC2/AC3: Next hole asks first ("Skip hole N with no score?"), skips only on yes, and Cancel does nothing', () => {
  const page = read('round.html');
  assert.match(page, /Skip hole \$\{shown\.currentHole\} with no score\?/);
  const no = page.slice(page.indexOf("getElementById('skip-no')"), page.indexOf("getElementById('skip-yes')"));
  assert.doesNotMatch(no, /skipHole/);
  const nextClick = page.slice(page.indexOf("nextHole.addEventListener('click'"), page.indexOf("getElementById('skip-no')"));
  assert.doesNotMatch(nextClick, /skipHole/);
});

test('US08c AC2: in the confirm the question has its own line and Skip hole and Cancel stay on one line (no wrapping)', () => {
  const page = read('round.html');
  assert.match(page, /\.confirm-buttons \{ display: flex; flex-wrap: nowrap;/);
  assert.match(page, /<p id="confirm-skip-text"><\/p>\s+<div class="confirm-buttons">\s+<button type="button" id="skip-yes">Skip hole<\/button>\s+<button type="button" id="skip-no">Cancel<\/button>/);
});

test('US08c AC1: End round is unchanged: no confirm, still ends the round and goes to the dashboard', () => {
  const page = read('round.html');
  const end = page.slice(page.indexOf("getElementById('end-round').addEventListener"));
  assert.match(end.slice(0, 260), /await finishRound\(\);/); // finishRound (#121): ends the round within 8 s, then goes to the dashboard
  assert.match(page, /await withLimit\(endRound\(uid\), END_ROUND_MS\);[\s\S]*?window\.location\.href = 'dashboard\.html'/);
  assert.doesNotMatch(end.slice(0, 260), /confirm/i);
});

test('US08c AC9: Next hole is hidden once the round is complete, and while an earlier hole is in view', () => {
  assert.match(read('round.html'), /nextHole\.hidden = view\.earlier \|\| active\.complete/);
});

test('US08c AC5 (negative): the hole page has no list of skipped holes', () => {
  const page = read('round.html');
  assert.doesNotMatch(page, /skipped-list|Skipped holes|skippedBox|enter-score\.html\?hole=\$\{hole\}/);
});

test("US08c AC7: Previous hole is hidden on the round's first hole, and opens the full hole screen of the hole before otherwise", () => {
  const page = read('round.html');
  assert.match(page, /const previous = previousHole\(active\.startHole, view\.hole\);/);
  assert.match(page, /prevHole\.hidden = previous === null;/);
  assert.match(page, /prevHole\.href = `round\.html\?hole=\$\{previous\}`/);
});

// ---- AC6: the full hole screen for an earlier hole, and every tool on it follows that hole ----

test('US08c AC6: holeInView shows an earlier hole only when it may be opened, else the current hole', () => {
  assert.deepEqual(holeInView(1, 6, [], '4'), { hole: 4, earlier: true, current: 6 });
  assert.deepEqual(holeInView(1, 6, [], '1'), { hole: 1, earlier: true, current: 6 });
  for (const bad of [null, undefined, '', '6', '7', '0', '-1', 'x', '2.5', '10']) {
    assert.deepEqual(holeInView(1, 6, [], bad), { hole: 6, earlier: false, current: 6 }, String(bad));
  }
  assert.deepEqual(holeInView(10, 14, [], '9'), { hole: 14, earlier: false, current: 14 }); // before the start hole
  assert.deepEqual(holeInView(1, 18, [18], '18'), { hole: 18, earlier: false, current: 18 }); // the current hole itself, skipped
  assert.deepEqual(holeInView(1, 18, [17, 18], '17'), { hole: 17, earlier: true, current: 18 });
});

test('US08c AC6: viewing an earlier hole never changes the current hole (it comes from scores and skips only)', () => {
  const scored = [1, 2, 3, 5]; const skipped = [4];
  const before = roundProgress(1, 18, scored, skipped).currentHole;
  const seen = holeInView(1, before, skipped, '4');
  assert.equal(seen.hole, 4);
  assert.equal(roundProgress(1, 18, scored, skipped).currentHole, before);
  assert.doesNotMatch(read('assets/hole-view.js'), /setDoc|saveScore|skipHole|deleteDoc/);
});

test('US08c AC6: the hole screen shows the hole in view, the marker, and passes ?hole=N to Tee shot, Approach shot, Short game, Putting and Enter score', () => {
  const page = read('round.html');
  assert.match(page, /const view = viewedHole\(active\);/);
  assert.match(page, /holeNumber\.textContent = view\.hole;/);
  assert.match(page, /showEarlierMarker\(view\);/);
  for (const id of ['short-game-link', 'putting-link', 'score-link']) assert.match(page, new RegExp(`'${id}'`));
  assert.match(page, /document\.getElementById\(id\)\.href = holeUrl\(page, view\);/);
  // Tee shot and Approach shot replaced Recommend a club (US04d, #115); both follow the hole in view.
  assert.match(page, /getElementById\('tee-shot-link'\)\.href = shotUrl\(view, 'tee'\)/);
  assert.match(page, /getElementById\('approach-shot-link'\)\.href = shotUrl\(view, 'approach'\)/);
  assert.match(page, /<script src="assets\/hole-view\.js"><\/script>/);
});

test('US08c AC6: the recommendation page, Short game and Read the green use the hole in view and send Back to the hole to that hole', () => {
  const recommend = read('recommend.html');
  assert.match(recommend, /const view = viewedHole\(active\);/);
  assert.match(recommend, /holeYardage\(active\.course, view\.hole\)/);
  assert.match(recommend, /`Hole \$\{view\.hole\}: /);
  assert.doesNotMatch(recommend, /active\.currentHole/);
  const shortGame = read('short-game.html');
  assert.match(shortGame, /geometryFor\(active\.course, view\.hole\)/);
  assert.doesNotMatch(shortGame, /active\.currentHole/);
  const putting = read('putting.html');
  assert.match(putting, /view \? view\.hole : 1/);
  assert.doesNotMatch(putting, /active\.currentHole/);
  for (const [name, page] of [['recommend', recommend], ['short-game', shortGame], ['putting', putting]]) {
    assert.match(page, /showEarlierMarker\(view\);/, name);
    assert.match(page, /getElementById\('back-to-hole'\)\.href = holeUrl\('round\.html', view\)/, name);
    assert.match(page, /<script src="assets\/hole-view\.js"><\/script>/, name);
  }
});

test('US08c AC6: the marker reads "Playing hole N · You were on hole M" with a "Back to hole M" link, only for an earlier hole', () => {
  const script = read('assets/hole-view.js');
  assert.match(script, /`Playing hole \$\{view\.hole\}`/);
  assert.match(script, / · You were on hole \$\{view\.current\} /);
  assert.match(script, /`Back to hole \$\{view\.current\}`/);
  assert.match(script, /back\.href = 'round\.html';/); // the current hole's screen
  assert.match(script, /if \(!view\.earlier\) return;/);
  const { holeUrl } = require('../assets/hole-view.js');
  assert.equal(holeUrl('recommend.html', { hole: 2, earlier: true, current: 3 }), 'recommend.html?hole=2');
  assert.equal(holeUrl('recommend.html', { hole: 3, earlier: false, current: 3 }), 'recommend.html');
  assert.match(read('assets/styles.css'), /\.earlier-marker \{/);
});

test('US08c AC6/AC7: the score page scores the hole in view, saves with the usual validation (a blank score changes nothing), and returns to the current hole screen', () => {
  const page = read('enter-score.html');
  assert.match(page, /const view = active \? viewedHole\(active\) : null;/);
  assert.match(page, /const target = view \? view\.hole : 1;/);
  assert.match(page, /const result = validateScore\(strokesInput\.value\);\s+if \(!result\.ok\) \{\s+showError\(result\.message\);\s+return;/);
  assert.match(page, /if \(revisit\) \{[^}]*window\.location\.href = 'round\.html';/);
  assert.match(page, /saveScore\(uid, active\.id, target, result\.strokes\)/);
  assert.match(page, /showEarlierMarker\(view\);/);
  // nothing on the page deletes a score or removes a skip
  assert.doesNotMatch(page, /deleteDoc|deleteScore|arrayRemove|unskip/i);
  assert.doesNotMatch(read('assets/scores.js'), /deleteDoc|delete/i);
});

test('US08c AC8: Previous hole chains: each earlier hole screen has its own Previous hole, down to the start hole', () => {
  // the same page serves every hole in view, so the link is computed from the hole in view, not the current hole
  assert.match(read('round.html'), /previousHole\(active\.startHole, view\.hole\)/);
  let hole = 9; const seen = [];
  while (hole !== null) { seen.push(hole); hole = previousHole(4, hole); }
  assert.deepEqual(seen, [9, 8, 7, 6, 5, 4]);
});

test('US08c AC10: scoring a hole from the skipped list returns to Round complete, updated, and the links are in the app\'s text-link style', () => {
  const page = read('enter-score.html');
  assert.match(page, /link\.href = `enter-score\.html\?hole=\$\{hole\}&from=complete`;/);
  assert.match(page, /link\.className = 'back-link';/);
  assert.match(page, /const fromComplete = new URLSearchParams\(window\.location\.search\)\.get\('from'\) === 'complete';/);
  const save = page.slice(page.indexOf('await saveScore(uid, active.id, target'));
  assert.match(save.slice(0, 320), /if \(fromComplete\) \{[^}]*await showComplete\(\);\s+return;/);
  // an explicit ?hole= always gets its form, so the skipped hole's page is not swallowed by Round complete
  assert.match(page, /openedOnAHole/);
  assert.match(page, /if \(active && !openedOnAHole && active\.complete/);
});

test('US08c AC10: with the last hole skipped, enter-score opens on Round complete, with the total through scored holes and the skipped list', () => {
  const page = read('enter-score.html');
  assert.match(page, /active\.complete && \(await getScore\(uid, active\.id, active\.currentHole\)\) === null/);
  assert.match(page, /through \$\{holesPlayed\} hole/);
  assert.doesNotMatch(page, /through \$\{active\.course\.holes\} holes/);
  assert.match(page, /id="complete-skipped-list"/);
  assert.match(page, /id="finish-round"/);
});

test('US08c AC15: the logic file has no network call and reads no storage', () => {
  const logic = read('assets/round-logic.js');
  assert.doesNotMatch(logic, /fetch\(|XMLHttpRequest|localStorage|indexedDB|firebase/);
});
