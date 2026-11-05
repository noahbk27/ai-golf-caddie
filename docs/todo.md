# Todo — working on now

Items move here from `docs/Backlog.md` when work starts, and from here into `docs/xchangelog.md` once the issue is closed.

## US05 · Short game guidance

Check of `short-game.html` and `assets/shortgame.js` against the four US05 acceptance criteria (2026-11-03). Owner has further changes to make before the issue is written.

- [ ] AC1: label the schematic map as a placeholder in the UI (no real course map yet).
- [ ] AC2: record the GPS-to-tapped-position difference in a change-log line or decision record.
- [ ] AC3: show approach options (more than one), not a single approach.
- [ ] AC4: make the approach change with the lie at every distance. Today fairway and rough both give "Pitch" past 20 yards, and sand is always "Pitch".
- [ ] Handle a tap outside the 30-yard ring with a clear message.
- [ ] Make the logic testable (`module.exports`) and add tests mapped to US05 AC1–AC4.
- [ ] Align the function name with CLAUDE.md (`shortGameApproach()` vs `recommendApproach()`), or update CLAUDE.md.
- [ ] Open a GitHub issue with Given/When/Then acceptance criteria and a definition of done, labeled with the backlog version and US05.
