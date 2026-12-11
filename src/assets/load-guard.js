/**
 * Caddie — a page that cannot load says so (issue #121)
 *
 * Plain script, loaded before a page's module script. If the page has not called
 * pageReady() by PAGE_MS (9 s), or an uncaught error happens before it has, the
 * golfer sees "Couldn't load. Tap to retry." at the top instead of a blank page.
 * Tapping it runs the retry the page gave, or reloads the page. If the page
 * finishes loading late, pageReady() takes that message away; a message the page
 * itself raised (a failed End round, a bag that could not be read) stays. Needs limit-logic.js
 * (PAGE_MS, LOAD_MESSAGE) loaded first.
 */
(function () {
  var ready = false;
  var banner = null;
  var sticky = false;

  // `retry` is what a tap does (default: reload the page); `keep` makes the message survive pageReady().
  function showLoadFailure(message, retry, keep) {
    if (sticky && !keep) return; // the page's own message (a failed End round) is more specific than the watchdog's
    if (ready && !keep) return; // an already loaded page only reports a failure its own code raised
    var holder = document.querySelector('main') || document.body;
    if (!banner) {
      banner = document.createElement('button');
      banner.type = 'button';
      banner.className = 'load-failure';
      banner.setAttribute('role', 'alert');
      var head = holder.querySelector('.panel-head');
      if (head) head.after(banner); else holder.prepend(banner);
    }
    banner.textContent = message || LOAD_MESSAGE;
    banner.hidden = false;
    sticky = Boolean(keep);
    banner.onclick = function () {
      if (retry) { banner.hidden = true; sticky = false; retry(); } else window.location.reload();
    };
  }

  function pageReady() {
    ready = true;
    if (window.name === 'caddie-rebuilt') window.name = '';
    window.__pageReady = true; // for the browser check (npm run test:limit)
    if (banner && !sticky) banner.hidden = true;
  }

  // A page and its scripts from different builds (new HTML with an old script, or the reverse, after a deploy): reload once,
  // which fetches the page again, and only once (window.name remembers), so it can never loop (#125). "dev" is an unstamped checkout.
  var pageBuild = document.documentElement.getAttribute('data-build');
  var mixed = pageBuild && pageBuild !== 'dev' && window.BUILD_ID !== pageBuild;
  if (mixed && window.name !== 'caddie-rebuilt') {
    window.name = 'caddie-rebuilt';
    window.location.reload();
  }

  setTimeout(function () { if (!ready) showLoadFailure(); }, PAGE_MS);
  window.addEventListener('error', function () { if (!ready) showLoadFailure(); });
  window.addEventListener('unhandledrejection', function () { if (!ready) showLoadFailure(); });

  window.showLoadFailure = showLoadFailure;
  window.pageReady = pageReady;
})();
