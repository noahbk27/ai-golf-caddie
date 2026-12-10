/**
 * Caddie — score storage on Firestore (US08)
 *
 *   users/{uid}/rounds/{roundId}/scores/{hole}    strokes
 *
 * The hole number is the document ID, so saving a hole again replaces the
 * old score instead of adding a second document. Validation and the
 * standing math are pure and live in round-logic.js: pages validate first,
 * then save.
 */
import {
  doc,
  setDoc,
  collection,
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import { db, writeWithoutBlocking, readDocs } from './db.js';

const scoresOf = (uid, roundId) => collection(db, 'users', uid, 'rounds', roundId, 'scores');

/** Resolves { [hole]: strokes } for the round. */
export async function getScoresForRound(uid, roundId) {
  const snap = await readDocs(scoresOf(uid, roundId), true);
  const scores = {};
  snap.forEach((d) => { scores[d.id] = d.data().strokes; });
  return scores;
}

/** The strokes already saved for this hole, or null. */
export async function getScore(uid, roundId, hole) {
  const scores = await getScoresForRound(uid, roundId);
  return scores[hole] !== undefined ? scores[hole] : null;
}

/**
 * `strokes` is a validated whole number from validateScore. Replaces any
 * score already saved for the hole. Does not wait on the server beyond a
 * short bound (see writeWithoutBlocking), so it works with no signal.
 */
export function saveScore(uid, roundId, hole, strokes) {
  return writeWithoutBlocking(setDoc(doc(scoresOf(uid, roundId), String(hole)), { strokes }));
}
