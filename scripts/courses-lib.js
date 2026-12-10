/**
 * Course data for the live database: the checks and the comparison behind
 * scripts/upsert-courses.js (issue #11).
 *
 * Pure: no network, no files, no globals read. It decides what a course
 * document may contain and which courses would be added, updated or left
 * alone. It has no way to describe a delete, so the script cannot ask for one.
 */

// The fields the app reads from a course document (see start-round.html, round-logic.js).
// holeTees and holeGreens (issue #75) are lists of { lat, lng }, one per hole, taken from
// OpenStreetMap (© OpenStreetMap contributors, ODbL). They are stored for the later GPS
// feature and for the distance warning below. Nothing derives holeYards from them: the
// scorecard yards are what the app shows.
//
// holeShapes (issue #78) are the ovals the short-game map draws for one hole: the green, its
// bunkers and the fairway near it, traced by hand-checked colour tracing of OpenStreetMap
// screenshots and approximate (see docs/test-plan.md). All sizes and offsets are yards. A hole may
// also list water ovals (issue #94), the ponds and streams the short-game map draws in blue.
const COURSE_FIELDS = ['name', 'holes', 'par', 'slope', 'holeYards', 'holePars', 'holeTees', 'holeGreens', 'holeShapes'];

// Limits for holeShapes, wide enough for a real green and a fairway strip, tight enough to catch a typo.
const SHAPE_LIMITS = { greenMin: 5, greenMax: 60, ovalMax: 80, offsetMax: 100, bunkersMax: 8, fairwayMax: 3, waterMax: 8 };

// How far the straight tee-to-green line may differ from the scorecard yards before a hole is listed.
const WARN_FRACTION = 0.10;
const EARTH_RADIUS_YARDS = 6371008.8 / 0.9144;

// A document id for courses/{id}: lowercase words joined by single hyphens. No slash,
// so an id can never point at a path outside courses/.
const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isInt = (n) => Number.isInteger(n);

/** Returns a list of problems with one course entry (empty list = fine). */
function validateCourse(course) {
  const problems = [];
  if (course === null || typeof course !== 'object' || Array.isArray(course)) return ['not an object'];

  const id = course.id;
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
    problems.push(`id "${id}" must be lowercase letters, digits and single hyphens`);
  }
  for (const key of Object.keys(course)) {
    if (key !== 'id' && !COURSE_FIELDS.includes(key)) problems.push(`unknown field "${key}"`);
  }
  if (typeof course.name !== 'string' || !course.name.trim()) problems.push('name is required');
  if (!isInt(course.holes) || course.holes < 1 || course.holes > 18) problems.push('holes must be a whole number from 1 to 18');
  if (!isInt(course.par) || course.par < 20 || course.par > 80) problems.push('par must be a whole number from 20 to 80');
  if (!isInt(course.slope) || course.slope < 55 || course.slope > 155) problems.push('slope must be a whole number from 55 to 155');

  if (course.holeYards !== undefined) {
    const y = course.holeYards;
    if (!Array.isArray(y) || y.length !== course.holes || !y.every((v) => isInt(v) && v > 0)) {
      problems.push('holeYards must list one positive whole number of yards per hole');
    }
  }
  if (course.holePars !== undefined) {
    const p = course.holePars;
    if (!Array.isArray(p) || p.length !== course.holes || !p.every((v) => isInt(v) && v >= 3 && v <= 6)) {
      problems.push('holePars must list one par from 3 to 6 per hole');
    } else if (isInt(course.par) && p.reduce((a, b) => a + b, 0) !== course.par) {
      problems.push('holePars must add up to par');
    }
  }
  for (const key of ['holeTees', 'holeGreens']) {
    if (course[key] !== undefined) problems.push(...pointProblems(key, course[key], course.holes));
  }
  if (course.holeShapes !== undefined) problems.push(...shapeProblems(course.holeShapes, course.holes));
  return problems;
}

// One oval: size across (width) and along its bearing (depth), rotation 0 up to under 180 degrees
// clockwise from north, and, unless it is the green itself, its offset east (x) and north (y) of the green centre.
function ovalProblems(where, oval, { isGreen }) {
  const L = SHAPE_LIMITS;
  if (oval === null || typeof oval !== 'object' || Array.isArray(oval)) return [`${where} must be an oval`];
  const keys = isGreen ? ['width', 'depth', 'rotation'] : ['x', 'y', 'width', 'depth', 'rotation'];
  const problems = Object.keys(oval).filter((k) => !keys.includes(k)).map((k) => `${where} has unknown key "${k}"`);
  const min = isGreen ? L.greenMin : 0;
  const max = isGreen ? L.greenMax : L.ovalMax;
  for (const k of ['width', 'depth']) {
    if (!isNumber(oval[k]) || oval[k] <= min || oval[k] > max) problems.push(`${where}: ${k} must be a number over ${min} and up to ${max} yards`);
  }
  if (!isNumber(oval.rotation) || oval.rotation < 0 || oval.rotation >= 180) problems.push(`${where}: rotation must be a number from 0 up to under 180`);
  if (!isGreen) {
    for (const k of ['x', 'y']) {
      if (!isNumber(oval[k]) || Math.abs(oval[k]) > L.offsetMax) problems.push(`${where}: ${k} must be a number from -${L.offsetMax} to ${L.offsetMax} yards`);
    }
  }
  return problems;
}

/** Problems with holeShapes: one { green, bunkers, fairway } per hole, and optionally water (issue #94). */
function shapeProblems(list, holes) {
  if (!Array.isArray(list) || list.length !== holes) return ['holeShapes must list one { green, bunkers, fairway } per hole'];
  const problems = [];
  list.forEach((shape, i) => {
    const where = `holeShapes hole ${i + 1}`;
    if (shape === null || typeof shape !== 'object' || Array.isArray(shape)) { problems.push(`${where} must be { green, bunkers, fairway }`); return; }
    for (const extra of Object.keys(shape).filter((k) => !['green', 'bunkers', 'fairway', 'water'].includes(k))) problems.push(`${where} has unknown key "${extra}"`);
    problems.push(...ovalProblems(`${where} green`, shape.green, { isGreen: true }));
    // water is optional (most holes have none); the others are required lists, as before
    const lists = [['bunkers', SHAPE_LIMITS.bunkersMax], ['fairway', SHAPE_LIMITS.fairwayMax]];
    if (shape.water !== undefined) lists.push(['water', SHAPE_LIMITS.waterMax]);
    for (const [key, max] of lists) {
      if (!Array.isArray(shape[key]) || shape[key].length > max) {
        problems.push(`${where}: ${key} must be a list of at most ${max} ovals`);
      } else {
        shape[key].forEach((oval, j) => problems.push(...ovalProblems(`${where} ${key} ${j + 1}`, oval, { isGreen: false })));
      }
    }
  });
  return problems;
}

const isNumber = (n) => typeof n === 'number' && Number.isFinite(n);

/** Problems with a list of { lat, lng } points, one per hole. */
function pointProblems(key, list, holes) {
  if (!Array.isArray(list) || list.length !== holes) return [`${key} must list one { lat, lng } per hole`];
  const problems = [];
  list.forEach((p, i) => {
    const where = `${key} hole ${i + 1}`;
    if (p === null || typeof p !== 'object' || Array.isArray(p)) {
      problems.push(`${where} must be { lat, lng }`);
      return;
    }
    for (const extra of Object.keys(p).filter((k) => k !== 'lat' && k !== 'lng')) problems.push(`${where} has unknown key "${extra}"`);
    if (!isNumber(p.lat) || p.lat < -90 || p.lat > 90) problems.push(`${where}: lat must be a number from -90 to 90`);
    if (!isNumber(p.lng) || p.lng < -180 || p.lng > 180) problems.push(`${where}: lng must be a number from -180 to 180`);
  });
  return problems;
}

/** Straight-line yards between two { lat, lng } points (haversine). */
function lineYards(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * EARTH_RADIUS_YARDS * Math.asin(Math.sqrt(h));
}

/**
 * Warnings, never errors: the holes whose straight tee-to-green line differs from the
 * scorecard yards by more than 10%. Scorecard yards follow the fairway, so doglegs read
 * short, and a steep hole can read either way; the owner reviews the list. Returns
 * [{ hole, card, line, percent, message }], empty when the course has no coordinates or
 * yards. It only reads; holeYards is never changed.
 */
function holeDistanceWarnings(course) {
  const { holeYards, holeTees, holeGreens } = course || {};
  if (![holeYards, holeTees, holeGreens].every(Array.isArray)) return [];
  const warnings = [];
  holeYards.forEach((card, i) => {
    if (!holeTees[i] || !holeGreens[i]) return;
    const line = Math.round(lineYards(holeTees[i], holeGreens[i]));
    const percent = Math.round((line / card - 1) * 100);
    if (Math.abs(line / card - 1) > WARN_FRACTION) {
      warnings.push({ hole: i + 1, card, line, percent, message: `hole ${i + 1}: scorecard ${card} yards, tee to green on the map ${line} yards (${percent > 0 ? '+' : ''}${percent}%)` });
    }
  });
  return warnings;
}

/** Returns a list of problems with a whole data file (empty list = fine). */
function validateFile(list) {
  if (!Array.isArray(list) || list.length === 0) return ['the data file must be a list with at least one course'];
  const problems = [];
  const seen = new Set();
  list.forEach((course, i) => {
    for (const p of validateCourse(course)) problems.push(`course ${i + 1}: ${p}`);
    if (course && typeof course.id === 'string') {
      if (seen.has(course.id)) problems.push(`course ${i + 1}: id "${course.id}" appears twice`);
      seen.add(course.id);
    }
  });
  return problems;
}

/** The fields that get written for a course: the known ones only, never the id. */
function toData(course) {
  const data = {};
  for (const key of COURSE_FIELDS) if (course[key] !== undefined) data[key] = course[key];
  return data;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Compares the data file with what is stored and says what would happen.
 * existing is {id: data}. Only courses in the file appear in the plan, each as
 * 'add', 'update' (with the names of the fields that differ) or 'unchanged'.
 * A stored course that is not in the file is not mentioned and is never removed.
 */
function planChanges(existing, courses) {
  return courses.map((course) => {
    const data = toData(course);
    const stored = existing[course.id];
    if (!stored) return { id: course.id, action: 'add', data, changed: Object.keys(data) };
    const changed = COURSE_FIELDS.filter((k) => !same(stored[k], data[k]));
    return { id: course.id, action: changed.length ? 'update' : 'unchanged', data, changed };
  });
}

/**
 * The local-only file (scripts/local-courses.json, issue #55) is an object { note, courses },
 * not a list, so the live upsert script refuses it. Returns { courses, problems }.
 */
function readLocalFile(obj) {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) return { courses: [], problems: ['the local file must be an object with a "courses" list'] };
  if (typeof obj.note !== 'string' || !/placeholder/i.test(obj.note)) return { courses: [], problems: ['the local file must carry a "note" saying it is placeholder data'] };
  const problems = validateFile(obj.courses);
  return { courses: problems.length ? [] : obj.courses, problems };
}

/** The courses to seed into the emulators: the live list first, then the local placeholders. An id in both is a problem. */
function seedList(live, local) {
  const ids = new Set(live.map((c) => c.id));
  const problems = local.filter((c) => ids.has(c.id)).map((c) => `id "${c.id}" is in both the live list and the local list`);
  return { courses: [...live, ...local], problems };
}

// One value as a Firestore REST typed value: text, a whole number, a decimal, a list, or a map of those.
// A list inside a list is refused (Firestore does not allow it). What a course may hold is decided by
// validateCourse, not here.
function restValue(key, value) {
  if (typeof value === 'string') return { stringValue: value };
  if (Number.isInteger(value)) return { integerValue: String(value) };
  if (isNumber(value)) return { doubleValue: value };
  if (Array.isArray(value)) {
    if (value.some(Array.isArray)) throw new Error(`cannot write ${key}: unsupported value`);
    return { arrayValue: { values: value.map((v) => restValue(key, v)) } };
  }
  if (value !== null && typeof value === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(value)) fields[k] = restValue(`${key}.${k}`, v);
    return { mapValue: { fields } };
  }
  throw new Error(`cannot write ${key}: unsupported value`);
}

/**
 * A course's data (see toData) as Firestore REST typed fields, which is how the emulator seed
 * writes. Supported: text, whole numbers, decimals, lists and maps of those (#75, #78).
 */
function toRestFields(data) {
  const fields = {};
  for (const [key, value] of Object.entries(data)) fields[key] = restValue(key, value);
  return fields;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { COURSE_FIELDS, ID_PATTERN, validateCourse, validateFile, toData, planChanges, readLocalFile, seedList, toRestFields, holeDistanceWarnings, lineYards, SHAPE_LIMITS };
}
