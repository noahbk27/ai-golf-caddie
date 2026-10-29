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
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import { app, useEmulators } from './firebase.js';

export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (useEmulators) {
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}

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
