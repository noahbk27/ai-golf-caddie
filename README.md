# AI Golf Caddie

A mobile-first golf app that helps recreational golfers make better club and shot decisions on the course by suggesting appropriate shots based on distance and lie.

## How to run it

**What it is.** A phone-first web app that tells a recreational golfer which club to hit and what short-game shot to play, from their own club distances, the distance to the pin and the lie. It is decision support, not swing coaching.

**Live:** https://ai-golf-caddie-281e1.web.app runs on a real Firebase project (Authentication, Firestore, Hosting). Tap "Create account" to make your own account; your handicap, clubs and rounds are saved to it and are there whenever you sign in again. The live course list is Drumlins Country Club and Farmington Woods, and you find your course by searching the list: a name that matches nothing shows "Course not found" with a link to contact support. The steps below run a copy on your own machine against the Firebase emulators, which is what the tests use. Your data is stored in Firestore, not in the page; the browser keeps an offline copy of it so the app still works with no signal after one online visit. Only the web build works.

**1. You need**
- Git
- Node.js 22 or newer
- Java 21 or newer (the Firestore emulator needs it)
- Firebase CLI 15 or newer: `npm install -g firebase-tools` (no `firebase login` needed)

**2. Get the code and install**

```
git clone https://github.com/noahbk27/ai-golf-caddie.git
cd ai-golf-caddie
npm install
```

`npm install` runs once at the repo root. It takes about 2 minutes, and npm may print warnings about skipped install scripts, which are harmless.

**3. Secrets**

```
cp .env.example .env
```

(On Windows without Git Bash: `copy .env.example .env`.) No secrets are needed to run this project. The emulators use the demo project `demo-ai-golf-caddie`, so there is no key and no `firebase login`. `.env.example` lists every environment variable the code reads, and all are optional: `CHROME_PATH` (where Chrome is, for the browser tests), `SHOTS` and `GPS_SHOTS` (a folder for screenshots from some browser tests), `FIRESTORE_EMULATOR_HOST` (the emulator's address, set for you by the rules test) and `LOCALAPPDATA` (a standard Windows folder variable the browser tests use to find Chrome). Fill in only what you want, but nothing loads `.env` for you (there is no dotenv): set the variable in your shell instead (for example `set CHROME_PATH=C:\path\to\chrome.exe` on Windows). `.env` is in `.gitignore`.

The Firebase web config in `src/assets/firebase.js` (including the `apiKey`) is not a secret. A Firebase web API key only identifies the project; access to the data is controlled by `firestore.rules` and by Authentication. The only real secret is the service-account key the owner uses to publish courses (`scripts/upsert-courses.js --key`): it is kept outside the repo, `*admin*.json` is git-ignored, and it is never committed.

**4. Start it**

1. Start the emulators from the repo root: `npm run emulators` (Windows), or on macOS and Linux `firebase emulators:start --import=emulator-data --export-on-exit=emulator-data`. Both load and save the `emulator-data/` folder (see "Saved data" below). This takes about a minute. Wait until ports 9099 (Auth), 8080 (Firestore) and 5000 (Hosting) are listening.
2. In a second terminal, from the repo root, add the courses: `node scripts/seed-courses.js`. It adds Drumlins and Farmington Woods (the real courses, the same file the live site uses) and eight made-up placeholder courses (emulator only), and nothing else: no account and no clubs. It prints a few 'Warning, … hole N: scorecard … yards, tee to green on the map … yards' lines. These are expected. Scorecard yardage is measured along the fairway, so on doglegs the straight line from tee to green is shorter. On a hole with a big elevation change, the card may list a 'plays like' distance instead. The check only flags the difference for review. The app always uses the scorecard yards. The last line, 'Seeded 10 courses', means it worked. Safe to re-run, but it writes courses only when `courses/` is empty, so it does not update courses already in `emulator-data/`: if you saved the emulators before Farmington Woods was added (or before its hole shapes), stop them, delete `emulator-data/` and seed again to get the current courses (this deletes your local accounts and rounds). You only need it the first time: the courses, accounts, rounds and scores are saved (see below).
3. Open **http://127.0.0.1:5000** and tap "Create account" with any made-up email and a password of at least 6 characters. These accounts exist only on your machine's emulators. Then add three or four clubs on the club setup screen (for example a Driver, a 7 Iron and a Pitching Wedge, with the yardage you carry each) to get a first club recommendation, and pick Drumlins, Farmington Woods or a placeholder course to start a round.
4. Stop the emulators with `Ctrl+C` once in the first terminal, and wait for the prompt to come back (a few seconds; press it only once). This saves everything to the `emulator-data/` folder, and `npm run emulators` loads it at the next start, so your account and rounds are still there. On Windows the Firestore emulator's Java process used to stay behind and block the next start; `npm run emulators` now stops that leftover after Firebase exits, and says so ("Cleanup: stopped the leftover Firestore emulator").

If a port is already in use when you start, `npm run emulators` does not start. It lists each port with the process ID holding it. For a Firestore emulator left behind by an earlier crash it prints the command to stop it (`taskkill /pid <pid> /T /F`); run that yourself and start again. It never stops anything for you, and it leaves any other program on a port alone.

**Windows, macOS and Linux.** The project is built and tested on Windows. The runners that start the emulators (`npm run emulators`, `npm run test:rules`, `node scripts/smoke.js`) use `netstat`, PowerShell and `taskkill` only to find and stop a Firestore emulator that Firebase leaves behind on Windows; their port checks and the emulators themselves are the same on every system. The runners have not been tested on macOS or Linux, so on those systems start the emulators with the plain `firebase emulators:start` command in step 4.1 (stop with `Ctrl+C` and wait for the prompt, as in step 4.4), then seed and open the app as above, and run the logic tests with `cd src/test && npm test`. The browser tests (`test:reset`, `test:clubs`, `test:skip`, `test:map`, `test:offline`, `test:gps`, `test:shots`, `test:limit`, `test:stale`) are Windows only.

**Saved data.** The data lives in `emulator-data/` (ignored by git, local to your machine). It is written only when the emulators stop cleanly with `Ctrl+C`. If you close the window or kill the process, that run is not saved. To save while they are running, use `npm run emulators:save` in another terminal. To start again from nothing, stop the emulators, delete the `emulator-data/` folder and run `node scripts/seed-courses.js` again. `firebase emulators:start` on its own still starts empty and saves nothing. The folder holds the emulator's sign-in accounts with their passwords in plain text (made-up accounts). Don't share the folder, and don't force-add it to git (`git add -f`); the live site never uses it.

If the app shows old data after a restart, clear the site data for 127.0.0.1:5000. The browser keeps an offline copy of Firestore.

**Try it**

*An account.* The app starts with no accounts. Open http://127.0.0.1:5000, tap "Create account" and enter any made-up email and a password of at least 6 characters (these exist only on your machine's emulators). You land on club setup.

*Sample data.* The app starts with no courses until you run the seed in step 4.2 (`node scripts/seed-courses.js`): that loads Drumlins and Farmington Woods and eight placeholder courses, and nothing else. It creates no clubs, so add a few yourself on club setup, for example a Driver (240), a 7 Iron (150) and a Pitching Wedge (110), with the yards you carry each. Handicap is optional.

*A round.* From the dashboard start a round, pick **Drumlins**, and begin at hole 1. On the hole screen try, in this order:

1. **Tee shot**: the hole's yardage and the Tee lie are filled in; you get a club from your own clubs. **Next shot →** goes on to the approach.
2. **Approach shot**: enter a distance to the pin and pick the lie.
3. **Short game, within 30 yards**: tap on the map where the ball is to get a putt, bump & run, chip or pitch.
4. **Read the green**: slope arrows, the putting line and a speed.
5. Enter a score for the hole, then **Next hole →** (it asks to confirm if you skip) and **← Previous hole** to look back at the earlier hole.
6. **End round**, then open the round from the dashboard's history to see every hole's score.

*GPS without being on the course.* On the recommendation page, "Use my location" fills the distance to the middle of the green of the hole you are on, from the phone's GPS. To fake a position in Chrome: open DevTools (F12) → the three-dot menu → More tools → Sensors → Location → **Other…**, enter latitude `43.016864`, longitude `-76.106088` (near the hole 1 green) and accuracy `5`, then tap "Use my location". The distance fills in with "±5 yds"-style accuracy. Set the accuracy to something large, such as `50` (metres), and the weak-signal message appears instead, because the app fills nothing when the accuracy is worse than ±30 yards (an accuracy over about 28 m; the limit is `MAX_ACCURACY_YARDS` in `src/assets/geo.js`).

**5. Run the tests** (stop the emulators first: the smoke test needs those ports free, and the rules test refuses to start while they are up). Each command ends with its own pass or fail: the logic tests print their pass and fail counts, the rules test ends with "Script exited successfully (code 0)" and a "Cleanup" line, and the smoke test prints PASS lines ending with "emulators stopped, ports released". A non-zero exit code or a FAIL line means a failure.

| What | Command |
| --- | --- |
| Logic tests (Node's built-in runner; no install needed in `src/test`) | `cd src/test && npm test` |
| Firestore security rules | `npm run test:rules` from the repo root. It starts its own Firestore emulator, so it refuses to start (and stops nothing) while the emulators are running, and it cleans up after itself |
| Password reset in a real browser (Windows, needs Chrome and Node 22+) | `npm run test:reset` from the repo root. It starts its own plain emulators, so it refuses to start while the emulators are running |
| Club setup in a real browser, online and offline (Windows, needs Chrome and Node 22+) | `npm run test:clubs` from the repo root. It starts its own plain emulators, so it refuses to start while the emulators are running |
| Skipping holes in a real browser: Next hole and its confirm, Previous hole as a full hole screen, the skipped holes on Round complete, scoring a skipped hole later, and history listing every hole (Windows, needs Chrome and Node 22+) | `npm run test:skip` from the repo root. It starts its own plain emulators, so it refuses to start while the emulators are running |
| The short-game map in a real browser at 375 px: the traced maps of all 18 Drumlins and all 18 Farmington Woods holes (greens, bunkers, fairway, collar, water, the penalty drop), the legend and credit, no sideways scroll, offline after one visit, and the placeholder map elsewhere (Windows, needs Chrome and Node 22+) | `npm run test:map` from the repo root. It starts its own plain emulators, so it refuses to start while the emulators are running |
| The pages with the network off: the recommendation page, club setup, dashboard and short game still load and answer for a golfer with no saved handicap (Windows, needs Chrome and Node 22+) | `npm run test:offline` from the repo root. It starts its own plain emulators, so it refuses to start while the emulators are running |
| "Use my location" in a real browser at 375 px with Chrome's location override: a good fix, a weak one, far away, denied, no fix in 5 seconds, offline, an earlier hole, and the button's row layout (Windows, needs Chrome and Node 22+) | `npm run test:gps` from the repo root. It starts its own plain emulators, so it refuses to start while the emulators are running |
| Tee shot and Approach shot in a real browser at 375 px: the hole screen's buttons, the two versions of the recommendation page, Next shot → on tee results only, an earlier hole, and an unknown `?shot=` (Windows, needs Chrome and Node 22+) | `npm run test:shots` from the repo root. It starts its own plain emulators, so it refuses to start while the emulators are running |
| A page never waits forever (#121): with every Firestore request held and never answered, the hole screen shows from the cache, a page with nothing cached shows "Couldn't load. Tap to retry.", tapping it reloads, and End round says so too (Windows, needs Chrome and Node 22+) | `npm run test:limit` from the repo root. It starts its own plain emulators and refuses to start while yours are running |
| A page and its scripts from different builds fix themselves (#125): a page served as an old build reloads once and works, an old `build.js` does the same, and a page that stays mismatched reloads once and never loops (Windows, needs Chrome and Node 22+) | `npm run test:stale` from the repo root. It stamps `src/` for the run and removes the stamp, starts its own plain emulators and refuses to start while yours are running |
| That `npm run emulators` leaves nothing running after a stop (Windows, a few minutes) | `npm run test:emulators:cleanup` from the repo root |
| That the rules test leaves nothing running (Windows, about two minutes) | `npm run test:rules:cleanup` from the repo root |
| Course script: its checks and the promises it makes (no delete, courses only, no key printed) | `npm run test:scripts` from the repo root |
| Smoke test: the emulators start and Hosting serves the sign-in page | `node scripts/smoke.js` from the repo root |

**Diagnostics page.** `/debug.html` (not linked from the app) times the sign-in check, IndexedDB, and Firestore reads (offline cache, server, and a control with no cache) on whatever device opens it. Open it on a phone that hangs, signed in, and read the numbers. It was added for #121.

**6. Publish to the live project** (owner only)

- Deploy the rules first, then the site: `firebase deploy --only firestore:rules --project live`, then `firebase deploy --only hosting --project live`. That Hosting deploy stamps every local script, stylesheet and import with `?v=<build id>` first and removes the stamp afterwards (`scripts/stamp-version.js`, wired in `firebase.json`; #125), so the files in git never carry it. If a deploy is killed half way, run `node scripts/stamp-version.js unstamp`. The `live` alias is in `.firebaserc`; the default project is the demo one, so tests and emulators never touch the real project.
- Add or update courses in the live database from `scripts/courses-data.json`: `node scripts/upsert-courses.js --key "<path to key>" --project ai-golf-caddie-281e1`. That is a dry run that writes nothing. Add `--apply` to write. `<path to key>` is a service-account key file kept outside the repo; it is never committed (`*admin*.json` is git-ignored) and the script never prints it. The script only touches `courses/`, never deletes, and adds or updates by course id, so running it twice changes nothing.


## Who it's for

The recreational golfer who:
- Asks their friend what club to hit
- Regrets club and short-game decisions after the round
- Doesn't have a systematic decision-making process
- Plays matches where aggressive vs. conservative strategy matters
- Wants to improve their score through better decision-making, not just swing mechanics

They are not a pro. They play once or twice a week, use a rangefinder, and want something they can pull out between shots without a steep learning curve.

## What it does

**Built (live at https://ai-golf-caddie-281e1.web.app, and on the Firebase emulators for development)**
- **Club recommendation** (US04) — suggests a club from the distance to the pin, the lie (tee, fairway, rough, deep rough, sand) and the golfer's own saved club distances. It never suggests a club the golfer doesn't own. The hole screen has two buttons into it (US04d): **Tee shot** (the hole's scorecard yardage and the Tee lie) and **Approach shot** (a blank distance, the Fairway lie, no Tee option); a tee shot result offers **Next shot →** to the approach for the same hole. The lie factors are placeholders, not measured.
- **Short game guidance** (US05) — tap where the ball is on a bird's-eye map of the green's surroundings (fringe, fairway, rough, sand) to get a putt, bump & run, chip or pitch with a club and swing strength. The numbers are placeholders. On Drumlins and Farmington Woods the map is traced from OpenStreetMap screenshots, hole by hole (greens, bunkers, fairway, a collar round each green; shapes are approximate, © OpenStreetMap contributors); on Farmington Woods holes 2, 5, 6, 13 and 15 it also draws water, and a ball in the water gets "In the water: take a penalty drop." and water in the way counts as an obstacle. Any other course keeps a generic placeholder map.
- **Putting guidance** (US06) — ball position, slope arrows, putting line and soft/medium/firm speed. The slope is synthetic (derived from the course and hole number), not real green data.
- **Sign-in** (US01) — email and password through Firebase Authentication.
- **Create account** (US01b) — on the sign-in page, choose "Create account", enter an email and a password of at least 6 characters, and you land on club setup. Each account's handicap, clubs and rounds are saved to that account and are there the next time it signs in. On the live site (https://ai-golf-caddie-281e1.web.app) accounts are real and anyone can make one; on the emulators they live on this machine only.
- **Handicap and clubs** (US02) — a signed handicap with one decimal (negative is a plus handicap) and one carry yardage per club.
- **Start a round** (US03) — pick a course by name: the live list is Drumlins Country Club and Farmington Woods (white tees, par 72), each with its real par and yardage per hole. A name that matches nothing shows "Course not found" with a link to contact support; you cannot type in a course of your own. The eight made-up placeholder courses (Pine Hollow and others) exist only in the emulators.
- **Record score** (US08) — enter a score per hole and see the running score.
- **Next hole and Previous hole** (US08c) — **Next hole →** asks "Skip hole N with no score?" and moves on without recording a score; skipped holes add no strokes or par. **← Previous hole** opens the full hole screen of the earlier hole (club, short game, putting and score for that hole) without changing which hole is current. Nothing deletes a score or un-skips a hole.
- **Round complete** — when every hole is scored or skipped, the Round complete page lists the skipped holes, and you can score one from there.
- **Round history** (US08b) — rounds save when you tap End round. See your finished rounds, newest first, tap one for every hole on the course with its score (or a box to enter one, including skipped holes and holes before the start hole), fix a hole's score, or delete the round.

Distance to the pin and the hole are entered by hand, which keeps recommendations working offline. On a course with green coordinates (Drumlins and Farmington Woods), the recommendation page also has a **Use my location** button (US04c) that fills the distance to the middle of the green of the hole you are on, with its accuracy (for example "±8 yds"); you can still edit the number. It needs no signal, but it needs **Precise Location turned on for your browser** (iPhone: Settings → Privacy & Security → Location Services → your browser; Android: Settings → Location → your browser → Use precise location). Without it, or with a weak fix, worse than ±30 yards, the button fills nothing and asks you to enter the distance by hand. The scorecard yardage prefill is unchanged.

**Planned, not built**
- **Competitive match mode** (US07) — adjusts shot recommendations based on whether the golfer is up or down in the match
- **Shot learning** (US09) — learns from actual results to improve recommendations over time
- **Public summary page** (US10)

## Interviews and research

Two interviews with recreational golfers uncovered:

**Interview 01** — Relies on asking friends for club advice; lacks systematic decision-making; regrets short-game choices; feels anxious about putting.

**Interview 02** — Uses a rangefinder but misjudges carry distance; drops down a club off the fairway without a clear rationale; conflates shot selection with physical alignment.

Both identified decision-making — not swing mechanics — as the primary blocker to lower scores.

## Status

CP-M4 was due Nov 22 (`docs/02-prd.md` and `docs/03-architecture.md`) and the live URL, due Dec 11, is already up. The MVP slice (US01 to US05, US08, US06) is built and shipped through v1.7.5, with sign-in, password reset, round history, skipping a hole (US08c), the traced short-game maps for Drumlins and Farmington Woods, the "Use my location" GPS distance (US04c) and separate Tee shot and Approach shot buttons (US04d). v1.7.1 to v1.7.4 are field fixes after the owner's iPhone check: a wider distance field, pages that never wait forever, a diagnostics page, and version-stamped deploys. v1.7.5 tightens what the forms accept: the handicap, the score (a whole number from 1 to 20), the distance to the pin (1 to 700 yards) and the starting hole each show a message instead of saving or changing something silently. Tests cover the pure logic modules (recommendation, short game, putting, profile, rounds, scores, round history, hole skipping, the course data) and the Firestore security rules, and the real pages run in headless Chrome at 375 px against the emulators. The app is live at https://ai-golf-caddie-281e1.web.app ([issue #11](https://github.com/noahbk27/ai-golf-caddie/issues/11)); the live rules and the course script are tested, and the site was checked in a browser at 375 px including offline.

| Milestone | File | State |
| --- | --- | --- |
| CP-M1 | docs/01-concept-brief.md | done |
| W03 | docs/research/ | done |
| Lab 3 | docs/backlog.md | done |
| CP-M2 | docs/02-prd.md | done |
| CP-M3 | docs/03-architecture.md | done |
| CP-M4 | src/, src/test/, scripts/, docs/test-plan.md | MVP built; logic, script, rules and browser tests pass; test plan written |
| Live URL | https://ai-golf-caddie-281e1.web.app | live (#11); v1.7.5 (input checks for handicap, score, distance and starting hole, #132 to #135) is the latest shipped version; was due Dec 11 |


## Repository map

```
ai-golf-caddie/
├── README.md                 what it is, who it's for, status, how to run it
├── CLAUDE.md                 standing context for the agent
├── package.json              the npm scripts (emulators, seed, every test command)
├── firebase.json             emulator and Hosting config (Hosting serves src/)
├── .firebaserc               project aliases: demo (default, tests) and live
├── firestore.rules           deny by default; a user reaches only their own data
├── emulator-data/            saved emulator accounts and rounds (git-ignored, local only)
├── scripts/
│   ├── seed-courses.js       the course list in the emulators (no account, no clubs)
│   ├── local-courses.json    eight placeholder courses, local only, never published
│   ├── smoke.js              end-to-end check against the emulators
│   ├── run-emulators.js      npm run emulators: saves on Ctrl+C and stops the leftover Firestore emulator
│   ├── emulator-ports.js     port and process helpers shared by the runners
│   ├── emulators-runner.test.js  tests for the emulator runner
│   ├── upsert-courses.js     add or update courses in Firestore from courses-data.json (dry run by default)
│   ├── courses-lib.js        the script's checks and comparison (pure, tested)
│   ├── courses-data.json     the courses published live (Drumlins, Farmington Woods)
│   ├── courses.test.js       tests for the course script
│   ├── run-rules-tests.js    runs the rules tests and cleans up the emulator after them
│   ├── rules-runner-lib.js   the runner's helpers (pure, tested)
│   ├── rules-runner.test.js  tests for the runner's helpers and promises
│   ├── check-rules-cleanup.js  runs the real command and checks nothing is left (Windows)
│   ├── check-emulators-cleanup.js  the same check for npm run emulators (Windows)
│   ├── check-club-setup.js   browser check: club setup, online and offline (test:clubs)
│   ├── check-offline-recommend.js  browser check: pages with no signal (test:offline)
│   ├── check-password-reset.js  browser check: forgot password (test:reset)
│   ├── check-short-game-map.js  browser check: the traced short-game maps (test:map)
│   ├── check-skip-hole.js    browser check: skipping holes and history (test:skip)
│   ├── check-gps-distance.js browser check: Use my location with a location override (test:gps)
│   ├── check-shot-types.js   browser check: Tee shot and Approach shot (test:shots)
│   ├── check-load-limit.js   browser check: a page never waits forever (test:limit)
│   ├── check-stale-build.js  browser check: a mixed-build page reloads once (test:stale)
│   ├── stamp-version.js      stamps scripts and styles with a build id on deploy, and removes it
│   └── rules.test.js         Firestore rules tests
├── src/                      the prototype: plain HTML and JS, no build step
│   ├── *.html                one page per screen
│   ├── debug.html            diagnostics page (not linked from the app): sign-in, IndexedDB and Firestore timings
│   ├── assets/               modules the pages call; the main ones:
│   │   ├── recommend.js, shortgame.js, putting.js  the pure recommendation logic
│   │   ├── geo.js               GPS distance to the green (pure; the 30-yard accuracy limit)
│   │   ├── build.js             this script's build id; a page from another build reloads once
│   │   ├── auth.js, auth-logic.js  Firebase sign-in, and the pure sign-up and reset checks
│   │   ├── db.js                the Firestore instance, with offline persistence switched on
│   │   ├── profile.js, profile-logic.js  handicap and clubs, and the pure checks for them
│   │   ├── rounds.js, scores.js, round-logic.js  courses, rounds and scores, and the pure round rules
│   │   ├── hole-view.js         viewing an earlier hole (Previous hole)
│   │   ├── load-guard.js, limit-logic.js  a page never waits forever (#121)
│   │   ├── back.js              the back arrow
│   │   ├── styles.css           the one stylesheet
│   │   ├── firebase.js          the Firebase web config (public, not a secret)
│   │   ├── drumlins-holes.js    reference scorecard for Drumlins (rating, stroke index, tee)
│   │   └── farmington-holes.js  reference scorecard for Farmington Woods (white tees)
│   ├── README.md             the prototype's tech stack notes (not served by Hosting)
│   └── test/                 logic tests (node --test)
└── docs/
    ├── 01-concept-brief.md   CP-M1
    ├── 02-prd.md             CP-M2
    ├── 03-architecture.md    CP-M3 — stack, data model, decisions
    ├── backlog.md            stories, AC, MoSCoW, MVP slice
    ├── test-plan.md          every acceptance criterion beside the test that covers it (CP-M4)
    ├── todo.md               work in progress
    ├── changelog.md          completed items
    ├── design/               wireframes
    ├── research/             interview notes and API exploration
    └── decisions/            one short file per decision that could have gone the other way
```

## Key decisions (so far)

**Why personal sign-in and handicap setup?** Both golfers personalize their approach — one relies on recent club success (I1-#1), the other uses a rangefinder but misjudges distance (I2-#1). Storing handicap and one carry distance per club lets the system adapt to each golfer's actual carry distances and skill level.

**Why club recommendation before putting?** Both interviews reported regret about club selection and short-game decisions (I1-#2, I1-#3, I2-#2). Putting came up as hard (I1-#5), and it is in the MVP slice alongside club recommendation and short game. Club recommendation is built first because it comes up on nearly every hole, while putting comes up only once the ball is on the green. Club and approach decisions are the more frequent blocker, so they get built and tested first.

**Why focus on decision-making, not swing mechanics?** Both interviews framed their problems as "what club should I hit?" and "what shot should I play?" — not swing technique. I1-#3 and I2-#3 both mention outcomes tied to decisions, not mechanics. The system solves the decision problem first.

**Why competitive mode is Should, not Must?** Interview 01 plays matches and admits strategy changes when losing (I1-#4 "have to try risky shots"), but this is a niche use case. The MVP serves solo rounds first; match logic is an add-on for golfers who play competitively.