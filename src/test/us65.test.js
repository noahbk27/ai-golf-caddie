/**
 * BUG · US04 offline: the recommendation page stays blank for a golfer who never saved a handicap (#65).
 * Numbered as in docs/backlog.md. The pure check is unit-tested here; the rest is source-text
 * checks. The behaviour (AC1 to AC8) is driven in a real browser with the network off by
 * scripts/check-offline-recommend.js (npm run test:offline); its red-then-green runs (AC9) are in
 * docs/test-plan.md. The rules test for the createProfile write is in scripts/rules.test.js.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { isOfflineMiss } = require('../assets/profile-logic.js');

const ROOT = path.join(__dirname, '..', '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const PROFILE = read('src', 'assets', 'profile.js');
const RECOMMEND = read('src', 'recommend.html');
const SIGN_IN = read('src', 'index.html');

test('#65 AC3: an offline failure on the profile document is a miss', () => {
  const offline = Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' });
  assert.equal(isOfflineMiss(offline), true);
  assert.equal(isOfflineMiss({ code: 'unavailable' }), true);
  assert.equal(isOfflineMiss(new Error('Failed to get document because the client is offline.')), true);
});

test('#65 AC3 (negative): any other failure is not a miss, so it still throws', () => {
  assert.equal(isOfflineMiss(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })), false);
  assert.equal(isOfflineMiss(new Error('boom')), false);
  assert.equal(isOfflineMiss(null), false);
  assert.equal(isOfflineMiss(undefined), false);
  assert.equal(isOfflineMiss({}), false);
});

test('#65 AC3: getProfile catches only the profile document read, only for an offline miss, and rethrows the rest', () => {
  const fn = PROFILE.slice(PROFILE.indexOf('export async function getProfile'), PROFILE.indexOf('export async function createProfile'));
  assert.match(fn, /readDoc\(doc\(db, 'users', uid\)\)\.catch\(/); // readDoc (#121): the same read with a time limit
  assert.match(fn, /if \(isOfflineMiss\(err\)\) return null;\s*throw err;/);
  assert.doesNotMatch(fn, /readDocs\(collection\(db, 'users', uid, 'clubs'\)\)\.catch/); // the clubs read is not swallowed
});

test('#65 AC4: createProfile writes createdAt with merge, never a handicap, through writeWithoutBlocking', () => {
  const fn = PROFILE.slice(PROFILE.indexOf('export async function createProfile'), PROFILE.indexOf('export async function saveHandicap')).split('/**')[0]; // the function body, not the next comment
  assert.match(fn, /writeWithoutBlocking\(setDoc\(doc\(db, 'users', uid\), \{ createdAt: Date\.now\(\) \}, \{ merge: true \}\)\)/);
  assert.doesNotMatch(fn, /handicap/);
});

test('#65 AC4: the sign-up page makes the profile after sign-up succeeds, and a failure there never stops the golfer', () => {
  const block = SIGN_IN.slice(SIGN_IN.indexOf('const result = await signUp(email, password);'), SIGN_IN.indexOf("window.location.href = 'club-setup.html'"));
  assert.match(block, /if \(result\.ok\) \{\s*await makeProfile\(\);/);
  assert.match(SIGN_IN, /async function makeProfile\(\) \{\s*try \{ await createProfile\(\(await getSession\(\)\)\.uid\); \} catch/);
  assert.match(SIGN_IN, /import \{ createProfile \} from '\.\/assets\/profile\.js'/);
});

test('#65 AC5: when the bag cannot be read the form shows with defaults and the message, and Get recommendation answers with that message', () => {
  assert.match(RECOMMEND, /id="load-error"/);
  assert.match(RECOMMEND, /const BAG_ERROR = "Couldn't load your bag\.";/);
  assert.match(RECOMMEND, /try \{\s*clubs = \(await getProfile\(session\.uid\)\)\.clubs;\s*\} catch \(err\) \{\s*bagUnknown = true;/);
  const click = RECOMMEND.slice(RECOMMEND.indexOf("getElementById('get-recommendation')"), RECOMMEND.indexOf('const distance = Number(raw);'));
  assert.match(click, /if \(bagUnknown\) \{\s*showAskError\(BAG_ERROR\);\s*return;\s*\}/);
  assert.ok(click.indexOf('if (bagUnknown)') < click.indexOf("showAskError('Distance to pin?')"), 'the bag check comes before the distance check');
});

test('#65 AC5 (negative): an unreadable bag is never reported as an empty one', () => {
  const unknown = RECOMMEND.slice(RECOMMEND.indexOf('if (bagUnknown) {\n      loadError'), RECOMMEND.indexOf('} else if (clubs.length === 0)'));
  assert.doesNotMatch(unknown, /emptyBag/);
  assert.match(RECOMMEND, /\} else if \(clubs\.length === 0\) \{\s*emptyBag\.hidden = false;/); // a really empty bag still says so (AC7)
});

test('#65 AC6: an unreadable active round only drops the scorecard prefill', () => {
  assert.match(RECOMMEND, /try \{\s*active = await getActiveRound\(session\.uid\);\s*\} catch \{\s*active = null;/);
});

test('#65 AC8: every page that imports getProfile loads profile-logic.js first, because profile.js uses its isOfflineMiss', () => {
  const pages = fs.readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.html'));
  const importing = pages.filter((f) => /import \{[^}]*\bgetProfile\b[^}]*\} from '\.\/assets\/profile\.js'/.test(read('src', f)));
  assert.deepEqual(importing.sort(), ['club-setup.html', 'dashboard.html', 'recommend.html', 'short-game.html']);
  for (const f of importing) {
    const html = read('src', f);
    const plain = html.indexOf('<script src="assets/profile-logic.js"></script>');
    assert.ok(plain !== -1 && plain < html.indexOf('<script type="module">'), `${f} loads profile-logic.js before its module`);
  }
});
