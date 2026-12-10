/**
 * Caddie — never wait forever on a read (issue #121)
 *
 * Pure: no network, no storage, no page. A read that does not answer must not
 * leave a page blank and silent (seen on an iPhone, where Firestore's IndexedDB
 * never answered). `withLimit` puts a time limit on a promise. `makeReader`
 * wraps a server read: if the server has not answered in `serverMs`, it reads
 * the offline cache instead (allowing `cacheMs` more), and if the cache has
 * nothing usable either it throws LoadTimeout, which the page shows as
 * "Couldn't load. Tap to retry." After one slow server read, later reads skip
 * the server for `slowForMs`, so a page's total wait stays about 8 seconds.
 *
 * Pages load this as a plain script before their module script; db.js and
 * auth.js use the functions as globals (the same way profile.js uses
 * profile-logic.js). Node's test runner requires it through the export block.
 */

const SERVER_MS = 6000; // the server gets this long...
const CACHE_MS = 2000; // ...then the cache this long: 8 seconds in all
const SLOW_FOR_MS = 30000; // after a slow server read, skip the server this long
const PAGE_MS = 9000; // a page not loaded by now says so (a little after the 8 s reads)
const END_ROUND_MS = 8000;

const LOAD_MESSAGE = "Couldn't load. Tap to retry.";
const END_ROUND_MESSAGE = "Couldn't end the round. Tap to retry.";

/** Thrown when something did not answer in time (or the cache had nothing usable). */
class LoadTimeout extends Error {
  constructor(message = LOAD_MESSAGE) {
    super(message);
    this.name = 'LoadTimeout';
  }
}

/** Resolves or rejects as `promise` does, or rejects with LoadTimeout after `ms`. */
function withLimit(promise, ms) {
  let timer;
  const timeout = new Promise((resolve, reject) => { timer = setTimeout(() => reject(new LoadTimeout()), ms); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Returns read(server, cache, usable): `server` and `cache` are functions that return a
 * promise (the server read and the offline-cache read of the same thing); `usable`
 * says whether a cache result can be shown (an empty cache result is not an answer).
 * An error from the server before the limit (permission denied, offline) is passed on as before.
 */
function makeReader({ serverMs = SERVER_MS, cacheMs = CACHE_MS, slowForMs = SLOW_FOR_MS, now = Date.now } = {}) {
  let slowAt = -Infinity;
  return async function read(server, cache, usable = () => true) {
    if (now() - slowAt >= slowForMs) {
      try {
        return await withLimit(server(), serverMs);
      } catch (err) {
        if (!(err instanceof LoadTimeout)) throw err;
        slowAt = now();
      }
    }
    let result;
    try {
      result = await withLimit(cache(), cacheMs);
    } catch {
      throw new LoadTimeout(); // the cache did not answer, or has nothing for this
    }
    if (!usable(result)) throw new LoadTimeout();
    return result;
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    withLimit, makeReader, LoadTimeout, LOAD_MESSAGE, END_ROUND_MESSAGE, SERVER_MS, CACHE_MS, SLOW_FOR_MS, PAGE_MS, END_ROUND_MS,
  };
}
