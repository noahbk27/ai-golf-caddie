# Change log

Completed items moved from `docs/todo.md` when their issue closes, and small changes that don't belong in the change logs of the PRD or the architecture doc. Newest first.

| Date | Change | Why |
|---|---|---|
| 2026-11-29 | The README now says what is built and what is planned, gives the run steps (emulators, seed, demo sign-in, tests) walked through on a fresh emulator start, and no longer names `docs/test-plan.md`, which never existed. It states the build's choices (single carry per club, manual pin yardage, no GPS) and that the putting slope and the lie and short-game numbers are placeholders. `src/README.md` says the prototype is plain HTML/JS with Flutter as the target | GitHub issue #34 |
| 2026-11-05 | The running score (`standing()`) adds up the real par of each hole scored when the course has `holePars` (Drumlins only; 18 integers on its course document, 36 out, 34 in, 70 total) instead of the course-par average that made every hole a par 4. Courses without `holePars` keep the proportional placeholder. The score-entry page shows "hole N · par P · Y yds" for such courses | GitHub issue #27 |
| 2026-11-05 | The recommendation page prefills the distance from the hole's scorecard yardage (blue tees, tee to middle of green) while the lie is Tee, when the active round's course has `holeYards` (only Drumlins so far). It stays editable, and other lies and courses keep manual entry. Distance is still golfer-confirmed manual entry, not GPS. The Drumlins course document gains `holeYards` (18 integers) | GitHub issue #26 |
| 2026-11-05 | The seeded course list gains Drumlins Country Club (blue tees: par 70, 6030 yards, slope 116, rating 67.8), the first real course next to the 8 placeholders. Its per-hole par, handicap and yardage are kept as reference data in `src/assets/drumlins-holes.js`, not in Firestore; no coordinates, other tees not entered | GitHub issue #24 |
