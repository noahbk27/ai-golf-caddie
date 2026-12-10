/**
 * Caddie — courses and rounds on Firestore (US03)
 *
 *   courses/{courseId}              name, holes, par, slope   (read-only to clients)
 *   users/{uid}/rounds/{roundId}    courseId, startHole, startedAt, endedAt
 *
 * `endedAt` is null while a round is in progress. The active round is the
 * latest round with no `endedAt`. `skipped` (US08c) is an optional list of hole
 * numbers the golfer moved past without a score; rounds saved before that have
 * none. The current hole is not stored: it is derived from the start hole, the
 * scores saved and the skipped list (round-logic.js roundProgress), so saving a
 * score or skipping a hole are the only writes that advance a round.
 *
 * Pages that import this module must also load assets/round-logic.js as a
 * plain script first: getActiveRound uses its roundProgress() global.
 */
import {
  doc,
  setDoc,
  deleteDoc,
  arrayUnion,
  collection,
  query,
  orderBy,
  limit,
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import { db, writeWithoutBlocking, readDocs } from './db.js';
import { getScoresForRound } from './scores.js';

let courseCache = null;

/** All courses, read once per page (and from the offline cache when there is no signal). */
export async function getCourses() {
  if (!courseCache) {
    const snap = await readDocs(collection(db, 'courses'));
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
 * Resolves the active round merged with its course, its derived `currentHole`,
 * `skippedHoles` (skipped, still unscored) and `complete`, or null if none is in progress.
 */
export async function getActiveRound(uid) {
  const latest = await readDocs(
    query(collection(db, 'users', uid, 'rounds'), orderBy('startedAt', 'desc'), limit(1))
  );
  if (latest.empty) return null;

  const doc0 = latest.docs[0];
  const round = { id: doc0.id, ...doc0.data() };
  if (round.endedAt !== null && round.endedAt !== undefined) return null;

  const course = (await getCourses()).find((c) => c.id === round.courseId);
  if (!course) return null;

  const scored = Object.keys(await getScoresForRound(uid, round.id));
  const progress = roundProgress(round.startHole, course.holes, scored, round.skipped);
  return { ...round, course, ...progress };
}

/**
 * Marks `hole` skipped: the golfer moved on with no score (skipped, picked up or
 * not played all look the same). Writes only the round's `skipped` list, never a
 * score, so every total that reads scores stays right. Safe to repeat.
 */
export function skipHole(uid, roundId, hole) {
  return writeWithoutBlocking(
    setDoc(doc(db, 'users', uid, 'rounds', roundId), { skipped: arrayUnion(hole) }, { merge: true })
  );
}

/**
 * The golfer's finished rounds, newest first, each as { round, course, scores }
 * with scores as { [hole]: strokes } (US08b). A round whose course is no
 * longer in the course list is skipped. Reads only users/{uid}/rounds, so it
 * can never return another golfer's rounds.
 * Pages that import this must load assets/round-logic.js first (finishedRounds).
 */
export async function getPastRounds(uid) {
  const snap = await readDocs(collection(db, 'users', uid, 'rounds'));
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
  const scores = await readDocs(collection(db, 'users', uid, 'rounds', roundId, 'scores'), true);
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
