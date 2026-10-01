/**
 * Caddie — mock authentication (US01)
 *
 * No backend exists yet (architecture is CP-M3, not started), so this
 * stands in for a real auth service: one seeded account in localStorage,
 * a session flag, and a guard that protected pages call on load.
 *
 * Swap this module out, not the pages, once CP-M3 picks a real backend —
 * every page below only calls the functions exported here.
 */

const USERS_KEY = 'caddie.users';
const SESSION_KEY = 'caddie.session';

function seedUsers() {
  if (localStorage.getItem(USERS_KEY)) return;
  localStorage.setItem(
    USERS_KEY,
    JSON.stringify([{ email: 'demo@caddie.app', password: 'birdie18' }])
  );
}

function getUsers() {
  seedUsers();
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY)) || [];
  } catch {
    return [];
  }
}

/** Returns true and starts a session if the credentials match; false otherwise. */
function signIn(email, password) {
  const normalized = email.trim().toLowerCase();
  const match = getUsers().find(
    (u) => u.email.toLowerCase() === normalized && u.password === password
  );
  if (!match) return false;
  localStorage.setItem(SESSION_KEY, JSON.stringify({ email: match.email }));
  return true;
}

function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
}

function signOut() {
  localStorage.removeItem(SESSION_KEY);
  window.location.href = 'index.html';
}

/** Call at the top of any page that saves data. Redirects if signed out. */
function requireSession() {
  const session = getSession();
  if (!session) {
    window.location.href = 'index.html';
  }
  return session;
}

seedUsers();
