# Architecture — CP-M3

**Product.** AI Golf Caddie · **Author.** Noah Kallor · **Version.** 0.1 draft, 2026-10-09 · **Status.** Draft. Describes what is built today and the target stack it is meant to move to.

**Inputs.** 02-prd.md (§5 constraints, §7 data shape) · Backlog.md · decisions/club-distance-single-value.md · src/README.md (tech stack notes).

The PRD deliberately left language, framework, database, and host open (PRD §5). This document makes those choices.

## 1 · Where things stand

The app in `src/` is a **static HTML prototype**: one page per screen, plain JavaScript, no build step, no server. Every "backend" concern is a small module in `src/assets/` that stores data in the browser's `localStorage`. Each module's header comment says it is a stand-in to be swapped for a real backend.

The **target** stack is Flutter (Dart) on the front end and Firebase on the back end (src/README.md). It is not started. It is still under evaluation.

| | Built today | Target |
|---|---|---|
| UI | HTML pages + `assets/styles.css` | Flutter (Android, iOS, web) |
| Logic | Plain JS in `src/assets/` | Dart in the Flutter app; Cloud Functions only if needed |
| Auth | Mock, one seeded account | Firebase Authentication |
| Data | `localStorage` per browser | Cloud Firestore |
| Hosting | Open the files locally | Firebase Hosting (web build) |

## 2 · Components

```
 Pages (HTML)                    Modules (src/assets/)              Browser storage
 index.html          ──────────► auth.js        sign-in, session ─► caddie.users, caddie.session
 club-setup.html     ──────────► profile.js     handicap, clubs  ─► caddie.profile.<email>
 edit-clubs.html
 dashboard.html
 start-round.html   ──────────► rounds.js       course search,   ─► caddie.round.<email>
 round.html                                     active round
 recommend.html     ──────────► recommend.js    club pick (pure function over saved clubs)
 short-game.html    ──────────► shortgame.js    approach pick (fixed geometry)
 putting.html       ──────────► putting.js      line and speed (synthetic slope)
 enter-score.html                               (placeholder, US08 not built)
```

Rules the code already follows, and the target should keep:

- **Pages call modules, never storage directly.** Replacing a module replaces the backend with no page changes.
- **Everything is keyed by signed-in email.** Pages that save data call `requireSession()` on load and redirect to `index.html` when signed out (US01).
- **Recommendation logic is pure.** `recommendClub(clubs, distance, lie)` takes the golfer's own saved clubs and returns a club and a reason. It cannot suggest a club the golfer does not own (US04 negative AC).

## 3 · Data model

Matches PRD §7, with the single-distance change from the decision record.

| Thing | Fields today | Stored in |
|---|---|---|
| Golfer | email, password (plain in the mock) | `caddie.users` |
| Session | email | `caddie.session` |
| Profile | `handicap` (signed number, one decimal, negative = plus handicap), `clubs[]` | `caddie.profile.<email>` |
| Club | `name`, `distance` (single carry yardage) | inside Profile |
| Round | `courseId`, `currentHole`, `startedAt` | `caddie.round.<email>` |
| Course | `id`, `name`, `holes`, `par`, `slope` | seed catalog in `rounds.js` (8 courses) |
| Score | round, hole, strokes | **not built** (US08) |
| Recommendation | computed, never stored | n/a |

Target Firestore shape:

```
users/{uid}                     handicap
users/{uid}/clubs/{clubName}    distance
users/{uid}/rounds/{roundId}    courseId, startHole, startedAt
users/{uid}/rounds/{roundId}/scores/{hole}    strokes
courses/{courseId}              name, holes, par, slope   (read-only to clients)
```

Firestore security rules limit `users/{uid}/**` to that signed-in user. Passwords are never stored by the app; Firebase Authentication holds the hash (PRD §7).

## 4 · How each recommendation works

- **Club (US04).** Divide the distance to the pin by a lie factor (fairway 1.0, rough 1.1, sand 0.87), then pick the saved club whose distance is closest. The reason string is shown with the result. The golfer can override from their bag.
- **Short game (US05).** Ball position is mapped onto a fixed green geometry to get distance and lie, then to a tier: chip, pitch and run, or pitch.
- **Putting (US06).** Line and speed come from a slope that is seeded by a hash of course and hole. It is synthetic, not real elevation data.

## 5 · Constraints from the PRD, and how the architecture meets them

| Constraint (PRD §5) | Today | Target |
|---|---|---|
| Phone-first, 375 px | Shared `styles.css`, mobile layout | Flutter responsive layout |
| Recommendations under 10 s | Local computation, instant | Compute on device in Dart. No network call in the recommendation path |
| Works without internet | Yes, everything is local | Firestore offline persistence. Recommendation logic runs on device |
| Data survives restarts | `localStorage` | Firestore |
| Runs from the repo | Open `src/index.html` | `flutter run -d chrome` plus Firebase emulators |
| Empty and error states | Present on each page | Port with each screen |

## 6 · Decisions

| Decision | Choice | Alternative considered | Why |
|---|---|---|---|
| Front end | Flutter | Plain web, React | One codebase for phone and web. A golfer uses this on a phone |
| Back end | Firebase | Own server (FastAPI, Django) | No server to build or host. Auth, database, and hosting come together |
| Where recommendation logic runs | On device | Cloud Function | Needs to work offline and return in under 10 s |
| Prototype storage | `localStorage` behind modules | Mock server | Fastest way to prove the screens. Modules mark the seam for the swap |
| Club distance | Single yardage | Min–max range | See decisions/club-distance-single-value.md |

## 7 · Risks

- **Prototype is not the target.** The HTML pages cannot be reused in Flutter, only the logic and the rules. Mitigation: keep logic in small pure functions so porting is translation, not redesign.
- **Mock auth stores plain passwords.** Fine for a demo account. Must not ship. Mitigation: Firebase Authentication replaces it before any live URL.
- **Stack is not final.** The Android toolchain is not installed, so only web builds work today.
- **Synthetic course data.** Slope and green geometry are placeholders, so putting and short-game output is illustrative, not accurate.
- **Time.** CP-M4 is Nov 22 and the live URL is due Dec 11. A rewrite in Flutter competes with finishing the MVP stories.

## 8 · Open questions

| Question | Why it matters | Resolve by |
|---|---|---|
| Rewrite in Flutter, or ship the web prototype on Firebase Hosting? | Decides whether the remaining MVP time goes to features or a port | Before CP-M4 |
| Where does a real course database come from (PRD §8)? | Today's 8-course seed is not enough for US03 beyond a demo | CP-M3 |
| Real GPS and elevation, or keep manual input and synthetic data? | Affects US04 (distance to pin) and US06 | Before the live URL |
| Which story closes the MVP loop first, US08 scores? | `enter-score.html` is a placeholder | Next build step |

## Change log

| Date | Change | Why |
|---|---|---|
| 2026-10-09 | v0.1 draft | CP-M3 |
