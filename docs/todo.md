# Todo — working on now

Items move here from `docs/Backlog.md` when work starts, and from here into `docs/changelog.md` once the issue is closed.

## #82 · US05b: redraw Drumlins hole 10 fairway and hole 16 green (v1.2.1)

In progress. Data fix in `scripts/courses-data.json` (hole 10 keeps one fairway oval; hole 16 green 25 by 25), three tests, then the live update with `upsert-courses.js` (dry run first, apply only if `holeShapes` is the sole change) and a read-back. The owner then rechecks holes 10 and 16 on a phone.
