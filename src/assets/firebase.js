/**
 * Caddie — the one Firebase app the whole prototype shares.
 *
 * SDK modules are pinned (11.10.0) and loaded straight from Google's CDN,
 * no build step. auth.js and db.js both import `app` from here.
 *
 * Two configs, chosen by the address the page is served from (issue #11):
 *   - localhost / 127.0.0.1: the emulator-only placeholder (project ID starts
 *     with "demo-"), so nothing local can reach the real project.
 *   - anywhere else (the live site): the real project's web config.
 * A Firebase web config is public by design: it names the project and is not a
 * secret. Access is controlled by the security rules (firestore.rules) and by
 * Firebase Authentication, not by hiding these values.
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';

/** True when served from this machine, where the app talks to the emulators. */
export const useEmulators = ['localhost', '127.0.0.1'].includes(window.location.hostname);

const emulatorConfig = { apiKey: 'demo-api-key', projectId: 'demo-ai-golf-caddie' };

const liveConfig = {
  apiKey: 'AIzaSyASZCg_bvFFKquQ24toEizI5DQ-kD7T57M',
  authDomain: 'ai-golf-caddie-281e1.firebaseapp.com',
  projectId: 'ai-golf-caddie-281e1',
  storageBucket: 'ai-golf-caddie-281e1.firebasestorage.app',
  messagingSenderId: '556191447159',
  appId: '1:556191447159:web:0ea3dd4fadb77393042e72',
};

export const app = initializeApp(useEmulators ? emulatorConfig : liveConfig);
