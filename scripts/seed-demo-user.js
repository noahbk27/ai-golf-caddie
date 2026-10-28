/**
 * Seeds the demo account into the Firebase Auth EMULATOR (issue #8).
 *
 * DEMO-ONLY: demo@caddie.app / birdie18 is a throwaway account for the
 * emulator, not a real password. It cannot exist anywhere else, because
 * this script only talks to localhost:9099.
 *
 * Run after the emulators are up, from the repo root:
 *   node scripts/seed-demo-user.js
 * Safe to run again: an existing account is left as is.
 */
const EMULATOR = 'http://127.0.0.1:9099';
const EMAIL = 'demo@caddie.app';
const PASSWORD = 'birdie18'; // demo-only, see header

async function main() {
  let res;
  try {
    res = await fetch(`${EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD, returnSecureToken: false }),
    });
  } catch {
    console.error('Auth emulator is not reachable on 9099. Start it first: firebase emulators:start');
    process.exit(1);
  }
  const body = await res.json();
  if (res.ok) {
    console.log(`Created demo user ${EMAIL} in the Auth emulator (demo-only).`);
  } else if (body.error && body.error.message === 'EMAIL_EXISTS') {
    console.log(`Demo user ${EMAIL} already exists; nothing to do.`);
  } else {
    console.error('Seeding failed:', JSON.stringify(body));
    process.exit(1);
  }
}

main();
