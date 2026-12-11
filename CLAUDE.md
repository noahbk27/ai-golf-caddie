# CLAUDE.md

## What this is

AI Golf Caddie (repo: ai-golf-caddie) — a phone-first app that tells a recreational golfer which club to hit and what short-game shot to play, based on *their own* club distances, the distance to the pin, and the lie. Decision support, not swing coaching. Capstone for IST300. Author: Noah Kallor.

## Who uses it

A recreational golfer: plays once or twice a week, uses a rangefinder, is not a pro. They pull out a phone between shots, get an answer, and put it away. If it takes more than 10 seconds or needs cell signal, they go back to asking a friend.

## Where the truth lives

Read these before changing anything. If a request contradicts them, say so rather than guessing.

| File | What it decides |
| --- | --- |
| `docs/02-prd.md` | Goals, non-goals, MVP slice, constraints (§5), golfer's path (§6) |
| `docs/03-architecture.md` | Stack, data model, how recommendations work, decisions, Nov 1 tripwire |
| `docs/backlog.md` | Stories US01–US10 with acceptance criteria (AC) |
| `docs/decisions/` | One file per decision that could have gone the other way |

**MVP slice, in order, and nothing else until all work:** US01 sign-in, US02 handicap and clubs, US03 start round and pick course, US04 club recommendation, US05 short game, US08 record score, US06 putting
Should: US07 match mode. Could: US09 shot learning, US10 public summary.
**Won't:** swing coaching, hole-by-hole strategy guides, real-time multiplayer, fitness tracking, integrations, voice, pro-tour comparison.

## Rules the code must follow

- **Pages call modules, never storage directly.** Swapping a module swaps the backend with no page changes.
- **Everything is keyed by the signed-in user.** Pages that save data check for a session on load and redirect to sign-in when signed out.
- **Recommendation logic is pure.** `recommendClub(clubs, distance, lie)` and `shortGameApproach()` take inputs and return a result. No network, no storage, no globals. This is what keeps them under 10 seconds and offline, and what makes the Dart port a translation.
- **Never suggest a club the golfer doesn't own.** Their saved distances are the source of truth (US04 negative AC).
- **Lie changes the answer.** Five lies only: tee, fairway, rough, deep rough, sand (`decisions/club-selection-own-rules.md`). Current placeholder lie factors: tee 1.0, fairway 1.0, rough 0.92, deep rough 0.85, sand 0.87. They're placeholders, so don't present output as accurate. The short game has its own lies: fringe, fairway, rough, sand, read from where the ball is tapped on the map. Rough adds distance there (factor 1.15) instead of costing it (`decisions/short-game-own-rules.md`).
- **Recommendations are computed, never stored.** Overrides aren't stored either.
- **Passwords:** Firebase Authentication holds them (since #8 and #11); the app never sees or stores one. Never write real passwords into seed data or tests. The emulators keep made-up accounts in the git-ignored `emulator-data/`.
- **Recommendation path has no network call.** Don't add one.
- **Phone-first:** every MVP screen works at 375 px with no horizontal scrolling.
- **Every screen has an empty state** ("Start a round first") **and every form has a defined error message**, as listed per story in the backlog. The one exception is short game and putting: they open in practice mode with no active round (a generic map and a placeholder slope) and never redirect, which is intended. The hole screen and enter score send the golfer to start a round. The recommendation page also opens with no round (typed distance, no scorecard prefill).
- **Firestore web offline persistence must be enabled explicitly** (off by default on web). A new device needs one online session to cache clubs.

## Conventions

- Commit messages say what was decided, not just what changed. "Update file" is never acceptable.
- Acceptance criteria come verbatim from `docs/backlog.md`. Tests map to them by story and AC number (e.g. "US04 AC2").
- Placeholder or synthetic data is labeled as such in code comments and in the UI.
- Docs are living: when behavior changes, update the doc and its change log in the same commit.

## Mistakes to avoid

Real ones from this project, each with the lesson.

- **Tests that never tap like a golfer (#57).** Tapping the next club right after Save lost the first club, and with no signal a save never finished. The unit tests were green. Lesson: a form is not done until a test drives the real page with quick taps, online and offline (`npm run test:clubs`).
- **Testing only the golfer who has everything saved (#65).** A golfer with clubs and no saved handicap saw a blank recommendation page offline, the one screen the product exists for. Lesson: test the first-time and empty-data paths with the network off (`npm run test:offline`).
- **Two spellings of one file name (#106).** `docs/Backlog.md` and `docs/backlog.md` were the same file on Windows and broke every link and test path on macOS and Linux. Lesson: use one exact, case-matched spelling in names and references, and rename with two `git mv` steps on Windows so git records the case change.

## Instructions for Claude

- **Ask before editing any file.** Every file, no exceptions — code, docs, research notes, everything. Propose the specific change and get a yes before writing it, not after. A task that clearly implies an edit ("fix this bug") is not itself permission for the edit — confirm the file and the change first.
- Project planning goes on the backlog in `docs/backlog.md`, grouped by user story or feature. New issues and bugs start here.
- `docs/todo.md` holds items moved from the backlog that we are working on NOW. Finish the todos before starting the next backlog item.
- We don't write code unless there is a GitHub issue for it.
- Each todo lands in GitHub as an issue, with the issue number tracing back to the item.
- Every issue is well-defined enough that a programmer of moderate ability can complete it trivially, and has **Acceptance Criteria** and **Definition of Done** sections a product manager could sign off.
- Label each issue with its backlog version and story (e.g. `v1.10.0`, `US04`).
- Do not wander off task. If you find a bug, feature, or enhancement idea while working, add it to the backlog and label it.
- Code in a dev branch for the issue; when done, create a pull request, merge pull request back to main.
- We test the code we write: unit and integration tests. An issue is not done until tests pass, the server runs, and the app runs without error.
- When you close an issue, review `docs/todo.md` and move completed items into `docs/changelog.md`.
- Start the next issue from main with a clean working directory.

## Running it

| Piece | Install (once) | Start | Test |
| --- | --- | --- | --- |
| Prototype (`src/`) | `npm install` at the repo root (once) | `npm run emulators`, then open http://127.0.0.1:5000 (the pages need the emulators; opening `src/index.html` from disk no longer works) | `cd src/test && npm test` (Node's built-in test runner, `node --test`) and `npm run test:scripts` from the repo root |
| Browser checks (Windows, Chrome, Node 22+) | none | each starts its own plain emulators and refuses to start while yours are running | `npm run test:map`, `test:clubs`, `test:offline`, `test:skip`, `test:reset`, `test:gps`, `test:shots`, `test:limit`, `test:stale` from the repo root |
| Flutter app (target, not started) | Flutter SDK, `flutter pub get` | `flutter run -d chrome` | `flutter analyze && flutter test` |
| Firebase emulators | Firebase CLI and Java, no login (project ID is `demo-ai-golf-caddie`) | `npm run emulators` (Hosting serves `src/` on 5000, Auth 9099, Firestore 8080; loads and saves `emulator-data/`; refuses to start, naming port and process ID, if a port is taken, and after `Ctrl+C` stops the leftover Firestore emulator Firebase leaves behind on Windows) | `node scripts/smoke.js` from the repo root |
| Firestore rules (`firestore.rules`) | `npm install` at the repo root (once) | loaded by the Firestore emulator | `npm run test:rules` from the repo root (starts its own Firestore emulator on 8080 and refuses to start, changing nothing, if the emulators are running; afterwards it stops the leftover Firestore emulator that Firebase leaves behind on Windows, and nothing else. `npm run test:rules:cleanup` proves that, in about two minutes) |

### Running the app (when asked to "run the app")

1. From the repo root, start the emulators in the background: `npm run emulators` (it loads the saved data in `emulator-data/` if there is any, and saves it again on a clean `Ctrl+C`). No `firebase login` is needed. Startup takes about a minute because Java and the Firestore emulator load first.
2. Wait until ports 9099 (Auth), 8080 (Firestore) and 5000 (Hosting) are all listening. Don't open the browser before then.
3. Add the courses in the emulators: `node scripts/seed-courses.js` (Drumlins and Farmington Woods from `scripts/courses-data.json`, the same list the live site uses, plus eight placeholder courses from `scripts/local-courses.json`; it creates no account and no clubs, is safe to re-run, writes courses only when `courses/` is empty (so it does not update courses already in `emulator-data/`), and leaves saved accounts and rounds alone). The data is kept in `emulator-data/`, so this is only needed the first time or after deleting that folder. Never wipe or reseed the emulators the user may be testing in: it deletes their rounds.
4. Open **http://127.0.0.1:5000**. Hosting serves `src/`.
5. There is no demo account. Tap "Create account" with a made-up email and a password of 6 or more characters, then add three or four clubs on the club setup screen. The browser keeps an offline copy of Firestore data between emulator restarts; if it disagrees with the freshly seeded emulator, clear the site data for 127.0.0.1:5000.
6. Tell the user the URL and that nothing was left running except the emulators. Stop them when asked or when finished: `Ctrl+C` in the terminal that started them. If you started them in the background, run `npm run emulators:save` first (a forced kill skips the save), then kill the whole process tree (on Windows, `taskkill /pid <pid> /T /F`) and confirm the three ports are free.

Sign-in (Firebase Authentication), handicap and clubs, courses, rounds and scores (Firestore) all run on the emulators since #8 to #10, so the app no longer works without them. Nothing is stored in localStorage any more.

`node scripts/smoke.js` needs those three ports free, so stop the emulators before running it.

Gotchas:

- Only web builds work today. The Android toolchain is not set up.
- Stop what you start: don't leave emulators or servers running when you finish.
- Never commit `.env` files or service-account keys.

## Open questions (don't resolve these by guessing)

- Where a real course database comes from (after MVP; for now two real courses, Drumlins and Farmington Woods, eight placeholders in the emulators; a name that matches nothing shows "Course not found" with a contact-support link, and you cannot type in a course of your own).
