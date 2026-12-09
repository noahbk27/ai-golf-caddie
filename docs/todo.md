# Todo — working on now

Items move here from `docs/Backlog.md` when work starts, and from here into `docs/changelog.md` once the issue is closed.

## #75 · US05b part 1: Drumlins tee and green-center coordinates in the course data (v1.2.0)

Branch `issue-75-drumlins-coordinates`. Backlog: US05b, issue 1.

- [x] Owner's 18 tee and green-center coordinates stored in `scripts/courses-data.json`
- [x] `courses-lib.js`: `holeTees` and `holeGreens` validation, `toRestFields` decimals and maps, `holeDistanceWarnings`
- [x] `seed-courses.js` and `upsert-courses.js` print the warnings and go on
- [x] Tests (55 script tests, 178 logic, 16 rules), seed run on a throwaway emulator, break tests
- [x] Test plan, architecture doc (v0.14), backlog note added
- [ ] Pull request merged
- [ ] Live Drumlins document updated; `holeYards` read back unchanged
- [ ] Move to `docs/changelog.md`, clear this file, mark the backlog entry
