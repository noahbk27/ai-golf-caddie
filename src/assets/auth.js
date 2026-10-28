/**
 * Caddie — authentication with Firebase Authentication (US01)
 *
 * Email and password sign-in through the Firebase web SDK, loaded as
 * pinned ES modules straight from Google's CDN (no build step). The app
 * stores no passwords. Pages import the functions below; they never touch
 * the SDK, so the backend stays swappable.
 *
 * On localhost this talks to the Auth emulator (port 9099) using the
 * demo- project, so no Firebase account or login is needed. A real
 * project config replaces `firebaseConfig` in issue #11.
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {
  getAuth,
  connectAuthEmulator,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';

// Emulator-only placeholder config (project ID starts with "demo-").
const firebaseConfig = { apiKey: 'demo-api-key', projectId: 'demo-ai-golf-caddie' };

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

if (['localhost', '127.0.0.1'].includes(window.location.hostname)) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
}

/**
 * Resolves true and starts a session if the credentials are accepted;
 * false otherwise. Any failure (wrong password, unknown email, bad format,
 * emulator unreachable) is reported as false, so the page shows the one
 * message the backlog defines.
 */
export async function signIn(email, password) {
  try {
    await signInWithEmailAndPassword(auth, email.trim(), password);
    return true;
  } catch {
    return false;
  }
}

/** Resolves {email, uid} for the signed-in user, or null. Waits for Firebase to restore the session. */
export async function getSession() {
  await auth.authStateReady();
  const user = auth.currentUser;
  return user ? { email: user.email, uid: user.uid } : null;
}

export async function signOut() {
  await fbSignOut(auth);
  window.location.href = 'index.html';
}

/**
 * Call at the top of any page that saves data: `const session = await requireSession();`
 * Signed out: redirects to sign-in and never resolves, so the rest of the page does not run.
 */
export async function requireSession() {
  const session = await getSession();
  if (!session) {
    window.location.href = 'index.html';
    return new Promise(() => {});
  }
  return session;
}
