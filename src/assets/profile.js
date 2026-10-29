/**
 * Caddie — golfer profile storage on Firestore (US02)
 *
 *   users/{uid}                 handicap
 *   users/{uid}/clubs/{name}    distance
 *
 * Pages call these functions, never Firestore. Validation and parsing
 * are pure and live in profile-logic.js: pages validate first, then save.
 * Security rules (firestore.rules) limit users/{uid}/** to that user.
 */
import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  collection,
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import { db } from './db.js';

/** Resolves { handicap, clubs: [{ name, distance }] }; handicap is null if never set. */
export async function getProfile(uid) {
  const [userSnap, clubsSnap] = await Promise.all([
    getDoc(doc(db, 'users', uid)),
    getDocs(collection(db, 'users', uid, 'clubs')),
  ]);
  const handicap = userSnap.exists() && typeof userSnap.data().handicap === 'number'
    ? userSnap.data().handicap
    : null;
  const clubs = clubsSnap.docs.map((d) => ({ name: d.id, distance: d.data().distance }));
  return { handicap, clubs };
}

/** `handicap` is a validated number (or null to clear it). */
export async function saveHandicap(uid, handicap) {
  await setDoc(doc(db, 'users', uid), { handicap }, { merge: true });
}

/** `yards` is a validated whole number from validateClubDistance. Upserts. */
export async function saveClub(uid, name, yards) {
  await setDoc(doc(db, 'users', uid, 'clubs', name), { distance: yards });
}

export async function removeClub(uid, name) {
  await deleteDoc(doc(db, 'users', uid, 'clubs', name));
}
