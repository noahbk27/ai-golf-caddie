/**
 * Seeds the course list into the Firebase EMULATORS (issues #8, #9, #10, #55).
 *
 * It creates courses and nothing else: no account, no handicap, no clubs. A
 * new golfer taps "Create account" in the app and adds their own clubs.
 *
 * Where the courses come from:
 *   scripts/courses-data.json  the live list (Drumlins, a real course), the same file
 *                              scripts/upsert-courses.js publishes, so local and live share it
 *   scripts/local-courses.json LOCAL ONLY: eight PLACEHOLDER courses, made up, never published
 *
 * This script only talks to localhost (Firestore 8080).
 *
 * Run after the emulators are up, from the repo root:
 *   node scripts/seed-courses.js
 * Safe to run again: the courses are written only if courses/ is empty, and
 * nothing else is touched, so saved accounts, clubs and rounds are left alone.
 */
const fs = require('node:fs');
const path = require('node:path');
const {
  validateFile, readLocalFile, seedList, toData, toRestFields, holeDistanceWarnings,
} = require('./courses-lib.js');

const FIRESTORE = 'http://127.0.0.1:8080/v1/projects/demo-ai-golf-caddie/databases/(default)/documents';
// "owner" is the Firestore emulator's rules-bypass token; it only works on the emulator.
const ADMIN = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(__dirname, file), 'utf8'));

/** The courses to seed, checked; throws with the problems if either file is wrong. */
function loadCourses() {
  const live = readJson('courses-data.json');
  const liveProblems = validateFile(live);
  const local = readLocalFile(readJson('local-courses.json'));
  const list = seedList(Array.isArray(live) ? live : [], local.courses);
  const problems = [...liveProblems.map((p) => `courses-data.json: ${p}`), ...local.problems.map((p) => `local-courses.json: ${p}`), ...list.problems];
  if (problems.length) throw new Error(`Course files are not valid:\n  ${problems.join('\n  ')}`);
  return list.courses;
}

async function seedCourses() {
  const courses = loadCourses();
  // Warnings only (#75): scorecard yards follow the fairway, so doglegs read short. Never stops the seed.
  for (const course of courses) {
    for (const w of holeDistanceWarnings(course)) console.log(`Warning, ${course.id} ${w.message}`);
  }
  const list = await fetch(`${FIRESTORE}/courses`, { headers: ADMIN });
  const existing = await list.json();
  if (existing.documents && existing.documents.length > 0) {
    console.log('Courses already seeded; left as is.');
    return;
  }
  for (const course of courses) {
    const res = await fetch(`${FIRESTORE}/courses/${course.id}`, {
      method: 'PATCH',
      headers: ADMIN,
      body: JSON.stringify({ fields: toRestFields(toData(course)) }),
    });
    if (!res.ok) throw new Error(`Writing course ${course.id} failed: HTTP ${res.status}`);
  }
  const placeholders = courses.length - readJson('courses-data.json').length;
  console.log(`Seeded ${courses.length} courses (${courses.length - placeholders} real from courses-data.json, ${placeholders} local placeholders from local-courses.json).`);
}

async function main() {
  try {
    await seedCourses();
  } catch (err) {
    if (err.cause || /fetch failed/.test(err.message)) {
      console.error('The Firestore emulator is not reachable on 8080. Start them first: npm run emulators (it loads and saves emulator-data/ and cleans up after Ctrl+C)');
    } else {
      console.error(err.message);
    }
    process.exit(1);
  }
}

main();
