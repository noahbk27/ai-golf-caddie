/**
 * The back arrow (assets/back.js). Every screen except sign-in and the
 * dashboard has one; it returns to the previous screen of the app, or goes to
 * the dashboard when there is no previous screen or it was sign-in. Pure
 * decision unit-tested here, page wiring checked in source text; the real
 * behavior at 375 px was checked in a browser (docs/test-plan.md).
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { backAction } = require('../assets/back.js');

const SRC = path.join(__dirname, '..');
const ORIGIN = 'http://127.0.0.1:5000';

test('back arrow: coming from another screen of the app goes back', () => {
  assert.equal(backAction(`${ORIGIN}/round.html`, ORIGIN), 'back');
  assert.equal(backAction(`${ORIGIN}/dashboard.html`, ORIGIN), 'back');
  assert.equal(backAction(`${ORIGIN}/history.html?x=1`, ORIGIN), 'back');
});

test('back arrow: no previous screen, an outside site or an unreadable referrer goes to the dashboard', () => {
  assert.equal(backAction('', ORIGIN), 'dashboard');
  assert.equal(backAction(undefined, ORIGIN), 'dashboard');
  assert.equal(backAction('https://example.com/round.html', ORIGIN), 'dashboard');
  assert.equal(backAction('not a url', ORIGIN), 'dashboard');
  assert.equal(backAction(`${ORIGIN}/round.html`, ''), 'dashboard');
});

test('back arrow: coming from sign-in goes to the dashboard, not back to a page that bounces', () => {
  assert.equal(backAction(`${ORIGIN}/index.html`, ORIGIN), 'dashboard');
  assert.equal(backAction(`${ORIGIN}/`, ORIGIN), 'dashboard');
});

test('back arrow: every screen has it except sign-in and the dashboard (negative)', () => {
  const pages = fs.readdirSync(SRC).filter((f) => f.endsWith('.html') && f !== 'debug.html'); // debug.html is the unlinked diagnostics page (#121), not a screen
  // The explicit list of pages: a page added or removed must be added here or the test fails (#72 removed edit-clubs.html).
  assert.deepEqual([...pages].sort(), [
    'club-setup.html', 'dashboard.html', 'enter-score.html', 'history.html', 'index.html',
    'putting.html', 'recommend.html', 'round.html', 'short-game.html', 'start-round.html',
  ]);
  for (const page of pages) {
    const html = fs.readFileSync(path.join(SRC, page), 'utf8');
    const has = html.includes('<script src="assets/back.js"></script>');
    const without = page === 'index.html' || page === 'dashboard.html';
    assert.equal(has, !without, `${page} ${without ? 'must not have' : 'must have'} the back arrow`);
    if (has) assert.ok(html.indexOf('assets/back.js') > html.indexOf('</main>'), `${page}: loaded after the page body`);
  }
});

test('back arrow: it is a 44 px button with a label, styled once in styles.css', () => {
  const css = fs.readFileSync(path.join(SRC, 'assets', 'styles.css'), 'utf8');
  assert.match(css, /\.back-arrow \{[^}]*width: 44px; height: 44px/);
  assert.match(fs.readFileSync(path.join(SRC, 'assets', 'back.js'), 'utf8'), /setAttribute\('aria-label', 'Back'\)/);
});
