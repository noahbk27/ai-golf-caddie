# Backlog — AI Golf Caddie

## Do first

Items here come before everything else in this file.

*Nothing here.* (#65 and #72 shipped 2026-12-09; see `docs/changelog.md`.)

---

## Stories

### US01 · Golfer signs in

**Story.** As a golfer, I want to sign in with an email and password so that my club distances and round history are saved.

**Acceptance criteria**

- Given I am on the sign-in page, when I enter a registered email and the correct password, then I land on my dashboard.
- Given I enter a registered email and the wrong password, when I submit, then I stay on the sign-in page, see "Email or password is incorrect", and no dashboard is shown. (negative)
- Given I am not signed in, when I open any page that saves data (start round, enter score), then I am redirected to sign in.

**Evidence.** CB — account needed to persist personalized data (handicap, clubs, history).

---

### US01b · Golfer creates an account

**Story.** As a golfer, I want to create an account with an email and password so that my handicap, clubs and rounds are saved to me and are there whenever I sign in again, days or weeks later.

**Acceptance criteria**

1. Given I am on the sign-in page, when I choose "Create account", enter a new email and a password of at least 6 characters, and submit, then my account is created, I am signed in, and I land on club setup (US02) because it is my first time.
2. Given I enter an email that already has an account, when I submit, then I stay on the page and see "That email already has an account. Sign in instead". (negative)
3. Given I enter a password shorter than 6 characters, when I submit, then no account is created and I see "Password must be at least 6 characters". (negative)
4. Given I enter something that is not an email, when I submit, then no account is created and I see "Enter a valid email". (negative)
5. Given I leave the email or the password blank, when I submit, then no account is created and I see "Email and password are required". (negative)
6. Given I created an account and finished a round, when I sign out and sign in again later, then my handicap, clubs and rounds are still there. (this is the "saved for each account" promise)
7. Given two golfers each have an account, when one signs in, then they see only their own handicap, clubs and rounds, never the other's. (negative)

**Evidence.** Product owner's request, 2026-12-05: an instructor must be able to make his own account, sign in, see past rounds and enter new ones that save.

---

### US01c · Golfer resets a forgotten password (#61)

**Story.** As a golfer, I want to reset my password by email so that I am not locked out of my saved rounds. Version v1.1.0. Priority: next, since the live site has real accounts and no way back in.

**Acceptance criteria**

1. Given I tap "Forgot password" and enter my account email, when I submit, then I am sent a reset link and see "Check your email".
2. Given I enter an email with no account, when I submit, then I see the same "Check your email", so nobody can find out who has an account. (negative)
3. Given I enter something that is not an email, when I submit, then I see "Enter a valid email". (negative)
4. Given I leave the email blank, when I submit, then nothing is sent and I see "Enter a valid email". (negative)
5. Given the email cannot be sent, when I submit, then the form stays open with my email still in it and I see "Couldn't send the email. Check your connection and try again." if there is no signal (a network failure), or "Something went wrong. Please try again in a moment." for any other error (for example too many requests). (negative)
6. Given I tap Submit twice quickly, then one email is sent and the button is disabled while it runs, as on sign-up (#45). (negative)
7. Given I am on the reset screen, when I tap "Back to sign in", then I am on the sign-in page. At 375 px the screen has no horizontal scrolling.
8. Given the change, when I sign in or create an account as before, then both work unchanged, and no password or email is stored by the app or written to the console. (negative)

**Approach (not part of the criteria).** It uses Firebase Authentication's `sendPasswordResetEmail` through a new `requestPasswordReset(email)` in `auth.js`; pages never touch the SDK. It resolves `{ok: true}` or `{ok: false, reason}` where the reason is `network` (`auth/network-request-failed`) or `unavailable` (anything else), and a pure `resetMessage(reason)` in `auth-logic.js` turns it into the message, as `signUpMessage` does. A pure `validateReset(email)` checks the email with the sign-up rule. The error `auth/user-not-found` is treated as success, because the Auth emulator reports it even though the live project, with enumeration protection on, does not; this is what makes AC2 hold on both. A "Forgot password?" link on the sign-in page opens a reset mode of the same page. The reset email is Firebase's own (default template, Firebase-hosted page for choosing the new password); no custom page is built.

**Tests.** Unit tests for `validateReset` and `resetMessage` (AC3 to AC5) and source tests for AC2, AC6 and AC8. A committed browser check in the style of `npm run test:clubs` (`npm run test:reset`): real emulators, the page at 375 px, AC1 to AC7. The emulator sends no email, so the check reads the reset link from the Auth emulator's oobCodes endpoint, uses it to set a new password and signs in with it. Red first on the current code, then green.

**Decisions (owner, 2026-12-06).** A blank email shows "Enter a valid email". AC5 splits network failure from every other error, with the two messages above. The live test uses the owner's own address and the owner reports what arrived and checks that the Firebase "Password reset" email template is on its default. Out of scope, logged below as low-priority notes: a custom reset page, a change-password screen for signed-in golfers, a rate-limit message of its own.

**Definition of done**

- The check was run red against today's code first and green after, and both outputs are in the test plan.
- Unit tests for the new pure checks pass, along with the logic, script and rules tests, and the break tests are recorded.
- Checked by hand in a browser at 375 px.
- Test plan, changelog and todo updated; `npm run test:reset` is in the README.
- Hosting redeployed, and one real reset done end to end on the live site with the owner's address (owner reports what arrived).

**Evidence.** Product owner, 2026-12-05: a live app has real people who will forget passwords. Added when #11 made accounts real.

---

### US02 · Set up handicap and club distances

**Story.** As a golfer, I want to input my handicap and club distances so that the system can provide personalized recommendations based on my skill and equipment.

**Acceptance criteria**

- Given I am signed in for the first time, when I complete setup, then I can enter a handicap and add clubs from a list.
- Given I've added a club to my bag, when I tap on it, then I can input the distance it generally travels in yards (e.g., "7 Iron: 150 yards").
- Given I leave the distance blank, when I submit, then the club is not saved and I see "Distance is required". (negative)
- Given I clear the handicap field or leave it blank, when I leave the field, then my saved handicap is kept, the field shows it again, and I see "Enter a handicap, or leave it unchanged". A saved handicap can be changed but not cleared. (negative; #132, v1.7.5)
- Given I type something that is not a number, such as "abc" or "Infinity", when I leave the handicap field, then nothing is saved, the saved handicap is kept, and I see "Enter a handicap as a number, like 14.2 or +2.3". (negative; #132, v1.7.5)
- Given I type a handicap over 54 (or a plus handicap over +54), when I leave the field, then 54 (or +54) is saved and I see "Handicap can't be more than 54, so it was set to 54". (#132, v1.7.5)

**Evidence.** I2-#1 — "I use a rangefinder to look at the distance."

---

### US03 · Start a round and select course

**Story.** As a golfer, I want to select a course and starting hole before I begin so that the system is ready with course-specific data and recommendations.

**Acceptance criteria**

- Given I am signed in, when I tap "Start Round", then I can search for a course by name and select it.
- Given I've selected a course, when I view the starting hole screen, then it defaults to hole 1, but I can change it if needed.
- Given I enter a starting hole that is not a whole number from 1 to the course's last hole (0, a negative, a decimal, or more holes than the course has), when I tap Begin round, then I see "Enter a hole from 1 to N" (N is the course's holes) and no round starts; the number is not quietly changed to another hole. Blank still means hole 1. (negative; #135, v1.7.5)
- Given I start a round at hole 7, when I proceed to hole 8, then the app auto-advances without asking for confirmation.
- Given the course does not exist in the system, when I search for it, then I see "Course not found" with an option to contact support. (negative) The support address in the prototype, `support@caddie.app`, is a placeholder, not a monitored inbox.
- Given I leave the course search empty or type only spaces, then no course is listed, no "Course not found" box shows, and I cannot begin a round: a round starts only from a course picked from the list. The golfer cannot type in a course of their own (checked in #136, v1.7.5: an empty name is never accepted, so nothing was changed in the app). (negative)
- Given a name that matches no course, when I search, then I see "Course not found" and no round starts. (negative; this is AC4 as built)

**Evidence.** CB — course data includes yardage, par, hazards, and slope (for putting).

---

### US04 · Request a club recommendation

**Story.** As a golfer unsure which club to hit, I want the system to suggest an appropriate club based on distance so that I don't rely on hunches or asking friends.

**Acceptance criteria**

- Given I'm unsure which club to hit, when I request a recommendation, then the system displays a recommended club (e.g., "7 Iron").
- Given I haven't provided enough information (e.g., no distance input), when I request a recommendation, then it asks clarifying questions like "Distance to pin?" or "Are you in the fairway?".
- Given the system recommended a 7 Iron, when I believe a different club is better, then I can select a different club from my bag.
- Given I only have certain clubs in my bag, when I request a recommendation, then it only recommends clubs I actually own. (negative)
- Given I'm off the fairway, when I request a recommendation, then the suggestion accounts for my lie (tee, fairway, rough, deep rough or sand) in the club choice.
- Given I enter a distance of 0, a negative number, something that is not a number, or more than 700 yards, when I request a recommendation, then I see "Enter a distance from 1 to 700 yards" and no club is recommended. Blank still asks "Distance to pin?". (negative; #134, v1.7.5)

**Evidence.** I1-#1 "ask a friend… if I've been hitting a certain club well"; I2-#1 "use a rangefinder… usually drop down a club"; I1-#2 "chose the wrong club… [led to] bad position for the next shot."

---

### US04b · Club selection rules (golfer's own criteria)

**Story.** As a golfer, I want the club recommendation to follow the rules I would use myself, so that the advice matches how I actually play each lie.

**Rules.** Decided in `decisions/club-selection-own-rules.md`. All factors are placeholders, not measured.

- Lies are tee, fairway, rough, deep rough and sand. Distance factors: tee 1.0, fairway 1.0, rough 0.92, deep rough 0.85, sand 0.87. The target is the distance to the pin divided by the factor.
- When the target falls between two clubs, recommend the longer club with a lighter swing, shown as a percent of full power (target divided by that club's distance, to the nearest 5%).
- Exception: if the target is within 25% of the gap above the shorter club, recommend the shorter club at a full swing. The 25% test uses the lie-adjusted target.
- Driver is recommended only off the tee.
- From deep rough, and from sand more than 50 yards from the pin, never recommend a club longer than a 7 iron.
- From sand within 50 yards of the pin, always recommend the Sand Wedge. If the golfer has none, recommend the owned club with the most loft.
- Only ever recommend a club the golfer owns.

**Acceptance criteria.** Written from the rules above after the code was built; each is covered by the test of the same number in `src/test/recommend.test.js` ("US04b ACn").

1. Given the target falls between two clubs I own, when I request a recommendation, then I get the longer club with a lighter swing, shown as a percent of full power to the nearest 5%.
2. Given the target is within 25% of the gap above the shorter club, when I request a recommendation, then I get the shorter club at a full swing; at exactly 25% it is the longer club.
3. Given a lie, when I request a recommendation, then the distance to the pin is divided by that lie's factor (tee 1.0, fairway 1.0, rough 0.92, deep rough 0.85, sand 0.87), so a different lie can change the club.
4. Given I am not on the tee, when I request a recommendation, then it never recommends the Driver. (negative)
5. Given I am in deep rough, or in sand more than 50 yards from the pin, when I request a recommendation, then it never recommends a club longer than a 7 iron; 8 and 9 iron and the wedges are allowed. (negative)
6. Given I am in sand within 50 yards of the pin, when I request a recommendation, then it is the Sand Wedge, or the owned club with the most loft if I have none.
7. Given any bag, lie and distance, when I request a recommendation, then it only ever recommends a club I own. (negative)
8. Given no club in my bag fits the lie, when I request a recommendation, then I get no club and a reason ("Pick one from your bag"). (negative)

Also tested, unnumbered: below the shortest club it is that club with a lighter swing, and above the longest club it is that club at a full swing; slope and stance never change the recommendation.

**Evidence.** Product owner's own rules, 2026-11-02.

---

### US04c · Distance to the middle of the green from GPS (#40)

Version v1.6.0. Added 2026-12-10 (owner). Issue #40. **Shipped 2026-12-10** (PR #112; deployed to Hosting, see `docs/changelog.md`). Replaces the dropped Mapbox design (`decisions/mapbox-dropped.md`): no map, no saved pins, no outside service or token.

**Field check (owner, 2026-12-10, M).** The owner tried "Use my location" on the live site at Drumlins, on an iPhone (iOS 27.2.1, Safari), on the tees and on the fairways, and it worked. Manual check on a real device: no script, no saved output, and no accuracies, distances or hole numbers were recorded. It is not repeatable from the repo; `npm run test:gps` still covers the logic and the layout in headless Chrome. See `docs/test-plan.md`, "Owner's field check at Drumlins".

**Story.** As a golfer on the course, I want a "Use my location" button next to the distance field that fills in my distance to the middle of the green from my phone's GPS, so that I don't have to type a rangefinder yardage.

**Decisions (owner, 2026-12-10).**
- Manual entry stays the default and unchanged. GPS only fills the field when tapped, and the golfer can still edit it. Manual entry is still the offline-proof path (`docs/03-architecture.md` §7).
- The distance is measured from the phone's location to the green center of the hole in view (`holeGreens`, #75 and #91), including an earlier hole opened with Previous hole. The value is to the middle of the green, not to the pin, and the hint says so. It is a placeholder for a rangefinder, not a replacement.
- The location comes from the browser's own geolocation (`navigator.geolocation`), with a 5-second wait. No network request is made, so it works offline wherever the phone can get a fix.
- Courses without coordinates (the eight placeholder courses) show no button.
- A fix worse than ±30 yards does not fill the field. Over 600 yards means the golfer is not on this hole.
- On iPhone and Android the browser needs Precise Location turned on for it; otherwise the fix is too weak and the app asks for the distance by hand.

**Acceptance criteria** (each is covered by the test of the same number in `src/test/us40.test.js` ("US04c ACn"), and the browser check `npm run test:gps`)

1. Given the course has green coordinates for the hole in view, when I open the recommendation page, then a "Use my location" button sits next to the distance field, and nothing fills until I tap it.
2. Given I tap it and get a fix of ±30 yards or better, when the distance to the green center is 600 yards or less, then the field fills with whole yards, "±N yds" shows next to it, and the field stays editable. Typing in the field clears the accuracy note.
3. Given I opened an earlier hole with Previous hole, when I tap it, then the distance is measured to that hole's green.
4. Given the course has no green coordinates, or there is no active round, when the page loads, then the button is not shown. (negative)
5. Given permission is denied, location is off, the browser has no geolocation, or there is no fix within about 5 seconds, when I tap, then I see a short message for that case and the field is unchanged. (negative)
6. Given the distance is over 600 yards, when I tap, then I see "You don't seem to be on this hole" and the field is unchanged. (negative)
7. Given the fix is worse than ±30 yards, when I tap, then the field is not filled and I see "GPS signal too weak (±N yds). Enter the distance by hand, or make sure Precise Location is on for your browser in your phone's location settings." (negative)
8. Given I am offline, when I tap, then it works as in 2, because there is no network request. The recommendation itself is unchanged and makes no network call.
9. Given a typed or prefilled distance, when a GPS read fails, is too weak or too far, then my value stays. A tap never clears anything. (negative)

**Evidence.** I2-#1 "use a rangefinder"; concept brief: golfers already use GPS tools to see how far they are. Product owner's design, 2026-12-10.

**Issue 2 (#113): layout polish, v1.6.1.** Added 2026-12-10 (owner). **Shipped 2026-12-10** (PR #114; deployed to Hosting, see `docs/changelog.md`). Layout only; every message and fill rule above is unchanged.

1. Given a course with green coordinates, when I open the recommendation page at 375 px, then the distance field, "yards" and "Use my location" are on one row, and the button is aligned to the right edge of the row.
2. Given a good fix has filled the field, when the accuracy note shows, then it is on the same row too, inside the card, and nothing scrolls sideways at 375 px.
3. Given the button, when I measure it, then it is at least 44 px tall.
4. Given the hint text under the distance row, when it shows, then there is clear space (at least 12 px) between the row and the hint.
5. Given the page before and after, when I use it, then every message, fill rule and the recommendation are unchanged. (negative: no behavior change)

Covered by `npm run test:gps` (the row, right-alignment, 44 px and spacing checks, with and without the accuracy note) and the unchanged US04c tests.

**Issue 3 (#119): the distance field is wide enough, v1.7.1.** Added 2026-12-10 (owner). **Shipped 2026-12-10** (PR #120; deployed to Hosting, see `docs/changelog.md`). Layout only; every message and fill rule above is unchanged. The owner saw three-digit numbers such as 475 cut off. In headless Chrome at 375 px the digits needed 44 to 47 px of a 52 px field, and desktop Chrome's up and down arrows (about 15 px) take that room when the field is hovered or focused, which is the most likely cause; the owner's phone was not measured.

1. Given a distance from 0 to 600 (100, 475, 600 and the widest-digit 888), when it is in the field at 375 px, then every digit shows fully with at least 6 px to spare (now 11 to 14 px).
2. Given a browser that draws up and down arrows in a number field, when I focus or hover the field, then the arrows are hidden and take no space.
3. Given a good fix with the "±N yds" note showing, including "±30 yds", when the page is at 375 px, then the field, "yards", the note and Use my location are on one row, the button right-aligned inside the card, and nothing scrolls sideways.
4. Given the button, when I measure it, then it is at least 44 px tall.
5. Given the page before and after, when I use it, then every message, fill rule and the recommendation are unchanged. (negative: no behavior change)

Covered by `npm run test:gps` (the fit check ran red on the old CSS and green after).

**Issue 4 (#121): pages never wait forever, and a diagnostics page, v1.7.2.** Added 2026-12-10 (owner). Bug found on the owner's iPhone (iOS 27.2.1, also in the Google app, so WebKit-wide): after starting a round the hole screen shows "Hole" with no number, the recommendation page shows only its header, and End round does nothing. Reproduced in Chrome by making Firestore's IndexedDB never answer; **not yet seen on the phone**, so the cause on the phone is unconfirmed. Fix 4 (changing Safari's cache mode) waits for `/debug.html` to show the cause. Fix 1 (version query strings) is the next issue, v1.7.3.

1. Given a Firestore read that has not answered in 6 seconds, when a page loads, then it reads the offline cache (2 more seconds) and shows that with no message if the cache has it; after one slow read, later reads skip the server for 30 seconds. An empty cache result is no answer, except for a round's scores (a new round has none).
2. Given neither server nor cache answers, when 8 seconds pass, then "Couldn't load. Tap to retry." shows at the top, 44 px tall, and tapping it reloads.
3. Given a page not loaded after 9 seconds for any reason, or an uncaught error before it loads, then the same message shows, and goes away if the page finishes later.
4. Given End round that cannot read the round within 8 seconds, then "Couldn't end the round. Tap to retry." shows and stays, and the golfer stays on the hole screen. With the round cached, End round works as before.
5. Given Firestore answers normally, then nothing changes. (negative)
6. Given `/debug.html`, when opened, then it times Auth, IndexedDB and Firestore (cache, server, and a control with no offline cache) with "no answer in 8 s" for a step that hangs, and fits 375 px. No page links to it. (negative)

Covered by `src/test/us121.test.js` and `npm run test:limit` (nine of fifteen steps failed on the old code).

**Issue 5 (#123): the diagnostics page waits for the sign-in and shows the stored sign-in and the Firestore cache database, v1.7.3.** Added 2026-12-10 (owner). On the owner's iPhone `/debug.html` said "not signed in (0 ms)" while the app worked, and listed no Firestore database. The cause of the second is that Firestore creates its cache database only on first use, and the list ran before any Firestore step; the cause of the first is not known (the sign-in check already waits for `authStateReady`).

1. Given a signed-in golfer, when the page runs, then the sign-in check waits up to 5 s more for the first auth event before saying "not signed in".
2. Given any state, then a step shows how many sign-in records are stored on the device.
3. Given not signed in, then the Firestore cache read still runs (it needs no sign-in) so the cache database is created; only the server and control reads are skipped.
4. Given the database list, then it runs after the Firestore steps and says whether a Firestore cache database exists.
5. Given any app page, then none links to `/debug.html`. (negative)

Covered by `src/test/us123.test.js` (source checks, plus a parse check of the page script).

**Issue 6 (#125): scripts and styles are version-stamped on deploy, and a mixed page reloads once, v1.7.4.** Added 2026-12-10 (owner). After clearing Safari's website data the owner's phone worked, so the likeliest cause of the earlier hang is a stale mix of cached files (Hosting serves everything with `max-age=3600`). The change to Safari's cache mode (fix 4) is dropped. **Shipped 2026-12-10** (see `docs/changelog.md`).

1. Given a deploy, then every local script, stylesheet and module import carries `?v=<build id>`, stamped by a predeploy step and removed by a postdeploy step, so git never holds a stamp.
2. Given stamping twice, or unstamping, then the result is the same as once and the files return byte for byte; remote addresses never change. (negative)
3. Given a module imported from two files, then every importer uses the identical stamped address.
4. Given a page whose build id differs from its `build.js` (new page with an old script or the reverse), then it reloads once, and if still different it does not reload again. (negative: no loop)
5. Given matching builds or an unstamped checkout, then nothing reloads and nothing changes. (negative)
6. Given the offline checks, then they still pass with stamped addresses.

Not covered: `index.html` (sign-in) has no build check, because it has no guard script; it is stamped like the others. Covered by `src/test/us125.test.js` and `npm run test:stale` (3 of 8 steps fail on the old code).

**Low-priority note (found 2026-12-10 while testing #125, not fixed): End round can skip ending the round.** On the hole screen, End round is a plain link to the dashboard until the page's module has run and attached its handler (the module first waits for the sign-in check). A golfer who taps it in that moment goes to the dashboard without the round being ended. `test:limit` hit this on a slow start and now waits 1.5 s before tapping. The fix would be to make the link do nothing until the handler is attached; it needs its own issue.

**Note (2026-12-10, owner question): offline load time.** With a connection that hangs (not one that is simply off), a page waits the 6 s server limit before using the cache (measured: 6.0 s, `test:limit` AC1). With no signal at all the read fails at once and the page shows in about 0.15 s (`test:offline`, 15 of 15, nine runs). Proposal, not built: use the cache at once and refresh in the background. It changes every page's data flow and needs its own issue; ask the owner first.

---

### US04d · Separate tee shot and approach shot (#115)

Version v1.7.0. Added 2026-12-10 (owner). Issue #115. **Shipped 2026-12-10** (PR #116; deployed to Hosting, see `docs/changelog.md`).

**Story.** As a golfer, I want separate Tee shot and Approach shot buttons on the hole screen, so that the recommendation page starts from the right place for each: the hole yardage and the Tee lie off the tee, a blank distance and the Fairway lie for the next shot.

**Decisions (owner, 2026-12-10).**
- "Recommend a club" on the hole screen is replaced by **Tee shot** (top) and **Approach shot** (below it), then Short game and Read the green. The page title stays "Club recommendation".
- The version is chosen by `?shot=approach` in the page address, next to the existing `?hole=N`. The tee shot is the page exactly as it was (same address as the old button).
- **Next shot →** appears on tee shot results only, bottom-right, styled like Next hole →. After an approach the golfer goes back to the hole and uses Short game.
- Recommendations are calculated exactly as before: `recommendClub` and `shortGameApproach` are untouched.

**Acceptance criteria** (each is covered by the test of the same number in `src/test/us115.test.js` ("US04d ACn"), and the browser check `npm run test:shots`)

1. Given I'm on a hole screen, when it shows, then "Recommend a club" is replaced by **Tee shot** (top) and **Approach shot** (below it), followed by Short game and Read the green. Both follow the hole in view, including an earlier hole opened with Previous hole.
2. Given I tap Tee shot, when the page opens, then it works as it does today: the hole yardage is filled in with its hint and the lie is Tee.
3. Given I tap Approach shot, when the page opens, then the distance is blank, the lie is Fairway, the Tee option is hidden, and no hole-yardage hint shows. The other four lies stay. Use my location works as before.
4. Given I'm on the result screen of a tee shot, when it shows, then **Next shot →** sits in the bottom-right corner, styled like Next hole →, and opens the approach version for the same hole (including a hole opened with Previous hole). Given the result of an approach shot, then Next shot is not shown; the golfer goes back to the hole and uses Short game. (negative)
5. Given the same distance and lie, when I get a recommendation from either version, then it is the same answer; `recommendClub` and `shortGameApproach` are unchanged. (negative)
6. Given an old link or any other `?shot=` value, when the page opens, then it is the tee shot page. (negative)
7. Every changed screen fits at 375 px with no horizontal scrolling.

**Evidence.** Product owner's design, 2026-12-10.

---

### US05 · Short game guidance

**Story.** As a golfer around the green, I want to know what shot approach is best based on my lie and distance so that I make better short game decisions.

**Rules.** Decided in `decisions/short-game-own-rules.md`. All numbers are placeholders, not measured, and the map is a schematic.

**Practice mode (intended, #137, v1.7.5).** With no active round, short game opens anyway in practice mode: the generic placeholder map, the golfer's own clubs, no hole shown. It does not redirect to start a round and does not say "Start a round first".

- Lies are fringe, fairway, rough and sand, read from where the golfer taps the ball. Shots are Putt, Bump & run (Pitching Wedge), Chip (Gap Wedge) and Pitch (Sand Wedge, else Lob Wedge).
- Which shot, first match wins: sand means Sand Wedge (or the owned club with the most loft); fringe means Putt; an obstacle between ball and pin, or a short-sided pin, means Pitch; plenty of green means Bump & run; otherwise 10 yards or less Chip, 11 to 20 Bump & run, over 20 Pitch.
- Strength is a percent of a full swing of that club from the golfer's own bag, to the nearest 5%, never above 100. Rough adds distance here (factor 1.15, lighter swing). Uphill adds 5, 10 or 15% (slight, moderate, steep); downhill takes off 7, 15 or 25%.
- Slope, pin position and obstacles come from the ball and pin positions on the map. A small "Move Pin" button lets the golfer change the pin, and is never required.

**Acceptance criteria** (revised 2026-11-12 from the product owner's rules; AC2 now describes a tap on the map, not GPS)

- Given I'm within 30 yards of the green, when I open the short game feature, then it displays a bird's-eye view of the area around the green, labeled as a placeholder map.
- Given the map is displayed, when I tap where my ball is located, then the app marks my ball position and calculates the distance to the hole from the tapped position.
- Given I've selected my ball position, when I request guidance, then it displays one recommended shot (Putt, Bump & run, Chip or Pitch), the club, a swing strength as a percent of a full swing, and a reason.
- Given I'm on the fringe, in the fairway, in the rough or in the sand, when I request guidance, then the recommendation changes with my lie: Putt with the ball line from the fringe, Sand Wedge from the sand, and a lighter swing from the rough than from the fairway at the same distance.
- Given the green slopes up or down along the line from my ball to the pin, when I request guidance, then the swing strength rises for uphill and falls for downhill by the amounts above.
- Given an obstacle sits between my ball and the pin, or the pin is short-sided, when I request guidance, then the recommendation is a Pitch; given the pin has plenty of green, it is a Bump & run.
- Given the map is displayed, when I tap "Move Pin" and then a spot on the green, then the pin moves there and the next recommendation uses the new position. Moving the pin is optional.
- Given I'm on the fringe, when I request guidance, then it recommends a Putt without checking my bag, and shows the ball line on the map and in words.
- Given my bag has no Sand Wedge, when I'm in the sand, then it recommends the club with the most loft that I own. (negative)
- Given I tap outside the 30-yard area, when the tap lands, then I see a clear message and no recommendation. (negative)
- Given my tap is on the green, when I tap, then I'm pointed to putting guidance instead of short game guidance. (negative)

**Evidence.** I1-#2 "made some bad decisions around the green"; I1-#3 "I should've taken a different approach with my short game." Rules: product owner's own, 2026-11-12.

---

### US05b · Drumlins greens match the real course (#75, #78)

Version v1.2.0. Added 2026-12-09 (owner). Two issues, in this order: **#75** (data) then **#78** (the map, after the owner sent the screenshots). **Part 1 (#75) shipped 2026-12-09** (PR #76; the live Drumlins document has the coordinates and an unchanged `holeYards`, see `docs/changelog.md`). **Part 2 (#78) shipped 2026-12-09** (PRs #79 and #80; deployed to Hosting, and the live Drumlins document has `holeShapes` with `holeYards` unchanged, see `docs/changelog.md`). The owner then checked every Drumlins hole on a phone, which led to #82 (holes 10 and 16) and the fixes in v1.2.1 (see `docs/changelog.md`).

**Field check (owner, 2026-12-10, M).** The owner used the short-game map at Drumlins on the live site, on an iPhone (iOS 27.2.1, Safari), and it worked. Manual check on a real device with no script and no saved output; which holes were tried was not recorded. The earlier check of every hole on a phone (#82, 2026-12-09) is separate. See `docs/test-plan.md`, "Owner's field check at Drumlins".

**Story.** As a golfer at Drumlins, I want the short-game map to look like the green I'm standing at, so that the distance, lie and obstacles it reads match what I see.

**Decisions (owner, 2026-12-09).**
- Coordinates are `{ lat, lng }` maps, in lists `holeTees` and `holeGreens` on the Drumlins course document. The owner enters tee and green-center coordinates from OpenStreetMap; approximate is fine.
- The tee-to-green check is a **warning, never a test failure.** Scorecard yards follow the fairway, so doglegs read short; the owner reviews the listed holes.
- Each Drumlins green is drawn as an **oval** with real width, depth and rotation, and bunkers and the fairway near the green are ovals too. No polygons: the existing ellipse tap and line logic (`inEllipse`) stays. The pin starts at the green's center; Move pin is unchanged.
- The lightest green in the screenshots is rough, the darker green is fairway; everything that is not green, fairway, bunker or tee is rough. The fairway near each green is traced too (one to three ovals). The map is drawn play-up. Shapes live on the course document as `holeShapes`.
- Slope and grade stay placeholders. The OSM screenshots are a tracing reference only and are not served by the app.
- Only Drumlins gets real data. The eight other seeded courses are made-up placeholders (`scripts/local-courses.json`, emulators only) and keep the generic map.
- Attribution: the map legend says the shapes are traced from © OpenStreetMap contributors and approximate (rough is simply what the ovals do not cover). Coordinates are derived from OSM data (ODbL); no tiles are used or requested.

**Issue 1 (#75): tee and green-center coordinates in the course data**

1. Given a course with `holeTees` and `holeGreens`, each 18 `{lat, lng}` maps with valid numbers, when `validateCourse` runs, then there are no problems.
2. Given a list with the wrong length, a missing `lat` or `lng`, a text value, `lat` 91, `lng` -181 or an extra key, when `validateCourse` runs, then it names the problem. (negative)
3. Given a course with neither list, when it is validated, then it is still valid, so the placeholder courses are untouched.
4. Given decimal coordinates, when `toRestFields` runs, then they become `doubleValue`, whole numbers stay `integerValue`, and a list of maps becomes an `arrayValue` of `mapValue`; a round trip loses no digits.
5. Given a hole whose straight-line tee-to-green distance differs from `holeYards` by more than 10%, when `holeDistanceWarnings` runs, then that hole is listed with both numbers; a hole within 10% is not.
6. Given the seed or upsert script runs on Drumlins, when a hole is outside 10%, then a warning is printed and the script still succeeds, and no test fails because of it. (negative)
7. Given the real Drumlins data, when I read `courses-data.json`, then each of the 18 holes has a tee and a green-center coordinate that came from the owner's template.
8. Given the emulators, when I run `node scripts/seed-courses.js`, then Drumlins is seeded with the new fields, and a re-run says "left as is".

**Issue 2 (#78): the Drumlins map draws the real green, bunkers and fairway**

Starts after #75 is merged and the owner has sent the screenshots. Per hole it adds `holeShapes` to the Drumlins course document: the green's width, depth and rotation, each bunker and each fairway oval (width, depth, rotation and offset in yards from the green's center), traced from the screenshots by colour (approximate, labelled so). The owner's calls on 2026-12-09: the lightest green in the screenshots is rough, the darker green is fairway, and everything outside the green, fringe, fairway and bunkers is rough; fairway is traced as ovals; the map is drawn play-up; shapes live on the course document; the tracing tool stays outside the repo; the fringe's one-yard putting band is kept (confirmed by the owner on 2026-12-09, see `decisions/short-game-own-rules.md`).

1. Given an active Drumlins round on hole N, when I open short game, then the map draws hole N's green as an oval with its width, depth and rotation, its bunkers as ovals, and the fairway near the green as one to three ovals.
2. Given that map, when I tap on the green, on the fringe, in a bunker, in the fairway and elsewhere, then each is read as green, fringe, sand, fairway and rough by the existing ellipse logic with the rotation applied, and a ball with a bunker between it and the pin reads as an obstacle.
3. Given that map, when it opens, then the pin starts at the green's center and Move pin works as today; the 30-yard ring is centered on the pin.
4. Given the legend on a Drumlins hole, when I read it, then it reads "Drumlins, hole N · Shapes approximate, from © OpenStreetMap contributors · Dashed ring: 30 yards" with the link on the credit, and no longer calls the map a placeholder. (negative: the legend on other courses is unchanged)
5. Given a round on any other course, or no round, when I open short game, then the generic placeholder map and its legend show as today. (negative)
6. Given the active round cannot be read, or the hole has no shape, when I open short game, then the generic map shows with no uncaught error. (negative)
7. Given the code, when I search it, then the rotation is handled by ellipse tests only (no polygon code), `recommendClub` and `shortGameApproach` have no network call, and the existing short-game tests pass unchanged. (negative)
8. Given the `holeShapes` data, when the tests run, then every hole has a green 15 to 35 yards each way, bunker centers sit outside the green, and the validator rejects a missing, negative, oversized, out-of-range or extra-key value. (negative)
9. Given short game at 375 px, when it opens on every Drumlins hole, then there is no horizontal scrolling and the green is on screen.
10. Given `src/`, the repo and the deployed site, when I search them, then no OSM screenshot, key path or tracing tool is among them. (negative)
11. Given the live site after the owner's yes, when I read `courses/drumlins`, then `holeShapes` has 18 entries and `holeYards` still equals the scorecard.

**Issue 3 (#82): redraw Drumlins hole 10's fairway and hole 16's green, shipped 2026-12-09** (v1.2.1, a data fix after the owner checked every hole on a phone)

Hole 10 had two stray fairway ovals (a thin line across the hole and a ring just larger than the green); hole 16's green was drawn about 21 by 29 yards when the real surface is close to round. `hole16.png` has one green region of about 491 square yards (23 by 28 yards), so nothing else had been merged into it: the moment fit stretched an egg shape into a long oval. The other 16 holes stay as they are.

1. Given the Drumlins data, when I read hole 10, then it has exactly one fairway oval, the strip along the line of play (50.7 yards long, 22.8 wide), and no oval narrower than 10 yards. (negative)
2. Given the Drumlins data, when I read hole 16, then the green is within 10% of round and about 25 yards across, the area of the traced surface (within 10%).
3. Given the other 16 holes, when the tests run, then their `holeShapes` are what they were. (negative)
4. Given short game on Drumlins holes 10 and 16, when it opens, then the map draws the new shapes, with no horizontal scrolling at 375 px and no uncaught error.
5. Given the live site after the owner's yes, when I read `courses/drumlins`, then hole 10 has one fairway oval, hole 16's green is 25 by 25, and `holeYards` still equals the scorecard.

**Issue 4 (#85): fairway collar round the green on holes 10 and 16, hole 10 strip on the line of play, shipped 2026-12-09** (v1.2.1, a follow-up to #82 after the owner's recheck)

The real screenshots show a band of fairway colour about 2 yards wide all round each green, so holes 10 and 16 get a collar: an oval with the green's own rotation, centered on it, 4 yards larger each way (hole 10: 29.2 by 31.5; hole 16: 29 by 29). On hole 16 it joins the two fairway pieces behind the green. Hole 10's approach strip was tilted 20 degrees off the line of play (rotation 174.5 against a tee-to-green bearing of 14.3), so on the play-up map it leaned left; it is refit with rotation 14.3 and its axis through the green center (24 by 50 yards). Against the screenshot this costs about 3 points of lie agreement on hole 10 (97% to 94%) compared with the best unconstrained fit; the owner asked for the line of play. Hole 16's agreement goes from 94.7% to 93.1% with the collar and the circular green. No other hole changes.

1. Given holes 10 and 16, when I read their fairway ovals, then each has a collar centered on the green, with the green's rotation, 2 to 6 yards larger in width and depth, so the green is surrounded on all sides.
2. Given hole 10, when I read its approach strip, then its rotation equals the tee-to-green bearing (within 0.5 degrees) and its axis passes through the green center (within 1 yard).
3. Given hole 16, when I check the two outer fairway pieces, then each overlaps the collar outside the green, so they join up behind it.
4. Given the other 16 holes, when the tests run, then their `holeShapes` are what they were. (negative)
5. Given short game on holes 10 and 16, when it opens, then the map draws the new shapes with no horizontal scrolling at 375 px and no uncaught error.
6. Given the live site after the owner's yes, when I read `courses/drumlins`, then holes 10 and 16 have the new fairway ovals and `holeYards` still equals the scorecard.

**Known limits (recorded, not bugs).** The hole 2 bunker's center is about 30 yards from the green's center and it is 26 yards long, so the edge of the 60-yard-wide map cuts it off. The screenshots cover 80 to 100% of the 30-yard area, and where a frame ends the map reads rough. Slope stays the placeholder.

**Definition of Done.** Per issue: tests pass and the app runs; issue 1 also shows the owner the distance warnings and does not touch the live database until the owner says yes. Backlog, test plan, architecture doc and its change log, todo and changelog updated.

**Evidence.** Product owner's request, 2026-12-09: the short-game map is a generic placeholder, and Drumlins can have the real thing.

---

### US05c · Farmington Woods is a second real course (#91)

Version v1.4.0. Added 2026-12-09 (owner). Two issues, in this order: **#91** (data) then **#94** (shapes, with water, after the owner sent the OSM screenshots). Goes before #66. **Issue 1 (#91) shipped 2026-12-09** (PR #92; the live `courses/farmington-woods` was added and `courses/drumlins` read back unchanged, see `docs/changelog.md`). **Issue 2 (#94) shipped 2026-12-10** (PR #95, v1.5.0; Hosting deployed and the live `courses/farmington-woods` `holeShapes` read back with `courses/drumlins` unchanged, see `docs/changelog.md`).

**Story.** As a golfer at Farmington Woods, I want to find the course in the picker and get its real par, yardage and short-game map, so that the app works at my course as it does at Drumlins.

**Decisions (owner, 2026-12-09).**
- Same approach as Drumlins: scorecard from the owner, tee and green-center coordinates from OpenStreetMap, shapes traced from screenshots into `holeShapes` on the course document, slope and grade stay placeholders.
- Course id `farmington-woods`. One tee set supplies `holeYards`, `holePars`, `par` and `slope`; other tees are not entered.
- Rating, stroke index and the tee name live in `src/assets/farmington-holes.js` only (as `drumlins-holes.js`), not in Firestore. No schema change.
- The picker needs no code change (it filters the `courses/` documents by name). The search placeholder stays "Drumlins", unchanged.
- The tee-to-green check is a warning, never a test failure. The live apply is a dry run first; Drumlins must show as unchanged.

**Issue 1 (#91): the course is in the picker with real par and yardage**

1. Given `courses-data.json`, when I read it, then it holds `drumlins` and `farmington-woods` and `validateFile` finds no problems.
2. Given the Farmington Woods entry, when the tests run, then its par, slope, `holeYards` and `holePars` equal the scorecard in `farmington-holes.js`, and the stroke indexes are 1 to 18 once each.
3. Given 18 tee and 18 green-center coordinates, when the tests run, then each is a valid `{lat, lng}`; a hole whose tee-to-green line is more than 10% off the scorecard is warned about and no test fails because of it.
4. Given the Drumlins entry, when I compare it before and after, then it is identical. (negative)
5. Given the emulators, when I search "Farm" and then "Drumlins", then each shows one row, and a Farmington Woods round shows the real yardage and par per hole.
6. Given a Farmington Woods round, when I open short game, then the generic placeholder map shows with no error. (negative)
7. Given the live dry run, when I read the plan, then it says add `farmington-woods` and `drumlins` unchanged, and nothing is written before the owner's yes.
8. Given the live site after the owner's yes, when I read `courses/`, then both courses are there and `courses/drumlins` is unchanged.

**Issue 2 (#94): Farmington Woods short-game shapes, with water and a collar round each green**

**Shipped 2026-12-10.** Version v1.5.0 (water is new behaviour for golfers). The owner sent 18 OpenStreetMap screenshots on 2026-12-10 (kept outside the repo). The owner's calls: same approach as Drumlins (ovals for greens, bunkers and fairway, play-up, the shortened legend crediting © OpenStreetMap contributors); scale 20 m = 137 px at Drumlins, about 134 px at Farmington's latitude (all screenshots at one zoom); teal is green, the darker green is fairway, the lightest green is rough, tan is sand, blue is water (ponds and thin streams); the **collar** is a ring round each green as wide as the measured gap between the green and the darker fairway, shaped like the green, counted as fairway, with the one-yard fringe band unchanged; the flag, the hole line, the dashed boundary and red-dashed lines are ignored; the long greens on holes 4, 10 and 11 are real and stay as traced; after the first previews the fairway besides the collar is **one vertical oval per hole** (play-up, from the bottom edge, as wide as the fairway, stopping where it ends; none on holes 7 and 15, where the frame shows no fairway, nor on hole 4, by the owner's call; on holes 9 and 16 the oval stops at the front of the green); no bunker overlaps a green or a collar (six were moved clear). The owner approved the water proposal on 2026-12-10: water is an optional `water` list on a hole's shape; the lie order is sand, green, fringe, water, fairway, rough; a ball in water gets "In the water: take a penalty drop." with no club and no power; water between the ball and the pin is an obstacle like a bunker; grey and beige areas (roads, parking, land off the course) are not traced and read rough; a hole with no fairway near the green gets the median collar width.

1. Given the Farmington Woods entry, when I read `holeShapes`, then it has 18 entries, each a green, a list of bunkers and a list of fairway ovals (the collar, then at most one vertical fairway oval running up from the bottom edge, none on holes 7 and 15) and a `water` list where blue lies inside the map, and `validateFile` finds no problems; `holeYards` is still the scorecard.
2. Given each hole, when the tests run, then the green is an oval within 10% of the traced area, no bunker overlaps it or a collar (negative), and the long greens on holes 4, 10 and 11 are kept. (Sizes are yards at about 6.13 pixels per yard.)
3. Given each hole, when I read its fairway ovals, then one is a collar centred on the green with the green's rotation, wider and deeper than it by twice the measured gap; holes 7 and 15, with no fairway near the green, use the median gap (2.0 yards); holes 9 and 16, where the fairway touches the green, have no gap and no collar. The one-yard fringe band still reads "fringe", and the collar never reads rough. (negative)
4. Given the holes with blue inside the 60 by 52 yard map (2, 5, 6, 13 and 15), when I read them, then each has `water` ovals (1 to 8) tracing the pond or stream, they do not cover the pin and clip under 5% of a green; the other 13 holes have none. The ponds on holes 4 and 18 lie 40 or more yards from the green, beyond the map, so they are not traced. (negative)
5. Given a tap in water, when I tap Get guidance, then the page says "In the water: take a penalty drop." with no club and no power; a tap on the green, fringe or sand never reads water, and water wins over the collar. (negative)
6. Given water between the ball and the pin, when guidance is computed, then `obstacle` is true and the shot is a Pitch; water that only clips the green does not count, and a ball in water is not blocked by that water. (negative)
7. Given grey, beige or off-course areas, when I read the data, then none are traced and a tap with no oval under it reads rough. (negative)
8. Given a Farmington Woods hole, when short game opens, then the map is play-up, the pin starts at the green centre, water is drawn under the green, and the legend reads "Farmington Woods, hole N · Shapes approximate, from © OpenStreetMap contributors · Dashed ring: 30 yards" with the link on the credit; the Drumlins legend and the generic legend are unchanged. (negative)
9. Given Drumlins, when the tests run, then its `holeShapes` and `holeYards` are what they were (hash), it has no water, and `recommendClub` and `shortGameApproach` have no network call. (negative)
10. Given short game at 375 px on all 18 Farmington Woods holes, then there is no horizontal scrolling and the green is inside the map (`npm run test:map`).
11. Given `src/`, the repo and the deployed site, when I search them, then no OSM screenshot, key path or tracing tool is among them. (negative)
12. Given the live site after the owner's yes, when I read `courses/farmington-woods`, then `holeShapes` has 18 entries, `holeYards` still equals the scorecard, and `courses/drumlins` is unchanged.

**Issue 3 (#97): holes 3 and 18 fairway centred on the line of play, a collar on holes 9 and 16**

**Shipped 2026-12-10** (PR #98; live `holeShapes` read back, see `docs/changelog.md`). Version v1.5.1, added 2026-12-10 after the owner checked Farmington Woods on a phone. Data only (`scripts/courses-data.json`); no Hosting redeploy.

1. Given holes 3 and 18, when I read the fairway oval, then its centre is on the line of play through the green centre (under 0.1 yard sideways) and its width, depth, rotation and far end are unchanged, so its top overlaps the bottom of the green.
2. Given holes 9 and 16, when I read `holeShapes`, then each has a collar centred on the green, turned like it, 4.0 yards wider and deeper (the 2.0 yard median gap, as on holes 7 and 15), and the oval still stops at the front of the green.
3. Given any Farmington Woods hole, when the tests run, then no bunker overlaps a green or a collar (negative).
4. Given greens, bunkers, water and the other fairway ovals, when compared with before, then they are identical (hash); Drumlins is identical (negative).
5. Given hole 13, when I read its fairway oval, then it is 15 yards wide instead of 9.9 (owner, 2026-12-10), with the same centre, rotation and depth (so the same direction and end point), and it covers neither the bunker nor the water (negative).
6. Given the live site after the owner's yes, when I read `courses/farmington-woods`, then it equals the file and `courses/drumlins` is unchanged.

Found while checking (owner asked for the list before any change): other fairway ovals whose centre is off the line of play are 18 (23.6 yd), 13 (16.0), 3 (15.6), 1 (11.1), 11 (7.0), 2 (5.3), 6 (3.9) and 17 (3.6); holes 5, 8, 9, 10, 12, 14 and 16 are within 3.3 yd. The owner kept 1, 2, 6, 11 and 17 as they are. Only 3 and 18 are moved in #97, and 13 is widened.

**Definition of Done.** Per issue: tests pass, the emulators and the app run without error, and the backlog, test plan, architecture doc, README, change log and todo are updated. The live database is not touched until the owner says yes.

**Evidence.** Product owner's request, 2026-12-09: add Farmington Woods as a second real course.

---

### US06 · Putting guidance with slope and line

**Practice mode (intended, #137, v1.7.5).** With no active round, putting opens anyway in practice mode with a placeholder slope. It does not redirect to start a round and does not say "Start a round first".

**Story.** As a golfer standing over a putt, I want to see the line and speed guidance for my putt so that I can make better read decisions instead of guessing on the green.

**Acceptance criteria**

- Given I'm on the green and ready to putt, when I open the putting guidance feature, then it displays a bird's-eye view of the green.
- Given the bird's-eye view is displayed, when I tap on the map where my ball is located, then it marks my ball position.
- Given I've selected my ball position, when the map displays, then it shows arrows indicating the slope direction and where the ball will break.
- Given the slope is displayed, when I look at the map, then it shows the optimal putting line from my ball to the hole.
- Given I've received the putting line, when I view the recommendation, then it displays how hard to hit the putt (soft, medium, firm).
- Given I selected my ball position incorrectly, when I tap the ball marker, then I can move it to the correct position. (undo)

**Evidence.** I1-#5 "putting is probably the hardest part."

---

### US07 · Competitive match mode

**Status: Not built:** only one of the two interviewed golfers plays matches, so it serves a narrower need than the Must stories. It also needs strategy rules (when to play aggressive or safe) that haven't been tested with golfers. Nothing in `src/` implements it.

**Story.** As a golfer in a match against an opponent, I want to know if I should play safe or aggressive based on the score so that I can make better strategic decisions.

**Acceptance criteria**

- Given I'm about to play a match against an opponent, when I select "Start Competitive Match" before the round, then I can invite my opponent to the match.
- Given my opponent accepts the invitation, when they use the app, then our scores automatically sync and I don't need to manually enter their scores.
- Given my opponent doesn't use the app, when the hole is complete, then I can manually enter their score for that hole.
- Given I'm viewing a shot recommendation, when I toggle "Competitive Match" on, then a toggle option is visible to switch between match and standard mode.
- Given I'm down in the match, when I toggle "Competitive Match" on, then the recommendation changes to a more aggressive option.
- Given I toggle "Competitive Match" off, when I view the recommendation, then it shows the standard recommendation, ignoring whether I'm winning or losing. (negative)

**Evidence.** I1-#4 "depends on how my opponent is playing… sometimes I have to try risky shots."

---

### US08 · Record score and track statistics

**Story.** As a golfer finishing a hole, I want to enter my score so that it is tracked accurately throughout the round.

**Acceptance criteria**

- Given I've finished a hole, when I open the app or navigate to scoring, then it prompts me to enter my score for that hole.
- Given I'm entering scores, when I view the scoring screen, then it displays hole number, par, my score, and opponent's score (if in match mode).
- Given I've entered my score, when I submit, then the app records it and the standing is updated.
- Given I enter a negative score or 0, when I submit, then I see "Score must be at least 1". (negative) Why (#133, v1.7.5): a hole always takes at least one stroke, and a hole you picked up or skipped uses Next hole (US08c), never 0. This replaces "Score must be 0 or greater".
- Given I leave the score blank, type something that is not a number, or type a decimal such as 4.5, when I submit, then I see "Enter your score as a whole number" and nothing is saved (a decimal is rejected, not cut to 4). (negative; #133, v1.7.5)
- Given I enter a score over 20, when I submit, then I see "Score can't be more than 20". (negative; #133, v1.7.5)
- Given I've entered a score already, when I enter a different score, then the new score replaces the old one (mistakes get fixed).

**Evidence.** CB — score tracking enables learning and statistics.

---

### US08b · View past rounds and scores

**Story.** As a golfer who has finished rounds, I want to see my previous rounds and the score on each hole, fix a mistake, or delete a round, so that my history stays accurate. A round is saved automatically when I tap End round.

**Acceptance criteria**

- Given I have finished one or more rounds, when I open Round history, then I see them newest first, each with its date, course, holes played, total strokes and score against par.
- Given I'm viewing the list, when I tap a round, then I see my strokes for each hole I played.
- Given I have not finished a round, when I open Round history, then I see "No finished rounds yet" and a link to start one. (negative)
- Given I have a round in progress, when I open Round history, then it is not in the list of finished rounds. (negative)
- Given another golfer has finished rounds, when I open Round history, then I see only my own. (negative)
- Given I'm offline, when I open Round history, then I still see the rounds this device has already loaded.
- Given I'm on a 375-px-wide screen, when I open Round history or a round, then nothing scrolls sideways.
- Given I'm viewing a round, when I change the strokes on a hole and save, then the new score replaces the old one and the round's total and score against par update.
- Given I'm editing a hole, when I enter a blank, non-numeric, decimal, 0, negative or over-20 score and save, then I see the message for it (US08 above: "Enter your score as a whole number", "Score must be at least 1" or "Score can't be more than 20") and the old score is kept. (negative; messages changed in #133, v1.7.5)
- Given I'm viewing a round, when I tap Delete round and confirm, then the round and all its scores are removed and it no longer appears in my history.
- Given I tap Delete round, when I cancel, then the round and its scores are kept. (negative)
- Given another golfer's round, when I try to change or delete it, then it is refused. (negative)

**Evidence.** CB — score tracking enables learning and statistics. Stored since US03 and US08; this story only reads it back.

---

### US08c · Skip a hole without a score

Version v1.3.0. Added 2026-12-10 (owner). Issue #88. **Shipped 2026-12-10** (PR #89; deployed to Hosting, see `docs/changelog.md`).

**Story.** As a golfer who skips or picks up on a hole, I want to move on without entering a score, and add one later if I want, so that the round keeps going and my totals stay honest.

**Decisions (owner, 2026-12-10).**
- **Next hole →** is a text link on the hole page (`round.html`), on the right of a nav row below Enter score; **← Previous hole** is on the left. End round has its own row below and stays as it is, with no confirm. Next hole has an inline confirm whose question has its own line, with Skip hole and Cancel together on the line below.
- A skipped, picked-up and never-played hole are all the same thing: no score, counted nowhere (strokes, par so far, "through N holes").
- Skips are stored as a list of hole numbers on the round document (`skipped`), never as score documents, so every total that reads scores stays right. Rounds saved before this have no list and behave as before.
- The current hole is the first hole from the start hole that is neither scored nor skipped (the old rule, start hole plus scored count, gives the same hole for every existing round; tests prove it). Unless the round is complete it is never a hole that is already skipped or scored.
- The hole page has no list of skipped holes (removed after the owner's first test round). **← Previous hole** opens the *full hole screen* of the hole before (second test round): the marker "Playing hole 2 · You were on hole 3" with "Back to hole 3", and Tee shot, Approach shot, Short game, Read the green and Enter score all work for that hole (a `?hole=N` in the page address, resolved by one pure function). Saving its score returns to the current hole's screen; the current hole never changes from viewing, and nothing deletes a score or un-skips a hole. The chain goes back to the start hole. Round complete keeps its list of skipped holes; scoring from it returns to Round complete.
- In Round history the detail lists every hole on the course (holes before the start hole and holes never reached included), each with its score or a box to enter one. This widens US08b's "each hole I played".
- Picking up and recording a score such as double par is out of scope; a pick-up is a skip.

**Acceptance criteria**

1. Given I'm on the hole page and the round is not complete, when I look below Enter score, then one row holds "← Previous hole" on the left and "Next hole →" on the right (Next hole stays on the right when Previous hole is hidden), and End round is on its own row below, unchanged and with no confirm.
2. Given I tap Next hole, when the inline confirm appears, then the question "Skip hole N with no score?" has its own line and Skip hole and Cancel sit side by side on the next line at 375 px; confirming marks hole N skipped with no score and shows the next hole.
3. Given I tap Next hole, when I cancel, then nothing changes. (negative)
4. Given a hole was skipped, picked up or never played, when I look at the round total, par so far, "through N holes", the history list and the history detail, then it counts for nothing: only scored holes add strokes, par and holes.
5. Given I skipped holes, when I open the hole page, then it shows no list of skipped holes. (negative) Round history and Previous hole are the ways back.
6. Given I'm past the start hole, when I tap Previous hole, then the full hole screen of the hole before the one I was on opens (hole number, Tee shot, Approach shot, Short game, Read the green, Enter score), with "Playing hole 2 · You were on hole 3" and a "Back to hole 3" link; every tool on it works for that hole (its yardage, its green, its score); saving its score returns to the current hole's screen, and the current hole is unchanged.
7. Given I'm on an earlier hole, when I save a blank, non-numeric, decimal, 0, negative or over-20 score, then I see the message for it (US08 above) and nothing changes: a score is never deleted and a skipped hole is never un-skipped except by giving it a score. (negative) Previous hole is hidden on the hole the round started at. (negative)
8. Given I'm on an earlier hole's screen that is not the start hole, when I look at it, then it has its own "← Previous hole", so I can step back to the start hole one hole at a time; there is none on the start hole, and Next hole is not offered on an earlier hole. Holes before the start hole are reachable from Round history only.
9. Given every hole from the start hole through the course's last hole is scored or skipped, when I open the hole page, then Next hole is not offered. (negative)
10. Given I skip the last hole, when I confirm, then I see "Round complete" with the total through scored holes, the skipped holes with Enter score links (styled like the app's other text links) and End round; scoring a hole from that list returns to Round complete with the total updated and that hole off the list; End round works with gaps and no confirm.
11. Given I open a finished round in Round history, when I look at the detail, then every hole on the course is listed, holes before the start hole and holes never reached included, each with its score or a box to enter one; saving a valid score replaces or adds it, and the total, score against par and "through N holes" update.
12. Given I enter a blank, non-numeric, decimal, 0, negative or over-20 score in history, when I save, then I see the message for it (US08 above) and the old value is kept. (negative)
13. Given rounds saved before this feature, when I open them (active or finished), then the current hole and every total are exactly what they were. (negative)
14. Given I tap Skip hole and then tap Next hole again before the page has refreshed, or the hole changed elsewhere while the confirm was open, when the skip runs, then at most the hole the confirm named is skipped, only if it is still the open current hole, and the current hole is never a hole that is already skipped unless the round is complete. (negative)
15. Given I'm offline, when I skip a hole or add a score, then it is saved on the device and syncs later; the recommendation path still has no network call.
16. Given a 375-px-wide screen, when I use the nav row, the confirm, the score page for an earlier hole and the history detail, then nothing scrolls sideways.

**Evidence.** CB — score tracking enables learning and statistics.

---

### US09 · Shot learning and pattern detection

**Status: Not built:** it needs many recorded shot results per golfer before it can learn anything, and the app doesn't record shot outcomes yet. Nothing in `src/` implements it.

**Story.** As a golfer, I want the app to learn from my actual shot results so that recommendations improve over time based on my real performance.

**Acceptance criteria**

- Given I request a club recommendation, when I hit a shot, then it logs both the recommended club and the club I actually used.
- Given I've hit a shot, when I mark my ball position or its location is recorded, then it logs how far I am from the hole after the shot.
- Given I've used a club multiple times with unexpected results, when the app detects a pattern, then it may adjust future recommendations for that club distance.
- Given the app has logged 3+ shots with a club, when I view that club's details, then I can see my actual distance range vs. my input range.

**Evidence.** I2-#2 "misjudged how far I thought the shot would go."

---

### US10 · Public read-only summary page (without sign-in)

**Status: Not built:** it would mean making some golfer data readable without signing in, which goes against the app's deny-by-default privacy rules. It also doesn't help a golfer decide on the course, which is the app's core purpose. Nothing in `src/` implements it.

**Story.** As a player, I want a link I can open and see the current round and standings without signing in so that I don't need to download the app.

**Acceptance criteria**

- Given a round's public link, when I open it signed out, then I see the current hole, my score, my opponent's score, and standings, with no sign-in prompt.
- Given the public link, when I view it, then there is no control that creates, edits or deletes anything. (negative)
- Given the public link on a 375-px-wide screen, when I open it, then the current hole and scores are visible above the fold without horizontal scrolling.
- Given a round that does not exist, when I open its link, then I see "Round not found", not an error page. (negative)

**Evidence.** CB — read-only public links for spectators and casual players.

---

## Documentation

### DOC · README runs the app and matches the build (#34)

README status, run instructions and "What it does" are brought in line with the build so a classmate can run the app from it (D12). `src/README.md` describes the HTML prototype. Version v1.1.0.

### DOC · Test plan maps each MVP acceptance criterion to its test (#38)

`docs/test-plan.md`: each US01 to US06 and US08 criterion beside the test that covers it, the negative cases, and what is not covered and why. CP-M4 deliverable #3. Version v1.1.0.

### DEV · Emulator data survives a restart (#44)

Accounts, bag, rounds and scores are saved when the emulators stop and loaded when they start (`npm run emulators`, folder `emulator-data/`, ignored by git), so a golfer's rounds are still there at the next sign-in. Local only; a live Firebase project is #11. Version v1.1.0.

**Acceptance criteria**

- Given I start the emulators with `npm run emulators` for the first time, when they are up, then they start with no error and the demo seed works.
- Given I have played and ended a round, when I stop the emulators with Ctrl+C and start them again with the same command, then I can sign in with the same account and Round history still shows the round and its scores.
- Given I run the seed script on loaded data, when it finishes, then there is still one demo user, one bag and nine courses, and my rounds are still there. (negative)
- Given I delete `emulator-data/` and start again, when the emulators are up, then they start empty and the seed script recreates the demo account.
- Given I run `npm run test:rules` or `node scripts/smoke.js`, when they finish, then `emulator-data/` is unchanged. (negative)
- Given `git status`, when `emulator-data/` exists, then it is not listed as untracked. (negative)

---

### DEV · Drop Mapbox, plan OpenStreetMap for the later map feature (#47)

**Story.** As the product owner, I want Mapbox removed from the project so that nothing depends on a token or an outside account that did not work, while the later map feature (#40) is planned on Leaflet and OpenStreetMap.

**Acceptance criteria**

1. Given the repo, when I search tracked files for "mapbox" (any case), then the only matches are: the research note, which opens with a "not used" banner; the decision record; the backlog, changelog and todo text that say it was dropped; and the README, if it names `mapbox-api-notes.md`.
2. Given a fresh clone, when I look for `src/assets/config.js` or a `.gitignore` line for it, then neither exists, and no page or module imports a Mapbox token. (negative)
3. Given `docs/decisions/mapbox-dropped.md`, when I read it, then it says Mapbox is dropped, why, and that OpenStreetMap (through Leaflet) is the planned replacement for the later map feature.
4. Given issue #40, when I open it, then its title says Leaflet and OpenStreetMap instead of Mapbox, it carries the `post-mvp` label, it says it needs its own backlog story and tests before any code, and it is still open.
5. Given the app after this change, when I run the tests and open the pages, then 125 logic tests and 14 rules tests still pass and the pages load nothing from outside except the Firebase files. (negative)

**Evidence.** Product owner's decision, 2026-12-05: the Mapbox work did not run (satellite tiles returned 429) and the owner does not want the service.

---

### DEV · Live on Firebase Hosting (#11)

**Story.** As the product owner, I want the app live at a real URL on my Firebase project so that other people, such as my instructor, can create an account, see their past rounds and enter new ones that are saved for later.

**Acceptance criteria**

1. Given the live URL on a phone, when I create an account or sign in, then I reach my dashboard.
2. Given the deployed files and the sign-in page source, when I search them, then no password value, demo login or mock auth appears. (negative)
3. Given I signed in once online, when I lose signal, then the recommendation screen and score saving still work.
4. Given I start a round on the live app, when I search for a course, then the courses I chose to publish appear (Drumlins; and Farmington Woods since #91).
5. Given two accounts on the live app, when one signs in, then it sees none of the other's handicap, clubs or rounds. (negative)

**Evidence.** Product owner's request, 2026-12-05: an instructor can make an account, sign in later and see past rounds.

---

### DEV · The rules test cleans up its emulator (#50)

**Story.** As the developer, I want `npm run test:rules` to leave no Firestore emulator running so that the next test run or `firebase emulators:start` is never blocked by a leftover Java process on port 8080.

**Acceptance criteria**

1. Given I run `npm run test:rules` and every test passes, when I check ports 8080 and 9099, then nothing is listening and no Firestore emulator `java.exe` is left running.
2. Given I run `npm run test:rules` and a test fails, when it finishes, then ports 8080 and 9099 are free and no Firestore emulator `java.exe` is left running. (negative)
3. Given I run `npm run test:rules` twice in a row, when the second run starts, then it starts and passes without my killing anything by hand. (negative)
4. Given the golfer's own emulators are running on 5000, 8080 and 9099, when I run `npm run test:rules`, then it refuses to start, says the ports are in use, and does not stop or kill the golfer's emulators. (negative)

**Evidence.** Observed after the rules tests on 2026-12-05 during #45, #47 and #11: the emulator's `java.exe` stayed running with its parent gone and held port 8080, and was killed by hand each time.

---

### DEV · Stopping the emulators leaves no Firestore emulator running (#52)

**Story.** As the developer, I want `npm run emulators` to leave no Firestore emulator running after `Ctrl+C` so that the next start is never blocked by a leftover Java process on port 8080. Same cause as #50 (Firebase stops only the Java launcher, and on Windows the server survives holding 8080 and 9150). Windows only. Version v1.1.0. Do after #50 (merged), reusing its process-recognition helpers in `scripts/rules-runner-lib.js`.

**Acceptance criteria**

1. Given the emulators are running from `npm run emulators`, when I stop them once with `Ctrl+C` and wait for the prompt, then nothing is listening on 5000, 8080, 9099 or 9150 and no Firestore emulator `java.exe` is left running.
2. Given I stop them with `Ctrl+C`, when I start them again with `npm run emulators`, then the save on exit still wrote `emulator-data/` and the restart imports it (#44 still passes).
3. Given a leftover Firestore emulator from an earlier crash holds 8080 or 9150, when I run `npm run emulators`, then it does not start, prints the leftover process ID and the command to stop it, and neither stops it nor asks me anything. (negative)
4. Given AC1 has just happened, when I run `npm run emulators` again straight away, then it starts cleanly without my killing anything by hand.
5. Given any other program holds one of those ports, when I run `npm run emulators`, then it is reported by port and process ID and never stopped. (negative)

**Evidence.** Product owner's #44 test, 2026-12-06: after both `Ctrl+C` stops a `java.exe` stayed on 8080, and the first time it made the next start fail with "Could not start Firestore Emulator, port taken."

---

### DEV · Seed courses only: remove the demo user and bag, share one course list with live (#55)

**Story.** As the developer, I want the seed script to create only courses, from the same course file the live site uses, so that there is no permanent demo login, and Drumlins is defined once and tested against the scorecard. Version v1.1.0. Do after #52 (merged).

**Acceptance criteria**

1. Given the repo, when I look for `scripts/seed-demo-user.js`, then it is gone and `scripts/seed-courses.js` exists; running it creates no Auth account, no user document and no clubs.
2. Given fresh emulators, when I run `node scripts/seed-courses.js`, then it seeds Drumlins from `scripts/courses-data.json` and the placeholder courses from `scripts/local-courses.json` (9 in all; 10 since #91 added Farmington Woods to the live file), Auth has 0 accounts and no `users/` document exists.
3. Given courses already exist, when I run the seed again, then nothing changes ("left as is") and saved accounts, clubs and rounds are untouched. (negative)
4. Given `scripts/courses-data.json`, when the Drumlins tests run, then its Drumlins entry matches the scorecard in `src/assets/drumlins-holes.js` (par, slope, yardage and par per hole), and the seed script contains no copy of the Drumlins data.
5. Given `scripts/courses-data.json` and `scripts/local-courses.json`, when I read them, then the live file still holds the real courses only (Drumlins only until #91, which added Farmington Woods), the local file is labelled placeholders, and `upsert-courses.js` does not read the local file by default. (negative)
6. Given the scripts, README, CLAUDE.md and every file Hosting serves, when I search them, then none contains `birdie18` or `demo@caddie.app`, and the #11 tests still pass. (negative)
7. Given the README, when a new golfer follows it, then it says to tap "Create account" and add three or four clubs to get a first recommendation, and no longer says to sign in as a demo account.
8. Given the emulators are not running, when I run the seed, then it says to start them with `npm run emulators` and, as before, can only reach the emulators (#11 AC2). (negative)
9. Given `docs/backlog.md`, when I read it, then the low-priority demo-login note is removed, with one line saying why.

**Definition of done**

- Tests pass, and the seed was run on fresh emulators for real: 9 courses, 0 accounts, then a re-run leaves it unchanged.
- The app was opened at 375 px, an account created, clubs added and a recommendation shown.
- README, CLAUDE.md, test plan, architecture doc and its change log updated, and the changelog row added.
- Tests and docs that mentioned the old script point at the new script and data file; changelog history and the old research note are left as they are.

**Not changed.** The #44 story's AC3 mentions "one demo user, one bag"; it stays as history.

**Note removed (AC9).** The low-priority note about the demo login failing once after the #44 restart is gone: the demo user was removed in #55, so there is nothing left to reproduce. The failure was never explained; in the #52 test it failed only because the seed had not run.

**Evidence.** The demo login failed once after the #44 restart for an unexplained reason, and once in the #52 test because the seed hadn't run; a permanent demo account is a password in the repo with no use on the live site.

---

### Low priority note · Recommendations could adjust for elevation on steep holes (found in #75)

Added 2026-12-09 (owner). Hole 18 at Drumlins is steeply downhill, so a club chosen from the scorecard yardage alone would be too long. A later change could adjust the recommendation for elevation on holes like it. It needs elevation data per hole (not collected today), its own story with acceptance criteria and a decision record before any code, and it must keep `recommendClub` pure with no network call. Not planned. The #75 coordinates carry no elevation.

### Low priority note · The prompt comes back before the shutdown has finished

Not to be worked on now. After one `Ctrl+C` in `npm run emulators` (2026-12-06, #52 test), the PowerShell prompt reappeared in the middle of the shutdown output, before the export finished and before the "Cleanup:" line, so the terminal looks ready while Firebase is still saving. Starting another command then could race the save and the cleanup. Unverified guess: the batch-file layers (`npm.cmd`, `firebase.cmd`) exit on `Ctrl+C` and return the prompt while the node wrapper keeps running. Not fixed in #52 or #54.

---

### Low priority note · A custom password-reset page (found in US01c)

Not to be worked on now. The reset email opens Firebase's own page for choosing the new password, in Firebase's styling, not the app's. Build a page in the app only if golfers find the Firebase one confusing.

---

### Low priority note · A change-password screen for signed-in golfers (found in US01c)

Not to be worked on now. US01c covers only a forgotten password. A golfer who is signed in and wants a new password has no screen for it; they would have to sign out and use "Forgot password".

---

### Low priority note · A message of its own for "too many requests" on password reset (found in US01c)

Not to be worked on now. US01c shows "Something went wrong. Please try again in a moment." for every error except no signal, including Firebase's too-many-requests refusal. Give that case its own wording only if golfers hit it.

---

### Low priority note · The site has no favicon (found in the #57 live check)

Not to be worked on now. On 2026-12-06 the live site answered `/favicon.ico` with a 404, the only console entry during the #57 live check at 375 px. No page declares an icon either, so the browser tab and a phone home-screen shortcut show a blank default. Add a small icon (and a link tag in each page) and check the console is clean on the live URL; it needs a hosting redeploy.

---

### Low priority note · The US01b AC1 test checks source text and should check behavior (found in #65)

Not to be worked on now. `src/test/us01b.test.js` (US01b AC1) passes only if `index.html` has `result.ok` within 80 characters of `window.location.href = 'club-setup.html'`. That ties the test to how the code is laid out: when #65 needed one more call after a successful sign-up, the call had to go into a helper above the handler to keep the redirect inside the 80 characters, even though behavior was unchanged. Replace it with a behavior test: a new account created on the sign-up page lands on club setup. The offline browser check (`npm run test:offline`, #65) already does this in its AC4 sign-up step, so it may be enough to assert it there or in a small sign-up check. Other source-text tests have the same weakness (see the known weaknesses in `docs/test-plan.md`).

---

### Low priority note · US04 offline: the recommendation form sometimes waits on the profile read, up to 15 s once (found in the #65 offline check)

**Low priority (owner, 2026-12-09): not planned.** It is rare and usually adds about a second, and the answer is always right. It was ranked next earlier the same day and moved down; #66, which was to come first, was later closed as not planned (2026-12-10), so nothing is ahead of it. Not started, no issue. If it is ever picked up, no fix until the measurement below is done, the issue is made then, the version is set then, and the time limits in AC2 stay placeholders.

**Story.** As a golfer on the course with no signal, I want the club recommendation form to appear straight away every time, so that the one screen I rely on never makes me wait. CLAUDE.md says the recommendation path has no network call; today `getProfile` reads the profile with `getDoc`, which asks the server first.

**What happens today** (measured 2026-12-07 and 2026-12-08, headless Chrome at 375 px on the emulators, golfer with a handicap saved, every page visited online first; full numbers in the #65 section of `docs/test-plan.md`).

- Offline, `recommend.html` usually shows its form in about 0.1 s. In 20 runs on 2026-12-08, **9 took over 400 ms** (473 to 1163 ms, median 370 ms). Earlier runs gave 420, 660, 1592, 1836, 2252 and 2521 ms, and **once the form did not appear for the whole 15 s wait** (only the page's title). The answer was right every time.
- **The delay comes after the page has loaded.** The browser's page-load event came at 26 to 165 ms in every run, slow or fast; what is waited for is `getProfile`, because the form appears only when it resolves.
- **No pattern** with run order, run length or how slow the previous step was. It is not the stale-cache problem (#65 test plan). The session of 2026-12-08 was slow overall (CPU 54% busy with nothing of the check running), so the tail cannot be told apart from machine load yet.
- The old code (before #65) showed no tail in 11 runs (96 to 114 ms), but its runs differ from the fixed code's, and a difference this size turns up by chance about one time in eight. Not conclusive.

**Hypothesis to test first (owner, 2026-12-08).** `getDoc` asks the server and falls back to the cache only after Firestore decides the client is offline, which can take as long as its offline timeout of about 10 s. Reading with `getDocFromCache` first may remove the tail. Against it: most slow runs took 0.4 to 2.5 s, not 10 s, so it would explain the 15 s hang better than the rest.

**Acceptance criteria (proposed; the second and third apply only if the hypothesis holds)**

1. Given the same profile document and no signal, when `getDoc` and `getDocFromCache` are each timed in at least 50 runs on a quiet machine, then the median, the 90th percentile and the slowest of each are recorded in `docs/test-plan.md`, and the hypothesis is recorded as confirmed or refuted.
2. Given no signal, when the recommendation page loads, then the form appears within 1 s in 20 of 20 runs of the offline browser check, with none over 2 s. (The numbers are for the owner to set.)
3. Given a signal, when the profile has changed on the server since it was cached (for example the handicap), then the page shows the server's value once it arrives and never keeps the cached one. (negative)
4. Given no profile document and no signal, when the page loads, then it still shows the form with "no handicap", as #65 requires. (negative, unchanged)

**Definition of done**

- The measurement in AC1 is in the test plan before any code changes.
- The browser check (`npm run test:offline`) is run red on today's code against the AC2 limit, then green after, and both outputs are in the test plan.
- Unit, script and rules tests pass; test plan, changelog, todo and this entry are updated.

**Evidence.** The #65 offline check: 20 runs on 2026-12-08 (01:54 to 02:21), 20 runs on 2026-12-08 (00:10 to 00:24) and 10 on 2026-12-08 in one session with the old code, all saved outside the repo; a rerun at 01:07 showed only the page's title for 15 s.

---

### Low priority note · A hostile-client check of the live rules (found in #11 AC5)

Not to be worked on now. #11 AC5 (two accounts never see each other's data) is covered by the rules tests on the emulator, a headless-Chrome check on the live site (2026-12-05) and the owner's check on two real devices (2026-12-09). All of them use the app's own pages. None tries what a hostile client would: signed in as one live account, read and write another account's `users/{uid}` paths directly (profile, clubs, rounds, scores) and list the `users` collection, and expect 403 each time, then the same signed out. Run it read-only against the live project with two throwaway accounts, delete them afterwards (their data and sign-in), save the output, and record it in `docs/test-plan.md` under #11 AC5. Never write to a real golfer's path.

---

### Low priority note · Offline: a Reload with no signal, and a slow first page on a cold start (found in the offline check, 2026-12-07)

Not to be worked on now. Measured in headless Chrome at 375 px on the emulators, golfer with a handicap, every page visited online first.

- **Reload (pull to refresh) with no signal.** The browser shows its own "No internet" page (ERR_INTERNET_DISCONNECTED) and the app is gone. The app has no service worker, so it cannot serve itself on a reload.
- **How a golfer recovers.** Three things all worked, each tried while still offline unless noted: pressing Back returned to the previous page of the app, loaded from the browser's cache; opening a page's address fresh loaded it (`recommend.html` with its form, `round.html` on the right hole); and when the signal returned, a Reload loaded the page normally. Back only helps if the golfer has an earlier app page in the history. Unsynced scores were still there after each.
- **Cold start with no signal.** After closing and reopening Chrome with the network off, `recommend.html` took about 4 s to show its form (under 100 ms when the browser was already open) and `round.html` about 2.5 s. Both worked.
- **A page cut off during its first online load is not cached.** If a golfer taps away from a page before it has finished loading, with signal, the browser does not keep that page, and a later visit with no signal shows the browser's "No internet" page instead of the app. The offline browser check hit this in its first version (its navigation wait let the next page abort the last one), which is how it was found; it affects a real golfer the same way.
- **The form's time varies when a handicap is saved.** Now its own bug entry above ("the recommendation form sometimes waits on the profile read"), with the later measurements and the hypothesis to test first.
- **Not a concern (owner, 2026-12-07).** Cached pages go stale after an hour on the emulator's headers, and an offline load after that would fail. Golfers reload pages often enough while they have signal, so this is not worked on.
- **Not tested:** the live site and a real phone.

Build a service worker or a visible "reload needs signal" message only if golfers hit this.

---

### Low priority note · `npm run test:skip` failed two steps once and has not failed since (found in #115)

**Low priority (owner, 2026-12-10): not planned, no issue.** On its first run of the #115 branch, `test:skip` failed two steps: AC4 ("holes 1, 2 and 3 are scored and hole 4 is skipped: standing is 13 strokes through 3 holes, current hole 5", saw "on hole 4") and AC15 ("with no signal, skipping hole 5 still moves to hole 6", timed out waiting for hole 6 offline). It then passed 3 reruns and, in a 10 and 10 comparison run interleaved on `main` and on the branch, passed 20 of 20 (both 10 of 10). It failed 1 of 13 branch runs and 0 of 11 `main` runs, which is too few to say the branch caused it; the change touched only which links the check expects on the hole screen. One unproven guess: that run started straight after `test:gps` in the same command, so a leftover Chrome or emulator process may have been involved. If it fails again, record the step, the time and whether another check ran just before, then look at the wait after a skip (the page re-reads the round after `skipHole`) and at what the check waits for before reading the current hole.

---

### Low priority note · Rejected saves are shown to the golfer (#66, found in #57)

**Status: Not planned:** never seen in use. The rules allow golfers to write their own data, so a rejected save is rare. (Owner, 2026-12-10.) Version v1.1.2, added 2026-12-07; GitHub issue #66 is closed as not planned.

**Story.** As a golfer, I want to be told when a save did not go through, so that I never see a club or score vanish with no explanation. Moved from the backlog's low-priority note "Rejected saves are not shown to the golfer" (found in #57).

**What happens today** (measured 2026-12-06, recorded in the #57 section of `docs/test-plan.md`). `writeWithoutBlocking` in `src/assets/db.js` is used by rounds, scores, clubs and handicap.

- A write the server rejects within the 400 ms wait makes the helper throw. The club setup page catches it and shows "Could not save. Try again." The rounds and scores pages do not catch it: an uncaught page error and no message.
- A write queued with no signal and rejected after the signal returns is swallowed (`acked.catch(() => {})`). Firestore drops its local copy about 2 seconds later, and the golfer sees the club or score vanish with no message and nothing logged.

With today's rules a signed-in golfer writing their own data should not be rejected, so this is a silent-failure risk, not a seen bug.

**Decisions (owner, 2026-12-07).** Wording: "Could not save. Try again." inline for an immediate rejection; a banner naming the item for an offline write rejected after the signal returns. The late rejection is caught on the original write promise, not dropped after the 400 ms wait.

**Acceptance Criteria**

1. Given a save the server rejects within the 400 ms wait (club, handicap, club removal, score, start round, end round or delete round), when it happens, then "Could not save. Try again." shows inline on that page, the screen goes back to the server's version, and no uncaught page error appears.
2. Given a write queued with no signal that the server rejects after the signal returns, when the rejection arrives, then a banner names the item (for example "Hole 17 score of 4 was not saved" or "7 Iron, 150 yards was not saved") and the screen shows the server's version.
3. Given a save the server accepts, online or after the signal returns, then no message and no banner appear. (negative)
4. Given a committed browser check that triggers both kinds of rejection, when it runs on today's code, then it fails, and after the fix it passes.

**Approach (not part of the criteria).** In `writeWithoutBlocking`, attach the late handler to the original write promise and report a rejection to the page, replacing the swallow. The 400 ms wait stays. The check can cause a rejection with a write the rules refuse, such as a score under another golfer's round; settle the exact method when the issue is started.

**Definition of Done**

- The check was run red first and green after, and both outputs are in `docs/test-plan.md`.
- Unit, script and rules tests pass.
- Checked by hand in a browser at 375 px.
- Backlog note, test plan, changelog and todo updated.

---

### Bug · US02 Club setup: a club saved right after another is lost, and saves wait for the server with no signal (#57)

**Story.** As a golfer entering my bag on my phone, I want every club I save to stay saved, even if I tap the next club straight away or have no signal, so that I never find a club missing from my bag or a Save button that does nothing. Priority: next, because it loses data silently (not low priority). Version v1.1.0. Replaces the low-priority note added in #55.

**Acceptance criteria**

1. Given I tap Save for club A and then, before it has finished saving, tap club B, enter a yardage and tap Save, when both finish, then A and B are both in my bag with the yardages I entered.
2. Given the same sequence, when A's save finishes, then B's editor is still open with B's title and the yardage I typed; it closes only when I save or cancel B.
3. Given I save three clubs back to back (A, B, C with no pause), when they finish, then all three are in the bag.
4. Given any sequence in 1 to 3, when it runs, then no error or exception appears in the browser console. (negative)
5. Given I tap Save twice quickly for the same club, when it finishes, then it is saved once, the bag has one entry for it, and the Save button was disabled while the save ran. (negative)
6. Given a blank, zero or non-numeric yardage, when I tap Save, then the same message as today shows and nothing is saved. (existing behavior, kept)
7. Given a club name that is missing, when `saveClub` is called, then it refuses with a clear message and writes nothing. (negative)
8. Given a committed check that drives the real page in headless Chrome at 375 px on the emulators (AC1 to AC5 and AC10 to AC12), when it runs on the code as it was before the fix, then it fails, and after the fix it passes.
9. Given `docs/backlog.md`, when I read it, then the low-priority note about this bug is gone, replaced by this entry.
10. Given I have no signal, when I save a club, then it appears in my bag within a second, the editor closes and the Save button is usable again, and after the signal returns the club is on the server.
11. Given I have no signal, when I change my handicap, then it is shown formatted (for example "11.0") right away, and after the signal returns it is on the server.
12. Given I have no signal, when I remove a club, then it disappears from my bag right away, and after the signal returns it is removed on the server.
13. Given `saveClub`, `saveHandicap` and `removeClub`, when I read `profile.js`, then each writes only through `writeWithoutBlocking`, the helper rounds and scores use, so a write the server rejects behaves as it does for them (what that is, is recorded in the test plan). (negative: no plain awaited write is left)

**Approach (not part of the criteria).** Save uses the club and yardage that were on screen when Save was tapped, and the editor closes after saving only if it is still showing that club. The Save button is disabled while its save runs (the same pattern as the #45 sign-up button); with `writeWithoutBlocking` that is at most 400 ms even with no signal. `saveClub` refuses a missing name through a small pure check in `profile-logic.js`. The committed check is `scripts/check-club-setup.js` (an npm script): it starts plain emulators, creates an account and drives the page over the DevTools protocol, including the offline cases; it needs Chrome (path from `CHROME_PATH` or the standard Windows locations, "not run" with exit 2 if none), refuses to start if emulator ports are busy, and never touches `emulator-data`.

**Decisions (owner, 2026-12-06).** When B is tapped during A's save, B opens and stays open (AC2). The browser check is committed. Found before the fix: with no signal a club save never finishes (the editor stays open, the bag does not show the club, the handicap field is not reformatted), because `saveClub`, `saveHandicap` and `removeClub` wait for the server. The owner approved switching all three to `writeWithoutBlocking` in this issue (AC10 to AC13), and asked that what rounds and scores do with a rejected queued write be checked and recorded, with clubs and handicap handled the same way.

**Definition of done**

- The check was run red against today's code first and green after, and both outputs are in the test plan.
- Unit tests for the new pure checks pass, along with the logic, script and rules tests, and the break tests are recorded.
- Checked by hand in a browser at 375 px: three clubs added fast, none lost, no console error, and the offline cases (AC10 to AC12).
- Test plan, changelog and todo updated, including what a rejected queued write does.

**Evidence.** Found 2026-12-06 while checking #55 in a headless browser at 375 px: the first run lost the third club, and a deliberate probe lost another and threw `TypeError: Cannot read properties of null (reading 'indexOf')`. Waiting for the editor to close before the next tap saved all three. Offline check on the unfixed code, same day: after 20 s offline the 7 Iron save had not closed the editor or shown the club, the handicap field stayed "11", and the 7 Iron reached the server 0.5 s after the signal returned.
---

## Cut in the edit pass

| Was | Why it's gone |
| --- | --- |
| Real-time competitor sync without invite | Both interviews played alone or vs. known opponents. No evidence of pickup games needing live broadcast. |
| Injury or fatigue warning system | Neither interview mentioned physical limitations. Out of scope for MVP. |
| Pro golfer comparison (vs. PGA Tour stats) | Beyond the scope of recreational league decision-making. |

---

## MoSCoW

| Must | Should | Could | Won't (and why) |
| --- | --- | --- | --- |
| US01 sign in | US07 competitive mode (not built) | US09 shot learning (not built) | Swing coaching or instruction. Both interviews framed the problem as decisions, not mechanics. |
| US01b create account (built) | US01c reset a forgotten password (built) | US10 public link (not built) | Hole-by-hole strategy guides or wind and conditions analysis. The app decides shots, it is not a planning tool. |
| US02 club setup | US05b Drumlins short-game maps (built) | | Real-time multiplayer. Both golfers play solo or against one opponent at the same place. |
| US03 start round | US05c Farmington Woods as a second course (built) | | Fitness tracking or step counting. Outside the decision-making mission. |
| US04 club recommendation | US08b round history (built) | | Integrations with other golf apps. The MVP is standalone. |
| US04b club selection rules (built) | US08c skip a hole (built) | | Voice or hands-free interface. The phone screen works; voice adds complexity. |
| US05 short game guidance | US04c GPS distance (built) | | Pro-tour comparison or coaching from tour data. The app is about the golfer's own decisions. |
| US08 score entry | US04d tee shot and approach shot (built) | | |
| US06 putting guidance | | | |

Rows marked (built) were added after October and are shipped. Placed by the owner, 2026-12-10: the sub-stories of a Must are Must (US01b, US04b), and features that improve a built Must are Should (US01c, US04c, US04d, US05b, US05c, US08b, US08c).

### Why Should isn't Must

**US06 moved from Should to Must on 2026-10-22** — see `decisions/putting-promoted-to-must.md`. US07 (competitive mode) is valuable but the core decision-making system (US04–US06) is the priority. US09 (learning) requires historical data; the MVP establishes the baseline first.

---

## MVP slice

**US01 → US02 → US03 → US04 → US05 → US08 → US06.**

Same as the Must column. The demo: sign in, set up handicap and clubs, start a round, request a club recommendation, use short game guidance, enter a score, and get putting guidance. Nothing in that recording requires "imagine it saves."


---

## Break-test results

_Partner ran the literal-reader attack on US04 and US06:_

- **US04, original AC 3** said "can select a different club." A golfer selecting a club not in their bag satisfied it. Fixed: "select a different club **from my bag**."
- **US06, original AC 5** said "how hard to hit the putt." Ambiguous units (soft/hard ≠ numbers). Fixed: "displays how hard to hit the putt (soft, medium, firm)" with examples on the page.
