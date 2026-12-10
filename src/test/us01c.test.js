/**
 * US01c · Golfer resets a forgotten password (#61). Numbered as in
 * docs/backlog.md. The pure checks are unit-tested here and the page and
 * auth.js are checked in source text. AC1 to AC7 and the console and storage
 * half of AC8 are driven in a real browser by scripts/check-password-reset.js
 * (npm run test:reset); its red and green runs are in docs/test-plan.md.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateReset, resetMessage, RESET_MESSAGES, validateSignUp, signUpMessage } = require('../assets/auth-logic.js');

const ROOT = path.join(__dirname, '..', '..');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
const AUTH = read('src', 'assets', 'auth.js');
const PAGE = read('src', 'index.html');
const CODE = AUTH.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('US01c AC1: the success message is "Check your email" and a good address passes the check', () => {
  assert.equal(RESET_MESSAGES.sent, 'Check your email');
  assert.equal(validateReset('golfer@example.com'), null);
  assert.equal(validateReset('  golfer@example.com  '), null, 'a space added by autocomplete is ignored');
  assert.match(CODE, /await sendPasswordResetEmail\(auth, email\.trim\(\)\)/);
});

test('US01c AC2 (negative): an address with no account is reported as sent, the same as a real one', () => {
  const body = CODE.slice(CODE.indexOf('export async function requestPasswordReset'));
  assert.match(body, /auth\/user-not-found'\) return \{ ok: true \}/);
  assert.equal(RESET_MESSAGES.sent, 'Check your email');
});

test('US01c AC3 (negative): something that is not an email gives "Enter a valid email"', () => {
  for (const bad of ['not-an-email', 'a@b', '@example.com', 'a b@example.com', 'golfer@']) {
    assert.equal(validateReset(bad), 'Enter a valid email', bad);
  }
  assert.equal(validateReset('x@y.zz'), null);
});

test('US01c AC4 (negative): a blank email gives "Enter a valid email" too', () => {
  for (const blank of ['', '   ', null, undefined]) assert.equal(validateReset(blank), 'Enter a valid email');
});

test('US01c AC5 (negative): a network failure and any other error have their own messages', () => {
  assert.equal(resetMessage('network'), "Couldn't send the email. Check your connection and try again.");
  assert.equal(resetMessage('unavailable'), 'Something went wrong. Please try again in a moment.');
  assert.equal(resetMessage('anything-else'), 'Something went wrong. Please try again in a moment.');
  assert.equal(resetMessage(undefined), 'Something went wrong. Please try again in a moment.');
  assert.equal(resetMessage('invalid-email'), 'Enter a valid email');
  const body = CODE.slice(CODE.indexOf('export async function requestPasswordReset'));
  assert.match(body, /auth\/network-request-failed'\) return \{ ok: false, reason: 'network' \}/);
  assert.match(body, /return \{ ok: false, reason: 'unavailable' \}/);
});

test('US01c AC5 (negative): the form stays open and keeps the email after a failure', () => {
  const handler = PAGE.slice(PAGE.indexOf('if (resetting) {'), PAGE.indexOf('if (creating) {'));
  assert.match(handler, /setBusy\(false\)/);
  assert.match(handler, /showError\(resetMessage\(result\.reason\)\)/);
  assert.doesNotMatch(handler, /emailInput\.value = ''/);
});

test('US01c AC6 (negative): a second tap while a reset is sending is ignored', () => {
  const submit = PAGE.slice(PAGE.indexOf("form.addEventListener('submit'"));
  assert.ok(submit.indexOf('if (busy) return;') > -1 && submit.indexOf('if (busy) return;') < submit.indexOf('requestPasswordReset(email)'), 'busy is checked before the request');
  assert.ok(submit.indexOf('setBusy(true)') < submit.indexOf('await requestPasswordReset(email)'), 'the button is disabled before the request');
});

test('US01c AC7: the sign-in page has "Forgot password?" and the reset screen has "Back to sign in"', () => {
  assert.match(PAGE, /id="forgot-link">Forgot password\?</);
  assert.match(PAGE, /id="reset-back">Back to sign in</);
  assert.match(PAGE, /resetBack\.addEventListener\('click', \(\) => setMode\(false\)\)/);
});

test('US01c AC8 (negative): sign-in and sign-up logic are unchanged, and the reset path stores and logs nothing', () => {
  assert.equal(validateSignUp('a@b.co', 'abcdef'), null);
  assert.equal(validateSignUp('', 'abcdef'), 'Email and password are required');
  assert.equal(signUpMessage('email-in-use'), 'That email already has an account. Sign in instead');
  assert.equal(signUpMessage('x'), "Can't reach the server. Check your connection and try again");
  const body = CODE.slice(CODE.indexOf('export async function requestPasswordReset'), CODE.indexOf('export async function getSession') > -1 ? CODE.indexOf('export async function getSession') : undefined);
  assert.doesNotMatch(body, /console\.|localStorage|sessionStorage/);
  const reset = PAGE.slice(PAGE.indexOf('if (resetting) {'), PAGE.indexOf('if (creating) {'));
  assert.doesNotMatch(reset, /console\.|localStorage|sessionStorage/);
});

test('US01c: the three out-of-scope notes are on the backlog as low-priority notes', () => {
  const backlog = read('docs', 'backlog.md');
  assert.match(backlog, /Low priority note · A custom password-reset page/);
  assert.match(backlog, /Low priority note · A change-password screen for signed-in golfers/);
  assert.match(backlog, /Low priority note · A message of its own for "too many requests" on password reset/);
});
