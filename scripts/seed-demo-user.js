/**
 * Seeds the demo account, its bag and the course list into the Firebase
 * EMULATORS (issues #8, #9, #10).
 *
 * DEMO-ONLY: demo@caddie.app / birdie18 is a throwaway account for the
 * emulator, not a real password, and the bag and courses below are
 * SYNTHETIC sample data. This script only talks to localhost (Auth 9099, Firestore 8080).
 *
 * Run after the emulators are up, from the repo root:
 *   node scripts/seed-demo-user.js
 * Safe to run again: an existing account is left as is, and the bag is
 * written only if the demo user has no clubs yet (so edits aren't
 * overwritten), and the courses only if courses/ is empty.
 */
const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts';
const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/demo-ai-golf-caddie/databases/(default)/documents';
const KEY = 'key=demo-api-key';
const EMAIL = 'demo@caddie.app';
const PASSWORD = 'birdie18'; // demo-only, see header
const HANDICAP = 14.0;
const BAG = [
  ['Sand Wedge', 80], ['Pitching Wedge', 100], ['9 Iron', 120], ['8 Iron', 140], ['7 Iron', 160],
  ['6 Iron', 180], ['5 Iron', 200], ['4 Iron', 220], ['5 Wood', 240], ['Driver', 260],
];
// Course catalog: the 8 placeholder courses the prototype always had, plus Drumlins (real).
const COURSES = [
  ['pine-hollow', 'Pine Hollow Golf Club', 18, 72, 128],
  ['creekside-muni', 'Creekside Municipal Golf Course', 18, 71, 119],
  ['red-oak', 'Red Oak Country Club', 18, 72, 133],
  ['lakeview-links', 'Lakeview Golf Links', 18, 70, 124],
  ['stonebridge', 'Stonebridge Golf Club', 9, 35, 115],
  ['harbor-ridge', 'Harbor Ridge Golf Course', 18, 72, 131],
  ['meadowbrook', 'Meadowbrook Golf Club', 9, 36, 118],
  ['cedar-valley', 'Cedar Valley Golf Course', 18, 71, 127],
  // REAL course, not a placeholder: Drumlins CC, Syracuse NY, blue tees (rating 67.8). Issue #24.
  // Per-hole data is in src/assets/drumlins-holes.js; no coordinates yet.
  ['drumlins', 'Drumlins Country Club', 18, 71, 116],
];
// "owner" is the Firestore emulator's rules-bypass token; it only works on the emulator.
const ADMIN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

async function post(url, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: res.ok, body: await res.json() };
}

async function getUid() {
  const creds = { email: EMAIL, password: PASSWORD, returnSecureToken: false };
  const created = await post(`${AUTH}:signUp?${KEY}`, creds);
  if (created.ok) {
    console.log(`Created demo user ${EMAIL} in the Auth emulator (demo-only).`);
    return created.body.localId;
  }
  if (created.body.error && created.body.error.message === 'EMAIL_EXISTS') {
    console.log(`Demo user ${EMAIL} already exists; nothing to do.`);
    const existing = await post(`${AUTH}:signInWithPassword?${KEY}`, creds);
    if (existing.ok) return existing.body.localId;
  }
  throw new Error('Auth seeding failed: ' + JSON.stringify(created.body));
}

async function seedBag(uid) {
  const list = await fetch(`${FIRESTORE}/users/${uid}/clubs`, { headers: ADMIN });
  const existing = await list.json();
  if (existing.documents && existing.documents.length > 0) {
    console.log('Demo bag already has clubs; left as is.');
    return;
  }
  const put = (path, fields) =>
    fetch(`${FIRESTORE}/${path}`, { method: 'PATCH', headers: ADMIN, body: JSON.stringify({ fields }) });
  await put(`users/${uid}`, { handicap: { doubleValue: HANDICAP } });
  for (const [name, distance] of BAG) {
    await put(`users/${uid}/clubs/${encodeURIComponent(name)}`, { distance: { integerValue: String(distance) } });
  }
  console.log(`Seeded the demo bag (${BAG.length} clubs, handicap ${HANDICAP}); synthetic sample data.`);
}

async function seedCourses() {
  const list = await fetch(`${FIRESTORE}/courses`, { headers: ADMIN });
  const existing = await list.json();
  if (existing.documents && existing.documents.length > 0) {
    console.log('Courses already seeded; left as is.');
    return;
  }
  for (const [id, name, holes, par, slope] of COURSES) {
    await fetch(`${FIRESTORE}/courses/${id}`, {
      method: 'PATCH',
      headers: ADMIN,
      body: JSON.stringify({ fields: {
        name: { stringValue: name },
        holes: { integerValue: String(holes) },
        par: { integerValue: String(par) },
        slope: { integerValue: String(slope) },
      } }),
    });
  }
  console.log(`Seeded ${COURSES.length} courses (8 placeholders plus Drumlins, which is real).`);
}

async function main() {
  try {
    await seedBag(await getUid());
    await seedCourses();
  } catch (err) {
    if (err.cause || /fetch failed/.test(err.message)) {
      console.error('Emulators are not reachable on 9099 and 8080. Start them first: firebase emulators:start');
    } else {
      console.error(err.message);
    }
    process.exit(1);
  }
}

main();
