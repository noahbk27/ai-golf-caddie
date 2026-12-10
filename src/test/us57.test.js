/**
 * BUG · US02 Club setup: a club saved right after another is lost (#57).
 * Numbered as in docs/backlog.md. The pure checks are unit-tested here; AC1 to
 * AC5 and AC10 to AC12 are driven in a real browser by scripts/check-club-setup.js
 * (npm run test:clubs), and AC8's red-then-green run is in docs/test-plan.md.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { checkClubName, shouldCloseEditor, withClub, withoutClub } = require('../assets/profile-logic.js');

const ROOT = path.join(__dirname, '..', '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const PROFILE = read('src', 'assets', 'profile.js');
const PAGE = read('src', 'club-setup.html');

test('#57 AC2: the editor closes after a save only if it is still showing the saved club', () => {
  assert.equal(shouldCloseEditor('Driver', 'Driver'), true);
  assert.equal(shouldCloseEditor('7 Iron', 'Driver'), false);
  assert.equal(shouldCloseEditor(null, 'Driver'), false);
  assert.match(PAGE, /shouldCloseEditor\(activeClub, club\)/);
});

test('#57 AC1/AC3: save uses the club captured at tap time, not activeClub after the wait', () => {
  const handler = PAGE.slice(PAGE.indexOf("saveButton.addEventListener('click'"));
  assert.match(handler, /const club = activeClub;/);
  assert.match(handler, /saveClub\(uid, club, result\.yards\)/);
  assert.doesNotMatch(handler, /saveClub\(uid, activeClub/);
});

test('#57 AC1: club list helpers add, replace and remove without changing the input', () => {
  const bag = [{ name: 'Driver', distance: 250 }];
  assert.deepEqual(withClub(bag, '7 Iron', 150).map((c) => c.name).sort(), ['7 Iron', 'Driver']);
  assert.deepEqual(withClub(bag, 'Driver', 240), [{ name: 'Driver', distance: 240 }]);
  assert.deepEqual(withoutClub(bag, 'Driver'), []);
  assert.deepEqual(withoutClub(bag, 'Putter'), bag);
  assert.deepEqual(bag, [{ name: 'Driver', distance: 250 }]);
});

test('#57 AC5: Save is disabled only while the club on screen is saving', () => {
  assert.match(PAGE, /saveButton\.disabled = activeClub !== null && saving\.has\(activeClub\)/);
  assert.match(PAGE, /if \(saving\.has\(club\)\) return;/);
});

test('#57 AC7 (negative): a missing or blank club name is refused with a clear message', () => {
  for (const bad of [null, undefined, '', '   ', 7]) {
    const r = checkClubName(bad);
    assert.equal(r.ok, false);
    assert.match(r.message, /club/i);
  }
  assert.equal(checkClubName('Driver').ok, true);
  const save = PROFILE.slice(PROFILE.indexOf('export async function saveClub'));
  assert.ok(save.indexOf('requireClubName(name)') > -1 && save.indexOf('requireClubName(name)') < save.indexOf('writeWithoutBlocking'), 'the name is checked before the write');
});

test('#57 AC13 (negative): profile.js writes only through writeWithoutBlocking', () => {
  const code = PROFILE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  for (const fn of ['saveHandicap', 'saveClub', 'removeClub']) {
    const body = code.slice(code.indexOf(`export async function ${fn}`)).split('\n}')[0];
    assert.match(body, /await writeWithoutBlocking\((setDoc|deleteDoc)\(/, fn);
  }
  assert.doesNotMatch(code, /await (setDoc|deleteDoc)\(/);
});

test('#57 AC9: the low-priority note is gone from the backlog, replaced by the entry', () => {
  const backlog = read('docs', 'backlog.md');
  assert.match(backlog, /Club setup: a club saved right after another is lost, and saves wait for the server with no signal \(#57\)/);
  assert.doesNotMatch(backlog, /Low priority note · Club setup/i);
});
