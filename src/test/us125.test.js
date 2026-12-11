/**
 * BUG · New HTML with an old cached script breaks a page (#125). Numbered as in docs/backlog.md.
 * The stamping (scripts/stamp-version.js) is unit-tested here against the real files in memory;
 * the page reload is driven in a real browser by scripts/check-stale-build.js (npm run test:stale).
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { stampText, unstampText, stampableFiles } = require('../../scripts/stamp-version.js');

const ROOT = path.join(__dirname, '..', '..');
const ID = '202612101805-abc1234';
const PAGES = ['dashboard', 'club-setup', 'start-round', 'round', 'recommend', 'short-game', 'putting', 'enter-score', 'history'];

test('#125 AC1: scripts, styles and imports get ?v=id; remote addresses do not', () => {
  const html = `<link rel="stylesheet" href="assets/styles.css" /><script src="assets/back.js"></script>
<script type="module">import { a } from './assets/auth.js'; const m = await import('/assets/x.js'); import 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';</script>`;
  const out = stampText(html, ID);
  assert.ok(out.includes(`href="assets/styles.css?v=${ID}"`));
  assert.ok(out.includes(`src="assets/back.js?v=${ID}"`));
  assert.ok(out.includes(`'./assets/auth.js?v=${ID}'`));
  assert.ok(out.includes(`'/assets/x.js?v=${ID}'`));
  assert.ok(out.includes("'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'"), 'remote address untouched');
});

test('#125 AC2: stamping twice replaces the id, and unstamping gives back the original', () => {
  const text = `<html lang="en" data-build="dev"><script src="assets/a.js"></script> window.BUILD_ID = 'dev';`;
  const once = stampText(text, 'one');
  assert.equal(stampText(once, 'two'), stampText(text, 'two'));
  assert.equal(unstampText(once), text);
  assert.equal(unstampText(text), text, 'unstamping an unstamped file changes nothing');
});

test('#125 AC2: on every real file, stamp then unstamp is byte-for-byte the original, and the files at rest carry no stamp', () => {
  const files = stampableFiles();
  assert.ok(files.length >= 20);
  for (const f of files) {
    const text = fs.readFileSync(f, 'utf8');
    assert.ok(!/\?v=/.test(text), `${path.relative(ROOT, f)} has no ?v= at rest`);
    assert.equal(unstampText(stampText(text, ID)), text, path.relative(ROOT, f));
  }
});

test('#125 AC1: after stamping, no local script, stylesheet or import is left without the id', () => {
  const ref = /(["'])((?:\.{1,2}\/|\/)?(?:[\w.-]+\/)*[\w.-]+\.(?:js|css))(\?v=[\w.-]+)?\1/g;
  for (const f of stampableFiles()) {
    const out = stampText(fs.readFileSync(f, 'utf8'), ID);
    for (const m of out.matchAll(ref)) {
      assert.ok(m[3] === `?v=${ID}`, `${path.relative(ROOT, f)}: ${m[2]} is not stamped`);
    }
  }
});

test('#125 AC3: one module is imported by the identical address from every file', () => {
  const addrs = new Map(); // module file name -> set of stamped addresses used
  for (const f of stampableFiles()) {
    const out = stampText(fs.readFileSync(f, 'utf8'), ID);
    for (const m of out.matchAll(/(?:from|import\()\s*['"]((?:\.{1,2}\/|\/)[^'"]*\.js\?v=[^'"]+)['"]/g)) {
      const name = path.basename(m[1].split('?')[0]);
      (addrs.get(name) || addrs.set(name, new Set()).get(name)).add(m[1].replace(/^(\.\/assets\/|\.\/|\/assets\/)/, ''));
    }
  }
  assert.ok(addrs.size > 3);
  for (const [name, set] of addrs) assert.equal(set.size, 1, `${name} is imported by different addresses: ${[...set]}`);
});

test('#125 AC4: every page carries its build id and loads build.js before the guard', () => {
  for (const p of PAGES) {
    const html = fs.readFileSync(path.join(ROOT, 'src', `${p}.html`), 'utf8');
    assert.match(html, /<html lang="en" data-build="dev">/, p);
    const b = html.indexOf('assets/build.js'); const g = html.indexOf('assets/load-guard.js');
    assert.ok(b > -1 && b < g, `${p}.html loads build.js before load-guard.js`);
  }
});

test('#125 AC4: the guard reloads once on a mixed build and never in a loop; AC5 an unstamped checkout never reloads', () => {
  const guard = fs.readFileSync(path.join(ROOT, 'src', 'assets', 'load-guard.js'), 'utf8');
  assert.match(guard, /pageBuild !== 'dev'/);
  assert.match(guard, /window\.name !== 'caddie-rebuilt'/);
  assert.match(guard, /window\.name = 'caddie-rebuilt';\s*window\.location\.reload\(\)/);
  assert.match(guard, /if \(window\.name === 'caddie-rebuilt'\) window\.name = ''/);
});

test('#125 AC1: firebase.json stamps before a deploy and removes the stamp after', () => {
  const hosting = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8')).hosting;
  assert.deepEqual(hosting.predeploy, ['node scripts/stamp-version.js stamp']);
  assert.deepEqual(hosting.postdeploy, ['node scripts/stamp-version.js unstamp']);
});
