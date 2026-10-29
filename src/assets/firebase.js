/**
 * Caddie — the one Firebase app the whole prototype shares.
 *
 * SDK modules are pinned (11.10.0) and loaded straight from Google's CDN,
 * no build step. auth.js and db.js both import `app` from here.
 *
 * Emulator-only placeholder config (project ID starts with "demo-").
 * A real project config replaces it in issue #11.
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';

const firebaseConfig = { apiKey: 'demo-api-key', projectId: 'demo-ai-golf-caddie' };

export const app = initializeApp(firebaseConfig);

/** True when served from this machine, where the app talks to the emulators. */
export const useEmulators = ['localhost', '127.0.0.1'].includes(window.location.hostname);
