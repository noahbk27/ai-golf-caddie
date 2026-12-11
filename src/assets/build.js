/**
 * Caddie — which build this script belongs to (issue #125)
 *
 * "dev" in the repo. scripts/stamp-version.js sets the real id for a deploy and puts
 * the same id on every page (data-build), so load-guard.js can tell when a page and
 * its scripts come from different builds and reload once.
 */
window.BUILD_ID = 'dev';
