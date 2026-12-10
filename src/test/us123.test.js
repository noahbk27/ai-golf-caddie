/**
 * Diagnostics page: wait for the sign-in, show the stored sign-in and the Firestore cache database (#123).
 * Source-text checks; the page itself was checked by hand on a phone (it needs a real device to mean anything).
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const DEBUG = fs.readFileSync(path.join(__dirname, '..', 'debug.html'), 'utf8');

test('#123 AC1: the sign-in check waits for the first auth event before saying not signed in', () => {
  assert.match(DEBUG, /onAuthStateChanged/);
  assert.match(DEBUG, /5000/);
});
test('#123 AC2: it reports the stored sign-in records', () => {
  assert.match(DEBUG, /AUTH_DB = 'firebaseLocal' \+ 'StorageDb'/);
  assert.match(DEBUG, /objectStore\(AUTH_STORE\)\.count\(\)/);
});
test('#123 AC3: the Firestore cache read does not need a sign-in, the server and control reads do', () => {
  const cache = DEBUG.slice(DEBUG.indexOf("step('fsCache'"), DEBUG.indexOf("step('fsServer'"));
  assert.ok(cache.includes('noFs();') && !cache.includes('needSignIn();'));
  assert.ok(DEBUG.slice(DEBUG.indexOf("step('fsServer'")).includes('needSignIn();'));
});
test('#123 AC4: the database list runs after the Firestore steps and names the Firestore cache database', () => {
  assert.ok(DEBUG.indexOf("step('idbList'") > DEBUG.indexOf("step('fsControl'"));
  assert.match(DEBUG, /Firestore cache database present/);
});

test('#123: the page script parses (a stray quote once broke it)', () => {
  const { execFileSync } = require('node:child_process');
  const os = require('node:os');
  const code = DEBUG.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dbg-')), 'debug-module.mjs');
  fs.writeFileSync(file, code);
  execFileSync(process.execPath, ['--check', file]); // throws on a syntax error
});
