/**
 * Caddie — course search and round state (US03)
 *
 * Same stand-in pattern as auth.js and profile.js: no backend or real
 * course database exists yet (CP-M3 is not started), so a small seed
 * catalog stands in for course search, and the active round lives in
 * localStorage, keyed per signed-in email. Swap this module, not the
 * pages, once a real course data source exists.
 */

const ROUND_PREFIX = 'caddie.round.';

const COURSE_CATALOG = [
  { id: 'pine-hollow', name: 'Pine Hollow Golf Club', holes: 18, par: 72, slope: 128 },
  { id: 'creekside-muni', name: 'Creekside Municipal Golf Course', holes: 18, par: 71, slope: 119 },
  { id: 'red-oak', name: 'Red Oak Country Club', holes: 18, par: 72, slope: 133 },
  { id: 'lakeview-links', name: 'Lakeview Golf Links', holes: 18, par: 70, slope: 124 },
  { id: 'stonebridge', name: 'Stonebridge Golf Club', holes: 9, par: 35, slope: 115 },
  { id: 'harbor-ridge', name: 'Harbor Ridge Golf Course', holes: 18, par: 72, slope: 131 },
  { id: 'meadowbrook', name: 'Meadowbrook Golf Club', holes: 9, par: 36, slope: 118 },
  { id: 'cedar-valley', name: 'Cedar Valley Golf Course', holes: 18, par: 71, slope: 127 },
];

function roundKey(email) {
  return ROUND_PREFIX + email.toLowerCase();
}

function searchCourses(query) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];
  return COURSE_CATALOG.filter((c) => c.name.toLowerCase().includes(trimmed));
}

function getCourseById(id) {
  return COURSE_CATALOG.find((c) => c.id === id) || null;
}

function startRound(email, courseId, startingHole) {
  const round = { courseId, currentHole: startingHole, startedAt: Date.now() };
  localStorage.setItem(roundKey(email), JSON.stringify(round));
  return round;
}

/** Returns the active round merged with its course, or null if none is in progress. */
function getActiveRound(email) {
  let round;
  try {
    round = JSON.parse(localStorage.getItem(roundKey(email)));
  } catch {
    round = null;
  }
  if (!round) return null;

  const course = getCourseById(round.courseId);
  if (!course) return null;

  return { ...round, course };
}

/** Moves to the next hole. No confirmation — just advances. Stays put past the last hole. */
function advanceHole(email) {
  const active = getActiveRound(email);
  if (!active) return null;

  const nextHole = Math.min(active.currentHole + 1, active.course.holes);
  const round = { courseId: active.courseId, currentHole: nextHole, startedAt: active.startedAt };
  localStorage.setItem(roundKey(email), JSON.stringify(round));
  return getActiveRound(email);
}

function endRound(email) {
  localStorage.removeItem(roundKey(email));
}
