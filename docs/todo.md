# Todo — working on now

Items move here from `docs/Backlog.md` when work starts, and from here into `docs/changelog.md` once the issue is closed.

## #85 · US05b: fairway collar on Drumlins holes 10 and 16, hole 10 strip on the line of play (v1.2.1)

In progress. Data change in `scripts/courses-data.json`, three tests, then the live update with `upsert-courses.js` (dry run first, apply only if `holeShapes` is the sole change) and a read-back. The owner then rechecks holes 10 and 16 on a phone.
