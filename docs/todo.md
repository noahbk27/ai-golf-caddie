# Todo — working on now

Items move here from `docs/Backlog.md` when work starts, and from here into `docs/changelog.md` once the issue is closed.

## #91 · US05c issue 1: Farmington Woods as a second real course (v1.4.0, `US03`, `US05`)

Started 2026-12-09, owner's order: before #66. Branch `issue-91-farmington-data`. Scorecard (white tees) and coordinates are in from the owner and final; `holeYards` stays the scorecard, never derived from the coordinates.

- [x] `src/assets/farmington-holes.js` (rating, stroke index, tee: reference file only) and the course in `scripts/courses-data.json`
- [x] Tests: `farmington.test.js`; `us11`, `us55` and `courses.test.js` now expect two real courses (10 in the emulators)
- [x] Docs that said "Drumlins only": architecture course row, README, Backlog DEV #11 and #55 criteria, test plan
- [ ] PR, merge to main
- [ ] Live: dry run of `upsert-courses.js` (expect add `farmington-woods`, `drumlins` unchanged), apply, read both back
- [ ] Closing docs PR: change log, this file cleared, backlog marked shipped

Warnings expected and confirmed: holes 15 and 18 (doglegs). Not in this issue: Farmington Woods shapes (a later issue, after the owner sends screenshots).

Next after this: #66 rejected saves are shown to the golfer, v1.1.2, not started.
