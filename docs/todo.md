# Todo — working on now

Items move here from `docs/Backlog.md` when work starts, and from here into `docs/changelog.md` once the issue is closed.

## #94 · US05c issue 2: Farmington Woods short-game shapes, with water and a collar (v1.5.0, `US05`)

Started 2026-12-10, after the owner's yes on the water proposal and on leaving grey areas untraced. Branch `issue-94-farmington-shapes`. The screenshots stay outside the repo.

- [x] Traced `holeShapes` for all 18 holes (greens, bunkers, fairway, a collar of the measured gap, water on holes 2, 5, 6, 13, 15) into `scripts/courses-data.json`
- [x] Code: optional `water` list in `courses-lib.js`; water lie, obstacle and "Penalty drop" in `shortgame.js`; water drawn under the green and "in the water" on `short-game.html`
- [x] Tests: `us94.test.js`; `npm run test:map` extended to all 18 Farmington Woods holes, a tap in the pond and a shot across it
- [x] Docs: backlog, decision record, architecture doc, test plan
- [ ] Owner looks at the preview screenshots (holes 4, 15 and a stream hole), then yes or changes. **Nothing goes live before that.**
- [ ] PR, merge to main
- [ ] Live: dry run of `upsert-courses.js` (apply only if `holeShapes` on `farmington-woods` is the only change and `drumlins` is unchanged), read both back
- [ ] Closing docs PR: change log, this file cleared, backlog marked shipped

Next after this: #66 rejected saves are shown to the golfer, v1.1.2, not started.
