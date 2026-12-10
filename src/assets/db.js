/**
 * Caddie — the Firestore instance (US02 onward)
 *
 * Offline persistence is OFF by default on the web, so it is switched on
 * explicitly here: reads come from an IndexedDB cache once the device has
 * been online one time. On localhost this talks to the Firestore emulator.
 */
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator,
  getDoc,
  getDocs,
  getDocFromCache,
  getDocsFromCache,
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import { app, useEmulators } from './firebase.js';

export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (useEmulators) {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

/**
 * Reads that never wait forever (#121). limit-logic.js (loaded by every page that
 * reads) gives makeReader: the server gets 6 s, then the offline cache 2 s, then the
 * read fails with LoadTimeout and the page says "Couldn't load. Tap to retry."
 * Without limit-logic.js these are plain reads.
 */
const read = typeof makeReader === 'function' ? makeReader() : (server) => server();

/** One document: from the server, or the cache if the server is slow. A document missing from the cache is no answer. */
export const readDoc = (ref) => read(() => getDoc(ref), () => getDocFromCache(ref));

/**
 * A query: from the server, or the cache if the server is slow. An empty cache result is no answer,
 * unless the caller says an empty list is a real answer (`emptyIsAnswer`, for scores: a new round has none).
 */
export const readDocs = (query, emptyIsAnswer = false) => read(() => getDocs(query), () => getDocsFromCache(query), (snap) => emptyIsAnswer || !snap.empty);

/**
 * Waits for a write to be acknowledged, but never longer than `ms`.
 * A write is applied to the local cache at once and queued for the server,
 * so with no signal the server ack may never come; the golfer must not be
 * stuck on that. Online, the ack arrives in a few ms and a rejection (for
 * example permission denied) still throws. Offline, the wait ends after
 * `ms` and the write syncs when the connection returns.
 */
export function writeWithoutBlocking(write, ms = 400) {
  let timer;
  const timeout = new Promise((resolve) => { timer = setTimeout(resolve, ms); });
  const acked = write.then(() => clearTimeout(timer));
  acked.catch(() => {}); // a late rejection after the timeout is not left unhandled
  return Promise.race([acked, timeout]);
}
