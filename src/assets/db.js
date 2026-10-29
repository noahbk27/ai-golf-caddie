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
