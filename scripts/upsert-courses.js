#!/usr/bin/env node
/**
 * Add or update courses in Firestore from a data file (issue #11).
 *
 *   Dry run (writes nothing, the default):
 *     node scripts/upsert-courses.js --key "<path to key>" --project <project id>
 *   Write:
 *     node scripts/upsert-courses.js --key "<path to key>" --project <project id> --apply
 *   Emulator (no key; FIRESTORE_EMULATOR_HOST must be set; project must start with "demo-"):
 *     node scripts/upsert-courses.js --emulator --project demo-ai-golf-caddie --apply
 *
 * --file <path> picks another data file (default scripts/courses-data.json).
 *
 * What it will and will not do:
 *   - It only reads and writes the courses/ collection. Every write goes through
 *     writeCourse() below, which can only address courses/{id}.
 *   - It never deletes anything. A course missing from the data file is left alone.
 *   - A course is keyed by its id, so running it twice never duplicates, and a
 *     course that already matches is not written again.
 *   - The key is a service-account file kept outside the repo. Its path comes from
 *     --key at run time; the script never prints, copies or logs what is inside it.
 *     The only thing it prints about the key is the project it belongs to.
 *
 * The checks and the comparison live in courses-lib.js (pure, tested).
 */
const fs = require('node:fs');
const path = require('node:path');
const { validateFile, toData, planChanges, holeDistanceWarnings, ID_PATTERN } = require('./courses-lib.js');

function parseArgs(argv) {
  const args = { apply: false, emulator: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--apply') args.apply = true;
    else if (a === '--emulator') args.emulator = true;
    else if (a === '--key' || a === '--project' || a === '--file') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) fail(`${a} needs a value`);
      args[a.slice(2)] = value;
    } else fail(`unknown argument ${a}`);
  }
  return args;
}

function fail(message) {
  console.error('Stopped: ' + message);
  process.exit(1);
}

// The one place a write happens, and it can only reach courses/{id}.
async function writeCourse(db, id, data) {
  if (!ID_PATTERN.test(id)) throw new Error(`refusing to write: "${id}" is not a course id`);
  await db.collection('courses').doc(id).set(data);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.project) fail('--project <project id> is required, so the target is always stated');

  let credential;
  if (args.emulator) {
    if (!process.env.FIRESTORE_EMULATOR_HOST) fail('--emulator needs FIRESTORE_EMULATOR_HOST set (for example 127.0.0.1:8080)');
    if (!args.project.startsWith('demo-')) fail('--emulator only works with a demo- project');
    if (args.key) fail('--emulator takes no --key');
  } else {
    if (process.env.FIRESTORE_EMULATOR_HOST) fail('FIRESTORE_EMULATOR_HOST is set, so this would write to the emulator, not the live project. Unset it, or pass --emulator');
    if (!args.key) fail('--key <path to key> is required');
    if (args.project.startsWith('demo-')) fail('a key is for a real project; use --emulator for a demo- project');
    if (!fs.existsSync(args.key)) fail('no file at the --key path');
  }

  const { initializeApp, cert } = require('firebase-admin/app');
  const { getFirestore } = require('firebase-admin/firestore');
  if (!args.emulator) {
    try {
      credential = cert(args.key); // reads the file; its contents are never printed
    } catch {
      fail('the --key file could not be read as a service-account key');
    }
    if (credential.projectId !== args.project) {
      fail(`the key belongs to project "${credential.projectId}", not "${args.project}"`);
    }
  }

  const file = path.resolve(args.file || path.join(__dirname, 'courses-data.json'));
  let courses;
  try {
    courses = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    fail(`could not read the data file ${file} as JSON`);
  }
  const problems = validateFile(courses);
  if (problems.length) {
    console.error(problems.map((p) => '  - ' + p).join('\n'));
    fail('the data file has problems; nothing was read from or written to the database');
  }

  // Warnings only (#75): scorecard yards follow the fairway, so doglegs read short. Never stops the run.
  for (const course of courses) {
    for (const w of holeDistanceWarnings(course)) console.log(`Warning, ${course.id} ${w.message}`);
  }

  const app = initializeApp(args.emulator ? { projectId: args.project } : { credential, projectId: args.project });
  const db = getFirestore(app);

  console.log(`Project: ${args.project}${args.emulator ? ' (emulator)' : ''}`);
  console.log(`Data file: ${path.relative(process.cwd(), file) || file} (${courses.length} course${courses.length === 1 ? '' : 's'})`);

  const snapshot = await db.collection('courses').get(); // the only read
  const existing = {};
  snapshot.forEach((doc) => { existing[doc.id] = doc.data(); });
  const notInFile = Object.keys(existing).filter((id) => !courses.some((c) => c.id === id));
  console.log(`In the database now: ${snapshot.size} course${snapshot.size === 1 ? '' : 's'}${notInFile.length ? ` (${notInFile.length} not in the file, left alone: ${notInFile.join(', ')})` : ''}`);

  const plan = planChanges(existing, courses);
  console.log('');
  for (const p of plan) {
    const detail = p.action === 'update' ? ` (changes: ${p.changed.join(', ')})` : p.action === 'add' ? ` (${p.data.name})` : '';
    console.log(`  ${p.action.padEnd(9)} courses/${p.id}${detail}`);
  }
  const counts = { add: 0, update: 0, unchanged: 0 };
  for (const p of plan) counts[p.action]++;
  console.log(`\n${counts.add} to add, ${counts.update} to update, ${counts.unchanged} unchanged. Nothing is ever deleted.`);

  if (!args.apply) {
    console.log('Dry run: nothing written. Add --apply to write.');
    return;
  }
  let written = 0;
  for (const p of plan) {
    if (p.action === 'unchanged') continue;
    await writeCourse(db, p.id, toData(courses.find((c) => c.id === p.id)));
    written++;
  }
  console.log(`Wrote ${written} course${written === 1 ? '' : 's'} to courses/.`);
}

main().catch((err) => {
  console.error('Stopped: ' + (err && err.message ? err.message : 'unexpected error'));
  process.exit(1);
});
