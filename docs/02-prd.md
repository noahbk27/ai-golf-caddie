# Product Requirements Document — CP-M2

**Product.** AI Golf Caddie · **Author.** Noah Kallor · **Version.** 1.7, 2026-12-10 · **Status.** Living — revised as the build teaches us things.

**Inputs.** 01-concept-brief.md · research/interview-01.md, research/interview-02.md · backlog.md (stories US01–US10, MoSCoW, MVP slice).

Every section below opens with the question it decides. A section that decides nothing isn't here.

## 1 · Problem and user

*Decides: who is this for, and what job are they hiring it to do?*

The user is the recreational golfer — someone who plays once or twice a week, knows how to score themselves, and wants to improve their score through better decision-making. Classmate plays matches and second-guesses club choices afterward (I1). Scott uses a rangefinder but misjudges carry distance and doesn't have a systematic approach to off-fairway shots (I2). Different styles, same problem: they make decisions by asking a friend or by feel, then regret them.

The job. When I'm playing, I want to know what club or shot to hit so I stop relying on hunches and make decisions I won't regret later.

What they do today. They ask a friend (I1-#1), they drop down a club without a rule (I2-#1), they replay the decision in their head after the round (I1-#3, I2-#2). Neither has a reference for their own carry distances — they feel confident with clubs that have worked recently, not clubs that match the distance (I1-#1).

## 2 · Goals and success measures

*Decides: how will we know, following next golf season (October), whether it worked?*

| # | Goal | Measure — observable in the DD demo or the live app |
| --- | --- | --- |
| G1 | Golfers make better decisions and lower their score | Users who get recommendations and follow them score lower than they did without the app. Measured through before/after handicap comparison next season. Demo shows a decision sequence where the app's recommendation is demonstrably better than the golfer's initial instinct. |
| G2 | Golfers stop second-guessing themselves | Golfers who use the app report fewer "I should have hit a different club" regrets (I1-#3, I2-#2). The app replaces hunch-based decisions with logic. |
| G3 | The app is trusted over asking a friend | A golfer pulls out the phone instead of asking. Trust is earned through personalization — the app knows *their* distances, not a generic table. |
| G4 | The golfer can play a full round in the app | The DD recording walks a round end to end — sign in, set up clubs, start a round, get recommendations for at least 3 holes, record scores — with no step narrated as "imagine this saves." |
| G5 | The system is fast enough to use on the course | Pulling out the phone, getting a recommendation, and putting it away takes under 15 seconds. If it's slower, golfers go back to rangefinder (I2-#1). |

**The DD defense sentence:** "It worked because a golfer used the app to make decisions they were confident in, and those decisions were provably better than what they would have guessed — club selection based on *their* distances, shot approach based on their lie — and the round ran end to end."

## 3 · Non-goals

*Decides: what are we refusing to build, and what does each refusal protect?*

| Non-goal | What it protects |
| --- | --- |
| Swing mechanics or instruction. No form tips, no video analysis, no "here's how to fix your swing." | Both interviews framed their problem as decisions ("what club"), not mechanics. Protects scope and keeps the product in lane. |
| Detailed hole-by-hole strategy guides or wind/conditions analysis. | The app needs yardage and hazard data to make recommendations, but it doesn't pre-analyze every hole's strategy. Golfers still make the final call on shot selection. Protects from becoming a planning tool instead of a decision-support tool. |
| Real-time multiplayer or group play. | Both golfers play solo or vs. one opponent at the same location. Live scoring or spectator features are not MVP needs. Protects from real-time infrastructure. |
| Fitness tracking or step counting. | Not asked for and outside the decision-making mission. Protects scope. |
| Integration with other golf apps. | MVP is standalone. Other integrations can come later. |
| Voice-only interface or hands-free recommendations. | Phone screen works; voice adds complexity. |
| Coaching or comparison to pro/tour data. | Out of scope. The app is about the golfer's own decisions, not PGA benchmarks. |

These are refusals for this semester, not features on a waiting list. Anything moved back into scope gets a decision record in docs/decisions/ and a line in the change log.

## 4 · Requirements

*Decides: what must it do? Which of those must it do first?*

Requirements are the stories in backlog.md; this section does not restate their acceptance criteria. It fixes priority and names the slice.

The MVP slice — build these, in this order, and nothing else until they all work:

| Story | Requirement | Why this order |
| --- | --- | --- |
| US01 | Golfer signs in | Everything else saves data; writes need a gate. |
| US02 | Set up handicap and club distances | Personalization; must exist before recommendations make sense. |
| US03 | Start a round and select course | Context for every recommendation. Must work before club selection. |
| US04 | Request a club recommendation | The core of the product. G1 and G2 live here. |
| US05 | Short game guidance | The second most-cited pain point (I1-#2, I1-#3). G4 lives here. |
| US08 | Record score and track statistics | Closes the loop. Data for future learning (US09). |
| US06 | Putting guidance with slope and line | Moved from Should to Must — see `decisions/putting-promoted-to-must.md`. |

Stories added since October, all built (backlog.md has their acceptance criteria):

| Story | Requirement | Why it was added |
| --- | --- | --- |
| US01b | A golfer creates an account with an email and a password | Sign-in needs accounts; each golfer's data is theirs (#45) |
| US01c | A golfer resets a forgotten password | The live site has real accounts and no way back in (#61) |
| US04b | Club selection follows the golfer's own rules (five lies, lighter swing, driver only off the tee) | The owner's rules replaced "closest club" (`decisions/club-selection-own-rules.md`) |
| US04c | A golfer can fill in the distance from the phone's GPS with a "Use my location" button | A rangefinder is not always to hand, and the stored green coordinates make a distance possible with no map and no network call (#40, #113) |
| US04d | Separate Tee shot and Approach shot buttons, and Next shot → after a tee shot | The two shots start in different places: the hole's yardage off the tee, a blank distance after it (#115) |
| US05b | Short-game maps of the real Drumlins holes, traced from OpenStreetMap | A believable map for the demo course (#75, #78) |
| US05c | Farmington Woods as a second real course, with its own traced maps, water and a penalty drop | A second course shows the approach is not one hard-coded hole (#91, #94) |
| US08b | Past rounds: list, view and fix a score, delete | Rounds were saved but could not be seen again (#42) |
| US08c | Skip a hole without a score, go back to a previous hole | A golfer does not always score every hole (#88) |

Should — after the slice is demonstrable end to end: US07 (competitive match mode), not built.

Could: US09 (shot learning), US10 (public read-only summary), both not built. Built only if the Shoulds are done and tested.

Won't: swing coaching, hole-by-hole strategy guides, real-time multiplayer, fitness tracking, integrations, voice, pro-tour comparison (§3).

Acceptance criteria are the ones in the backlog, verbatim. The agent builds from those; the test plan (CP-M4) maps to them by story and AC number.

## 5 · Constraints on how it works

*Decides: what must be true of the product regardless of which stories are built?*

| Constraint | Requirement | Traces to |
| --- | --- | --- |
| Phone-first | Every screen in the MVP slice is usable at 375 px wide with no horizontal scrolling. Desktop is a wider phone, not a different layout. | I2-#4, I2-#10 |
| Recommendations under 10 seconds | From "I need a club recommendation" to seeing the suggestion takes under 10 seconds. No loading spinners that make the golfer doubt it. | G5, I1-#1 |
| No internet required for core recommendations | The app can suggest a club while out of cell service. (Course data and learning can be online.) | Golfers play in remote areas. |
| Club distances are the source of truth | The app never suggests a club the golfer doesn't own, and it sizes the shot to the golfer's own carry distance for that club. Carry distance ≠ rangefinder distance — the app must respect the golfer's own data. | I2-#1, I2-#2 |
| Lie affects the recommendation | Short game and approach recommendations change based on fairway vs. rough vs. sand. Not the same suggestion every time. | I1-#2, I2-#1 |
| Empty and error states everywhere | Every screen has a defined empty state ("Start a round first") and every form has a defined error message. Listed per story in the backlog. | Course convention; CLAUDE.md |
| Runs from the repo | Someone else can clone the repo and run it from the README in under ten minutes. | CP-M4 definition of "working" |
| Data survives restarts | Handicap, clubs, round history, and scores persist across app restarts. | US02, US08, G3 |

**Deliberately not constrained here:** which language, framework, database or host. Those are architecture decisions and belong in 03-architecture.md. This document has to be true for every implementation under src/.

## 6 · The golfer's path through the MVP

*Decides: what does the person actually do, in what order, and what do they see?*

1. **Sign in.** Email + password. Wrong password → same page, one message, nothing leaked. (US01)
2. **Club setup.** Add a handicap (a signed number with one decimal; a plus handicap is negative, shown as "+2.3"). Add clubs by name, each with one carry distance in yards. Validation errors inline. (US02)
3. **Start round.** Select course by name (search). App defaults to hole 1, but golfer can change it. (US03)
4. **Request club recommendation.** On hole 1, golfer taps "Tee shot" (or "Approach shot" for the next shot; a tee shot result offers "Next shot →", US04d). Golfer types the distance to the pin from their rangefinder and picks the lie (tee, fairway, rough, deep rough or sand). A "Use my location" button can fill in the distance to the middle of the green from the phone's GPS (US04c, post-MVP, v1.6.0); typing stays the default and the offline path. App suggests a club from their bag with reasoning (e.g., "6 Iron — 155 yds mid-range for fairway"). Golfer can override and choose a different club. (US04)
5. **Short game guidance.** Within 30 yards, golfer taps "Short game", sees bird's-eye map, marks ball position, sees recommended approach (putt, chip, pitch or bump & run) based on lie and distance. (US05)
6. **Putting guidance.** On the green, golfer taps "Read the green", sees a bird's-eye view with slope arrows, marks ball position, sees the putting line and a soft/medium/firm speed call. (US06)
7. **Record score.** After finishing hole, golfer enters strokes and taps Save. App advances to next hole. (US08)
8. **Repeat steps 4–7** for every hole in the round.

Wireframes for steps 4, 5, 6, and 7 land in docs/design/wireframes/ by Lab 6.

## 7 · What the product must remember

*Decides: what are the things, and how do they relate? (Shape only — the storage technology is a CP-M3 decision.)*

- **Golfer** — email, password (hashed, never stored plain). Owns rounds.
- **Handicap** — one value per golfer, a signed number with one decimal (negative means a plus handicap). Stored for the golfer; the recommendation does not yet use it (`recommendClub(clubs, distance, lie)` takes no handicap).
- **Club** — belongs to one golfer; has name (e.g., "7 Iron") and one carry distance in whole yards. Golfer may own 14 clubs or 6.
- **Round** — golfer, course, starting hole, date. A round is 9 or 18 holes.
- **Score** — round, hole number, number of strokes. Empty until played.
- **Recommendation** — not stored. Computed from (golfer's clubs, distance, lie). The current hole is not an input; it is only used to prefill the distance from the hole's scorecard yardage.

Later stories add: Round.opponent_score (US07), Round.learning_history (US09). None of them change the five above.

## 8 · Open questions

*Decides: what don't we know, who answers it, and by when?*

| Question | Why it matters | Resolve by |
| --- | --- | --- |
| Where does a real course database come from? | The seeded courses (two real, Drumlins and Farmington Woods; a name that matches nothing shows "Course not found" with a support link) are enough for the demo, not for a golfer at any other course. | After MVP. |
| When a golfer enters a club distance, how do we know it's honest? | Garbage in, garbage out. If they say "7 Iron: 200–220 yards" when it's actually 150–165, recommendations will be wrong. | After MVP. Suggest a validation round where the golfer records actual distances, or offer a PGA table as a baseline. |

**Resolved:**

- How does the golfer choose a course? By searching a list of seeded courses (Drumlins and Farmington Woods are real, with par and yardage per hole). A name that matches nothing shows "Course not found" with a link to contact support; the golfer cannot type in a course of their own (a typed-in course was planned and never built, see US03 in the backlog). The list-of-1000 idea stays post-MVP (architecture doc §7).
- How precise should lie selection be? Five categories — tee, fairway, rough, deep rough, sand — per `decisions/club-selection-own-rules.md`; the short game has its own four (fringe, fairway, rough, sand) per `decisions/short-game-own-rules.md`. The plan to test this with one golfer before Lab 5 left no record in the repo, so the five are decided on the owner's own rules, not on a test.
- A club or a shot? A club with a swing percent for the full shot (US04b), and a shot type with a club and strength for the short game (US05). Neither suggests a swing length beyond that percent.
- Should putting guidance (US06) be in MVP or Should? Moved to Must on 2026-10-22 — see `decisions/putting-promoted-to-must.md`. The elevation-data concern that kept it in Should is handled with a deterministic placeholder slope (per-hole, not real contour data), the same kind of stand-in already used for lie factors and short-game geometry.

## 9 · What "done" means

*Decides: what is being handed in, when?*

**CP-M4 (Sun Nov 22).** The seven MVP stories work end to end from a fresh clone, every MVP acceptance criterion has a test or a written reason it doesn't, the suite has been shown to go red when a covered path is broken, and docs/test-plan.md says which is which.

**CP + DD (Fri Dec 11).** The same, deployed at a live URL, with a 5–8 minute recording that walks §6 start to finish on the live site, and a written defense that names what was cut (§3) and why.

Shoulds and Coulds shipped by Dec 11 are a bonus. A Should that half-works costs more than one that was never started.

## Change log

| Date | Change | Why |
| --- | --- | --- |
| 2026-09-27 | v1.0 — first complete draft after Workshop 2 peer review | CP-M2 |
| 2026-10-22 | v1.1 — moved US06 (putting) from Should into the MVP slice; added it to §4 and §6; resolved the §8 open question on putting; MVP story count is now seven | `decisions/putting-promoted-to-must.md` |
| 2026-11-02 | v1.2 (change log and §8 only) — lie selection grows from three categories to five (tee, fairway, rough, deep rough, sand) and the club recommendation now includes a swing percent. §8 lie question updated | `decisions/club-selection-own-rules.md`, US04b in the backlog |
| 2026-12-10 | v1.3 — club distance is one carry yardage per club, not a min–max range (§5 constraint, §6 step 2, §7 Club), as built since 2026-10-01 | `decisions/club-distance-single-value.md`, architecture doc §9 |
| 2026-12-10 | v1.3 — handicap is a signed number with one decimal, not a whole number (§6 step 2, §7), as built since 2026-10-01; §7 now says the recommendation does not use it yet | `decisions/handicap-signed-one-decimal.md`, architecture doc §3 and §9 |
| 2026-12-10 | v1.3 — distance to the pin is typed in, not read from GPS (§6 step 4), which keeps recommendations offline; GPS is post-MVP as US04c | architecture doc §7 and §9, US04c in the backlog |
| 2026-12-10 | v1.3 — §8: closed the course-list, lie-precision and club-or-shot questions with what was built; replaced the club-range honesty question's "range" wording; added the real-course-database question | architecture doc §9, `decisions/club-selection-own-rules.md`, `decisions/short-game-own-rules.md` |
| 2026-12-10 | v1.3 — §4: added the seven stories built since October (US01b, US01c, US04b, US05b, US05c, US08b, US08c) with why each exists; the Should and Could lines say US07, US09 and US10 are not built; the Won't line is the full list from §3 | backlog.md MoSCoW table, GitHub issues #42, #45, #61, #75, #78, #88, #91, #94 |
| 2026-12-10 | v1.3 — version line brought to 1.3 (it still read 1.1, 2026-10-22, although v1.2 was in this log since 2026-11-02) | rubric review, #110 |
| 2026-12-10 | v1.3 — §6 step 5: "pitch-and-run" is "Bump & run", the name the app and `decisions/short-game-own-rules.md` use; a putt from the fringe is listed too | `src/assets/shortgame.js`, `decisions/short-game-own-rules.md` |
| 2026-12-10 | v1.3 — §3: removed the Apple Watch sentence from the voice non-goal; nothing in the product or the backlog uses a watch | rubric review, #110 |
| 2026-12-10 | v1.4 (§6 step 4 and this line only) — the recommendation page gains a "Use my location" button that fills the distance to the middle of the green from the phone's GPS, as an assist: typing stays the default, nothing fills until tapped, and the recommendation stays offline with no network call | `decisions/mapbox-dropped.md`, US04c in the backlog, GitHub issue #40 |
| 2026-12-10 | v1.5 (§6 step 4 and this line only) — the hole screen's "Recommend club" becomes two buttons, Tee shot and Approach shot: the tee shot starts from the hole's yardage and the Tee lie, the approach shot from a blank distance and the Fairway lie (no Tee option); a tee shot result offers Next shot →. The calculation is unchanged | US04d in the backlog, GitHub issue #115 |
| 2026-12-10 | v1.6 (§7 Recommendation line and this line only) — the recommendation is computed from the golfer's clubs, distance and lie; handicap and current hole are removed from the list because `recommendClub(clubs, distance, lie)` uses neither (the Handicap line above already says so for handicap; the current hole is only used to prefill the distance) | `src/assets/recommend.js`, docs batch 3, GitHub issue #117 |
| 2026-12-10 | v1.6 (§4 and this line only) — the table of stories added since October gains US04c (GPS distance) and US04d (Tee shot and Approach shot), both built, with why each exists | US04c and US04d in the backlog, GitHub issues #40, #113 and #115 |
| 2026-12-10 | v1.7 (§8 course questions and this line only) — removes the free-text "course not found" fallback: the app has only a searchable list of seeded courses, and a name that matches nothing shows "Course not found" with a link to contact support. A typed-in course was planned and never built; an empty or unmatched name cannot start a round | US03 AC4, AC6 and AC7 in the backlog, GitHub issues #136 and #145 |
