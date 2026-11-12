# Todo — working on now

Items move here from `docs/Backlog.md` when work starts, and from here into `docs/changelog.md` once the issue is closed.

## US05 · Short game guidance (#29)

The owner's rules are decided in `docs/decisions/short-game-own-rules.md`, and the US05 acceptance criteria in `docs/Backlog.md` are revised to match (2026-11-12).

- [x] Decision record, backlog acceptance criteria, `CLAUDE.md` lie rule and architecture §5 updated.
- [x] GitHub issue #29 opened with the revised Given/When/Then criteria and a definition of done.
- [x] `shortgame.js` rewritten: `readSituation()` and a pure `shortGameApproach()`, exported for tests.
- [x] `short-game.html`: placeholder label, bag read, club and strength shown, putt ball line, small "Move pin" button, tap outside the 30-yard area handled.
- [x] `src/test/shortgame.test.js`: tests mapped to US05 AC1 to AC11. Suite 89/89, smoke test passes.
- [ ] Browser check at 375 px (no browser tool in the build session): tap each lie, move the pin, get a putt with its line, tap on the green and outside the ring, no horizontal scroll. Then close #29.
- [x] Confirmed by the owner 2026-11-12: the placeholders in the decision record: short-sided under 5 yards, plenty of green 12 yards or more, slope bands and the 5% fall line, nearest-loft fallback, no strength on a putt, 5% strength floor.
