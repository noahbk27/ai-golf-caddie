/**
 * Caddie — the back arrow (top left of every screen except sign-in and the dashboard)
 *
 * Takes the golfer to the screen they were just on. If they did not come from
 * another screen of this app (a bookmark, a link from outside) or came from
 * sign-in, there is nothing useful behind them, so it goes to the dashboard.
 * Pages include this as a plain script after </main>; the decision is pure
 * (backAction) so Node's test runner can check it through the export block.
 */

/**
 * 'back' to use the browser's history, or 'dashboard'. `referrer` is
 * document.referrer, `origin` is location.origin.
 */
function backAction(referrer, origin) {
  if (!referrer || !origin) return 'dashboard';
  let from;
  try { from = new URL(referrer); } catch { return 'dashboard'; }
  if (from.origin !== origin) return 'dashboard';
  const page = from.pathname.split('/').pop();
  if (page === '' || page === 'index.html') return 'dashboard'; // sign-in: going back there would only bounce
  return 'back';
}

if (typeof document !== 'undefined') {
  const main = document.querySelector('main');
  if (main) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'back-arrow';
    button.id = 'back-arrow';
    button.setAttribute('aria-label', 'Back');
    button.textContent = '←';
    button.addEventListener('click', () => {
      if (backAction(document.referrer, window.location.origin) === 'back' && window.history.length > 1) {
        window.history.back();
      } else {
        window.location.href = 'dashboard.html';
      }
    });
    main.insertBefore(button, main.firstChild);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { backAction };
}
