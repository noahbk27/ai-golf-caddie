/**
 * Caddie — courses and rounds on Firestore (US03)
 *
 *   courses/{courseId}              name, holes, par, slope   (read-only to clients)
 *   users/{uid}/rounds/{roundId}    courseId, startHole, startedAt, endedAt
 *
 * `endedAt` is null while a round is in progress. The active round is the
 * latest round with no `endedAt`. The current hole is not stored: it is
 * derived from the start hole and the scores saved so far (round-logic.js
 * currentHole), so saving a score is the only write that advances a round.
 *
 * Pages that import this module must also load assets/round-logic.js as a
 * plain script first: getActiveRound uses its currentHole() global.
 */
import {
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  collection,
  query,
  orderBy,
  limit,
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import { db, writeWithoutBlocking } from './db.js';
import { getScoresForRound } from './scores.js';

let courseCache = null;

/** All courses, read once per page (and from the offline cache when there is no signal). */
export async function getCourses() {
  if (!courseCache) {
    const snap = await getDocs(collection(db, 'courses'));
    courseCache = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  return courseCache;
}

/** Starts a round at `startHole` and resolves { id, courseId, startHole, startedAt }. */
export async function startRound(uid, courseId, startHole) {
  const ref = doc(collection(db, 'users', uid, 'rounds'));
  const round = { courseId, startHole, startedAt: Date.now(), endedAt: null };
  await writeWithoutBlocking(setDoc(ref, round));
  return { id: ref.id, ...round };
}

/**
 * Resolves the active round merged with its course and its derived
 * `currentHole`, or null if none is in progress.
 */
export async function getActiveRound(uid) {
  const latest = await getDocs(
    query(collection(db, 'users', uid, 'rounds'), orderBy('startedAt', 'desc'), limit(1))
  );
  if (latest.empty) return null;

  const doc0 = latest.docs[0];
  const round = { id: doc0.id, ...doc0.data() };
  if (round.endedAt !== null && round.endedAt !== undefined) return null;

  const course = (await getCourses()).find((c) => c.id === round.courseId);
  if (!course) return null;

  const scored = Object.keys(await getScoresForRound(uid, round.id)).length;
  return { ...round, course, currentHole: currentHole(round.startHole, scored, course.holes) };
}

/**
 * The golfer's finished rounds, newest first, each as { round, course, scores }
 * with scores as { [hole]: strokes } (US08b). A round whose course is no
 * longer in the course list is skipped. Reads only users/{uid}/rounds, so it
 * can never return another golfer's rounds.
 * Pages that import this must load assets/round-logic.js first (finishedRounds).
 */
export async function getPastRounds(uid) {
  const snap = await getDocs(collection(db, 'users', uid, 'rounds'));
  const rounds = finishedRounds(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  const courses = await getCourses();

  const out = [];
  for (const round of rounds) {
    const course = courses.find((c) => c.id === round.courseId);
    if (!course) continue;
    out.push({ round, course, scores: await getScoresForRound(uid, round.id) });
  }
  return out;
}

/**
 * Deletes a round and all its scores (US08b). Firestore does not delete a
 * document's subcollections with it, so the score documents go too.
 */
export async function deleteRound(uid, roundId) {
  const scores = await getDocs(collection(db, 'users', uid, 'rounds', roundId, 'scores'));
  await writeWithoutBlocking(
    Promise.all([
      ...scores.docs.map((d) => deleteDoc(d.ref)),
      deleteDoc(doc(db, 'users', uid, 'rounds', roundId)),
    ])
  );
}

/** Marks the active round finished; its scores stay as history. */
export async function endRound(uid) {
  const active = await getActiveRound(uid);
  if (!active) return;
  await writeWithoutBlocking(
    setDoc(doc(db, 'users', uid, 'rounds', active.id), { endedAt: Date.now() }, { merge: true })
  );
}
