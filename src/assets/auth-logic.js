/**
 * Caddie — pure sign-up and password-reset logic (US01b, US01c)
 *
 * Checks what a golfer typed on the Create account and reset forms and turns a
 * failure reason into the one message the backlog defines. No storage, no network, no
 * globals read: the Firebase call lives in auth.js. Pages load this as a plain
 * script and use the functions as globals; Node's test runner requires it
 * through the export block below.
 */

// Firebase Authentication itself refuses anything shorter, so the live app and
// the emulators behave the same.
const PASSWORD_MIN = 6;

const SIGNUP_MESSAGES = {
  required: 'Email and password are required',
  invalidEmail: 'Enter a valid email',
  weakPassword: 'Password must be at least 6 characters',
  emailInUse: 'That email already has an account. Sign in instead',
  unavailable: "Can't reach the server. Check your connection and try again",
};

const RESET_MESSAGES = {
  invalidEmail: 'Enter a valid email',
  sent: 'Check your email',
  network: "Couldn't send the email. Check your connection and try again.",
  unavailable: 'Something went wrong. Please try again in a moment.',
};

// One "@", something on both sides, and a dot in the domain, no spaces.
// Deliberately loose: Firebase has the final say on the address.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Returns the message to show, or null if the form can be sent.
 * Checks in the order a golfer would notice: blank, bad email, short password.
 * The email is trimmed first, because phones add a space after autocompleted text.
 */
function validateSignUp(email, password) {
  const e = String(email == null ? '' : email).trim();
  const p = String(password == null ? '' : password);
  if (!e || !p) return SIGNUP_MESSAGES.required;
  if (!EMAIL_PATTERN.test(e)) return SIGNUP_MESSAGES.invalidEmail;
  if (p.length < PASSWORD_MIN) return SIGNUP_MESSAGES.weakPassword;
  return null;
}

/**
 * US01c: returns the message to show for what was typed on the reset form, or
 * null if it can be sent. A blank email gets the same message as a bad one.
 */
function validateReset(email) {
  const e = String(email == null ? '' : email).trim();
  return EMAIL_PATTERN.test(e) ? null : RESET_MESSAGES.invalidEmail;
}

/**
 * US01c: the message for a reset that could not be sent. 'network' is no
 * signal; 'invalid-email' is an address Firebase refused; anything else is the
 * general message, never a raw Firebase error.
 */
function resetMessage(reason) {
  if (reason === 'network') return RESET_MESSAGES.network;
  if (reason === 'invalid-email') return RESET_MESSAGES.invalidEmail;
  return RESET_MESSAGES.unavailable;
}

/**
 * Maps the reason auth.js reports for a refused sign-up to its message.
 * Anything not recognised is treated as "can't reach the server", never as a
 * raw Firebase error, which would show the golfer wording we did not write.
 */
function signUpMessage(reason) {
  switch (reason) {
    case 'email-in-use': return SIGNUP_MESSAGES.emailInUse;
    case 'weak-password': return SIGNUP_MESSAGES.weakPassword;
    case 'invalid-email': return SIGNUP_MESSAGES.invalidEmail;
    default: return SIGNUP_MESSAGES.unavailable;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { validateSignUp, signUpMessage, SIGNUP_MESSAGES, PASSWORD_MIN, validateReset, resetMessage, RESET_MESSAGES };
}
