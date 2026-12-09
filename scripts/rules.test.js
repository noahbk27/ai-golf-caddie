/**
 * Firestore security rules tests (issue #7)
 *
 * Run against the Firestore emulator: npm run test:rules (from the repo root).
 * Test names carry the AC number from the issue. The last block loads a
 * deliberately loose ruleset to prove these assertions go red if a rule is loosened.
 */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require('@firebase/rules-unit-testing');

const PROJECT_ID = 'demo-ai-golf-caddie';
const RULES = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
const LOOSE_RULES = `rules_version = '2';
service cloud.firestore { match /databases/{d}/documents { match /{document=**} { allow read, write: if true; } } }`;

// FIRESTORE_EMULATOR_HOST is set by emulators:exec; default matches firebase.json.
function hostPort() {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
  return { host, port: Number(port) };
}

async function makeEnv(rules) {
  const env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules, ...hostPort() },
  });
  return env;
}

let env;
before(async () => { env = await makeEnv(RULES); });
beforeEach(async () => { await env.clearFirestore(); await seed(env); });
after(async () => { await env.cleanup(); });

// Seed docs bypassing rules so reads have something to find.
async function seed(e) {
  await e.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc('users/A').set({ handicap: 12 });
    await db.doc('users/B').set({ handicap: 5 });
    await db.doc('users/B/clubs/Driver').set({ distance: 260 });
    await db.doc('courses/c1').set({ name: 'Placeholder Course' });
    await db.doc('other/x').set({ v: 1 });
  });
}

const asA = () => env.authenticatedContext('A').firestore();
const signedOut = () => env.unauthenticatedContext().firestore();

test('US01 AC1: signed-in user A reads and writes users/A', async () => {
  await assertSucceeds(asA().doc('users/A').get());
  await assertSucceeds(asA().doc('users/A').set({ handicap: 10 }));
});

test('US01 AC1: signed-in user A reads and writes users/A subcollections (clubs, rounds, scores)', async () => {
  const db = asA();
  await assertSucceeds(db.doc('users/A/clubs/7 Iron').set({ distance: 160 }));
  await assertSucceeds(db.doc('users/A/clubs/7 Iron').get());
  await assertSucceeds(db.doc('users/A/rounds/r1').set({ courseId: 'c1', startHole: 1 }));
  await assertSucceeds(db.doc('users/A/rounds/r1/scores/1').set({ strokes: 4 }));
  await assertSucceeds(db.doc('users/A/rounds/r1/scores/1').get());
});

test('US01 AC2 (negative): signed-in user A cannot read users/B', async () => {
  await assertFails(asA().doc('users/B').get());
  await assertFails(asA().doc('users/B/clubs/Driver').get());
});

test('US01 AC2 (negative): signed-in user A cannot write users/B', async () => {
  await assertFails(asA().doc('users/B').set({ handicap: 0 }));
  await assertFails(asA().doc('users/B/clubs/Driver').set({ distance: 1 }));
  await assertFails(asA().doc('users/B/rounds/r1').set({ courseId: 'c1' }));
});

test('US01 AC3 (negative): signed-out cannot read users', async () => {
  await assertFails(signedOut().doc('users/A').get());
  await assertFails(signedOut().doc('users/A/clubs/7 Iron').get());
});

test('US01 AC3 (negative): signed-out cannot write users', async () => {
  await assertFails(signedOut().doc('users/A').set({ handicap: 1 }));
  await assertFails(signedOut().doc('users/A/clubs/7 Iron').set({ distance: 1 }));
});

test('US08b AC5 (negative): user A can list their own finished rounds and scores but not user B\'s', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc('users/A/rounds/r1').set({ courseId: 'c1', startedAt: 1, endedAt: 2 });
    await db.doc('users/A/rounds/r1/scores/1').set({ strokes: 4 });
    await db.doc('users/B/rounds/r9').set({ courseId: 'c1', startedAt: 1, endedAt: 2 });
    await db.doc('users/B/rounds/r9/scores/1').set({ strokes: 5 });
  });
  await assertSucceeds(asA().collection('users/A/rounds').get());
  await assertSucceeds(asA().collection('users/A/rounds/r1/scores').get());
  await assertFails(asA().collection('users/B/rounds').get());
  await assertFails(asA().collection('users/B/rounds/r9/scores').get());
  await assertFails(signedOut().collection('users/A/rounds').get());
});

test('US08b AC8/AC10/AC12: user A can edit a score and delete their own round, but cannot edit or delete user B\'s', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc('users/A/rounds/r1').set({ courseId: 'c1', startedAt: 1, endedAt: 2 });
    await db.doc('users/A/rounds/r1/scores/1').set({ strokes: 4 });
    await db.doc('users/B/rounds/r9').set({ courseId: 'c1', startedAt: 1, endedAt: 2 });
    await db.doc('users/B/rounds/r9/scores/1').set({ strokes: 5 });
  });
  await assertSucceeds(asA().doc('users/A/rounds/r1/scores/1').set({ strokes: 6 }));
  await assertFails(asA().doc('users/B/rounds/r9/scores/1').set({ strokes: 1 }));
  await assertFails(asA().doc('users/B/rounds/r9/scores/1').delete());
  await assertFails(asA().doc('users/B/rounds/r9').delete());
  await assertFails(signedOut().doc('users/A/rounds/r1').delete());
  await assertSucceeds(asA().doc('users/A/rounds/r1/scores/1').delete());
  await assertSucceeds(asA().doc('users/A/rounds/r1').delete());
});

test('US01 AC4: signed-in user reads courses', async () => {
  await assertSucceeds(asA().doc('courses/c1').get());
});

test('US01 AC4 (negative): signed-in user cannot write courses', async () => {
  await assertFails(asA().doc('courses/c1').set({ name: 'Hacked' }));
  await assertFails(asA().doc('courses/new').set({ name: 'New' }));
  await assertFails(asA().doc('courses/c1').delete());
});

test('US01 AC4 (negative): signed-out cannot read courses', async () => {
  await assertFails(signedOut().doc('courses/c1').get());
});

test('US01b AC7 (negative): a new golfer with no data of their own reads none of another golfer\'s profile, clubs, rounds or scores', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc('users/B/rounds/r1').set({ courseId: 'c1', startHole: 1, endedAt: 2 });
    await db.doc('users/B/rounds/r1/scores/1').set({ strokes: 4 });
  });
  const newGolfer = env.authenticatedContext('newGolfer').firestore();
  // The new golfer's own space starts empty and is theirs.
  await assertSucceeds(newGolfer.doc('users/newGolfer').set({ handicap: 18 }));
  const mine = await assertSucceeds(newGolfer.collection('users/newGolfer/rounds').get());
  assert.equal(mine.size, 0);
  // Another golfer's data is refused whether read one document at a time or listed.
  await assertFails(newGolfer.doc('users/B').get());
  await assertFails(newGolfer.collection('users/B/clubs').get());
  await assertFails(newGolfer.collection('users/B/rounds').get());
  await assertFails(newGolfer.doc('users/B/rounds/r1/scores/1').get());
  // And A, who signed up first, cannot see the new golfer's either.
  await assertFails(asA().doc('users/newGolfer').get());
});

test('#65 AC4: createProfile\'s write (createdAt, merge, no handicap) is allowed on the golfer\'s own profile document, keeps a saved handicap, and is refused on another golfer\'s or when signed out', async () => {
  // A golfer with no profile document yet (a new account): the write creates it with createdAt and no handicap.
  const fresh = env.authenticatedContext('freshGolfer').firestore();
  await assertSucceeds(fresh.doc('users/freshGolfer').set({ createdAt: 1700000000000 }, { merge: true }));
  const made = await assertSucceeds(fresh.doc('users/freshGolfer').get());
  assert.equal(made.data().createdAt, 1700000000000);
  assert.equal(made.data().handicap, undefined);
  // A golfer who already saved a handicap (A has 12): merging createdAt in leaves it alone.
  await assertSucceeds(asA().doc('users/A').set({ createdAt: 1700000000001 }, { merge: true }));
  const kept = await assertSucceeds(asA().doc('users/A').get());
  assert.equal(kept.data().handicap, 12);
  assert.equal(kept.data().createdAt, 1700000000001);
  // Not another golfer's, and not signed out.
  await assertFails(asA().doc('users/B').set({ createdAt: 1 }, { merge: true }));
  await assertFails(signedOut().doc('users/freshGolfer').set({ createdAt: 1 }, { merge: true }));
  await assertFails(asA().doc('users/freshGolfer').set({ createdAt: 1 }, { merge: true }));
});

test('#11: a golfer can delete their own profile, clubs, rounds and scores, but not another golfer\'s (so test accounts can clean up after themselves)', async () => {
  const db = asA();
  await assertSucceeds(db.doc('users/A/clubs/7 Iron').set({ distance: 160 }));
  await assertSucceeds(db.doc('users/A/rounds/r1').set({ courseId: 'c1', startHole: 1 }));
  await assertSucceeds(db.doc('users/A/rounds/r1/scores/1').set({ strokes: 4 }));
  await assertSucceeds(db.doc('users/A/rounds/r1/scores/1').delete());
  await assertSucceeds(db.doc('users/A/rounds/r1').delete());
  await assertSucceeds(db.doc('users/A/clubs/7 Iron').delete());
  await assertSucceeds(db.doc('users/A').delete());
  // Another golfer's data, and the shared courses, cannot be deleted.
  await assertFails(db.doc('users/B/clubs/Driver').delete());
  await assertFails(db.doc('users/B').delete());
  await assertFails(db.doc('courses/c1').delete());
  await assertFails(signedOut().doc('users/A').delete());
});

test('nothing broader: paths outside users and courses are denied', async () => {
  await assertFails(asA().doc('other/x').get());
  await assertFails(asA().doc('other/x').set({ v: 2 }));
});

test('tripwire: a loosened ruleset (allow read, write: if true) makes the negative cases succeed', async () => {
  const loose = await makeEnv(LOOSE_RULES);
  try {
    const db = loose.authenticatedContext('A').firestore();
    const out = loose.unauthenticatedContext().firestore();
    // These are the exact operations the negative tests above expect to fail.
    await assertSucceeds(db.doc('users/B').get());
    await assertSucceeds(out.doc('users/A').get());
    await assertSucceeds(db.doc('courses/c1').set({ name: 'Hacked' }));
    await assert.rejects(assertFails(db.doc('users/B').get()));
    await assert.rejects(assertFails(out.doc('users/A').set({ handicap: 1 })));
  } finally {
    await loose.cleanup();
  }
});
