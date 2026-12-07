/**
 * US01b — golfer creates an account (#45). One test per acceptance criterion,
 * numbered as in docs/Backlog.md.
 *
 * AC3, AC4 and AC5 and the messages of AC2 are logic tests (auth-logic.js).
 * The page wiring (the toggle, the redirect to club setup, the busy button) is
 * checked by source text, which passes even if the wiring is broken, so the
 * browser check is what proves AC1 and AC6 end to end. AC7 (one golfer never
 * sees another's data) is a Firestore rules test in scripts/rules.test.js.
 * The last block covers the three small details the product owner asked for:
 * disabled while working, trimmed email, messages cleared on a mode switch.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateSignUp, signUpMessage, SIGNUP_MESSAGES } = require('../assets/auth-logic.js');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
const PAGE = read('index.html');
const AUTH = read('assets/auth.js');

test('US01b AC1: a new email and a password of 6 or more characters are accepted, and success goes to club setup', () => {
  assert.equal(validateSignUp('new.golfer@example.com', 'abcdef'), null); // exactly 6
  assert.equal(validateSignUp('new.golfer@example.com', 'a longer password'), null);
  // Wiring: auth.js creates the account (which signs the golfer in) and the page then opens club setup.
  assert.match(AUTH, /createUserWithEmailAndPassword\(auth,/);
  assert.match(PAGE, /result\.ok[\s\S]{0,80}window\.location\.href = 'club-setup\.html'/);
});

test('US01b AC2 (negative): an email that already has an account shows the sign-in-instead message and no sign-in happens', () => {
  assert.equal(signUpMessage('email-in-use'), 'That email already has an account. Sign in instead');
  assert.match(AUTH, /'auth\/email-already-in-use': 'email-in-use'/);
  // A refused sign-up never reaches the redirect: the page shows the message and re-enables the button.
  assert.match(PAGE, /setBusy\(false\);\s*showError\(signUpMessage\(result\.reason\)\)/);
});

test('US01b AC3 (negative): a password shorter than 6 characters is refused with its message', () => {
  assert.equal(validateSignUp('a@b.com', 'abcde'), 'Password must be at least 6 characters'); // 5
  assert.equal(validateSignUp('a@b.com', '1'), 'Password must be at least 6 characters');
  assert.equal(signUpMessage('weak-password'), 'Password must be at least 6 characters');
});

test('US01b AC4 (negative): something that is not an email is refused with its message', () => {
  for (const bad of ['bob', 'bob@', '@mail.com', 'bob@mail', 'bob smith@mail.com', 'bob@@mail.com']) {
    assert.equal(validateSignUp(bad, 'abcdef'), 'Enter a valid email', bad);
  }
  assert.equal(signUpMessage('invalid-email'), 'Enter a valid email');
});

test('US01b AC5 (negative): a blank email or a blank password is refused with its message', () => {
  assert.equal(validateSignUp('', 'abcdef'), 'Email and password are required');
  assert.equal(validateSignUp('a@b.com', ''), 'Email and password are required');
  assert.equal(validateSignUp('', ''), 'Email and password are required');
  assert.equal(validateSignUp('   ', 'abcdef'), 'Email and password are required'); // spaces only
  assert.equal(validateSignUp(undefined, undefined), 'Email and password are required');
});

test('US01b AC6: what is saved is saved under the signed-in account (checked in the browser, here by wiring)', () => {
  // The promise "there when I sign in again" rests on storage keyed by uid, not by session or device.
  for (const file of ['assets/profile.js', 'assets/rounds.js']) {
    assert.match(read(file), /users\/\$\{uid\}|'users'/, `${file} stores under users/{uid}`);
  }
  assert.doesNotMatch(PAGE + AUTH, /localStorage|sessionStorage/);
});

test('US01b AC7 (negative): one golfer never sees another (rules test in scripts/rules.test.js; here, reads are keyed by uid)', () => {
  assert.match(read('assets/rounds.js'), /getPastRounds\(uid\)/);
  assert.match(read('history.html'), /session\.uid/);
});

test('US01b: an unknown failure shows "can\'t reach the server", never a raw Firebase message', () => {
  assert.equal(signUpMessage('auth/internal-error'), SIGNUP_MESSAGES.unavailable);
  assert.equal(signUpMessage(undefined), SIGNUP_MESSAGES.unavailable);
  assert.match(AUTH, /\|\| 'unavailable'/);
});

test('US01b detail: the email is trimmed, so a space after autocomplete is not rejected', () => {
  assert.equal(validateSignUp('  bob@mail.com ', 'abcdef'), null);
  assert.match(PAGE, /emailInput\.value\.trim\(\)/);
  assert.match(AUTH, /createUserWithEmailAndPassword\(auth, email\.trim\(\)/);
});

test('US01b detail: the button is disabled while a request runs and a second submit is ignored', () => {
  assert.match(PAGE, /submitButton\.disabled = value/);
  assert.match(PAGE, /if \(busy\) return;/);
  // Busy is set before the request and cleared on every failure path (sign-up and sign-in).
  assert.match(PAGE, /setBusy\(true\);\s*const result = await signUp\(/);
  assert.match(PAGE, /setBusy\(true\);\s*const success = await signIn\(/);
  // Three paths clear it: sign-up and sign-in failures, and the password reset (US01c, #61).
  assert.equal((PAGE.match(/setBusy\(false\)/g) || []).length, 3);
});

test('US01b detail: switching between Sign in and Create account clears any message', () => {
  assert.match(PAGE, /function setMode\(createMode\) \{\s*creating = createMode;\s*clearError\(\);/);
  assert.match(PAGE, /modeToggle\.addEventListener\('click', \(\) => setMode\(!creating\)\)/);
});
