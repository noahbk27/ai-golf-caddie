# Test plan — CP-M4

AI Golf Caddie · Noah Kallor · 2026-11-29 · GitHub issue #38

Each MVP acceptance criterion (AC) from `docs/backlog.md` beside the test that covers it, the negative cases, and what I chose not to cover. The AC text is shortened here; the backlog has the full wording.

## 1. How to run the tests

| What | Command | Result on 2026-11-29 |
| --- | --- | --- |
| Logic tests (Node's built-in runner) | `cd src/test && npm test` | 246 tests, 246 pass (2026-12-10, with #78: 27 new in `us78.test.js`, #82: 3 more, #85: 3 more, #88: 35 new in `us08c.test.js`) |
| Password reset in a real browser (`scripts/check-password-reset.js`, Windows, Chrome, Node 22+) | `npm run test:reset` from the repo root (starts its own plain emulators; refuses to start while any emulator port is busy) | 12 checks, 12 pass (2026-12-06, with #61); 4 of 12 on the old code |
| Offline recommendation and pages in a real browser (`scripts/check-offline-recommend.js`, Windows, Chrome, Node 22+) | `npm run test:offline` from the repo root (starts its own plain emulators; refuses to start while any emulator port is busy) | 15 checks; 15 pass in 18 of 20 runs (2026-12-08), the other 2 missed an AC2 time limit that was 2 s then and is 5 s now (see #65 below); red 5 of 15 on the code before. Right after a change to a file in `src/`, a few early runs can fail on stale caching (see #65). Owner decision, 2026-12-10: the flakiness is not investigated before submission (see section 6) |
| Club setup in a real browser (`scripts/check-club-setup.js`, Windows, Chrome, Node 22+) | `npm run test:clubs` from the repo root (starts its own plain emulators; refuses to start while any emulator port is busy) | 17 checks, 17 pass (2026-12-06, with #57); 8 of 17 on the old code |
| Short-game map in a real browser (`scripts/check-short-game-map.js`, Windows, Chrome, Node 22+) | `npm run test:map` from the repo root (starts its own plain emulators; refuses to start while any emulator port is busy) | 30 checks, 30 pass (2026-12-09, with #78): all 18 Drumlins holes, taps, Move pin, the placeholder course, no round, an unreadable round, and no signal |
| Skipping a hole in a real browser (`scripts/check-skip-hole.js`, Windows, Chrome, Node 22+) | `npm run test:skip` from the repo root (starts its own plain emulators; refuses to start while any emulator port is busy) | 25 checks, 25 pass (2026-12-10, #88) |
| Firestore security rules | `npm run test:rules` from the repo root (refuses to start while the emulators are running; since #50 it also stops the leftover emulator) | 16 tests, 16 pass (2026-12-07, with #65: 1 new) |
| Script tests (`scripts/courses.test.js`, `scripts/rules-runner.test.js`, `scripts/emulators-runner.test.js`) | `npm run test:scripts` from the repo root | 60 tests, 60 pass (2026-12-09, with #78: 5 new, 2 changed): 37 for the course script and course lists (5 new in #55, 10 in #75, 5 in #78), 11 for the rules runner, 12 for the emulators runner (#52). Not in the coverage report below, which only measures `src/assets/` |
| The rules test leaves nothing running (Windows) | `npm run test:rules:cleanup` from the repo root, about two minutes | 11 checks, 11 pass (2026-12-05); re-run after the #52 refactor, 11 pass (2026-12-06) |
| `npm run emulators` leaves nothing running (Windows) | `npm run test:emulators:cleanup` from the repo root, a few minutes | 14 checks, 14 pass (2026-12-06). Does not cover the save on `Ctrl+C` (AC1's stop and AC2): that was the owner's `Ctrl+C` test, passed 2026-12-06 (see the #52 section) |
| Coverage of the logic modules | `cd src/test && node --test --experimental-test-coverage *.test.js` | 100% of lines, 98.02% of branches (2026-12-05) |

The tests are in `src/test/` and `scripts/rules.test.js`, not a root `tests/` folder. The documented commands use those paths.

Coverage only measures the pure modules in `src/assets/` (recommend, shortgame, putting, profile-logic, round-logic, drumlins-holes, auth-logic). The modules that talk to Firebase (`auth.js`, `db.js`, `profile.js`, `rounds.js`, `scores.js`) are not unit-tested; see section 5.

## 2. What kind of check covers each AC

| Tag | Meaning | What it proves |
| --- | --- | --- |
| **L** | Logic test: calls a pure function and checks its answer | Fails if the logic is broken |
| **P** | Page-source test: checks the page's HTML or script text | The wiring is written. It still passes if the wiring is broken |
| **R** | Firestore rules test, run against the emulator | The access rule holds |
| **B** | Browser check: headless Chrome at 375 px against the emulators, 2026-11-29, done by a script that is not committed | It worked once, by hand. Not repeatable from the repo |
| **M** | Manual check by the owner, on a real phone or device, with no script and no saved output | It worked once for the owner. Not repeatable from the repo |

"Not covered" means there is no automated test and no browser check.

## 3. Acceptance criteria and their tests

Test names are quoted from the files. "US04b" is the club-selection rules story; its AC are the rule bullets in the backlog, numbered in order.

### US01 · Golfer signs in

| AC | Criterion | Test | Check |
| --- | --- | --- | --- |
| 1 | Registered email and correct password lands on the dashboard | None automated. Signed in as the demo account and reached the dashboard | B |
| 2 | Wrong password: stay on sign-in, see "Email or password is incorrect" (negative) | None automated. Saw "Email or password is incorrect" | B |
| 3 | Signed out, opening a page that saves data redirects to sign-in | Redirect: none automated; a signed-out visit to `dashboard.html` redirected to `index.html`. Data: `US01 AC3 (negative): signed-out cannot read users`, `...signed-out cannot write users` | B for the redirect, R for the data |

The rules tests in `scripts/rules.test.js` are labelled US01 AC1 to AC4 from issue #7. Those numbers do not match this backlog's US01 AC1 to AC3. They cover the access rule behind AC3 (and a user cannot read or write another user's data), not the sign-in page itself.

### US01b · Golfer creates an account (#45, added 2026-12-05)

Tests are in `src/test/us01b.test.js` and `scripts/rules.test.js`. The browser column is a headless Chrome check at 375 px against the emulators on 2026-12-05 (script not committed), using a made-up email created for the run.

| AC | Criterion | Test | Check |
| --- | --- | --- | --- |
| 1 | New email and a password of 6 or more characters creates the account, signs in and lands on club setup | `US01b AC1: a new email and a password of 6 or more characters are accepted, and success goes to club setup` (logic, plus the Firebase call and the redirect by source text). Browser: an account made from the sign-in page landed on `club-setup.html` with an empty bag, then a handicap and a 7 Iron were saved | L, P, B |
| 2 | Email that already has an account: stay, see "That email already has an account. Sign in instead" (negative) | `US01b AC2 (negative) ...` (message, the Firebase error code mapping, source text that a refusal re-enables the button). Browser: the demo email showed the message, stayed on the page and the button worked again | L, P, B |
| 3 | Password under 6 characters: no account, "Password must be at least 6 characters" (negative) | `US01b AC3 (negative) ...` (5 characters refused, 6 accepted). Browser: message shown and no request sent to Firebase | L, B |
| 4 | Not an email: no account, "Enter a valid email" (negative) | `US01b AC4 (negative) ...` (six malformed addresses). Browser: "bob" showed the message and sent no request | L, B |
| 5 | Blank email or password: no account, "Email and password are required" (negative) | `US01b AC5 (negative) ...` (blank, spaces only, undefined). Browser: both blank and blank password showed the message and sent no request | L, B |
| 6 | After creating an account and finishing a round, signing out and in again still shows my handicap, clubs and rounds | `US01b AC6 ...` only checks by source text that storage is keyed by uid and nothing uses `localStorage`. Browser: made an account, saved handicap 15.5 and a 7 Iron, ended a two-hole round, signed out, signed in again: all three were there. "Days or weeks later" was not tested; the data is in Firestore, and on the emulators it survives a restart only with #44 | P, B |
| 7 | One golfer never sees another's handicap, clubs or rounds (negative) | Rules test `US01b AC7 (negative): a new golfer with no data of their own reads none of another golfer's ...`; `US01b AC7 (negative)` checks the pages read by the signed-in uid. Browser: the demo golfer, signed in after the new golfer, saw no rounds, the empty state and their own handicap 14.0 | R, P, B |

Three small details were added to this story on 2026-12-05 and each has a test: the email is trimmed (`US01b detail: the email is trimmed ...`), the button is disabled while a request runs and a second submit is ignored (`US01b detail: the button is disabled ...`), and switching between Sign in and Create account clears the message (`US01b detail: switching between ...`). `US01b: an unknown failure shows "can't reach the server" ...` covers the one message the backlog does not list: a failure that is none of the known reasons shows that text, never Firebase's own wording. Browser: a tap that clicked the button twice, with spaces around the email, sent exactly one sign-up request and created the account; a sign-in error was gone after switching mode and back.

Not tested: a real phone, a slow or dropped connection during sign-up, and the live Firebase project (that is #11). The emulators accept any password of 6 or more characters; the live project's own password policy was not read.

### US01c · Golfer resets a forgotten password (#61, added 2026-12-06)

Firebase's `sendPasswordResetEmail` through `requestPasswordReset` in `auth.js`, with the form check and the messages in `auth-logic.js` (`validateReset`, `resetMessage`). "Forgot password?" on the sign-in page opens a reset screen on the same page. Unit and source tests are in `src/test/us01c.test.js`; the browser check is `scripts/check-password-reset.js` (`npm run test:reset`: Windows, Chrome, Node 22 or newer; plain emulators, never `emulator-data`; it reads the reset link from the Auth emulator's oobCodes endpoint because the emulator sends no email; exit 0 pass, 1 fail, 2 not run).

| AC | Criterion | Test | Tag |
| --- | --- | --- | --- |
| 1 | The account email gets a reset link and "Check your email" | `US01c AC1`; browser: "Check your email" shown, the emulator holds the link, the link sets a new password and that password signs in (the send is made in the AC6 step; AC1 reads its link) | L, B |
| 2 | An email with no account gets the same "Check your email" (negative) | `US01c AC2 (negative)` (`auth/user-not-found` reported as sent); browser: same message, no link made | L, B |
| 3 | Not an email: "Enter a valid email" (negative) | `US01c AC3 (negative)` (five malformed addresses); browser: message shown, no link made | L, B |
| 4 | Blank email: "Enter a valid email" (negative) | `US01c AC4 (negative)` (blank, spaces, null, undefined); browser: message shown, no link made | L, B |
| 5 | No signal and any other error: their own messages, the form stays open with the email in it (negative) | `US01c AC5 (negative)` (both messages, the two Firebase codes, the email not cleared); browser: Chrome offline gives "Couldn't send the email. Check your connection and try again."; an injected `TOO_MANY_ATTEMPTS_TRY_LATER` refusal gives "Something went wrong. Please try again in a moment."; the email is still in the field and the button is usable in both | L, B |
| 6 | Two quick taps send one link; the button is disabled while it runs (negative) | `US01c AC6 (negative)`; browser: disabled right after the first tap, exactly one link made | L, B |
| 7 | "Back to sign in" returns to sign-in; no horizontal scrolling at 375 px | `US01c AC7`; browser: the reset screen and the sign-in page both fit in 375 px, the title is "Sign in" again with the password field and "Forgot password?" back | L, B |
| 8 | Sign-in and sign-up unchanged; nothing stored or logged (negative) | `US01c AC8 (negative)` (sign-up checks unchanged, no `console`, `localStorage` or `sessionStorage` in the reset path); browser: sign-in with the new password and create account both work; no console error; none of the typed emails or passwords in the console, localStorage or sessionStorage | L, B |

**Red on the old code (2026-12-06): 4 of 12 passed.** Passing: emulators start, create account (AC8), the console and storage check (vacuous without the feature), cleanup. Failing: AC1 (no reset link), AC2 to AC7 (no "Forgot password?" to tap: `Cannot read properties of null (reading 'click')`).

**Green after the change: 12 of 12 passed**, run four times in a row, then nothing left running. Logic tests 164 pass (the 9 new ones, plus 1 changed: `US01b detail: the button is disabled ...` counts three `setBusy(false)` paths now, not two), script tests 45 pass, rules tests 15 pass, `npm run test:clubs` 17 of 17 still passes.

**Break tests.** 12 of 12 caught in a scratch copy, baseline 0 red (the first pass had a baseline of 2 because the copy lacked `.gitignore`; fixed and re-run): an unknown email treated as an error, a blank email accepted, a network failure shown as the general message, the network wording changed, the network code no longer mapped, the busy guard removed, the button not disabled during the reset, the email cleared after a failure, "Back to sign in" renamed, the success text changed, the reset path logging the email, the sign-up unavailable message changed. Two behavior breaks against the real browser check: the reset button never disabled went red on AC6 (`disabledAfterFirst=false, links made=2`); an unknown email treated as an error went red on AC2 (the "Check your email" never appeared). The first run of the first break also failed AC7, which was a flaw in the check, not the page: it tapped "Forgot password?" before the page had attached its handlers (they attach after Firebase restores the session). It now taps until the reset screen shows.

**Live check (2026-12-06, after the deploy).** The owner reset the password of their own account on the live site: the email arrived, the link let them choose a new password, and they signed in with it. They had checked that the Firebase "Password reset" template is on its default. Reported by the owner; I did not see the inbox.

**Not tested:** a real phone; a reset link opened in a browser (the check sets the new password with the emulator's REST call, which is what Firebase's page does).

### DEV · Back arrow on every screen except sign-in and the dashboard (added 2026-12-06, no issue: owner's small change)

Unit and source tests in `src/test/back-arrow.test.js` (5 tests; 169 logic tests in all): the pure `backAction` decision (previous app screen goes back; no referrer, another site, an unreadable referrer or sign-in goes to the dashboard), that eight pages load `assets/back.js` (nine until #72 removed the `edit-clubs.html` stub), compared against an explicit list of the ten pages after the page body and `index.html` and `dashboard.html` do not (negative), and the 44 px style and label. Checked by hand in headless Chrome at 375 px against the emulators (script not committed): no arrow on sign-in or the dashboard; arrow on club setup, history and start-round, each 44 by 44 px with no horizontal scrolling; club setup right after sign-up goes to the dashboard; history opened from the dashboard goes back to the dashboard; a screen opened directly goes to the dashboard; no console error. The look was checked on a screenshot. **Not tested:** the arrow on the hole, recommendation, short-game, putting and enter-score pages in a browser (the pages need an active round; covered by the source test only), a real phone, and the live site.

### US02 · Handicap and club distances

| AC | Criterion | Test | Check |
| --- | --- | --- | --- |
| 1 | Enter a handicap and add clubs from a list | `US02 AC1: the club catalog offers clubs to add and has no putter`; `parseHandicap reads a plain number to one decimal`; `parseHandicap treats +2.3 and -2.3 as the same plus handicap`; `parseHandicap caps at 54 and returns null for blank or junk`; `formatHandicap shows plus handicaps with a "+" and one decimal`. The bag page showed handicap 14.0 and 10 clubs; I did not add one | L, B (partly) |
| 2 | Tap a club and enter its distance in yards | `US02 AC2: a normal distance is accepted as whole yards`; `validateClubDistance rounds a decimal to the nearest whole yard`. Tapping a club was not exercised in the browser | L |
| 3 | Blank distance: club not saved, "Distance is required" (negative) | `US02 AC3: a blank distance is rejected with "Distance is required"`; `US02 AC3: a whitespace-only distance is rejected with "Distance is required"` | L |

Added with #132 (v1.7.5): the handicap field no longer wipes a saved handicap, rejects non-numbers and Infinity, and says when it caps at 54. The tests are in `src/test/profile.test.js`.

| AC | Criterion | Test | Check |
| --- | --- | --- | --- |
| 4 | Blank handicap: saved value kept, "Enter a handicap, or leave it unchanged" (negative) | `US02 AC4 (negative, #132): a blank handicap is rejected ...`; `US02 AC4 and AC5 (page, #132)` checks by source text that the page restores the saved value, returns and never saves | B (source text for the page) |
| 5 | Non-numeric, "Infinity", "1e3": nothing saved, "Enter a handicap as a number, like 14.2 or +2.3" (negative) | `US02 AC5 (negative, #132): non-numeric, Infinity and exponent input are rejected ...` | B |
| 6 | Over 54 (or plus 54): 54 saved and "Handicap can't be more than 54, so it was set to 54" | `US02 AC6 (#132): over 54 saves 54 and says so ...` (also caught that `+99` used to save as -99, because the cap ignored plus handicaps) | B |

### US03 · Start a round and select a course

| AC | Criterion | Test | Check |
| --- | --- | --- | --- |
| 1 | Search for a course by name and select it | `US03 AC1: searching by part of a name finds the course, ignoring case`; `US03 AC1: a shared word finds every matching course`. Searched "Drumlins" and selected it | L, B |
| 2 | Starting hole defaults to 1 and can be changed | `US03 AC2: with nothing scored, the round is on the hole it started at (default 1)`. The round began on hole 1; changing the starting hole was not exercised | L, B (partly) |
| 5 | A starting hole that is not a whole number from 1 to the course's holes: "Enter a hole from 1 to N", no round starts, nothing is clamped; blank means hole 1 (negative; #135, v1.7.5) | `US03 AC5 (negative, #135): ...`, `US03 AC5 (#135): blank means hole 1 ...` and `US03 AC5 (page, #135)` (source text: the page validates before `startRound` and no longer clamps) | L, P |
| 6 | Empty or whitespace course search: nothing listed, no not-found box, no round can start (negative; #136) | `US03 AC6 (negative, #136): an empty or whitespace search lists nothing ...` (`filterCourses` plus the page's `renderResults`, by source text) | L, P |
| 7 | A name matching nothing: "Course not found", no round starts; the golfer cannot type in a course of their own (negative; #136) | `US03 AC7 (negative, #136): ...` (by source text: one `startRound` call, behind `selectedCourse`, and no code that builds a course from typed text) | L, P |
| 3 | Start at hole 7, then hole 8 comes up with no confirmation | `US03 AC3: started at hole 7, after scoring hole 7 the round is on hole 8 with no confirmation step`; `the round never advances past the last hole`. After saving a score the round moved from hole 1 to hole 2 | L, B |
| 4 | Unknown course: "Course not found" with a way to contact support (negative) | `US03 AC4 (negative): an unknown course matches nothing, so the page shows "Course not found"`; `a blank search matches nothing`. The message and the contact-support link are not tested | L |

### US04 · Club recommendation

`src/test/us04.test.js` has one test per AC. `src/test/recommend.test.js` tests `recommendClub()` in depth.

| AC | Criterion | Test | Check |
| --- | --- | --- | --- |
| 1 | A recommended club is displayed | `US04 AC1: when I request a recommendation, the system displays a recommended club`; `US04 AC1: recommendClub picks the matching club on the fairway`. 150 yards from the fairway gave "7 Iron" | L, P, B |
| 2 | Missing information: asks "Distance to pin?" or "Are you in the fairway?" | `US04 AC2: with no distance or lie, it asks "Distance to pin?" or "Are you in the fairway?"`. With the distance cleared, the page showed "Distance to pin?" | P, B |
| 3 | Can select a different club from my bag | `US04 AC3: when I think a different club is better, I can select one from my bag`. The page listed 10 override clubs, all from the bag; I did not click one | P, B (partly) |
| 4 | Only recommends clubs I own (negative) | `US04 AC4 (negative): it only recommends clubs I actually own`; `US04b AC7: only ever recommends a club the golfer owns, in any lie and at any distance`; `US04b AC7: with 7 Iron removed from the bag, 155 yards does not recommend it`; `US04: recommendClub returns null for an empty bag` | L |
| 5 | Off the fairway, the lie changes the choice | `US04 AC5: off the fairway, the suggestion accounts for my lie`; `US04b AC3: each lie divides the distance by its own factor`; `US04b AC3: lie changes the pick, not just the distance` | L, B |
| 6 | A distance of 0, a negative, not a number or over 700 yards: "Enter a distance from 1 to 700 yards", no club (negative; #134, v1.7.5) | `US04 AC6 (negative, #134): 0, a negative, non-numeric or over 700 yards ...`; `US04 AC6 (#134): blank still asks "Distance to pin?" and 1 to 700 is accepted`; `US04 AC6 (page, #134)` checks by source text that the page validates before `recommendClub` and that `recommend.js` stays free of network and storage | L, P |

US04b rules, all logic tests in `recommend.test.js`: AC1 longer club with a lighter swing; AC2 25% of the gap (two tests); AC3 lie factors; AC4 driver only off the tee; AC5 7-iron cap in deep rough and distant sand (two tests); AC6 Sand Wedge within 50 yards, and the most-lofted club without one (two tests); AC7 owned clubs only; AC8 no club fits the lie, so no club and a reason.

### US05 · Short game guidance

`src/test/shortgame.test.js` numbers its tests to the backlog's eleven criteria. They test `shortGameApproach()`, `readSituation()` and `lieAtPoint()`.

| AC | Criterion | Test | Check |
| --- | --- | --- | --- |
| 1 | Bird's-eye view within 30 yards, labelled a placeholder | `US05 AC1: the 30-yard area around the pin fits the map`. The placeholder label is in the page text; not tested | L, B (partly) |
| 2 | Tap marks the ball and calculates the distance to the hole | `US05 AC2: the distance is read from the tapped ball to the pin`. A tap read "14 yards from the pin, in the fairway" | L, B |
| 3 | One shot, a club, a strength percent and a reason | Six tests, `US05 AC3: guidance is one shot with a club, a strength percent and a reason` and five more (nearest 5%, 5 to 100 bounds, each shot's club, Lob Wedge fallback, 10 and 20 yard cutoffs). The tap gave "Bump & run / Pitching Wedge · 15% power" | L, B |
| 4 | The lie changes the answer | `US05 AC4: from the fringe it is a putt, with the line in the reason`; `...from the sand it is the Sand Wedge`; `...rough adds distance, so the swing is lighter than from the fairway`; `...the lie is read from where the ball is tapped` | L |
| 5 | Uphill raises and downhill lowers the strength | `US05 AC5: uphill adds strength and downhill takes it off, by the size of the slope`; `...the green's slope along the line is read from the ball and pin` | L |
| 6 | Obstacle or short-sided pin gives a Pitch; plenty of green gives a Bump & run | Six tests under `US05 AC6`, including the precedence order | L |
| 7 | Move Pin, then a tap, moves the pin | `US05 AC7: a moved pin changes the distance`. The Move pin button and its wiring are not tested | L |
| 8 | On the fringe: a Putt without checking the bag (negative-ish edge) | `US05 AC8: a putt from the fringe is recommended even with an empty bag` | L |
| 9 | No Sand Wedge in the sand: the most-lofted club owned (negative) | `US05 AC9: with no Sand Wedge, sand gets the club with the most loft that is owned` | L |
| 10 | Tap outside 30 yards: clear message, no recommendation (negative) | `US05 AC10: a tap outside the 30-yard area reads as more than 30 yards`. The message on the page is not tested | L |
| 11 | Tap on the green: pointed to putting (negative) | `US05 AC11: a tap on the green reads as the green, not a short game lie`. The pointer to putting on the page is not tested | L |

### US06 · Putting guidance

`src/test/us06.test.js` has one test per AC (issue #36). Its header lists nine deliberate breaks, all caught.

| AC | Criterion | Test | Check |
| --- | --- | --- | --- |
| 1 | Bird's-eye view of the green | `US06 AC1: when I open the putting guidance feature, it displays a bird's-eye view of the green` | P, L |
| 2 | Tap marks the ball position | `US06 AC2: when I tap on the map where my ball is located, it marks my ball position`. A tap read "20 feet from the hole" | P, L, B |
| 3 | Arrows for slope direction and break | `US06 AC3: when the map displays, it shows arrows indicating the slope direction and where the ball will break`. The map showed 21 arrows | L, P, B |
| 4 | The putting line from the ball to the hole | `US06 AC4: when I look at the map, it shows the optimal putting line from my ball to the hole` | L, P |
| 5 | How hard to hit: Soft, Medium or Firm | `US06 AC5: when I view the recommendation, it displays how hard to hit the putt (soft, medium, firm)`. The page showed "Medium" | L, B |
| 6 | Tap again to move a wrongly placed ball (undo) | `US06 AC6 (undo): when I tap the ball marker, I can move it to the correct position`. After a second tap there was one marker and one line | P, L, B |

The slope is synthetic: it comes from a hash of the course and hole, not from real green data. The tests check how the slope is used, not that it describes a real green.

Practice mode (#137, v1.7.5): short game and putting open with no active round and never redirect; the hole screen and enter-score pages do (the recommendation page also opens with no round, with no scorecard prefill). Pinned by `US05 and US06 practice mode (#137)` in `src/test/us06.test.js`, by source text.

### US08 · Record score

| AC | Criterion | Test | Check |
| --- | --- | --- | --- |
| 1 | After a hole, the app prompts for the score | None automated. The score page loaded with the hole | B |
| 2 | Shows hole number, par, my score (opponent score only in match mode) | `#27 AC1: standing uses the real par of each hole scored`; `#27 AC2: a course without holePars keeps the proportional placeholder`; `#27 AC2: holePar is null with no pars, no course, or a hole out of range`. The page's "hole N · par P" line was not checked | L |
| 3 | Submitting records the score and updates the standing | `US08 AC7: standing totals strokes and tracks holes played`; `standing is zeroed out with no scores yet`; `#27 AC1: skipped holes only count the holes actually scored`. Saving a score was done in the browser ("5 strokes, 0 through 1 hole"). The write to Firestore is not unit-tested | L, B |
| 4 | 0 or a negative score: "Score must be at least 1" (negative; changed in #133, v1.7.5: a hole always takes a stroke, and picked-up or skipped holes use Next hole) | `US08 AC8 (negative, #133): 0 and a negative score are rejected with "Score must be at least 1"` | L |
| 10 | Blank, non-numeric or decimal score: "Enter your score as a whole number", decimals rejected not cut (negative; #133) | `US08 AC10 (negative, #133): blank, non-numeric and decimal scores are rejected ...` | L |
| 11 | Over 20: "Score can't be more than 20" (negative; #133) | `US08 AC11 (negative, #133): a score over 20 is rejected ...`; `US08 AC7 (#133)` checks 1 and 20 are accepted | L |
| 5 | A different score replaces the old one | `US08 AC9: a corrected score counts once in the standing`. The replacing write is not tested | L |

The scores tests are labelled US08 AC7, AC8 and AC9, which are the backlog's AC3, AC4 and AC5. The labels come from an earlier AC list and were not renumbered.

### US08b · View past rounds and scores (#42, added 2026-12-01)

Tests are in `src/test/us08b.test.js` and `scripts/rules.test.js`. The browser column is a headless Chrome check at 375 px against the emulators on 2026-12-01 (script not committed).

| AC | Criterion | Test | Check |
| --- | --- | --- | --- |
| 1 | Finished rounds listed newest first with date, course, holes, strokes, score against par | `US08b AC1: finished rounds are listed newest first ...`; `US08b AC1: score against par uses the real par of each hole ...`. Browser: one finished Drumlins round showed "Dec 1, 2026 · 3 holes, 12 (-1)" | L, B |
| 2 | Tapping a round shows the strokes for each hole | `US08b AC2: tapping a round shows the strokes for each hole played, in hole order` (logic, plus the page's click wiring by source text). Browser: holes 1 to 3 showed 5, 3, 4 with their pars | L, P, B |
| 3 | No finished round: "No finished rounds yet" and a link to start one (negative) | `US08b AC3 (negative) ...` (source text for the message and link). Browser: shown on a fresh account | P, B |
| 4 | A round in progress is not in the list (negative) | `US08b AC4 (negative): a round in progress is not in the finished list`. Browser: with a second round in progress the list still had one row | L, B |
| 5 | I see only my own rounds (negative) | Rules test `US08b AC5 (negative): user A can list their own finished rounds and scores but not user B's`; `US08b AC5 (negative)` checks `getPastRounds` reads only `users/{uid}/rounds` | R, P |
| 6 | Offline, rounds this device has already loaded still show | `US08b AC6` only checks the page makes no extra network call (source text). Browser: with the Firestore emulator port blocked, a reload still showed the round from the cache. This was not tested with a real offline device | P, B |
| 7 | 375 px, no sideways scroll | `US08b AC7` checks the viewport tag and text wrapping (source text). Browser: no horizontal overflow on the list, the round detail and the dashboard | P, B |

| 8 | Changing a hole's strokes replaces the old score; total and score against par update | `US08b AC8: changing a hole's strokes replaces the old score ...` (logic, plus the save call by source text); rules test `US08b AC8/AC10/AC12`. Browser: hole 2 changed from 3 to 6 gave "15 strokes, +2", and the list showed "15 (+2)" after a reload | L, P, R, B |
| 9 | A blank, decimal, 0, negative or over-20 edit shows its message (US08 AC8, AC10, AC11), old score kept (negative; messages changed in #133) | `US08b AC9 (negative, #133) ...` (`validateScore` on blank, spaces, `4.5`, `0`, `-1`, `21`; source text that validation comes before saving). Browser (`test:skip` AC12): a blank score shows "Enter your score as a whole number" and hole 17 stays 5 | L, P, B |
| 10 | Delete round and confirm removes the round and all its scores | `US08b AC10 ...` (source text of `deleteRound`: score documents, then the round); rules test `US08b AC8/AC10/AC12`. Browser: the round vanished at once and after a reload, and a query of all `scores` documents found none left over from it | P, R, B |
| 11 | Delete round, then Cancel keeps it (negative) | `US08b AC11 (negative) ...` (source text: Delete only shows the question, one call site of `deleteRound`). Browser: asked, cancelled, the round was still listed | P, B |
| 12 | Another golfer's round cannot be changed or deleted (negative) | Rules test `US08b AC8/AC10/AC12` (user A's set and delete on user B's round and scores refused; signed out refused); `US08b AC12 (negative)` checks the page builds no paths of its own | R, P |

Not tested: the delete is not atomic. It sends the score deletions and the round deletion together, so a failure part way could leave scores without a round, or the reverse. A signal loss mid-delete is not covered.

One caveat on the browser check: the first runs of the script lost scores. The cause was the script, not the app: it clicked Save before the page had attached its click handler. After waiting for the page to be ready, all scores saved every time.

### DEV · Live on Firebase Hosting (#11, added 2026-12-05)

Tests are in `src/test/us11.test.js` (source and file checks), `scripts/courses.test.js` (the course script) and `scripts/rules.test.js`. The browser column is a headless Chrome check at 375 px against the live site https://ai-golf-caddie-281e1.web.app on 2026-12-05 (script not committed), using made-up accounts that were deleted afterwards.

| AC | Criterion | Test | Check |
| --- | --- | --- | --- |
| 1 | On the live URL, create an account or sign in and reach the dashboard | `#11 AC1: on any address except localhost the app uses the real project, and the live alias exists`; `#11 AC1: the emulator is only wired up on localhost ...` (source text). Live: an account made on the live site (button clicked twice, one sign-up request) reached club setup; signing in again reached the dashboard | P, B |
| 2 | No password value, demo login or mock auth in the deployed files and sign-in page source (negative) | `#11 AC2 (negative): no demo login, password value or mock auth appears in any file Hosting serves` scans every file `src/` would publish; `... Hosting does not publish tests, scripts, config files or dotfiles`; `... no key file or key path is tracked, and the key pattern is ignored` (also checks the docs); `#11 AC2: the demo seed can only reach the emulators`. Live: 26 files deployed, equal to the 26 files in `src/` outside `test/`; `/test/...`, `/firebase.json`, `/assets/config.js` and `/scripts/...` returned 404; no demo login or key text in any served file | P, B |
| 3 | After one online sign-in, with no signal the recommendation screen and score saving still work | `#11 AC3: offline persistence is on ...` (source text). Live: with the browser's network switched off, "Get recommendation" still answered (7 Iron), the score page opened from the cache and saved a 3, and after going back online the round ended with 3 holes, so the offline score reached the server | P, B |
| 4 | Starting a round on the live app offers the published courses (Drumlins) | `#11 AC4: the course data file publishes Drumlins and Farmington Woods (the second since #91)` (it read "Drumlins only" before #91); `scripts/courses.test.js` (the script's checks, no delete, courses only). Live: searching "Drumlins" showed "Drumlins Country Club, 18 holes, par 70"; "Pine Hollow" showed nothing | P, B |
| 5 | Two accounts: one sees none of the other's handicap, clubs or rounds (negative) | `#11 AC5 (negative) ...` (the rule's text); rules tests `US01b AC7 (negative) ...` and `#11: a golfer can delete their own profile, clubs, rounds and scores, but not another golfer's`. Live: a second account saw 0 clubs, a blank handicap and no rounds while the first had a round. **Manual check by the owner, on a real phone (2026-12-09):** two accounts signed in on two devices on the live site, and neither saw the other's clubs or rounds. No script and no saved output. This closes the real-phone gap. Still open: a hostile client reading another golfer's path directly on the live project (backlog, low priority) | R, P, B, M |

**The course script, run against the Firestore emulator (20 checks, all passed).** A dry run wrote nothing; an update changed only the field that differed; `--apply` wrote 1; a re-run wrote 0; a deleted course was added back and no duplicate appeared; a course not in the file survived `--apply`; a fingerprint of all user data was identical before and after; and the script refused: no `--project`, `--emulator` without the emulator address or with a non-demo project, live mode with the emulator address set, no key, a missing key file, a demo project with a key, an unknown argument, and a data file with a bad id and an extra field. With a throwaway fake key for a different project (never a real key) it refused by project name and printed nothing from inside the file, and a file that is not a key was refused without being echoed. The real key was used only for a dry run, then one `--apply` that wrote `courses/drumlins`, then a second dry run that showed it unchanged. Each run printed only the project name and the course list.

**The first live run had three failures that were the script's, not the app's:** it clicked the first lie pill (Tee), so a Driver was recommended and the check expected a 7 Iron; that stopped the offline score step, so it was rerun after fixing the script, and all 13 steps passed. Both runs created and deleted their own accounts. Afterwards `firebase auth:export` showed 0 users in the live project.

Not tested: a real phone (the check is headless Chrome at 375 px); the offline case was the browser's own network switch, not a device in a tunnel; slow or flaky connections; the live project's password policy beyond a 13-character test password being accepted; and whether the Firebase API key should be limited to the site's address in the Google Cloud console (optional, the owner's call). Console: no errors while online; the only messages were Firestore's "could not reach backend" notices during the deliberately offline step.

Found and fixed in the same PR: `src/README.md` was inside the published folder, so `/README.md` served the stack notes, including the tool versions and local install paths (no secret in it). `**/*.md` is now in the Hosting ignore list (`#11 AC2: Hosting does not publish tests ...` checks it). After the redeploy, 25 files are published (the 26 above minus `README.md`), `/README.md` returns 404, and the other pages still return 200. The live browser run above was made before this change; only the ignore list changed after it, not any page or script.

### DEV · The rules test cleans up its emulator (#50, added 2026-12-05)

Tests are in `scripts/rules-runner.test.js` (the runner's helpers and promises, by logic and source text) and `scripts/check-rules-cleanup.js` (runs the real `npm run test:rules` on Windows and then looks at the ports and processes). The check is the proof; the source-text tests pass even if the runner misbehaves.

**Cause (observed, not guessed).** Watching the processes through a run: Firebase starts the Firestore emulator as two Java processes, a launcher and the server it starts. At the end it prints "Firestore Emulator has exited upon receiving signal: SIGINT", which ends the launcher only. On Windows that does not reach the server, which is left running with no parent, holding ports 8080 and 9150. It was still there 25 seconds later and, earlier in the day, over a minute later, so it is not a slow exit. This was seen on Windows 11, Node 24, Java 21 and Firebase CLI 15.x; it was not tried on another machine.

**The fix.** `npm run test:rules` now runs `scripts/run-rules-tests.js`. Before the run it refuses to start, changing nothing, if any port the run needs (8080, 9150, 4400, 4500) or a port of the golfer's own emulators (5000, 9099) is in use. After the run it waits up to five seconds for a clean exit, then stops what is still listening on 8080 or 9150 only if its command line is the Firestore emulator jar. The run's own exit code is kept, so a failing test still fails. Anything else on those ports is reported and left alone.

| AC | Criterion | Test | Check |
| --- | --- | --- | --- |
| 1 | A passing run leaves ports 8080 and 9099 free and no Firestore emulator `java.exe` | `#50 AC1/AC2: cleanup runs after the tests finish ...` (source text). Check: exit 0; 8080, 9150, 9099 and 5000 free; no emulator `java.exe`; the run printed "Cleanup: stopped the leftover Firestore emulator (pid ...) that Firebase's shutdown missed" | P, B |
| 2 | A failing run does too, and still fails (negative) | Same source test. Check: a test that throws on purpose gave exit 1 with its message shown, and afterwards the ports were free and no emulator `java.exe` was left | P, B |
| 3 | Two runs in a row, the second needs no manual kill (negative) | Check: the second run passed with no "Not started" and left nothing behind | B |
| 4 | With the golfer's emulators running, it refuses, names the ports and kills nothing (negative) | `#50 AC4: the refusal names every busy port and says nothing was stopped`; `#50 AC4: the runner checks the ports and refuses before it starts anything`; `the runner only stops a process ... whose command line is the Firestore emulator, and never itself`. Check with stand-ins on 8080, 9099 and 5000: exit 1, the three ports named, no emulator output, all three still listening. Also run once beside the real `firebase emulators:start`: it refused, named all six busy ports, and afterwards Hosting still answered 200, ports 5000, 8080 and 9099 were still up and the two Java processes were still the real emulator's | P, B |

**Results.** 28 script tests pass (11 new). The end-to-end check: 11 of 11 pass. The real-emulators run is a one-off, not in the check.

**Not tested:** other machines or operating systems (the cleanup is Windows only; elsewhere the runner waits, reports anything still listening and exits 1, which was not run); the golfer starting emulators in the middle of a rules run (the port check is at the start only); a very slow shutdown beyond the five-second wait (it is stopped by force, which is the point, but the emulator's own data is not needed).

### DEV · Stopping the emulators leaves no Firestore emulator running (#52, added 2026-12-06)

`npm run emulators` now runs `scripts/run-emulators.js`. The port and process helpers moved from the rules runner into `scripts/emulator-ports.js`, shared by both; `rules-runner-lib.js` gained `classifyBusy`, `startBlockedMessage`, `quoteArg` and `EMULATOR_START_ARGS`. Tags: P = page-source or file text, U = unit, B = real emulators on this machine, O = the owner's `Ctrl+C` test.

| AC | What it says | Test | Tag |
| --- | --- | --- | --- |
| 1 | After one `Ctrl+C` nothing listens on 5000, 8080, 9099, 9150 and no Firestore emulator java is left | Owner's `Ctrl+C` test, 2026-12-06, passed: one `Ctrl+C` printed `Cleanup: stopped the leftover Firestore emulator (pid 21548) that Firebase's shutdown missed.`, then ports 5000, 8080, 9099 and 9150 were free and no java process was running. Also the check (`npm run test:emulators:cleanup`): a start and stop through the wrapper, then the four ports free and no java; the wrapper reports the pid it stopped. A script cannot send `Ctrl+C`, so the stop is the end of `emulators:exec`, which leaves the same leftover. `#52 AC1/AC2: the wrapper ignores Ctrl+C ... and waits` is the source-text check of the Ctrl+C handling | B, P, O |
| 2 | The save on exit still writes `emulator-data/` and the restart imports it | `the default arguments load and save emulator-data/`; `#44: npm run emulators loads and saves emulator-data/`. The save itself: owner's `Ctrl+C` test, 2026-12-06, passed: after one `Ctrl+C` `emulator-data` held `auth_export` (`accounts.json`, `config.json`), `firestore_export` and the metadata file, and after the restart a new account signed in (private window) with its handicap 12 and 7 Iron at 150 | U, P, O |
| 3 | A leftover Firestore emulator makes the start refuse, naming its pid and the command to stop it; it is not stopped and nothing is asked (negative) | `#52 AC3: a Firestore emulator alone on 8080 and 9150 is a leftover ...`; `#52 AC3/AC5: the wrapper checks the ports and refuses before it starts anything, and asks nothing`. Check: a leftover made on purpose by running Firebase directly; the start exited 1, named the pid and `taskkill /pid <pid> /T /F`, finished with stdin closed, and the leftover was still running afterwards | U, P, B |
| 4 | A second start straight after a stop works with no manual kill | Owner's test: the restart straight after the stop started with no "port taken" and nothing killed by hand. Also the check: two runs in a row, the second exits 0 with no "Not started", nothing left | B |
| 5 | Any other program on a port is named by port and pid and never stopped (negative) | `#52 AC5: any other program on a port is named by port and pid, with no stop command`; `a Firestore-looking jar on a port that is not 8080 or 9150 is "other", and so is an unknown owner`; `emulators that are already running are not offered as something to kill`; `the wrapper has no way to stop a process before the start`. Check with stand-ins on 5000 and 8080: exit 1, both named with a pid and "not a Firestore emulator", no stop command, both still listening | U, P, B |

**Results (2026-12-06).** 40 script tests pass (12 new, one of them for the seed script's "Start them first" wording, which now names `npm run emulators`), 138 logic tests and 15 rules tests pass. The end-to-end check: 14 of 14. The #50 check re-run after the refactor: 11 of 11.

**Break tests.** Behavior: with the cleanup removed after the run, AC1 and AC4 went red (4 checks) and the rest stayed green; with the refusal also stopping the leftover first, the AC3 "did not stop the leftover" check went red (the check then stopped early on its own teardown, which was already gone). Unit: 15 of 15 caught from a baseline of 0 red (running emulators classed as leftover; leftover not limited to 8080 and 9150; stop command dropped; the message asking a question; unknown owner dropped; `quoteArg` never quoting; the export flag dropped; Ctrl+C no longer ignored; the refusal not exiting; the wrapper gaining a kill; the wrapper signalling Firebase itself; the wrapper asking for input; `npm run emulators` pointing back at Firebase directly; the new test file left out of `test:scripts`; a second `taskkill` in the shared cleanup).

**Owner's `Ctrl+C` test (2026-12-06).** Passed for AC1, AC2 and AC4 as above, with a made-up account instead of the demo one: the first seed was run before the emulators were ready and failed ("Emulators are not reachable on 9099 and 8080"), so the demo user and courses did not exist and `demo@caddie.app` was refused; that was the timing, not a bug. After the restart the seed ran and printed "Created demo user", "Seeded the demo bag (10 clubs, handicap 14)" and "Seeded 9 courses". The final `Ctrl+C`, pressed once after checking the bag, completed the export and printed `Cleanup: stopped the leftover Firestore emulator (pid 18640) that Firebase's shutdown missed.` **Not reported:** whether the demo sign-in then worked. The unexplained demo sign-in failure after the #44 test is still open (low-priority backlog note).

**Observed, not fixed (logged as a low-priority backlog note):** the PowerShell prompt came back in the middle of the shutdown output, before the export finished and before the Cleanup line, so the terminal looked ready while Firebase was still saving.

**Not tested:** other operating systems (the cleanup is Windows only); a window closed or a process tree killed (skips the save and the cleanup, by design); a failure partway through the cleanup other than "something else holds the port".

### M · Owner's field check at Drumlins on a real phone (2026-12-10, #127)

**What was checked.** The owner tested the live site at Drumlins on an iPhone (iOS 27.2.1, Safari) on 2026-12-10 and reported that everything worked:

| What the owner exercised | Story | Check |
| --- | --- | --- |
| Use my location, on the tees and on the fairways | US04c (#40) | M |
| Tee shot and Approach shot, from the hole screen | US04d (#115) | M |
| The short-game map | US05b (#78) | M |
| Skipping a hole, then Previous hole | US08c (#88) | M |
| End round | US08 | M |

**What this proves.** The features worked once on a real iPhone, on the live site, at the course, which the headless Chrome checks cannot show.

**What it does not prove.** Nothing was recorded beyond "worked": no GPS accuracies, distances, hole numbers, timings, or which holes had the map tried. It is not repeatable from the repo, and no script or output is saved. Not checked on a real phone: Android, a weak or dropped signal on the course, and a first-ever sign-in on a fresh phone.

### M · Owner's fresh-machine check of the README (2026-12-10, #129)

**What was checked.** The owner followed the README from scratch on a separate Windows computer on 2026-12-10: install, `npm run emulators`, `node scripts/seed-courses.js`, and creating an account and signing in at 127.0.0.1:5000. Everything worked.

| What the owner exercised | Check |
| --- | --- |
| The README's install steps on a machine that had never run the project | M |
| `npm run emulators`, then the course seed | M |
| Signing in at http://127.0.0.1:5000 | M |

**What this proves.** The README's first four steps are enough for someone with nothing set up, on Windows.

**What it does not prove.** Nothing was recorded beyond "worked": no versions of Node, Java or the Firebase CLI, no timings, no output saved. The tests (step 5), the "Try it" section, macOS and Linux were not exercised, and it is not repeatable from the repo.

## 4. Negative cases

| Story | Negative case | Test |
| --- | --- | --- |
| US01 | Wrong password | Browser check only |
| US01 | Signed out cannot read or write `users`; user A cannot read or write user B; nobody writes `courses`; signed out cannot read `courses`; paths outside `users` and `courses` are denied | Rules tests, including `tripwire: a loosened ruleset (allow read, write: if true) makes the negative cases succeed` |
| US01b | Email already in use; password too short; not an email; blank email or password; a new golfer reading another golfer's data | `us01b.test.js`, and the US01b rules test in `scripts/rules.test.js` |
| #50 | The rules test leaving the emulator running after a pass or a failure; a second run needing a manual kill; starting beside, or stopping, the golfer's own emulators | `rules-runner.test.js` and `check-rules-cleanup.js` |
| #11 | Demo login or password value in a served file; tests or config published; a key or key path committed; the course script deleting, writing outside `courses/`, or mixing emulator and live; another account's data; deleting another golfer's data | `us11.test.js`, `courses.test.js`, and the `#11` and `US01b AC7` tests in `scripts/rules.test.js` |
| US02 | Blank, whitespace-only, non-numeric, zero and negative club distance | `profile.test.js` |
| US03 | Unknown course; blank search; hole out of range | `rounds.test.js` |
| US04 | Club not in the bag; empty bag; no club fits the lie | `us04.test.js`, `recommend.test.js` |
| US05 | No Sand Wedge; tap outside 30 yards; tap on the green; empty bag; no Gap Wedge | `shortgame.test.js` |
| US06 | The backlog has no negative AC for putting | Not applicable |
| US08 | Negative, blank and non-numeric score | `scores.test.js` |
| US08b | No finished rounds; a round in progress left out; another golfer's rounds; a negative or blank edit; Cancel on delete; another golfer's round edited or deleted | `us08b.test.js`, and the two US08b rules tests in `scripts/rules.test.js` |

### DEV · Seed courses only (#55, added 2026-12-06)

The seed script no longer creates the demo account or its bag. `scripts/seed-courses.js` replaces `scripts/seed-demo-user.js`: it reads `scripts/courses-data.json` (Drumlins, the live list) and the new local-only `scripts/local-courses.json` (eight placeholder courses, an object with a note, so `upsert-courses.js` refuses it) and writes courses and nothing else. Tags: P = source-text or file check, U = unit, B = real emulators and a browser at 375 px on this machine.

| AC | What it says | Test | Tag |
| --- | --- | --- | --- |
| 1 | The demo seed is gone; the new one creates no account, user or club | `#55 AC1: the demo seed is gone ... and it writes no account, user or club` (code only, comments stripped; every Firestore path starts with `courses/`). Run on fresh emulators: 0 Auth accounts and 0 user documents after the seed | P, B |
| 2 | Fresh emulators: Drumlins plus the placeholders, 9 courses, 0 accounts | `#55 AC2: the seed loads the live file and the local file ...`; `a course becomes Firestore REST fields ...`. Run: "Seeded 9 courses (1 real from courses-data.json, 8 local placeholders from local-courses.json)"; the ids were the eight placeholders and `drumlins`, Drumlins with 18 yardages and pars, a placeholder with none | P, U, B |
| 3 | Seeding again changes nothing; accounts, clubs and rounds untouched (negative) | `#55 AC3: the seed writes only when courses/ is empty ...`. Run: a second seed printed "Courses already seeded; left as is"; after the browser check had made two accounts with clubs and rounds, a third seed left the Auth accounts, club and round counts and the 9 courses identical (compared before and after) | P, B |
| 4 | One Drumlins definition, checked against the scorecard | `#24 AC1/AC3`, `#26 AC1`, `#27 AC4` in `drumlins.test.js` now read `courses-data.json`; `#55 AC4: the seed has no copy of the Drumlins data`. The existing `the Drumlins entry matches the app's own Drumlins table` in `courses.test.js` already checked the live file's name, slope, pars and yards, so that was not new | U, P |
| 5 | The live file holds the real courses only (Drumlins only until #91); the local file is placeholders and not the default (negative) | `#55 AC5 (negative): the live upsert still defaults to the live file and never names the local file`; `the local file is placeholder data in an object ...`; `the live upsert refuses the local file, because it is not a list`; `an id in both the live and the local list is reported`; `#11 AC4` (Drumlins only) | P, U |
| 6 | No demo login in scripts, README, CLAUDE.md or served files (negative) | `#55 AC6`: every file under `scripts/` and `src/` that is not a test, plus README.md and CLAUDE.md, has no `birdie18` or `demo@caddie.app`; the #11 test does the same for the served files. Browser: the sign-in page's HTML has neither | P, B |
| 7 | The README says to create an account and add three or four clubs | `#55 AC7`. Browser, 375 px, as the README says: Create account with a fresh email, an empty bag with "No clubs added yet", Driver 250, 7 Iron 150 and Pitching Wedge 100 added, then 150 yards from the fairway recommended the 7 Iron; no horizontal scroll on the sign-in, club setup, recommendation, start-round and dashboard pages | P, B |
| 8 | With the emulators down the seed says `npm run emulators` and can only reach the emulators (negative) | `#55 AC8`; `the seed script tells you to start the emulators with npm run emulators ...`; `#11 AC2: the seed can only reach the emulators ...` | P |
| 9 | The demo-login note is gone from the backlog, with a line saying why | `#55 AC9` | P |

**Results (2026-12-06).** 147 logic tests, 45 script tests and 15 rules tests pass. The course list was checked in the browser too: searching "drumlins" and "pine" found Drumlins Country Club (18 holes, par 70) and Pine Hollow Golf Club (18 holes, par 72), a round on Drumlins was started and a hole scored.

**Break tests.** 20 of 20 caught from a baseline of 0 red (the first pass had a baseline of 2 because the scratch copy lacked `.firebaserc` and `firestore.rules`; that was fixed and the pass re-run): the seed writing a user document, creating an account, no longer reading the local file, writing when courses exist, keeping its own Drumlins copy, pointing at `firebase emulators:start`, or reaching the live project; the upsert reading the local file; the live file gaining a placeholder or a par typo; the local file losing its note, becoming a list or reusing the `drumlins` id; `toRestFields` forgetting lists; the README or CLAUDE.md naming the demo login again, dropping the clubs instruction or naming the old script; the backlog note coming back or losing its removal line.

**Found while checking, not part of #55:** on the club setup page, tapping the next club right after Save, before the page has finished saving, runs `saveClub` with no club selected (`Cannot read properties of null (reading 'indexOf')` from Firestore `doc`), and that club is not saved. Reproduced on purpose: the first browser run lost the third club and the probe lost one more; waiting for the editor to close before the next tap made all three clubs save. Not fixed; logged in the backlog.

**Not tested:** a real phone; the live site (this change touches no live data: `courses-data.json` is unchanged); `emulator-data` folders saved before this change still hold a demo account if one was ever seeded, which is harmless and not removed.

### DEV · US05b part 1: Drumlins tee and green-center coordinates in the course data (#75, added 2026-12-09)

Drumlins gains `holeTees` and `holeGreens`, 18 `{ lat, lng }` each, from the owner's OpenStreetMap entries. Tags: U = unit (`scripts/courses.test.js`), B = real emulator on this machine.

| AC | What it says | Test | Tag |
| --- | --- | --- | --- |
| 1 | Valid `holeTees` and `holeGreens` pass | `#75 AC1` | U |
| 2 | A wrong length, a missing, text or NaN value, lat 91, lng -181, a non-map or an extra key is named (negative) | `#75 AC2 (negative)` | U |
| 3 | A course with neither list is still valid; the placeholders are untouched | `#75 AC3` | U |
| 4 | Decimals are `doubleValue`, whole numbers `integerValue`, a list of maps an `arrayValue` of `mapValue`; no digit lost | `#75 AC4`; the older `#55 AC2` test now refuses a bare map, a boolean and a decimal in a list | U |
| 5 | A hole more than 10% from the card is listed with both numbers; one within 10% is not | `#75 AC5` (a hand-checked 0.002 degrees of latitude is 243 yards) | U |
| 6 | Warnings are output, never errors: seed and upsert print them and go on (negative) | `#75 AC6 (negative)`; run on a throwaway emulator: the seed printed six "Warning" lines and went on to seed 9 courses | U, B |
| 7 | The real data has 18 tees and 18 greens, all near Drumlins, and the scorecard `holeYards` is what is written (negative) | `#75 AC7`; `#75 AC7 (negative)` (what `toData` and `toRestFields` write carries the scorecard yards even when the coordinates are moved); `the owner-reviewed warnings ... are exactly holes 1, 2, 6, 13, 16 and 18` | U |
| 8 | Fresh emulator: Drumlins seeded with the new fields, a re-run says "left as is" | `#75 AC8`. Run on a throwaway Firestore emulator started with no import (so `emulator-data/` was not touched): "Seeded 9 courses", then "Courses already seeded; left as is"; the document read back had 18 tees as `doubleValue` maps and `holeYards` 475,400,359,135,307,425,178,455,350,190,549,155,380,545,165,415,397,150; `upsert-courses.js` dry-run against it said "unchanged courses/drumlins" | U, B |

**Results (2026-12-09).** 178 logic tests, 55 script tests and 16 rules tests pass. No rules test was needed: `courses/` is already read-only to clients and the rules do not name fields. Warnings on the real data, accepted by the owner: hole 1 (-18%), 2 (-12%), 6 (-10%), 13 (-16%), 16 (-21%) and 18 (+13%; steeply downhill).

**Break tests.** 6 of 6 caught after one gap was closed: the validator skipping the two lists, the latitude range check removed, the warning threshold 10% raised to 50%, the seed throwing on a warning, decimals written as `integerValue`, and `toData` rewriting `holeYards` from the coordinates. The last one was **not** caught by the first version of the tests, which only read the data file; `#75 AC7 (negative)` was added and then caught it.

**Not tested:** the live database (see the change log for the live update and its read-back); a browser (no page reads these fields yet; part 2 will).

### DEV · US05b part 2: the Drumlins short-game map draws the real green (#78, added 2026-12-09)

On a Drumlins hole the short-game page draws that hole's green, bunkers and fairway as ovals traced from OpenStreetMap screenshots, with the pin at the green's centre and a legend that credits © OpenStreetMap contributors. Every other course, and a golfer with no round, keeps the placeholder map. The map is drawn play-up (the line of play from the tee to the green points up the screen), which changes no distance and no lie. Tags: L = logic test (`src/test/us78.test.js`), S = script test (`scripts/courses.test.js`), B = real browser at 375 px against plain emulators (`npm run test:map`, committed, repeatable).

| AC | What it says | Test | Tag |
| --- | --- | --- | --- |
| 1 | An active Drumlins round on hole N draws that hole's green, bunkers and fairway ovals | `#78 AC1: sizes are yards times the map scale, and offsets are east and north ...`; the same for the play-up turn and for no tee or green coordinates; B draws all 18 holes and counts the ovals against `courses-data.json` (hole 4: 2 bunkers, no fairway; hole 18: none) | L, B |
| 2 | Taps read green, fringe, sand, fairway and rough from the ovals, with the rotation applied; a bunker between ball and pin is an obstacle | `#78 AC2` (five tests: rotation in `inEllipse`, the five lies, no fairway oval means rough, a bunker lying east-west is hit along east-west only, the obstacle rule). B: a tap in the traced bunker on hole 2 reads "in the sand" and Get guidance gives "Pitch, Sand Wedge"; a tap in the rough reads "in the rough" and the reason says the rough adds distance; a tap on the green points to putting; a tap beyond 30 yards gets the message | L, B |
| 3 | The pin starts at the green's centre; Move pin works as before | `#78 AC3` (the pin is the map's centre and on the green on all 18 holes). B: pin at (150, 130) on every hole; Move pin to a spot on the green moves it, a spot in a bunker is refused | L, B |
| 4 | The legend is "Drumlins, hole N · Shapes approximate, from © OpenStreetMap contributors · Dashed ring: 30 yards", with the link on the credit, and no longer says placeholder (shortened by the owner on 2026-12-09: the colour and fringe explanations are gone) | `#78 AC4` (page source: the credit, the copyright link, `rel="noopener"`). B: on all 18 holes the legend reads exactly that text for the hole, links https://www.openstreetmap.org/copyright, and does not start with "Placeholder"; a source test checks the colour and fringe explanations are not in it | L, B |
| 5 | Another course, or no round, shows the generic map and legend (negative) | `#78 AC5` (the placeholder courses have no shapes; the generic legend is the default text). B: Pine Hollow and "no round open" both show one green, one bunker, the fairway and rough rectangles, and "Placeholder map, not a real course." | L, B |
| 6 | An unreadable round, or a hole with no shape, shows the generic map with no uncaught error (negative) | `#78 AC5/AC6: no course, no shapes, a missing hole ... gives null`; `#78 AC6` (page source: the `catch` that restores the generic map). B serves the page a `rounds.js` whose `getActiveRound` rejects: generic map, no uncaught error | L, B |
| 7 | Ellipse tests only: no polygon code, no network call in the pure module (negative) | `#78 AC7 (negative)` (`shortgame.js` has no polygon, `fetch`, storage or import; the page has no polygon element) | L |
| 8 | Every hole's green is 15 to 35 yards each way, bunker centres sit outside the green, and the validator names a bad value (negative) | `#78 AC8` in `us78.test.js` (18 greens, 8 bunkers on holes 1, 2, 3, 4 (two), 14 and 15 (two), hole 4 no fairway); in `courses.test.js`: `#78 AC8 (negative)` (20 bad values), `#78 AC1`, and the real data passes | L, S |
| 9 | No sideways scroll at 375 px and the green is on screen | B on all 18 holes (`scrollWidth` at most 375, the green inside the map's box) | B |
| 10 | No screenshot, tracing tool or key among the served files or scripts (negative) | `#78 AC10 (negative)`: no image file under `src/` or `scripts/`, no file named like a screenshot, tracer or key, and Hosting serves `src/` only | L |
| 11 | The live document has 18 `holeShapes` entries and `holeYards` unchanged | `#78 AC11` (the scorecard yards in the data, in `toData` and in the plan against a stored copy: only `holeShapes` changes). The live read-back is in the change log | L, S |

**How the shapes were made, and how good they are.** By colour tracing of the owner's 18 OSM screenshots (not in the repo): the green, sand and fairway fills found by colour, hairline gaps (a tile seam, the thin hole line) closed, and an oval fitted to each. Scale from the 20 m bar: 137 px, about 6.26 px per yard, plus or minus 2%. Sizes and offsets from the green's centre are written in yards and rotation as a bearing from north. Measured against the screenshots:

| Shape | Overlap with the traced region |
| --- | --- |
| 18 greens | 93 to 98% (mean 95%) |
| 8 bunkers | 84 to 96% (mean 89%; the kidney-shaped ones are lowest) |
| Fairway near the green (inside the 30-yard area; 1 to 3 ovals per hole, none on hole 4) | 80 to 96% (mean 90% over the 17 holes with fairway) |
| Lie agreement, every classified pixel inside the 30-yard area | 92 to 99% (mean 97%); fairway pixels 95 to 98%, rough pixels 85 to 99% (hole 14 lowest) |

The shapes are approximate and labelled so. The data was compared against the screenshots by these numbers and by eye on holes 2, 4, 14, 15 and 18 (screenshots from `npm run test:map`, kept outside the repo). A fairway oval is only added when it raises the overlap by at least 2 points.

**Results (2026-12-09).** 205 logic tests (27 new), 60 script tests (5 new, 2 changed), 16 rules tests; `npm run test:map` 30 of 30 (the first run failed 1 of 30 on an exact-pixel comparison in the check itself, fixed); `npm run test:offline` 15 of 15 (the short-game page now reads the round).

**Break tests.** 9 of 9 caught: the map never turned play-up, `inEllipse` ignoring the rotation, everything outside the ovals read as fairway, width and depth swapped, the page testing a tap against the placeholder map, the page dropping the OpenStreetMap credit, the page no longer falling back when the round cannot be read, the validator accepting a rotation of 180 or more, and `toRestFields` refusing maps.

**Known limits, not bugs.**
- **The hole 2 bunker.** Its centre is 29.7 yards from the green's centre (28.6 east, 8 north) and it is 26 yards long, so the edge of the 60-yard-wide map cuts it off. It still counts as an obstacle for a ball whose line to the pin crosses the part on the map.
- **The screenshots cover 80 to 100% of the 30-yard area** (holes 8 and 10 the lowest). Where a frame ended there is no data, so the map reads rough there.
- **Rough is only what is not fairway.** OSM does not map rough; the lightest green in the screenshots is read as rough, the darker green as fairway, and anything the ovals do not cover is rough.
- **Fringe.** The owner's note "the fringe counts as fairway" is read as: the collar of fairway colour round a green is part of the fairway ovals, and the one-yard band that makes a putt from next to the green stays (`decisions/short-game-own-rules.md`). Confirmed by the owner on 2026-12-09: the fringe is not rough, and a ball in the one-yard band is still putted.
- **Slope and grade** are still the placeholder (a 5% fall toward the bottom of the map); with the map turned play-up that means toward the golfer on every hole.
- **Not tested:** a real phone; the live site (see the change log).

### DEV · US08c: skip a hole without a score (#88, added 2026-12-10)

Next hole on the hole page marks the current hole skipped (a `skipped` list on the round, no score written) after an inline confirm. A skipped, picked-up or never-played hole counts for nothing in the strokes, par so far and "through N holes". Previous hole opens the hole before the current one on the score page (chained back to the start hole) to view, change or enter its score. Round history lists every hole on the course with its score or a box to enter one. After the owner's first test round the skipped list on the hole page was removed, and a bug was fixed where the confirm could name a hole that was already skipped (a second tap while the skip was still being saved).

| AC | Covered by |
| --- | --- |
| AC1 layout (nav row, End round row below) | `us08c.test.js` page-order test; `test:skip` measures the links on one row at 375 px |
| AC2, AC3 confirm, one line, cancel | `us08c.test.js` (confirm text, `skipHole` only in the yes handler, no-wrap CSS); `test:skip` (question above, Skip hole and Cancel on one line; Cancel leaves hole 2) |
| AC4 skipped holes count for nothing | `us08c.test.js` (`standing`, `summarizeRound`, real and placeholder pars, `skipHole` writes no score); `test:skip` (through 1, 2, 3 holes; no score document for a skipped hole) |
| AC5 no skipped list on the hole page | `us08c.test.js` (negative page-source test); `test:skip` (no list element) |
| AC6, AC7 Previous hole opens the full hole screen; blank changes nothing; hidden on the first hole | `us08c.test.js` (`previousHole`, `canOpenHole`, `holeInView`, the hole screen and Recommend, Short game, Putting and Enter score all use the hole in view, the marker text, nothing deletes); `test:skip` (Previous hole opens hole 2 with marker, Back to hole 3 and every tool linked to hole 2; Recommend says "Hole 2: 400 yards", Short game draws "Drumlins, hole 2", Read the green and each tool go back to hole 2; Enter score blank refused and nothing written, 6 returns to hole 3 and counts; change 6 to 4, blank keeps 6; the current hole is still 3 after viewing) |
| AC8 chain to the start hole | `us08c.test.js` (stepping back 9 to 4 stops; the link is computed from the hole in view); `test:skip` (hole 2 screen, hole 1 screen with the score shown and no Previous hole, Back to hole 3) |
| AC9, AC10 end of the round with gaps | `us08c.test.js` (complete only when every hole is scored or skipped; the Round complete links use `from=complete` and the app's link class); `test:skip` (Round complete lists hole 18, scoring it from the list returns to Round complete with 9 strokes through 2 holes and no list, the link colour and weight equal the app's other links, Next hole gone, End round works) |
| AC11, AC12 history lists every hole | `us08c.test.js` (`allHoleRows`); `test:skip` (18 rows, add scores for holes 3 and 18, blank refused and old value kept) |
| AC13 existing rounds land on the same hole | `us08c.test.js`: `roundProgress` against the old `currentHole` for every start hole, 9 and 18 holes and every count of scored holes (more than 200 cases), text keys, no `skipped` field; `test:skip` (a round with no skipped list opens on hole 7 and moves to 8) |
| AC14 the double-tap bug | `us08c.test.js`: over every combination of scored and skipped holes on a 9-hole course (about 130,000) the current hole is never a scored or skipped hole unless the round is complete, plus page-source tests of the guards; `test:skip`: a slow skip (3 s) with a second tap in the gap, and a confirm left open while another tab skips the same hole. **Break test:** with the `nextHole.disabled = true` line removed, both AC14 steps fail (21 of 23 pass) |
| AC15 no signal | `test:skip` (a skip made offline shows hole 6, Previous hole is there, and the server has the skip after the signal returns); the logic file has no network or storage call (test) |
| AC16 375 px | `test:skip` (hole page, confirm, score page of an earlier hole, Round complete, history detail and list) |

Known limits: a pick-up is a skip (no score such as double par can be recorded); holes before the start hole can only be scored from Round history; `test:skip` could not reproduce the exact screenshot, so the fix is to the cause I found (a tappable Next hole and a stale hole number while the skip is saved), proved by the slow-skip step.

### DEV · US05c issue 1: Farmington Woods as a second real course (#91, added 2026-12-09)

Farmington Woods (white tees, par 72) joins Drumlins in `scripts/courses-data.json`; rating, stroke index and tee are in `src/assets/farmington-holes.js` only. Tags: U = unit (`farmington.test.js`, `courses.test.js`), B = real emulator on this machine, L = live database (filled in when it ships).

| AC | What it says | Test | Tag |
| --- | --- | --- | --- |
| 1 | The file holds `drumlins` and `farmington-woods` and passes the checks | `#91 AC1`; `#11 AC4`; `courses.test.js` "publishes Drumlins and Farmington Woods" | U |
| 2 | Par, slope, `holeYards`, `holePars` equal the scorecard; par 36 / 36 / 72, yards 3003 / 3116 / 6119, stroke index 1 to 18 once; nothing but those fields stored | `#91 AC2` (four tests) and `#91: rating, stroke index and tee are not stored` | U |
| 3 | 18 valid tees and 18 greens as the owner entered them; the warning lists holes 15 and 18 (doglegs) and fails nothing; `holeYards` is the scorecard | `#91 AC3`; `#91 AC3 (negative)` | U |
| 4 | Drumlins is unchanged (negative) | `#91 AC4 (negative)`; the Drumlins tests (`drumlins.test.js`, `us78.test.js`) pass unchanged; live dry run shows `unchanged` | U, L |
| 5 | Search "Farm" and "Drumlins" each find one course, and a Farmington Woods round has the real yardage and par | Throwaway emulators (no import, so `emulator-data/` was not touched): seeded 10 courses, a re-run said "left as is", the REST read had both real courses, `filterCourses` found one course for each search and `holeYardage` gave 335 and 476 for holes 1 and 18. Not driven in a browser | B |
| 6 | Short game on Farmington Woods keeps the generic map (negative) | `#91 AC6 (negative)` (no `holeShapes`); `test:map` AC5 and AC6 pass for the other courses | U, B |
| 7 | The live dry run says add `farmington-woods`, `drumlins` unchanged | Live dry run 2026-12-09: "unchanged courses/drumlins", "add courses/farmington-woods", "1 to add, 0 to update, 1 unchanged"; nothing written until the apply | L |
| 8 | Both courses are on the live site and Drumlins is unchanged | Applied ("Wrote 1 course"), then read back from the live database: ids `drumlins` and `farmington-woods`, each equal to its entry in `courses-data.json`; Drumlins still has 18 `holeShapes`, Farmington Woods has 18 yards, par 72, 6119 yards in all. Not checked in a browser on the live site | L |

**Results (2026-12-09).** 258 logic tests, 60 script tests, 16 rules tests and 30 of 30 map checks pass. The search placeholder is still "Drumlins" (owner's decision), checked by a test.

### DEV · US05c issue 2: Farmington Woods short-game shapes, with water and a collar (#94, added 2026-12-10)

On a Farmington Woods hole the short-game map draws the traced green, bunkers, fairway (starting with a collar round the green) and, on holes 2, 5, 6, 13 and 15, water. A ball in water gets "In the water: take a penalty drop." Tags: U = unit (`us94.test.js`, `courses.test.js`), B = real emulators and headless Chrome at 375 px (`npm run test:map`), L = live database (filled in when it ships).

| AC | What it says | Test | Tag |
| --- | --- | --- | --- |
| 1 | 18 `holeShapes`, valid; `holeYards` still the scorecard; a `water` list is optional and validated (at most 8 ovals, ranges, extra keys, not a list) | `#94 AC1` (three tests) | U |
| 2 | Each green is within 10% of its traced area; bunker centres lie outside it; the long greens on holes 4, 10 and 11 are kept | `#94 AC2` (two tests) | U |
| 3a | Besides the collar, each hole's fairway is one vertical oval (rotation is the tee-to-green bearing) up from the bottom edge, as wide as the fairway and ending where it ends; none on holes 4, 7 and 15; on holes 9 and 16 it stops at the front of the green; greens, water and collars unchanged (negative) | `#94 fairway` (seven tests: one oval and none on 4, 7 and 15; vertical, top end and width pinned; runs past the bottom edge; rough above where it ends on holes 3 and 18; nothing behind the green reads fairway on 9 and 16; hole 4 collar only; hash of the unchanged parts) | U |
| 2a | No bunker overlaps a green or a collar on any hole (negative) | `#94 sand` (three tests: a sampled check over all 18 holes; the check itself fails for a bunker on a green or in a collar; the moved bunkers keep their sizes). Run before the change: no bunker overlapped a green, six overlapped a collar (holes 2, 8, 13, 14 twice, 17); Drumlins: none overlaps a green or a collar | U |
| 3 | Each hole has a collar of the measured gap, turned like the green; holes 9 and 16 (fairway touches the green) have none; holes 7 and 15 use the median gap; the collar never reads rough and the one-yard fringe is unchanged; water beats the collar (negative) | `#94 AC3` (three tests) | U |
| 4 | Water on holes 2, 5, 6, 13 and 15 only; the pin is never in water and under 5% of a green is under water ovals (negative) | `#94 AC4` (two tests) | U |
| 5 | A tap in water reads water and gives "Penalty drop" with no club and no power, with or without clubs in the bag; water never wins over green, fringe or sand (negative) | `#94 AC5` (three tests); browser: a tap in hole 15's pond reads "in the water" and the page shows "Penalty drop / In the water: take a penalty drop." | U, B |
| 6 | Water in the way is an obstacle, the shot is a Pitch; water that only clips the green and a ball already in water do not count (negative) | `#94 AC6` (two tests); browser step looks on all five water holes for a ball position with water between it and the pin and finds none (see limits) | U, B |
| 7 | Nothing grey is traced; a tap with no oval under it reads rough (negative) | `#94 AC7` (two tests) | U |
| 8 | The legend reads "Farmington Woods, hole N · Shapes approximate, from © OpenStreetMap contributors · Dashed ring: 30 yards" with the credit link; Drumlins and generic legends unchanged (negative) | `#94 AC8`; `test:map` for all 18 holes, and its Drumlins and Pine Hollow steps | U, B |
| 9 | Drumlins `holeShapes` unchanged (hash), no water; no network in `shortgame.js` (negative) | `#94 AC9`; `#94 AC5` (page and pure-code test); `#78 AC7` | U |
| 10 | No sideways scroll at 375 px and the green is inside the map, on all 18 holes | `test:map`: 18 Farmington Woods steps (the green's exact oval extent, not its turned bounding box, which overstated hole 4's 46-yard green) | B |
| 11 | No screenshot, tracing tool or key in the repo or the served files (negative) | `#78 AC10 (negative)` (unchanged, passes); the tracing scripts and the screenshots live outside the repo | U |
| 12 | Live: both documents read back, Drumlins unchanged | Hosting deployed (live `shortgame.js` serves the penalty-drop text), dry run listed only `holeShapes` on `farmington-woods` and `drumlins` unchanged, applied ("Wrote 1 course"), a second dry run said both unchanged, which is the read-back (every field equal to the file). Not checked in a browser on the live site | L |
| 13 (#97) | Holes 3 and 18: the oval is centred on the line of play and its top overlaps the green; holes 9 and 16 have a 2.0 yard collar; bunkers, greens, water and the other ovals unchanged; no bunker overlaps a collar (negative) | `#97 AC1`, `#97 AC1 (negative)`, `#97 AC2`, `#97 AC4`, `#97 AC6` (hole 13 is 15 yards wide, same centre, rotation and depth, clear of bunker and water), and `#94 sand` still passing; five of them fail on the old data; `test:map` 50 of 50 with holes 3 and 18 added to its screenshots | U, B |
| 14 (#97) | Live: Farmington Woods equals the file, Drumlins unchanged | Dry run listed only `holeShapes` on `farmington-woods`, `drumlins` unchanged; applied ("Wrote 1 course"); a second dry run said both unchanged (the read-back). No Hosting deploy (data only). Not checked in a browser on the live site | L |

**How the shapes were made, and how good they are.** By colour tracing of the owner's 18 OSM screenshots (not in the repo, nor the tracing script): every pixel put in one of teal green, darker green (fairway), tan (sand), blue (water), the lightest green (rough) or other (roads, parking, land off the course) by its exact flat colour, with lines, labels and the flag given the class of the nearest known pixel, then hairline gaps closed. Scale 134 px per 20 m, corrected for latitude (6.13 pixels per yard on every hole). Each shape is an oval fitted by moments to its region and scaled to keep its traced area; ponds use one to eight ovals by k-means, and an extra oval is added only when it raises the overlap by 2 points. The fairway (owner's change after the first previews, 2026-12-10) is one vertical oval per hole: its width is the median lateral width of the largest fairway region over one-yard slices, its top end is where that region ends, and it runs up from the bottom edge. Only what lies inside the 60 by 52 yard map was traced. Greens are 433 to 937 square yards (average about 680), 17 to 29 yards across and 26 to 47 long; the owner confirmed hole 4's 46-yard green on the course.

| What | Result |
| --- | --- |
| Collar gap per hole (yards) | 1: 2.8, 2: 2.7, 3: 1.3, 4: 2.0, 5: 1.1, 6: 1.0, 7: 2.0 (median), 8: 2.9, 9: none (touching), 10: 2.1, 11: 1.0, 12: 2.5, 13: 1.5, 14: 2.9, 15: 2.0 (median), 16: none (touching), 17: 5.3, 18: 1.0 |
| Fairway oval: top end (yards up from the pin) and width | 1: -13.4, 23.4 wide; 2: -18.8, 16.8; 3: -4.7, 22.9; 4: none (owner); 5: -9.4, 16.9; 6: -12.3, 19.4; 7: none; 8: -15.6, 9.1; 9: -16.4 (front of the green), 26.0; 10: -12.0, 15.4; 11: -9.1, 24.2; 12: -14.2, 24.2; 13: -10.5, 9.9; 14: -15.6, 24.4; 15: none; 16: -14.4 (front of the green), 25.1; 17: -23.9, 10.6; 18: -2.0, 15.6 |
| Water ovals against the screenshot (overlap) | 0.78 to 0.82 |

**Known limits (recorded, not bugs).**
- **The water lies on the map's edge.** On every water hole the blue runs off the 60 by 52 yard window, so there is no ball position on a real map with water between it and the pin. The rule works (`#94 AC6`, on a constructed hole) but golfers will meet it only when a later course has water inside the map.
- **Water beyond the map is not traced.** The ponds on holes 4 and 18 are 40 or more yards from the green.
- **Hole 17's collar is 5.3 yards**, the widest: its fairway strip ends well short of the green, so a 5.3-yard ring all round counts as fairway. Holes 7 and 15 use the median gap, not a measured one.
- **The fairway is one oval.** A wedge or a patch that sits beside the green is one vertical oval of the median width, so it is blunter than the screenshot. On holes 9 and 16 the fairway wraps the green; its oval stops at the front of the green, so the part of the fairway beside and behind the green is not drawn. On hole 17 only the top 4 yards of the strip lie inside the map, so only a cap shows at the bottom, and its end overlaps the 5.3-yard collar (no rough gap is left there). Ponds, and a kidney-shaped green, are still approximate; fairway beyond the window is cut off. Slope and grade stay placeholders.
- **Not checked:** a real phone, and the live site (see the change log).

**Results (2026-12-10).** 287 logic tests (29 new), 60 script tests, 16 rules tests and `npm run test:map` 50 of 50 pass (18 Farmington Woods holes, the pond tap, the 18 Drumlins holes and the rest).

### BUG · US02 Club setup: a club saved right after another is kept, and saves never wait on the signal (#57, added 2026-12-06)

`saveClub`, `saveHandicap` and `removeClub` now write through `writeWithoutBlocking` (the helper rounds and scores use). The page saves the club and yardage that were on screen at the tap, closes the editor only if it still shows that club, disables Save only for the club being saved, and shows the new value at once (the re-read afterwards is quiet and never replaces a newer write). `saveClub` and `removeClub` refuse a blank name before any write (`checkClubName` in `profile-logic.js`).

| AC | What it says | Test | Tag |
| --- | --- | --- | --- |
| 1 | Save A then tap B, enter, Save: both are kept | `npm run test:clubs` (AC1/AC2, AC1 then); `#57 AC1` unit and source tests | B, P |
| 2 | B's editor stays open with its title and typed yardage after A finishes | `npm run test:clubs` (AC1/AC2); `#57 AC2` | B, P |
| 3 | Three clubs back to back are all kept | `npm run test:clubs` (AC3, half a second of typing each) | B |
| 4 | No console error in any online step (negative) | `npm run test:clubs` (AC4) | B |
| 5 | Two quick taps on Save: saved once, Save disabled while it runs (negative) | `npm run test:clubs` (AC5); `#57 AC5` | B, P |
| 6 | A blank, zero or non-numeric yardage shows the same message and saves nothing | `npm run test:clubs` (AC6); the existing `US02` validation tests | B, P |
| 7 | A missing club name is refused with a clear message and writes nothing (negative) | `npm run test:clubs` (AC7, four bad names, server club count unchanged); `#57 AC7` | B, P |
| 8 | The committed check fails on the old code and passes after | Red and green runs below | B |
| 9 | The low-priority note is gone, replaced by the entry | `#57 AC9` | P |
| 10 | No signal: a saved club is in the bag within a second, editor closed, Save usable; on the server after reconnect | `npm run test:clubs` (AC10, 433 ms; server 0.63 s after reconnect) | B |
| 11 | No signal: the handicap shows "11.0" at once; on the server after reconnect | `npm run test:clubs` (AC11, 2 ms; server 0.02 s after reconnect) | B |
| 12 | No signal: a removed club leaves the bag at once; removed on the server after reconnect | `npm run test:clubs` (AC12, 2 ms; server 0.04 s after reconnect) | B |
| 13 | Each of the three writes only through `writeWithoutBlocking` (negative) | `#57 AC13` | P |

**The browser check** is `scripts/check-club-setup.js` (`npm run test:clubs`, Windows, Chrome and Node 22 or newer). It starts plain emulators (never `emulator-data`), creates an account, drives the page at 375 px over the DevTools protocol, takes Chrome offline for AC10 to AC12, checks the server after reconnect and stops everything it started. Exit 0 pass, 1 fail, 2 not run. It refuses to start if an emulator port is busy.

**Red on the old code (2026-12-06): 8 of 17 passed.** Failures: AC1/AC2 (editor already closed: `{"hidden":true,"title":"7 Iron","value":"150"}`), AC1 then (7 Iron never in the bag), AC3 (timed out waiting for all three), AC5 (Save not disabled after the first tap), AC7 (`Cannot read properties of null (reading 'indexOf')`; a blank-space name wrote a club, 4 to 5 on the server), AC4 (the same exception on the console), AC10, AC11 and AC12 (offline: nothing changed on screen within a second, 20 s in the probe).

**Green after the fix: 17 of 17 passed**, then nothing left running. Logic tests 154 pass, script tests 45 pass, rules tests 15 pass.

**What a rejected write does (measured 2026-12-06 through the same helper, so rounds, scores, clubs and handicap behave alike).**
- The server rejects within the helper's 400 ms (online): the helper throws `permission-denied`. Before #57 no page caught it (an uncaught page error, no message). The club setup page now catches it, logs it, shows "Could not save. Try again." on a club save, and its quiet re-read puts the screen back to the server's version. Rounds and scores pages still do not catch it.
- A write queued with no signal and rejected after reconnect (after the 400 ms wait): the helper has already returned and the late rejection is swallowed. Firestore removes its local copy about 2 seconds after reconnect; nothing is shown and nothing is logged. The golfer sees the club or score vanish. This cannot happen to a signed-in golfer writing their own data under the current rules, so it is a silent drop, not an error path.

**Break tests.** The red run above is the break test of the fix (every online and offline criterion failed on the old code). Unit and source tests were not break-tested one by one.

**Not tested:** a real phone; the live site; a rejected write on the club setup page in a browser (the code path is read, not run).

### BUG · US04 offline: the recommendation page stays blank for a golfer who never saved a handicap (#65, added 2026-12-07)

`getProfile` reads the profile document with `getDoc`; with no signal that fails for a document that was never created (an account that never saved a handicap). It now reads that one failure as "no handicap" (`isOfflineMiss` in `profile-logic.js`); any other error still throws. `createProfile` writes `users/{uid}` with `createdAt` (merge, no handicap) at sign-up. `recommend.html` shows its form with defaults on any load error, with "Couldn't load your bag." and no answer when the bag could not be read. `dashboard.html` and `short-game.html` now load `profile-logic.js` too, because `profile.js` uses it.

| AC | What it says | Test | Tag |
| --- | --- | --- | --- |
| 1 | No handicap ever saved, no signal: the form shows within 2 s and 150 yd from the fairway gives the 7 Iron | `npm run test:offline` (AC1; form after about 100 ms from the start of the navigation, limit 2 s) | B |
| 2 | A handicap saved, no signal: unchanged (regression) | `npm run test:offline` (AC2; the form within 5 s, owner's limit of 2026-12-08) | B |
| 3 | No profile document, no signal: `getProfile` resolves handicap null and the cached clubs; any other error still throws (negative) | `npm run test:offline` (AC3: `{"handicap":null,"clubs":5}`); `#65 AC3` (the check on offline, permission-denied and other errors; the catch is on the profile read only) | B, L, P |
| 4 | New account: `users/{uid}` on the server with `createdAt` and no handicap; never overwrites a handicap | `npm run test:offline` (AC4 twice: made on the sign-up page, and `createProfile` called on an account with 12.4 saved); `#65 AC4` (source: merge, no handicap key, called after sign-up in a try/catch); rules test `#65 AC4` | B, P, R |
| 5 | `getProfile` fails: form with defaults and "Couldn't load your bag."; Get recommendation repeats it, never "No club fits" or "Your bag is empty" (negative) | `npm run test:offline` (AC5, forced by serving the page a `profile.js` that rejects); `#65 AC5` (two tests) | B, P |
| 6 | The active round cannot be read: form without the scorecard prefill | `npm run test:offline` (AC6, `rounds.js` stubbed to reject; the prefill was "475" with the round readable); `#65 AC6` | B, P |
| 7 | A really empty bag, online: "Your bag is empty" and the link (negative, unchanged) | `npm run test:offline` (AC7) | B |
| 8 | No handicap, no signal: `club-setup`, `dashboard` and `short-game` load with no uncaught error | `npm run test:offline` (AC8, three pages); `#65 AC8` (every page that imports `getProfile` loads `profile-logic.js` first) | B, P |
| 9 | The committed check fails on the old code and passes after | Red and green runs below | B |

**The browser check** is `scripts/check-offline-recommend.js` (`npm run test:offline`). It starts plain emulators (never `emulator-data`), seeds the courses, drives the pages at 375 px over the DevTools protocol and switches the network off in Chrome. The golfer for AC1, AC3 and AC8 is created straight in the Auth emulator, so the account has no profile document, like every account made before #65. It stops everything it started. Exit 0 pass, 1 fail, 2 not run.

**Red on the code before the fix (2026-12-07): 5 of 15 passed.** Passing: emulators, set-up, AC2, AC7, cleanup. Failing: AC1 (the page showed only its title; uncaught `FirebaseError: Failed to get document because the client is offline.`), AC3 (the same error from `getProfile`), AC8 for all three pages (the same error, no content), AC5 (no form, no message), AC6 (uncaught error from the stubbed round), AC4 twice (`createProfile` is not a function; no profile document after sign-up), and the "no uncaught error anywhere" check. This run used the final check against the old `src/` (stashed).

**Re-run of the red (2026-12-08).** The final check against the code before the fix (`main`'s `src/`): 5 of 15 passed, the same ones fail (AC1, AC3, AC8 for all three pages, AC5, AC6, AC4 twice, and the "no uncaught error" check). Repeated 11 times in all (once, then 10 more in one session): the same 5 of 15 every time. AC2 and AC7 pass on the old code, as intended.

**Green after the fix, and how steady the check is.**
- **2026-12-07:** 15 of 15 in 13 of 14 runs; the 14th failed AC2 and the output cut off the detail, so I did not know why.
- **2026-12-08, first 20-run loop (the check as first written).** Runs 1 to 3 failed (12, 10 and 14 of 15 passed), runs 4 to 17 passed 15 of 15. Run 18 was running when the laptop went to sleep (Windows log: "entering Modern Standby" 23:37:59, "exiting" 00:06:27) and is thrown out. Runs 1 to 3 ended well before that, with no gap between runs, so the sleep did not cause them. The failures were pages and scripts missing from the browser's cache when the network went off (Chrome's "No internet" page for `dashboard.html` and `short-game.html`; `ERR_ABORTED` then `ERR_INTERNET_DISCONNECTED` in the failure notes).
- **Two causes for that, the second found later the same night.** (1) The check's navigation wait: `go()` paused 300 ms and then tested `readyState === 'complete'`, which can describe the page that was already open, so the next navigation could abort the new page before it had loaded. That was fixed: `go()` waits for a new document (`performance.timeOrigin` changes), the set-up visits wait until each page has finished loading online, the failure notes list failed page, script and stylesheet loads, and every result line carries a time. (2) **The Hosting emulator sends no `Cache-Control` header**, only `Last-Modified` and an ETag (checked 2026-12-08 on `recommend.html`, `profile.js` and `recommend.js`). Chrome then guesses how long a file stays fresh from how long ago it last changed, so a file changed minutes ago is treated as stale, must be re-checked with the server, and fails with no signal. This fits every unexplained failure: runs 1 to 3 followed a branch switch that rewrote `src/`; the first run after the next switch (01:05, 10 of 15) failed AC1, AC3 and the three AC8 pages the same way; and the first two runs after the fixed `src/` was restored at 01:25 (10 of 15 each) did too, while the run after them, about three minutes later, passed. It is an inference from the headers and the timing: I then tried to give the check its own Firebase config with a `Cache-Control: max-age=3600` header (and, as a test, an extra `X-Check` header): the Hosting emulator read the config but applied neither header, so the config was not used and the cause stays an inference. (The config also has to sit in the repo root; under `scripts/` Firebase treats that folder as the project and loses the rules file and project ID.) **What it means for running the check:** right after any change to a file in `src/` (a checkout, a pull, an edit) the first few runs can fail AC1, AC3 and AC8 for this reason alone; wait about five minutes, or look for pages and scripts in the failure notes, before believing a red result. **The live site does not have this problem:** a read-only request on 2026-12-08 showed `Cache-Control: max-age=3600` on `index.html`, `recommend.html`, `profile.js`, `recommend.js` and `db.js`.
- **2026-12-08, second 20-run loop (the fixed check, 00:10 to 00:24; `src/` was about 50 minutes old, so cause 2 did not apply).** A no-sleep request was held and the power log shows no sleep after 00:08; each run started when the last ended, so no gap between runs; run 19 took 79 s against about 38 s, all of it before its first result (the emulators took 53 s to start instead of about 12; no step inside the run was slow). **18 runs passed 15 of 15. Runs 8 and 17 passed 14 of 15**, both failing AC2 only: the form came after 2252 ms and 2521 ms, against the 2 s limit the check then applied to AC2 (the club, "7 Iron", was right and nothing was uncaught).
- **Owner's decision, 2026-12-08:** AC1 keeps its 2 s limit, as its criterion says; AC2 gets a 5 s limit (its wording is "behaves as today" and never named a time); and the check reports the time the content took for every step that has one (AC1, AC2, AC5, AC6, AC7, and the three AC8 pages), pass or fail. Implemented in `check-offline-recommend.js`.
- **Form times, offline, from the start of the navigation.** AC1 (no handicap), 20 runs: 98 to 168 ms, all under 2 s. AC2 (a handicap saved), fixed code, 20 runs: 15 at 102 to 126 ms, then 420, 660, 1592, 2252 and 2521 ms.
- **Does the old code have the same slow tail? Not in this check, but the sample is small and the two are not the same test.** On the old code AC2 took 96 to 114 ms in all 11 runs (1 plus 10 in one session). On the fixed code in the same session as those 10, AC2 took 88 to 121 ms in 9 of 10 runs and 1836 ms in the other, and one rerun earlier that night showed only the page's title for the whole 15 s wait. Across the fixed code's runs that recorded a time (20 plus 10), 6 of 30 took over 400 ms (420, 660, 1592, 1836, 2252, 2521), against 0 of 11 on the old code. That is not conclusive: with these numbers a difference this size turns up by chance about one time in eight. And the runs before AC2 differ: on the old code AC1, AC3 and AC8 fail and leave the browser in a different state than when they pass, so the fix may only have exposed a tail that was there. The cause has not been investigated, as agreed; the backlog's offline note records it.
- **Final 20 runs after a five-minute wait (2026-12-08, 01:54 to 02:21; `src/` was about 15 minutes old, so cause 2 did not apply; a no-sleep request was held).** 18 runs passed 15 of 15 and 2 passed 14 of 15; none failed AC2. Every run's full output is kept outside the repo. AC1 took 153 to 2170 ms (median 1141 ms); run 10's 2170 ms was over its 2 s limit. Run 15's AC4 sign-up check found no profile document on the server after a fixed 1.2 s pause; I think that is the check's timing (the write is saved on the device and sent by the next page, and every other step polls the server), so on 2026-12-09 the check now polls the server for that document, for up to 30 s, like the other steps (one run afterwards passed 15 of 15, five minutes after the last change to `src/`).
- **The AC2 slow tail is still there (known, not fixed).** AC2 took 111 to 1163 ms across those 20 runs: **9 of 20 over 400 ms** (473, 479, 629, 768, 789, 793, 930, 1005 and 1163 ms), median 370 ms, none near the 5 s limit and none blank. Earlier runs on the fixed code gave 420, 660, 1592, 1836, 2252 and 2521 ms and, once, only the page's title for the whole 15 s wait. What the slow runs have in common: (1) **the delay comes after the page has loaded.** The browser's page-load event came at 26 to 165 ms in every AC2 run, slow or fast, so a run that showed its form at 1005 ms had loaded the page at 150 ms. The wait is for `getProfile` to resolve, because the form only appears then. (2) **No pattern with run order** (correlation about -0.3), run length (about 0.1) or how slow AC1 was in the same run (about -0.2), and it is not the stale-cache problem, since the pages loaded fast. (3) **That session was slow overall:** AC1 took a median of 1.1 s (98 to 168 ms in the 20 runs the day before), runs took about 50 s instead of about 38 s, and the machine's CPU was 54% busy with none of the check running. So the tail cannot be told apart from machine load with this data. **Hypothesis to test first (owner, 2026-12-08, not tested):** `getDoc` asks the server and falls back to the cache only after Firestore decides it is offline, which can take as long as its offline timeout of about 10 s; reading with `getDocFromCache` first may remove the tail. One thing against it: most slow runs took 0.4 to 2.5 s, not 10 s, so it would explain the 15 s hang better than the rest. What would settle it: time `getDoc` and `getDocFromCache` for the same profile document with no signal, many times, on a quiet machine. It is a bug entry in `docs/backlog.md` (no issue yet; none is started).
- **Other suites on the same code:** logic tests 178 pass, script tests 45 pass, rules tests 16 pass, `npm run test:clubs` 17 of 17, `npm run test:reset` 12 of 12 and `scripts/smoke.js` pass (2026-12-07).

**The rules did not change.** `users/{uid}/{document=**}` allows the signed-in owner to read and write anything, so `createdAt` needs no new rule. The new rules test (`#65 AC4`) passes on today's rules and so cannot be made red by this change; it guards the write: a new golfer's own profile document is created, a saved handicap is kept by the merge, and another golfer's document and a signed-out write are refused.

**Found while fixing.** Before this change `dashboard.html`, `short-game.html` and `club-setup.html` also failed offline for the same golfer (AC8, red above), all from the same `getProfile` read; the one fix covered all three. An existing test, `US01b AC1`, expects the sign-up redirect within 80 characters of `result.ok`, so the profile call is a small function (`makeProfile`) above the handler, not inline.

**Live check on a phone, by the owner (2026-12-09, after the v1.1.1 deploy).** Manual, no script and no saved output. On the live site, offline, an older account with clubs and no handicap, and an account with a handicap, both showed the form and gave recommendations. This covers AC1 and AC2 on the live site, on a real phone, and the old accounts that have no profile document.

**Not tested:** the live site beyond that check; a first-ever visit on a new device with no signal (documented: one online session is needed); the form's time on a slower machine than this one (the AC2 tail above hints that it varies).

### DEV · Emulator data survives a restart (#44)

Checked by hand against the real emulators, not by an automated test (the repo has none that start the emulators twice). Done on 2026-12-01 on spare ports so a running app was not disturbed, and again by the owner on 2026-12-06 with `Ctrl+C` (below). `src/test/us44.test.js` (4 tests) covers the safety rule in source text: `emulator-data/` is git-ignored, Hosting publishes only `src/`, the README warns about plain-text passwords, and `npm run emulators` imports and exports the folder.

| AC | Result |
| --- | --- |
| 1. First start with no `emulator-data/` folder | Started with no error; the seed worked |
| 2. Same account and rounds after a stop and a start | Account (same user ID) and a saved round came back after an export and a restart that imported it. **Save on `Ctrl+C` confirmed by the owner on 2026-12-06:** after one `Ctrl+C` the folder held `auth_export`, `firestore_export` and the metadata file; after a restart without seeding, a new account signed in (private window) and its 2-hole, 9-stroke round, 7 Iron at 150 and handicap 12 were all there. On 2026-12-01 the export was made on demand (`npm run emulators:save`) because the test environment could not send `Ctrl+C` |
| 3. Seed on loaded data (negative) | Run on 2026-12-06 against the owner's saved folder (started with `--import` only, so nothing was exported over it; the folder was copied first and compared afterwards, identical). The seed ran twice and printed "already exists; nothing to do", "already has clubs; left as is", "already seeded; left as is". After both runs: 2 Auth accounts (`demo@caddie.app`, the owner's test account), 9 courses, the demo bag with 10 clubs, the test account's one round with its two scores (4 and 5), no duplicates. Not captured: the Auth account count before the first seed, because the first version of my check script read the wrong endpoint and showed 0; the seed's own "already exists" message and the unchanged Firestore counts cover it |
| 4. Delete `emulator-data/` and start again | Run on 2026-12-06 with the real `npm run emulators`, the folder moved aside: it started with no import line and no error, Auth had 0 accounts, Firestore 0 courses and 0 users; the seed then created the demo user, 10 clubs and 9 courses. Stopped by force so nothing was saved, then the owner's folder was moved back (identical to its copy) |
| 5. Tests leave the folder alone (negative) | By construction: `npm run test:rules` and `scripts/smoke.js` start the emulators without `--import` or `--export-on-exit`. Not run against a populated folder |
| 6. Folder is ignored by git (negative) | `git check-ignore emulator-data/` |

## 5. What I chose not to cover, and why

| Not covered | Why |
| --- | --- |
| **Page behavior beyond source text:** button wiring, messages, redirects (US01 AC1 to AC3 on the page, US03 AC4 message and support link, US04 AC2 and AC3, US05 AC1/AC7/AC10/AC11 on the page, US06 AC1, AC2 and AC6, US08 AC1 and AC2 on the page) | The repo has no browser or DOM test setup. I checked the main path by hand in a browser on 2026-11-29 (the **B** rows). Adding a committed browser test is the next step if time allows |
| **Firestore reads and writes through the modules** (`auth.js`, `profile.js`, `rounds.js`, `scores.js`) | They need the emulators running. Pages call modules, never storage, so the pure logic is tested and the access rule is tested separately. A test that stands up the emulators and calls each module is not written |
| **The offline path** | `docs/03-architecture.md` says to test US04 and US08 with the network off before CP-M4. On 2026-12-07 I ran it in a browser (see #65): the recommendation page, club setup, dashboard and short game with no signal, and saving scores with no signal, which worked. That run found the blank recommendation page fixed in #65. The recommendation functions make no network call, which the logic tests rely on. Still not covered: the live site, a real phone, and a first visit on a new device with no signal |
| **Ending a round, editing the bag (add, remove), saving the handicap, changing the starting hole** | Not part of any AC's wording, or only partly. Each is a form or button on a page; none was clicked in the browser check |
| **Whether the numbers are right for golf** | Lie factors, short-game cutoffs and the putting slope are placeholders (`decisions/club-selection-own-rules.md`, `decisions/short-game-own-rules.md`). The tests assert the stated rules, not that they match real play |
| **Real green and course data** | None exists. Drumlins' pars and yardages are tested against its scorecard; the other eight courses are placeholders |
| **Accessibility and every screen size** | 375 px was checked once for horizontal scrolling on eight screens. Not automated, and no other width or screen reader was tried |
| **US07, US09 and US10** | Not in the MVP slice |

## 6. Known weaknesses of this suite

- **Source-text tests can pass while the page is broken.** US04 AC2 and AC3 and US06 AC1, AC2 and AC6 include them. I broke a copy of the code on purpose for US06 and the page-wiring breaks were caught, but only because the test matches the text.
- **Break tests did not cover everything.** See section 7 for what was broken and what was not.
- **Numbering:** the rules tests (US01) and the scores tests (US08) use AC numbers that do not match the backlog (see section 3). CLAUDE.md says tests map to the backlog by story and AC number, so these should be renamed.
- **US04b has no Given/When/Then.** The backlog still says "to be written", so its tests number the rule bullets.
- **`test:offline` is flaky, and the owner decided not to investigate it (owner decision, 2026-12-10).** It passes most runs and fails a step in some (14 of 15, 10 of 15 and 15 of 15 in three runs on 2026-12-10; 15 of 15 in 18 of 20 runs on 2026-12-08). The owner has never seen the problem in real use, and has tested offline by hand and it worked. So the cause is not looked into before submission, and the check is kept as it is.
- **The only real-phone check is manual.** The owner's field check at Drumlins (2026-12-10, section 3) is tagged M: it worked once and left no saved output.
- **The fresh-machine README check is manual.** The owner's run of the README on a second Windows computer (2026-12-10, section 3) is tagged M: it worked once and left no saved output.
- **The browser check is not repeatable from the repo.** The script that ran it lives outside the repository.

## 7. Break-test results

The assignment's check: break something on a covered path, run the suite, it must go red, revert. I did this on 2026-11-29. The logic breaks were made in a scratch copy of `src/` (a clean copy showed 0 red tests first, so every red test below is caused by the break). The rules breaks edited `firestore.rules` in place and were reverted with git; the file is identical to main.

**Logic breaks: 29 of 29 caught.**

| Story | Break | Went red |
| --- | --- | --- |
| US02 | Zero distance accepted | `validateClubDistance rejects zero` |
| US02 | "Distance is required" text changed | `US02 AC3: a blank distance is rejected with "Distance is required"` (and the whitespace one) |
| US02 | Handicap cap 54 changed to 99 | `parseHandicap caps at 54 and returns null for blank or junk` |
| US02 | Distance floored instead of rounded | `validateClubDistance rounds a decimal to the nearest whole yard` |
| US02 | Bag sorted lowest first | `US02: the bag list is ordered from highest yardage to lowest` (and one more) |
| US03 | Course search made case-sensitive | `US03 AC1: searching by part of a name finds the course, ignoring case` (and one more) |
| US03 | Round never advances | `US03 AC3: started at hole 7, after scoring hole 7 the round is on hole 8 with no confirmation step` (and one more) |
| US03 | Round advances past the last hole | `the round never advances past the last hole` |
| US08 | Negative score accepted | `US08 AC8: validateScore rejects a negative score with the exact backlog message` |
| US08 | A score of 0, a decimal or over 20 accepted, or the old shared message back | `US08 AC8`, `AC10`, `AC11` and `AC7 (#133)` in `scores.test.js` |
| US08 | Standing adds par instead of subtracting it | `US08 AC7: standing totals strokes and tracks holes played` (and three more) |
| US08 | Standing sums strokes wrongly | the same test (and four more) |
| US04b | Rough factor 0.92 changed to 1 | `US04b AC3: each lie divides the distance by its own factor` (and two more) |
| US04b | Deep rough factor 0.85 changed to 1 | the same test (and one more) |
| US04b | 25% rule changed to 50% | `US04b AC2: within 25% of the gap above the shorter club, the shorter club at full swing` (and three more) |
| US04b | Greenside sand 50 yards changed to 20 | `US04b AC6: sand within 50 yards of the pin is always the Sand Wedge` (and one more) |
| US04b | 7-iron cap changed to a 4 iron | `US04b AC5: nothing longer than a 7 iron from deep rough or sand beyond 50 yards` |
| US04b | Driver allowed off the tee only changed | `US04b AC4: driver only off the tee` (and one more) |
| US04b | Greenside sand picks the Lob Wedge | `US04b AC6: sand within 50 yards of the pin is always the Sand Wedge` |
| US05 | Rough factor 1.15 changed to 1 | `US05 AC4: rough adds distance, so the swing is lighter than from the fairway` |
| US05 | Short-sided rule switched off | `US05 AC6: a short-sided pin means a Pitch` |
| US05 | Moderate uphill adds nothing | `US05 AC5: uphill adds strength and downhill takes it off, by the size of the slope` |
| US05 | Steep downhill changed from -25% to -5% | the same test |
| US05 | Swing allowed above 100% | `US05 AC3: strength is never above 100 and never below 5` |
| US05 | Sand no longer a Pitch | `US05 AC4: from the sand it is the Sand Wedge` |
| US05 | Fringe no longer putts | `US05 AC4: from the fringe it is a putt, with the line in the reason` (and two more) |
| US05 | Obstacle ignored | `US05 AC6: an obstacle in the way means a Pitch` (and one more) |
| US05 | Chip cutoff made exclusive | `US05 AC3: the shot cutoffs are 10 and 20 yards` |
| US05 | 30-yard area changed to 60 | `US05 AC1: the 30-yard area around the pin fits the map` (and one more) |

**US06: 9 breaks, all caught** (listed in the header of `us06.test.js`, run when the tests were written).

**Firestore rules: 3 of 3 caught.**

| Break | Went red |
| --- | --- |
| Any signed-in user reaches anyone's data (`request.auth.uid == uid` replaced with `true`) | `US01 AC2 (negative): signed-in user A cannot read users/B`, `...cannot write users/B` |
| Users data open to everyone, including signed-out visitors | the two above plus `US01 AC3 (negative): signed-out cannot read users`, `...cannot write users` |
| Clients may write `courses` | `US01 AC4 (negative): signed-in user cannot write courses` |

The rules suite also has its own `tripwire` test, which builds a loosened ruleset and checks the negative cases then succeed.

**Not broken, so not proven:**
- The page-source tests for US04 AC2 and AC3. A logic break cannot reach them, and I did not break the page.
- The US06 page wiring beyond the three page breaks already listed in its header.
- `formatHandicap`, the club catalog, `holeYardage` and the Drumlins hole table.
- The US01 sign-in page, which has no automated test (section 3).

### #50 break tests (2026-12-05)

**Behavior breaks, against the real runner and the end-to-end check.** Two breaks, each restored from git afterwards, and the orphan the first one left was found and killed by hand.
- **Cleanup step removed:** the check went red. 2 of 9 passed; AC1's ports and process check failed, as did AC2 and AC3 (the second run refused because the first had left the emulator on 8080).
- **Refusal removed:** all three AC4 checks went red (the run no longer refused, named no ports and printed no "Not started"); AC1 to AC3 stayed green.

The first attempt at the first break found a defect in the check itself: with the leftover emulator on 8080, the stand-in listener could not start, and the script crashed before printing anything. It now reports "the check stopped early" as a FAIL and always prints its results; the break was then rerun as above.

**Unit breaks on `scripts/rules-runner.test.js`, in a scratch copy: 15 of 15 caught.** Netstat matching established connections; any Java command, or any command naming the jar, taken as the emulator; port 8080 or the golfer's Auth port dropped from the pre-check; the refusal no longer saying nothing was stopped; a path with a space accepted; no refusal when ports are busy; the cleanup step removed; exiting 0 when tests failed; stopping any process on the ports, or the runner itself; no wait for a clean exit; a second kill command added; `test:rules` put back to the plain exec command.

### #11 break tests (2026-12-05)

Made in scratch copies with a clean baseline of 0 red, one change at a time, then discarded.

**`src/test/us11.test.js`: 20 of 20 caught.** A demo password, demo email, password-input value, browser storage or key text in a served file (5, all `#11 AC2`); tests no longer ignored by Hosting; Hosting serving the project root; the live alias removed; the default project switched to the real one; the live config pointing at the wrong project; the emulator config chosen on the live site; the auth or Firestore emulator connected unconditionally (`#11 AC1`); offline persistence removed (`#11 AC3`); the seed script pointed at the live project; a key pattern removed from `.gitignore`; a key path written in the README (`#11 AC2`); a second course in the publish list (`#11 AC4`); the rules opened to everyone and the isolation rules test removed (`#11 AC5`).

**`scripts/courses.test.js`: 17 of 17 caught, after one fix.** The first pass caught 16 of 17. The miss was the key-project check: the test only looked for the message text, so the comparison could be removed without a failure. The test now requires the comparison to guard the message, and the same break is caught. The 17 breaks: an id with a slash allowed, unknown fields allowed, the pars no longer having to add up, a repeated id allowed, the plan always saying update, the plan marking stored courses as delete, `toData` keeping unknown fields, a delete call added, `writeCourse` skipping the id check, the script also reading `users`, writing by default (no dry run), the emulator-variable guard removed, `--project` no longer required, the key-project check removed, a key path written into the script, the key contents printed on a read failure, and a second course in the data file.

These are logic and source-text tests, so they prove the code and files are written that way; the emulator run and the live check are what showed it works.

### US01b break tests (2026-12-05)

Sixteen breaks in a scratch copy of `src/` with a clean baseline of 0 red, one change at a time, then discarded. **16 of 16 caught.**

| Break | Went red |
| --- | --- |
| Minimum password 6 changed to 5 | `US01b AC3` |
| Email not trimmed in `validateSignUp` | `US01b AC5` and the trim detail |
| Email pattern accepts anything | `US01b AC4` |
| Blank check removed | `US01b AC5` |
| Email-in-use message reworded | `US01b AC2` |
| Unknown reason shows the weak-password text | the unknown-failure test |
| `auth/email-already-in-use` no longer mapped | `US01b AC2` |
| Sign-up does not trim in `auth.js` | the trim detail |
| Unknown error no longer falls back to "unavailable" | the unknown-failure test |
| Success goes to the dashboard, not club setup | `US01b AC1` |
| A second submit while busy no longer ignored | the disabled-button detail |
| Button no longer disabled while busy | the disabled-button detail |
| Sign-in request no longer marks busy | the disabled-button detail |
| Page no longer trims the email | the trim detail |
| Switching modes no longer clears the message | the clear-messages detail |
| A failed sign-up leaves the button disabled | `US01b AC2` and the disabled-button detail |

These are logic and source-text tests, so they prove the code is written that way; the browser check is what showed it works. The US01b rules test was not broken on its own: the existing `tripwire` test shows a loosened ruleset makes the negative cases pass, but I did not loosen the rules to see this one test go red.

### US08b edit and delete break tests (2026-12-01)

Seven more breaks in a scratch copy, **7 of 7 caught**: validation skipped on edit (`US08b AC9`), delete leaving the scores behind (`US08b AC10`), delete leaving the round document (`US08b AC10`), delete without asking (`US08b AC11`), edit not updating the page's scores (`US08b AC8`), edit saving to the wrong hole (`US08b AC8`), a hand-built `users/` path in the page (`US08b AC12`). These are source-text tests, so they prove the code is written that way; the browser check is what showed it works.

### US08b break tests (2026-12-01)

Made in a scratch copy of `src/` with a clean baseline of 0 red, then reverted. The rules break edited `firestore.rules` in place and was restored from a copy (the file shows no change in git).

**8 of 9 caught.**

| Break | Went red |
| --- | --- |
| Rounds sorted oldest first | `US08b AC1: finished rounds are listed newest first ...` |
| Rounds in progress included | `US08b AC1` and `US08b AC4` tests |
| `+` sign dropped from over-par label | `US08b AC1` |
| History reads every golfer's rounds (`collectionGroup`) | `US08b AC5` (and one more) |
| Empty-state text changed | `US08b AC3` |
| Dashboard link removed | `US08b: the dashboard links to the history page` |
| Tapping a round does nothing | `US08b AC2` |
| Per-hole par dropped from the rows | `US08b AC2` |
| Users rule loosened to any signed-in user (rules break) | `US08b AC5 (negative): user A can list their own ...` (3 of 12 red) |
| **Missed:** hole rows not sorted | Nothing. JavaScript already orders whole-number keys, so removing the `.sort` changes no output. The sort is a safety net, not a behavior the tests can pin |
