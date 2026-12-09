# Todo — working on now

Items move here from `docs/Backlog.md` when work starts, and from here into `docs/changelog.md` once the issue is closed.

## #78 · US05b part 2: the Drumlins short-game map draws the real green, bunkers and fairway (v1.2.0)

Branch `issue-78-drumlins-shapes`. Backlog: US05b, issue 2.

- [x] `holeShapes` for Drumlins traced from the owner's 18 screenshots (green, 8 bunkers, fairway ovals) in `scripts/courses-data.json`
- [x] `courses-lib.js`: validation and nested maps in `toRestFields`
- [x] `shortgame.js`: rotated ellipse test, `geometryFor`, optional geometry in `lieAtPoint` and `readSituation`
- [x] `short-game.html`: reads the round, draws the traced hole, legend with © OpenStreetMap contributors
- [x] Tests (205 logic, 60 script, 16 rules), `npm run test:map` 30 of 30, `npm run test:offline` 15 of 15, break tests 9 of 9
- [x] Test plan, architecture doc (v0.15), decision record, README, backlog
- [ ] Pull request merged
- [ ] Owner says yes, then the live Drumlins document is updated and `holeYards` read back unchanged
- [ ] Move to `docs/changelog.md`, clear this file, mark the backlog entry shipped
