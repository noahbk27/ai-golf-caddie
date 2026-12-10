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
 * project config replaces the one in firebase.js in issue #11.
 */
import {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  sendPasswordResetEmail,
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { app, useEmulators } from './firebase.js';

const auth = getAuth(app);

if (useEmulators) {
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

// Firebase's error codes, reduced to the few reasons the page has a message for.
const SIGN_UP_REASONS = {
  'auth/email-already-in-use': 'email-in-use',
  'auth/weak-password': 'weak-password',
  'auth/invalid-email': 'invalid-email',
};

/**
 * Creates an account and signs the golfer in (US01b). Resolves {ok: true}, or
 * {ok: false, reason} where reason is 'email-in-use', 'weak-password',
 * 'invalid-email' or 'unavailable' (anything else, such as no connection).
 * The page checks the form first with validateSignUp (auth-logic.js); Firebase
 * is still asked, so a refusal here is reported even if the check let it by.
 */
export async function signUp(email, password) {
  try {
    await createUserWithEmailAndPassword(auth, email.trim(), password);
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: SIGN_UP_REASONS[err && err.code] || 'unavailable' };
  }
}

/**
 * Asks Firebase to email a password reset link (US01c). Resolves {ok: true}, or
 * {ok: false, reason} where reason is 'network' (no signal), 'invalid-email' or
 * 'unavailable' (anything else, such as too many requests). An address with no
 * account is reported as ok, the same as a real one: the Auth emulator says
 * 'auth/user-not-found' where the live project (enumeration protection) does
 * not, and the golfer must never be able to tell who has an account.
 */
export async function requestPasswordReset(email) {
  try {
    await sendPasswordResetEmail(auth, email.trim());
    return { ok: true };
  } catch (err) {
    const code = err && err.code;
    if (code === 'auth/user-not-found') return { ok: true };
    if (code === 'auth/network-request-failed') return { ok: false, reason: 'network' };
    if (code === 'auth/invalid-email') return { ok: false, reason: 'invalid-email' };
    return { ok: false, reason: 'unavailable' };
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
  // Never wait forever for the sign-in check (#121): after 8 s it throws LoadTimeout (limit-logic.js), the page says
  // "Couldn't load. Tap to retry." and the golfer is not sent to sign in. Without limit-logic.js it waits as before.
  const session = await (typeof withLimit === 'function' ? withLimit(getSession(), END_ROUND_MS) : getSession());
  if (!session) {
    window.location.href = 'index.html';
    return new Promise(() => {});
  }
  return session;
}
