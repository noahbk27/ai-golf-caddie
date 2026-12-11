# Architecture — CP-M3

**Product.** AI Golf Caddie · **Author.** Noah Kallor · **Version.** 0.27, 2026-12-10 · **Status.** Living. Describes what is built today and the target stack it is moving to.

**Inputs.** 02-prd.md (§5 constraints, §7 data shape) · backlog.md · decisions/stack-flutter-firebase.md · src/README.md (tech stack notes).

The PRD deliberately left language, framework, database, and host open (PRD §5). This document makes those choices, says what each one costs, and covers only the MVP slice (US01–US06, US08). Everything in the PRD's Won't column stays off the map.

## 1 · Where things stand

The app in `src/` is a static HTML prototype: one page per screen, plain JavaScript, no build step, no server. Every "backend" concern is a small module in `src/assets/`. Sign-in (`auth.js`) uses Firebase Authentication, and handicap and clubs (`profile.js`), courses and rounds (`rounds.js`) and scores (`scores.js`) use Firestore, against the local emulators when run from the repo and against the real Firebase project (`ai-golf-caddie-281e1`) on the live site. Pure logic (recommendation, validation, standing) sits in separate storage-free files.

The web prototype on Firebase is what ships. The Nov 1 tripwire fired (early, on 2026-10-27): the Flutter port had not started, so I took the fallback named in `decisions/stack-flutter-firebase.md` and shipped the web app on Firebase Hosting first (`decisions/web-first-on-firebase.md`, see §7). Flutter on Firebase is still the later target. The port is deferred, not cancelled, and is not started.

| | Built today | Target |
|---|---|---|
| UI | HTML pages + `assets/styles.css` | Flutter (Android, iOS, web) |
| Logic | Plain JS in `src/assets/` | Dart in the Flutter app. No Cloud Functions in the MVP |
| Auth | Firebase Authentication (emulators locally, the real project on the live site) | Firebase Authentication |
| Data | Cloud Firestore (emulators locally, the real project on the live site), offline persistence on | Cloud Firestore |
| Hosting | Firebase Hosting serves `src/` (the emulator locally) | Firebase Hosting (web build) |

## 2 · Architecture map

Every box names the requirement it serves. A box with no requirement would not be here.

### Built today (prototype)

```
 Pages (HTML)                 Modules (src/assets/)           Browser storage
 ────────────                 ─────────────────────           ───────────────
 index.html          ───────► auth.js       sign-in, session ─► Firebase Authentication (emulator)
 club-setup.html     ───────► profile.js    handicap, clubs  ─► Firestore users/{uid} (emulator)
 dashboard.html
 start-round.html    ───────► rounds.js     course search,   ─► Firestore rounds, courses
 round.html                                 active round
 recommend.html      ───────► recommend.js  club pick (pure function over saved clubs)
 short-game.html     ───────► shortgame.js  approach pick (traced or fixed map)
 enter-score.html    ───────► scores.js     score entry, standing ─► Firestore scores
 putting.html        ───────► putting.js    slope, line, speed (US06, Must)
```

### Target (MVP slice)

```
  FLUTTER APP  (Android / iOS / web, one codebase)                    FIREBASE
 ┌──────────────────────────────────────────────────────────┐    ┌──────────────────────┐
 │ Screens              Logic                               │    │                      │
 │ sign-in       ─────► AuthService ────────────────────────┼───►│ Authentication       │
 │ club setup    ─────► ProfileRepo ──┐                     │    │                      │
 │ start round   ─────► RoundRepo   ──┼─► Firestore ◄───────┼───►│ Cloud Firestore      │
 │ enter score   ─────► ScoreRepo   ──┘   local cache       │    │  + security rules    │
 │ recommend     ─────► recommendClub()   (works offline)   │    │                      │
 │ short game    ─────► shortGameApproach()                 │    └──────────────────────┘
 │ putting       ─────► puttingGuidance()                   │    ┌──────────────────────┐
 └──────────────────────────────────────────────────────────┘    │ Hosting (web build)  │
   recommendClub, shortGameApproach, and puttingGuidance are      └──────────────────────┘
   pure Dart. No network call in the recommendation path.
```

### What each box is for

| Component | Requirement it serves |
|---|---|
| Screens, shared layout | Phone-first at 375 px (PRD §5); empty and error states on every screen (PRD §5) |
| AuthService + Firebase Authentication | US01 sign-in gate; passwords never stored by the app (PRD §7) |
| ProfileRepo (handicap, clubs) | US02; club distances are the source of truth (PRD §5) |
| RoundRepo + `courses` catalog | US03 start a round and pick a course |
| ScoreRepo | US08 record score; closes the round loop (G4); data survives restarts (PRD §5) |
| `recommendClub()` | US04; under 10 seconds and no internet needed (PRD §5); lie changes the answer (PRD §5) |
| `shortGameApproach()` | US05; lie changes the answer (PRD §5) |
| `puttingGuidance()` | US06; bird's-eye green, tap-to-mark ball, slope arrows, a putting line that aims opposite the break, and a soft/medium/firm speed call |
| Firestore + offline persistence | Data survives restarts; core recommendations work out of cell service (PRD §5) |
| Firestore security rules | A golfer can only read and write their own data (US01, PRD §7) |
| Firebase Hosting | Live URL by Dec 11 (PRD §9) |
| Firebase emulators | Runs from the repo (PRD §5) |

Rules the prototype already follows, and the target keeps:

- Pages call modules, never storage directly. Replacing a module replaces the backend with no page changes.
- Everything is keyed by the signed-in user. Pages that save data check for a session on load and redirect to sign-in when signed out (US01).
- Recommendation logic is pure. `recommendClub(clubs, distance, lie)` takes the golfer's own saved clubs and returns a club and a reason. It cannot suggest a club the golfer does not own (US04 negative AC).

**Putting (US06) moved from Should to Must on 2026-10-22** — see `decisions/putting-promoted-to-must.md`. It is on the target map above like the other Must stories now, not held back for a later port.

**Outside the slice, so not on the target map:** match mode (US07), shot learning (US09), public summary (US10).

## 3 · Data model

Matches PRD §7, with the single-distance change from `decisions/club-distance-single-value.md`.

| Thing | Fields today | Stored in |
|---|---|---|
| Golfer | email, password (held by Firebase Authentication; the app never sees it) | Firebase Authentication |
| Session | uid, email | Firebase Authentication (restored by the SDK) |
| Profile | handicap (signed number, one decimal, negative = plus handicap) | Firestore `users/{uid}` |
| Club | name, distance (single whole-yard carry) | Firestore `users/{uid}/clubs/{name}` |
| Round | courseId, startHole, startedAt, endedAt (null while in progress), skipped (optional list of hole numbers moved past with no score). The current hole is derived (`roundProgress`): the first hole from startHole that is neither scored nor skipped, never past the last hole; with no skips that is startHole plus holes scored, as before | Firestore `users/{uid}/rounds/{roundId}` |
| Course | id, name, holes, par, slope; optional per-hole holeYards, holePars, and (Drumlins and Farmington Woods, #75, #91) holeTees and holeGreens, one { lat, lng } per hole from OpenStreetMap, stored for the later GPS feature and a distance warning, never used to change holeYards; and (Drumlins, #78, and Farmington Woods, #94) holeShapes, the traced green, bunker and fairway ovals the short-game map draws, in yards, plus an optional `water` list of ovals on holes where blue lies inside the map (#94) | Firestore `courses/{courseId}` (Drumlins and Farmington Woods from `scripts/courses-data.json`, which is also the live list; a course's rating, stroke index and tee are kept in a reference file in `src/assets/` for tests only, not stored; plus eight placeholder courses from the local-only `scripts/local-courses.json`; seeded into the emulator by `scripts/seed-courses.js`) |
| Score | hole (the document ID, so re-entering replaces), strokes | Firestore `users/{uid}/rounds/{roundId}/scores/{hole}` |
| Recommendation | computed, never stored | n/a |
| Putting guidance | computed from a per-hole slope seed, never stored | n/a |

Target Firestore shape:

```
users/{uid}                                    handicap
users/{uid}/clubs/{clubName}                   distance
users/{uid}/rounds/{roundId}                   courseId, startHole, startedAt, endedAt, skipped (optional)
users/{uid}/rounds/{roundId}/scores/{hole}     strokes
courses/{courseId}                             name, holes, par, slope, holeYards, holePars, holeTees, holeGreens, holeShapes   (read-only to clients; the last five are optional)
```

Security rules limit `users/{uid}/**` to that signed-in user. Firebase Authentication holds the password hash; the app never sees it (PRD §7).

## 4 · Walking two stories across the map

**US04, request a club (target).** The golfer is signed in and has been online at least once on this device.

1. Golfer opens the recommend screen. Flutter reads `users/{uid}/clubs` from the Firestore local cache. No network is needed.
2. Golfer enters distance to the pin and picks a lie (tee, fairway, rough, deep rough, sand).
3. The screen calls `recommendClub(clubs, distance, lie)`, a pure Dart function on the device.
4. The function returns a club from the golfer's own bag plus a reason string, and the screen shows both.
5. Golfer accepts or overrides from their bag. The override is not stored (recommendations are computed, not stored).

No hop leaves the phone, which is how the recommendation meets the 10-second and offline constraints.

**US08, record a score (target).**

1. Golfer enters strokes on the score screen and taps Save.
2. ScoreRepo writes `users/{uid}/rounds/{roundId}/scores/{hole}` to Firestore. The write lands in the local cache immediately.
3. If there is signal, Firestore syncs it. If not, the write is queued and syncs when signal returns.
4. The app advances to the next hole without waiting for the sync.

This is the hop most likely to fail on a course with weak signal, so it is the first thing to test offline.

## 5 · How each recommendation works

**Club (US04, US04b).** Divide the distance to the pin by a lie factor (tee 1.0, fairway 1.0, rough 0.92, deep rough 0.85, sand 0.87) to get the target, then choose from the saved clubs the golfer owns (rules in `decisions/club-selection-own-rules.md`):

- When the target falls between two clubs, take the longer one with a lighter swing, shown as a percent of full power. If the target is within 25% of the gap above the shorter club, take the shorter club at a full swing.
- Driver only off the tee.
- From deep rough, and from sand more than 50 yards from the pin, never a club longer than a 7 iron.
- From sand within 50 yards of the pin, always the Sand Wedge, or the owned club with the most loft if there is none.

The result carries a club, a swing percent and a reason string. The golfer can override from their bag.

**Short game (US05).** The ball and pin positions are mapped onto a green geometry (the fixed placeholder, or for a hole whose course has `holeShapes` the traced ovals from `geometryFor`, #78) to get the distance, the lie (fringe, fairway, rough or sand), the slope along the line to the pin, whether the pin is short-sided and whether an obstacle lies between (rules in `decisions/short-game-own-rules.md`). The shot is the first match of: sand means the Sand Wedge (or the most loft owned); fringe means a putt; an obstacle or a short-sided pin means a pitch; plenty of green means a bump & run; otherwise 10 yards or less a chip, 11 to 20 a bump & run, over 20 a pitch. Bump & run uses the Pitching Wedge, chip the Gap Wedge, pitch the Sand Wedge or Lob Wedge, all from the golfer's bag; the putter is never checked. Swing strength is the target over the club's full-swing distance, to the nearest 5%, capped at 100. Rough adds distance here (target divided by 1.15), and the slope adds or removes a percentage of the target. The result carries a shot, a club, a strength and a reason, and a putt adds the ball line. The pin can be moved by the golfer and everything is recomputed.

**Putting (US06).** Slope direction and severity come from a hash of course + hole, not real contour data — the same hole reads the same way every time rather than re-rolling on each visit. The putting line bows opposite the break (aim high, let the slope bring it back), and speed (soft/medium/firm) is picked from distance adjusted for whether the putt plays uphill or downhill along that slope.

All three use placeholder values (lie factors, green geometry, slope seed). Output is illustrative until tuned against real golfers.

## 6 · Constraints from the PRD, and how the architecture meets them

| Constraint (PRD §5) | Today | Target |
|---|---|---|
| Phone-first, 375 px | Shared `styles.css`, mobile layout; the short-game, club, offline, skip and reset pages are driven in headless Chrome at 375 px (`npm run test:map` and the other browser checks) | Flutter responsive layout |
| Recommendations under 10 s | Local computation on the device, instant; the recommendation path has no network call | Compute on device in Dart. No network call in the recommendation path |
| Works without internet | The recommendation and short-game logic run on the device from the clubs in the Firestore offline cache, so they work with no signal after one online visit per device (`npm run test:offline`, `test:clubs`, `test:map`); sign-in and a first load need a network | Firestore offline persistence (enabled explicitly for web, which does not turn it on by default). Recommendation logic runs on device. Needs one online session per device first to cache the clubs |
| Data survives restarts | Firestore (the emulators locally, the real project on the live site), with offline persistence on. Nothing is kept in localStorage | Firestore |
| Runs from the repo | README steps: `npm install`, `npm run emulators`, `node scripts/seed-courses.js`, open http://127.0.0.1:5000 (Node, Java and the Firebase CLI needed; no login) | `flutter run -d chrome` plus Firebase emulators. Needs the Flutter SDK and Firebase CLI installed, so the ten-minute README target is at risk (§8) |
| Empty and error states | Present on each page (listed per story in the backlog) | Port with each screen |

## 7 · Decisions

| Decision | Choice | Alternative considered | Why | What it costs |
|---|---|---|---|---|
| Front end | Plain web on Firebase Hosting, shipped (the Nov 1 tripwire fired, see below); Flutter is a deferred target, not cancelled | Flutter first (the original plan), React | A live, real-auth app was asked for by Dec 11, and plain HTML pages on Hosting delivered it without a Dart rewrite or an Android toolchain. A golfer uses it on a phone, and it works there as a web page | If the Flutter port ever happens the HTML pages cannot be reused and the screens are written twice. No native app or store listing; web only |
| Back end | Firebase | Own server (FastAPI, Django) | No server to build or host. Auth, database, and hosting come together | Vendor lock-in. Firestore is a document store, so queries across rounds (US08 stats) are less flexible than SQL |
| Where recommendation logic runs | On device | Cloud Function | Must work offline and return in under 10 s | The rules ship inside the app. Changing them means a new release, not a server edit |
| Prototype storage | Firestore behind modules (it was localStorage in the first prototype) | localStorage, mock server | Real sign-in and saved data without changing the pages: the modules were the seam for the swap (`decisions/web-first-on-firebase.md`) | Every read is asynchronous, so pages await. A page's first load needs a network, and offline use depends on the browser's cache and Firestore persistence |
| Club distance | Single yardage | Min–max range | See `decisions/club-distance-single-value.md` | Gives up the range the PRD and interviews describe |
| Course data | Small seeded catalog in Firestore `courses/`; a name that matches nothing shows "Course not found" with a support link | Real course API or database | PRD §8 fallback. Course-specific data is not needed for US04 or US05 | US03 is demo-grade beyond the seeded courses |
| Distance to pin | Manual yardage entry is the default; an optional "Use my location" button (US04c, #40) fills the distance to the middle of the green from the browser's geolocation | GPS only, or a map with saved pins (Mapbox, dropped: `decisions/mapbox-dropped.md`) | Keeps the recommendation path offline, free of any outside service, and never blocked by a permission or a weak signal. The GPS read is a page-side assist: the pure `distanceYards` and `gpsFill` in `geo.js` take a position and a green and return a number, and `recommendClub` never sees GPS | The golfer must allow location, and on a phone turn on Precise Location for the browser. A fix worse than ±30 yards, a denied permission or no fix in 5 seconds leaves the field alone and asks for a typed distance. It measures to the green center, not the pin |

**The Nov 1 tripwire fired, and web-first was taken.** The stack decision said that if the Flutter port was not on track the web prototype would ship on Firebase Hosting instead. The port had not started and a live, real-auth app had been asked for directly, so on 2026-10-27, before the Nov 1 date itself, I took that fallback rather than wait for CP-M4 (Nov 22). The back end moved first, behind the prototype's existing modules: Firebase Authentication and Firestore replaced the mock auth and localStorage, and Firebase Hosting serves `src/`. See `decisions/web-first-on-firebase.md`. The Flutter port is deferred, not cancelled. The pure logic stays storage-free so a later Dart version is a translation.

## 8 · Risks

- **Prototype is not the target.** Only the logic and the rules carry over, not the HTML. Mitigation: keep logic in small pure functions so porting is translation, not redesign.
- **Time.** CP-M4 is Nov 22 and the live URL is due Dec 11. A port competes with finishing US08 and testing. Resolved: the Nov 1 tripwire fired and web-first was taken (§7, `decisions/web-first-on-firebase.md`), so the Dec 11 live URL no longer depends on a port.
- **Mock auth stored plain passwords.** Resolved: Firebase Authentication replaced it (#8) and the live site uses it (#11). What remains: the emulators keep their made-up accounts, with plain-text passwords, in `emulator-data/`, which is git-ignored and never deployed (#44). The demo account was removed in #55, so no login is written into the repo.
- **Offline is not free.** Sign-in needs a network the first time, and a new device has no cached clubs until it has been online once. Firestore web persistence has to be switched on. Mitigation: test US04 and US08 with the network off before CP-M4.
- **Setup time.** Moot for the web build, which needs Node, Java and the Firebase CLI, not the Flutter SDK. A fresh clone on 2026-12-10 followed the README to a running app (`npm install` about 2 minutes, the emulators about a minute). Returns only if the Flutter port starts.
- **Android toolchain not installed.** Moot: only web builds are targeted. It returns only if the Flutter port starts.
- **Synthetic data.** Short-game geometry, lie factors, and putting slope data are placeholders, so output is illustrative, not accurate. This matters more now that putting is Must, not an extra.

## 9 · Open questions and PRD changes needed

Resolved by this document:

| Question | Answer |
|---|---|
| Rewrite in Flutter, or ship the web prototype? | **Superseded 2026-10-27:** the Nov 1 tripwire fired and the web prototype ships on Firebase Hosting first. Flutter stays the later target, deferred, not cancelled. See §7 and `decisions/web-first-on-firebase.md` |
| Which story closes the MVP loop first? | US08, scores. It is in the MVP slice and G4 needs it, so it comes before any Should |
| How is a course chosen (PRD §8)? | Searching a small seeded list; "Course not found" with a support link when nothing matches |
| Club or shot (PRD §8)? | Club only for MVP |
| Putting in MVP or Should (PRD §8)? | **Superseded 2026-10-22:** moved to Must — see `decisions/putting-promoted-to-must.md`. The elevation-data gap is covered by the same kind of placeholder already used for lie factors. |
| GPS and elevation? | Manual input for MVP. GPS distance came after the MVP as an optional button (US04c, v1.6.0); elevation is still not collected |
| How precise should lie selection be (PRD §8)? | Five lies for the club (tee, fairway, rough, deep rough, sand) and four for the short game (fringe, fairway, rough, sand), decided on the owner's own rules (`decisions/club-selection-own-rules.md`, `decisions/short-game-own-rules.md`), not on a test with a second golfer |

Still open:

| Question | Why it matters | Resolve by |
|---|---|---|
| Where does a real course database come from? | The seeded courses are not enough for US03 beyond a demo | After MVP |

The PRD said these until v1.3 (2026-12-10), which now matches this document, with a change-log row for each:

- Club distance was a min–max range (PRD §5, §6, §7). The build uses a single yardage (`decisions/club-distance-single-value.md`).
- Handicap was a whole number (PRD §6). The build stores a signed number with one decimal (`decisions/handicap-signed-one-decimal.md`).
- Distance to pin came from GPS (PRD §6 step 4). The MVP used manual entry; GPS is the optional "Use my location" button of US04c (v1.6.0), and PRD v1.4 describes it that way.

## Change log

| Date | Change | Why |
|---|---|---|
| 2026-10-09 | v0.1 draft | CP-M3 |
| 2026-10-16 | v0.2: added requirement for every box, target map, two traced stories, costs per decision, Nov 1 tripwire; moved putting off the map; resolved open questions; listed PRD mismatches | Stack decision record, review against the CP-M3 rubric |
| 2026-10-22 | v0.3: moved putting (US06) from Should to Must — added it to the target architecture map, the box table, the data model, and §5's algorithm list; MVP slice is now seven stories, not six | `decisions/putting-promoted-to-must.md` |
| 2026-10-22 | v0.4: US08 built — `scores.js` added to the prototype map, Score row in the data model is no longer "not built" | GitHub issue #1 |
| 2026-10-27 | v0.5 (change log only): decided to ship the web prototype on Firebase first — Firebase Auth and Firestore behind the existing modules, deployed on Firebase Hosting; Flutter stays the later target. The body of this document is not yet revised to match | `decisions/web-first-on-firebase.md`, GitHub issues #6–#11 |
| 2026-10-28 | v0.6: sign-in (#8) and handicap and clubs (#9) are on Firebase — Authentication and Firestore, emulators only, with Firestore offline persistence enabled explicitly. §1, the prototype map and the Golfer, Session, Profile and Club rows of §3 updated; rounds, scores and the rest of the body still describe the localStorage prototype | GitHub issues #8, #9; `firestore.rules` from #7 |
| 2026-10-28 | v0.7: rounds, scores and the course list (#10) are on Firestore, emulators only. A round gains `endedAt` (null while in progress; ending a round keeps its scores) and the current hole is derived from the scores instead of stored. Score and round writes wait at most 400 ms for the server so a golfer with no signal still advances. §1, the prototype map and the Round, Course and Score rows of §3 updated; the comparison tables below still describe the localStorage prototype | GitHub issue #10 |
| 2026-11-02 | v0.8: club selection follows the golfer's own rules. §5 now describes five lies (tee, fairway, rough, deep rough, sand), the rough factor moves from 1.1 to 0.92, the longer club with a lighter swing wins between two clubs, and the result carries a swing percent. §4 step 2 lists the five lies. The code is not changed yet | `decisions/club-selection-own-rules.md`, US04b in the backlog |
| 2026-11-12 | v0.9: short game follows the golfer's own rules. §5 now describes four lies (fringe, fairway, rough, sand), four shots (putt, bump & run, chip, pitch) with a club and swing strength, a first-match precedence, rough that adds distance (1.15), slope adjustments, and a movable pin. The code is not changed yet | `decisions/short-game-own-rules.md`, US05 in the backlog |
| 2026-11-12 | v0.10: short game built. `shortgame.js` now has `readSituation()` (reads the schematic map: distance, lie, slope, green between ball and pin, obstacle) and a pure `shortGameApproach(clubs, situation)` that returns a shot, club, strength and reason; the page gains a Move Pin button and a putt ball line. Placeholders added while building: plenty of green is 12 yards or more, a line under 0.5% is flat, strength has a 5% floor | `decisions/short-game-own-rules.md`, GitHub issue #29 |
| 2026-12-06 | v0.11 (change log and two lines only): the course row of §3 now says where the courses come from (Drumlins from `scripts/courses-data.json`, shared with the live site, plus eight placeholders in the local-only `scripts/local-courses.json`, seeded into the emulator by `scripts/seed-courses.js`), and the mock-auth risk in §8 is marked resolved (Firebase Authentication since #8 and #11; the demo account is removed). The rest of the body is not revised | GitHub issue #55 |
| 2026-12-07 | v0.12 (version line, §1, §7, the time risk and the §9 question only): records that the Nov 1 tripwire fired and web-first was taken, with Flutter deferred, not cancelled. The §1 table, the prototype-storage row of §7 and the §9 question are revised to match | `decisions/web-first-on-firebase.md` |
| 2026-12-09 | v0.13 (diagram line only): `edit-clubs.html` is removed from the page list in §1; it was an early sign-in stub that nothing linked to except a dashboard note, and club editing is `club-setup.html` | GitHub issue #72 |
| 2026-12-09 | v0.14 (Course row, target shape and this line only): Drumlins gains `holeTees` and `holeGreens`, 18 `{ lat, lng }` each, from OpenStreetMap (© OpenStreetMap contributors, ODbL), entered by the owner. They are kept for the later GPS feature and for a warning that lists holes whose straight tee-to-green line differs from the scorecard by more than 10%. The scorecard `holeYards` stay the distances the app shows and are never derived from the coordinates. Doglegs read short and hole 18 is steeply downhill, so six holes are listed; the owner reviewed them. No security-rule change | GitHub issue #75 |
| 2026-12-09 | v0.15 (diagram line, Course row, target shape, the short-game paragraph of §5 and this line only): Drumlins gains `holeShapes`, one `{ green, bunkers, fairway }` per hole in yards, traced from OpenStreetMap screenshots (© OpenStreetMap contributors, ODbL) and approximate. `shortgame.js` gains a pure `geometryFor(course, hole)` that returns a map in the shape of `GEOMETRY` (or null, and the page then keeps the placeholder map), and `inEllipse` takes an optional rotation; `lieAtPoint` and `readSituation` take an optional geometry and default to the placeholder, so existing calls are unchanged. On a traced hole the lies are sand, green, the one-yard fringe, fairway (inside a fairway oval), else rough. The map is drawn play-up. `short-game.html` reads the active round through `rounds.js` and falls back to the placeholder map on any failure. `toRestFields` now writes maps and decimals; `validateCourse` decides what a course may hold. No security-rule change; the recommendation path is untouched and has no network call | GitHub issue #78 |
| 2026-12-09 | v0.17 (Course row and this line only): Farmington Woods (`farmington-woods`, white tees, 18 holes, par 72) is the second real course, with `holeYards`, `holePars`, `holeTees` and `holeGreens` in `scripts/courses-data.json`. No schema change: its rating, stroke index and tee live in `src/assets/farmington-holes.js` only, as Drumlins' do. It has no `holeShapes` yet (a later issue), so short game keeps the generic map. Holes 15 and 18 are dogleg warnings from the distance check. `holeYards` is the scorecard, never derived from the coordinates. | GitHub issue #91 |
| 2026-12-10 | v0.16 (the Round row, the data-model line and this line only): a round gains an optional `skipped` list (US08c, #88). The current hole is now the first hole from the start hole that is neither scored nor skipped (pure `roundProgress` in `round-logic.js`); for a round with no skips it is the hole the old rule gave, proved by a test over every start hole, course length and score count. A skipped hole writes no score, so every total that reads scores is unchanged. | GitHub issue #88 |
| 2026-12-10 | v0.18 (Course row and this line only): Farmington Woods gains `holeShapes` (#94): 18 holes of green, bunker and fairway ovals, each fairway list starting with a collar round the green as wide as the measured gap, and `water` ovals on holes 2, 5, 6, 13 and 15. A hole's shape may now carry an optional `water` list (at most 8 ovals); `courses-lib.js` validates it and `shortgame.js` reads it as obstacles of kind water: a new `water` lie (after the fringe, before the fairway), a "Penalty drop" result with no club and no power, and water in the way counts like a bunker. The recommendation path is still pure with no network call. Drumlins is unchanged (pinned by a hash test). See `decisions/short-game-own-rules.md`. | GitHub issue #94 |
| 2026-12-10 | v0.19 (§6 "Today" column and this line only): the Today column describes the build as it is now: Firestore instead of localStorage, offline through the Firestore cache, the repo run through the emulators instead of opening `src/index.html`, and which browser checks cover 375 px and offline | rubric review, GitHub issue #110 |
| 2026-12-10 | v0.20 (§1 and this line only): `emulators for now` is replaced by the true split: emulators when run from the repo, the real project on the live site | rubric review, GitHub issue #110 |
| 2026-12-10 | v0.21 (§7 front-end row and this line only): the row gives the reasoning for the choice that was taken (web first, because a live real-auth app was due) instead of the reasoning for Flutter, and names Flutter first as the alternative | `decisions/web-first-on-firebase.md`, rubric review, GitHub issue #110 |
| 2026-12-10 | v0.22 (§8 and this line only): the setup-time and Android risks are marked moot for the web build; they return only if the Flutter port starts | `decisions/web-first-on-firebase.md`, rubric review, GitHub issue #110 |
| 2026-12-10 | v0.23 (§9 and this line only): the lie-precision question moves to resolved, and the PRD mismatches are marked as fixed in PRD v1.3 | rubric review, GitHub issue #110 |
| 2026-12-10 | v0.24 (change log only): added the missing Why cell to the v0.16, v0.17 and v0.18 rows (GitHub issues #88, #91 and #94) and put the rows in date order, which moves v0.17 (2026-12-09) above v0.16 (2026-12-10); the version numbers are unchanged | rubric review, GitHub issue #110 |
| 2026-12-10 | v0.25 (§7 distance row, the §9 GPS lines and this line only): the distance-to-pin row records the optional "Use my location" button (US04c, #40): browser geolocation, to the green center, filled only when tapped, with the ±30 yard, 600 yard and 5-second limits, and no network call | `decisions/mapbox-dropped.md`, GitHub issue #40 |
| 2026-12-10 | v0.26 (§7 club-distance row and this line only): the row no longer says the US04 wording "needs rewording (§9)"; it was reworded when the single-yardage decision was applied (§9 lists it) | `decisions/club-distance-single-value.md`, docs batch 3, GitHub issue #117 |
| 2026-12-10 | v0.27 (§7 course-data row, the course question in §9 and this line only): removes the free-text "course not found" fallback; courses are chosen by searching the seeded list, and a name that matches nothing shows "Course not found" with a link to contact support | PRD v1.7, US03 in the backlog, GitHub issues #136 and #145 |
