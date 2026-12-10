# Golf Decision System

A mobile-first golf app that helps recreational golfers make better club and shot decisions on the course by suggesting appropriate shots based on distance, lie, and match conditions.

## Who it's for

The recreational golfer who:
- Asks their friend what club to hit
- Regrets club and short-game decisions after the round
- Doesn't have a systematic decision-making process
- Plays matches where aggressive vs. conservative strategy matters
- Wants to improve their score through better decision-making, not just swing mechanics

They are not a pro. They play once or twice a week, use a rangefinder, and want something they can pull out between shots without a steep learning curve.

## What it does

**Built (MVP slice, runs on the Firebase emulators)**
- **Club recommendation** (US04) — suggests a club from the distance to the pin, the lie (tee, fairway, rough, deep rough, sand) and the golfer's own saved club distances. It never suggests a club the golfer doesn't own. The lie factors are placeholders, not measured.
- **Short game guidance** (US05) — tap where the ball is on a bird's-eye map of the green's surroundings (fringe, fairway, rough, sand) to get a putt, bump & run, chip or pitch with a club and swing strength. The numbers are placeholders.
- **Putting guidance** (US06) — ball position, slope arrows, putting line and soft/medium/firm speed. The slope is synthetic (derived from the course and hole number), not real green data.
- **Sign-in** (US01) — email and password through Firebase Authentication.
- **Create account** (US01b) — on the sign-in page, choose "Create account", enter an email and a password of at least 6 characters, and you land on club setup. Each account's handicap, clubs and rounds are saved to that account and are there the next time it signs in. On the live site (https://ai-golf-caddie-281e1.web.app) accounts are real and anyone can make one; on the emulators they live on this machine only.
- **Handicap and clubs** (US02) — a signed handicap with one decimal (negative is a plus handicap) and one carry yardage per club.
- **Start a round** (US03) — pick a course from a seeded list (8 placeholder courses and Drumlins Country Club), or a free-text course.
- **Record score** (US08) — enter a score per hole and see the running score.
- **Round history** (US08b) — rounds save when you tap End round. See your finished rounds, newest first, tap one for the strokes on each hole, fix a hole's score, or delete the round.

Distance to the pin and the hole are entered by hand, which keeps recommendations working offline. There is no GPS.

**Planned, not built**
- **Competitive match mode** (US07) — adjusts shot recommendations based on whether the golfer is up or down in the match
- **Shot learning** (US09) — learns from actual results to improve recommendations over time
- **Public summary page** (US10)

## How to run it

**Live:** https://ai-golf-caddie-281e1.web.app runs on a real Firebase project (Authentication, Firestore, Hosting). Tap "Create account" to make your own account; your handicap, clubs and rounds are saved to it and are there whenever you sign in again. Only Drumlins Country Club is in the live course list, and "course not found" lets you type any other. The steps below run a copy on your own machine against the Firebase emulators, which is what the tests use. Nothing is stored in the browser. Only the web build works.

**1. Install first**
- Git
- Node.js 20 or newer
- Java 21 or newer (the Firestore emulator needs it)
- Firebase CLI 15 or newer: `npm install -g firebase-tools` (no `firebase login` needed)

**2. Get the code**

```
git clone https://github.com/noahbk27/ai-golf-caddie.git
cd ai-golf-caddie
```

**3. Start it**

1. `npm install` at the repo root (once).
2. Start the emulators from the repo root: `npm run emulators`. This takes about a minute. Wait until ports 9099 (Auth), 8080 (Firestore) and 5000 (Hosting) are listening.
3. In a second terminal, from the repo root, add the courses: `node scripts/seed-courses.js`. It adds Drumlins (the real course, the same list the live site uses) and eight made-up placeholder courses, and nothing else: no account and no clubs. Safe to re-run. You only need it the first time: the courses, accounts, rounds and scores are saved (see below).
4. Open **http://127.0.0.1:5000** and tap "Create account" with any made-up email and a password of at least 6 characters. These accounts exist only on your machine's emulators. Then add three or four clubs on the club setup screen (for example a Driver, a 7 Iron and a Pitching Wedge, with the yardage you carry each) to get a first club recommendation, and pick Drumlins or a placeholder course to start a round.
5. Stop the emulators with `Ctrl+C` once in the first terminal, and wait for the prompt to come back (a few seconds; press it only once). This saves everything to the `emulator-data/` folder, and `npm run emulators` loads it at the next start, so your account and rounds are still there. On Windows the Firestore emulator's Java process used to stay behind and block the next start; `npm run emulators` now stops that leftover after Firebase exits, and says so ("Cleanup: stopped the leftover Firestore emulator").

If a port is already in use when you start, `npm run emulators` does not start. It lists each port with the process ID holding it. For a Firestore emulator left behind by an earlier crash it prints the command to stop it (`taskkill /pid <pid> /T /F`); run that yourself and start again. It never stops anything for you, and it leaves any other program on a port alone.

**Saved data.** The data lives in `emulator-data/` (ignored by git, local to your machine). It is written only when the emulators stop cleanly with `Ctrl+C`. If you close the window or kill the process, that run is not saved. To save while they are running, use `npm run emulators:save` in another terminal. To start again from nothing, stop the emulators, delete the `emulator-data/` folder and run `node scripts/seed-courses.js` again. `firebase emulators:start` on its own still starts empty and saves nothing. The folder holds the emulator's sign-in accounts with their passwords in plain text (made-up accounts). Don't share the folder, and don't force-add it to git (`git add -f`); the live site never uses it.

If the app shows old data after a restart, clear the site data for 127.0.0.1:5000. The browser keeps an offline copy of Firestore.

**4. Run the tests** (stop the emulators first: the smoke test needs those ports free, and the rules test refuses to start while they are up)

| What | Command |
| --- | --- |
| Logic tests (Node's built-in runner, no install) | `cd src/test && npm test` |
| Firestore security rules | `npm run test:rules` from the repo root. It starts its own Firestore emulator, so it refuses to start (and stops nothing) while the emulators are running, and it cleans up after itself |
| Password reset in a real browser (Windows, needs Chrome and Node 22+) | `npm run test:reset` from the repo root. It starts its own plain emulators, so it refuses to start while the emulators are running |
| Club setup in a real browser, online and offline (Windows, needs Chrome and Node 22+) | `npm run test:clubs` from the repo root. It starts its own plain emulators, so it refuses to start while the emulators are running |
| Skipping a hole in a real browser: Next hole, the skipped list, scoring a hole later, history (Windows, needs Chrome and Node 22+) | `npm run test:skip` from the repo root. It starts its own plain emulators, so it refuses to start while the emulators are running |
| The short-game map in a real browser: Drumlins greens, bunkers and fairway, and the placeholder map elsewhere (Windows, needs Chrome and Node 22+) | `npm run test:map` from the repo root. It starts its own plain emulators, so it refuses to start while the emulators are running |
| That the rules test leaves nothing running (Windows, about two minutes) | `npm run test:rules:cleanup` from the repo root |
| Course script: its checks and the promises it makes (no delete, courses only, no key printed) | `npm run test:scripts` from the repo root |
| Smoke test: the emulators start and Hosting serves the sign-in page | `node scripts/smoke.js` from the repo root |

**5. Publish to the live project** (owner only)

- Deploy the rules first, then the site: `firebase deploy --only firestore:rules --project live`, then `firebase deploy --only hosting --project live`. The `live` alias is in `.firebaserc`; the default project is the demo one, so tests and emulators never touch the real project.
- Add or update courses in the live database from `scripts/courses-data.json`: `node scripts/upsert-courses.js --key "<path to key>" --project ai-golf-caddie-281e1`. That is a dry run that writes nothing. Add `--apply` to write. `<path to key>` is a service-account key file kept outside the repo; it is never committed (`*admin*.json` is git-ignored) and the script never prints it. The script only touches `courses/`, never deletes, and adds or updates by course id, so running it twice changes nothing.


## Interviews and research

Two interviews with recreational golfers uncovered:

**Interview 01** — Relies on asking friends for club advice; lacks systematic decision-making; regrets short-game choices; feels anxious about putting.

**Interview 02** — Uses a rangefinder but misjudges carry distance; drops down a club off the fairway without a clear rationale; conflates shot selection with physical alignment.

Both identified decision-making — not swing mechanics — as the primary blocker to lower scores.

## Status

CP-M4 is due Nov 29. The MVP slice (US01 to US05, US08, US06) is built and runs on the Firebase emulators. Tests cover the pure logic modules (recommendation, short game, putting, profile, rounds, scores, round history, Drumlins data) and the Firestore security rules. The app is live at https://ai-golf-caddie-281e1.web.app ([issue #11](https://github.com/noahbk27/ai-golf-caddie/issues/11)); the live rules and the course script are tested, and the site was checked in a browser at 375 px including offline.

| Milestone | File | State |
| --- | --- | --- |
| CP-M1 | docs/01-concept-brief.md | done |
| W03 | docs/research/ | done |
| Lab 3 | docs/Backlog.md | done |
| CP-M2 | docs/02-prd.md | done |
| CP-M3 | docs/03-architecture.md | done |
| CP-M4 | src/, src/test/, scripts/, docs/test-plan.md | MVP built; logic tests and rules tests pass; test plan written |
| Live URL | https://ai-golf-caddie-281e1.web.app | live (#11) |


## Repository map

```
golf-decision-system/
├── README.md                 what it is, who it's for, status, how to run it
├── CLAUDE.md                 standing context for the agent
├── firebase.json             emulator and Hosting config (Hosting serves src/)
├── firestore.rules           deny by default; a user reaches only their own data
├── scripts/
│   ├── seed-courses.js       the course list in the emulators (no account, no clubs)
│   ├── local-courses.json    eight placeholder courses, local only, never published
│   ├── smoke.js              end-to-end check against the emulators
│   ├── upsert-courses.js     add or update courses in Firestore from courses-data.json (dry run by default)
│   ├── courses-lib.js        the script's checks and comparison (pure, tested)
│   ├── courses-data.json     the courses published live (Drumlins, Farmington Woods)
│   ├── courses.test.js       tests for the course script
│   ├── run-rules-tests.js    runs the rules tests and cleans up the emulator after them
│   ├── rules-runner-lib.js   the runner's helpers (pure, tested)
│   ├── rules-runner.test.js  tests for the runner's helpers and promises
│   ├── check-rules-cleanup.js  runs the real command and checks nothing is left (Windows)
│   └── rules.test.js         Firestore rules tests
├── src/                      the prototype: plain HTML and JS, no build step
│   ├── *.html                one page per screen
│   ├── assets/               modules the pages call (recommend, shortgame, putting, ...)
│   └── test/                 logic tests (node --test)
└── docs/
    ├── 01-concept-brief.md   CP-M1
    ├── 02-prd.md             CP-M2
    ├── 03-architecture.md    CP-M3 — stack, data model, decisions
    ├── Backlog.md            stories, AC, MoSCoW, MVP slice
    ├── todo.md               work in progress
    ├── changelog.md          completed items
    ├── research/             interview notes and API exploration
    └── decisions/            one short file per decision that could have gone the other way
```

## Key decisions (so far)

**Why personal sign-in and handicap setup?** Both golfers personalize their approach — one relies on recent club success (I1-#1), the other uses a rangefinder but misjudges distance (I2-#1). Storing handicap and one carry distance per club lets the system adapt to each golfer's actual carry distances and skill level.

**Why club recommendation before putting?** Both interviews reported regret about club selection and short-game decisions (I1-#2, I1-#3, I2-#2). Putting came up as hard (I1-#5), and it is in the MVP slice alongside club recommendation and short game. Club recommendation is built first because it comes up on nearly every hole, while putting comes up only once the ball is on the green. Club and approach decisions are the more frequent blocker, so they get built and tested first.

**Why focus on decision-making, not swing mechanics?** Both interviews framed their problems as "what club should I hit?" and "what shot should I play?" — not swing technique. I1-#3 and I2-#3 both mention outcomes tied to decisions, not mechanics. The system solves the decision problem first.

**Why competitive mode is Should, not Must?** Interview 01 plays matches and admits strategy changes when losing (I1-#4 "have to try risky shots"), but this is a niche use case. The MVP serves solo rounds first; match logic is an add-on for golfers who play competitively.