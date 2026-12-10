/**
 * Caddie — golfer profile storage on Firestore (US02)
 *
 *   users/{uid}                 handicap (once saved), createdAt (from sign-up, #65)
 *   users/{uid}/clubs/{name}    distance
 *
 * Pages call these functions, never Firestore. Validation and parsing
 * are pure and live in profile-logic.js: pages validate first, then save.
 * Security rules (firestore.rules) limit users/{uid}/** to that user.
 */
import {
  doc,
  setDoc,
  deleteDoc,
  collection,
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import { db, writeWithoutBlocking, readDoc, readDocs } from './db.js';

/**
 * Resolves { handicap, clubs: [{ name, distance }] }; handicap is null if never set.
 * With no signal, Firestore cannot say a profile document does not exist, so reading
 * one that was never created (an account that never saved a handicap) fails with
 * "client is offline". That one failure is read as "no handicap" (#65); any other
 * error still throws. Pages that import this load profile-logic.js first (isOfflineMiss).
 */
export async function getProfile(uid) {
  const [userSnap, clubsSnap] = await Promise.all([
    readDoc(doc(db, 'users', uid)).catch((err) => {
      if (isOfflineMiss(err)) return null;
      throw err;
    }),
    readDocs(collection(db, 'users', uid, 'clubs')),
  ]);
  const handicap = userSnap && userSnap.exists() && typeof userSnap.data().handicap === 'number'
    ? userSnap.data().handicap
    : null;
  const clubs = clubsSnap.docs.map((d) => ({ name: d.id, distance: d.data().distance }));
  return { handicap, clubs };
}

// Writes go through writeWithoutBlocking, the helper rounds and scores use: the
// local copy is written at once and a save never waits on a missing signal (#57).

function requireClubName(name) {
  const check = checkClubName(name); // profile-logic.js, loaded as a plain script
  if (!check.ok) throw new Error(check.message);
}

/**
 * Creates the profile document at account creation (#65), so later reads of it
 * work with no signal. `merge` and no `handicap` key mean it never overwrites a
 * handicap that is already saved.
 */
export async function createProfile(uid) {
  await writeWithoutBlocking(setDoc(doc(db, 'users', uid), { createdAt: Date.now() }, { merge: true }));
}

/** `handicap` is a validated number (or null to clear it). */
export async function saveHandicap(uid, handicap) {
  await writeWithoutBlocking(setDoc(doc(db, 'users', uid), { handicap }, { merge: true }));
}

/** `yards` is a validated whole number from validateClubDistance. Upserts. */
export async function saveClub(uid, name, yards) {
  requireClubName(name);
  await writeWithoutBlocking(setDoc(doc(db, 'users', uid, 'clubs', name), { distance: yards }));
}

export async function removeClub(uid, name) {
  requireClubName(name);
  await writeWithoutBlocking(deleteDoc(doc(db, 'users', uid, 'clubs', name)));
}
