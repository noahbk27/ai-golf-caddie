#!/usr/bin/env node
/**
 * Version-stamps what Hosting serves (issue #125).
 *
 * Hosting caches every file for an hour, so a phone can hold new HTML with an
 * old script. Stamping adds `?v=<build id>` to every local script, stylesheet and
 * module import, so a new deploy asks for new addresses, and puts the same id in
 * each page (`data-build`) and in assets/build.js so a page can tell when it was
 * mixed with scripts from another build.
 *
 *   node scripts/stamp-version.js stamp     (firebase.json predeploy)
 *   node scripts/stamp-version.js unstamp   (firebase.json postdeploy; also safe to run by hand)
 *
 * Source files at rest never carry a stamp ("dev"), so git stays clean. Stamping
 * twice replaces the id; unstamping returns the files byte for byte. Only local
 * addresses (./x.js, ../x.js, assets/x.js, /assets/x.js) change; https:// ones never do.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');

// A quoted local address ending .js or .css, with an optional existing ?v=. Not https:, not //.
const LOCAL = /(["'])((?:\.{1,2}\/|\/)?(?:[\w.-]+\/)*[\w.-]+\.(?:js|css))(?:\?v=[\w.-]+)?\1/g;

function isLocal(address) { return !/^[a-z][a-z0-9+.-]*:/i.test(address) && !address.startsWith('//'); }

/** Puts ?v=id on every local .js/.css address in the text and sets data-build and BUILD_ID. */
function stampText(text, id) {
  return text
    .replace(LOCAL, (whole, quote, address) => (isLocal(address) ? `${quote}${address}?v=${id}${quote}` : whole))
    .replace(/data-build="[^"]*"/g, `data-build="${id}"`)
    .replace(/window\.BUILD_ID = '[^']*';/g, `window.BUILD_ID = '${id}';`);
}

/** The reverse: no ?v=, and the id back to "dev". */
function unstampText(text) {
  return text
    .replace(/(["'])((?:\.{1,2}\/|\/)?(?:[\w.-]+\/)*[\w.-]+\.(?:js|css))\?v=[\w.-]+\1/g, (whole, quote, address) => (isLocal(address) ? `${quote}${address}${quote}` : whole))
    .replace(/data-build="[^"]*"/g, 'data-build="dev"')
    .replace(/window\.BUILD_ID = '[^']*';/g, "window.BUILD_ID = 'dev';");
}

/** Every file Hosting serves that can hold addresses: src/*.html and src/assets/*.js (not tests). */
function stampableFiles() {
  const files = [];
  for (const f of fs.readdirSync(SRC)) if (f.endsWith('.html')) files.push(path.join(SRC, f));
  for (const f of fs.readdirSync(path.join(SRC, 'assets'))) if (f.endsWith('.js')) files.push(path.join(SRC, 'assets', f));
  return files;
}

function newBuildId(now = new Date()) {
  const stamp = now.toISOString().replace(/[-:T]/g, '').slice(0, 12); // 202612101805
  let hash = '';
  try { hash = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: SRC, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* not a git checkout */ }
  return hash ? `${stamp}-${hash}` : stamp;
}

function run(mode) {
  const id = mode === 'stamp' ? newBuildId() : 'dev';
  for (const file of stampableFiles()) {
    const before = fs.readFileSync(file, 'utf8');
    const after = mode === 'stamp' ? stampText(before, id) : unstampText(before);
    if (after !== before) fs.writeFileSync(file, after);
  }
  console.log(mode === 'stamp' ? `Stamped build ${id}` : 'Removed the build stamp');
}

module.exports = { stampText, unstampText, stampableFiles, newBuildId, LOCAL };

if (require.main === module) {
  const mode = process.argv[2];
  if (mode !== 'stamp' && mode !== 'unstamp') { console.error('Usage: node scripts/stamp-version.js stamp|unstamp'); process.exit(2); }
  run(mode);
}
