/**
 * Caddie — viewing an earlier hole of the active round (US08c)
 *
 * The hole screen and every tool on it (Tee shot, Approach shot, Short game, Read the
 * green, Enter score) take an optional `?hole=N` in the page address. With it,
 * the page shows hole N, an earlier hole of the round the golfer skipped or
 * wants to look at again, and a marker says so; without it, or when N is not an
 * allowed hole, the page shows the current hole as always. The current hole
 * itself is worked out from the scores and skips (round-logic.js
 * roundProgress), so looking at an earlier hole never moves it.
 *
 * Pages load this as a plain script after round-logic.js, which provides
 * holeInView(). Node's test runner requires it through the export block.
 */

/** Which hole the page shows: { hole, earlier, current } for the active round (as getActiveRound returns it). */
function viewedHole(active) {
  const asked = new URLSearchParams(window.location.search).get('hole');
  return holeInView(active.startHole, active.currentHole, active.skippedHoles, asked);
}

/** The address of `page` for the hole in view: with ?hole=N for an earlier hole, plain for the current one. */
function holeUrl(page, view) {
  return view.earlier ? `${page}?hole=${view.hole}` : page;
}

/**
 * Which shot the recommendation page is for (US04d): 'approach' when the address has ?shot=approach,
 * 'tee' for no shot and for any other value. `search` is a query string such as window.location.search.
 */
function shotFromSearch(search) {
  return new URLSearchParams(search).get('shot') === 'approach' ? 'approach' : 'tee';
}

/** The shot the page in the browser is for. */
function shotType() {
  return shotFromSearch(window.location.search);
}

/**
 * The address of the recommendation page for the hole in view and a shot ('tee' or 'approach'):
 * the tee shot is the page as it always was, the approach shot adds ?shot=approach, and an earlier
 * hole keeps its ?hole=N either way.
 */
function shotUrl(view, shot) {
  if (shot !== 'approach') return holeUrl('recommend.html', view);
  return view.earlier ? `recommend.html?shot=approach&hole=${view.hole}` : 'recommend.html?shot=approach';
}

/**
 * Puts "Playing hole 2 · You were on hole 3" with a Back to hole 3 link under
 * the page header, when an earlier hole is in view. Safe to call again.
 */
function showEarlierMarker(view) {
  const old = document.getElementById('earlier-marker');
  if (old) old.remove();
  if (!view.earlier) return;
  const marker = document.createElement('p');
  marker.className = 'earlier-marker';
  marker.id = 'earlier-marker';
  const label = document.createElement('strong');
  label.textContent = `Playing hole ${view.hole}`;
  const back = document.createElement('a');
  back.className = 'back-link';
  back.id = 'back-to-current';
  back.href = 'round.html';
  back.textContent = `Back to hole ${view.current}`;
  marker.append(label, ` · You were on hole ${view.current} `, back);
  document.querySelector('.panel-head').after(marker);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { holeUrl, shotUrl, shotFromSearch };
}
