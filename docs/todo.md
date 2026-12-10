# Todo — working on now

Items move here from `docs/Backlog.md` when work starts, and from here into `docs/changelog.md` once the issue is closed.

## #97 · US05c issue 3: fairway ovals on holes 3 and 18 centred on the line of play, a collar on holes 9 and 16 (v1.5.1, `US05`)

Started 2026-12-10 after the owner's phone check. Branch `issue-97-farmington-fairway-fixes`. Data only.

- [x] Holes 3 and 18: oval moved onto the line of play (same size and far end)
- [x] Holes 9 and 16: collar at the 2.0 yard median gap
- [x] Hole 13: oval widened from 9.9 to 15 yards, same centre, direction and end (owner), clear of bunker and water
- [x] Tests (`us94.test.js`, 291 logic tests), `test:map` 50 of 50, previews of 3, 9, 16, 18
- [ ] Owner looks at the previews, then yes or changes. **Nothing is merged or live before that.**
- [ ] PR merged; live dry run (apply only if `holeShapes` on `farmington-woods` is the only change and `drumlins` is unchanged), read back; closing docs PR

Next after this: #66 rejected saves are shown to the golfer, v1.1.2, not started.
