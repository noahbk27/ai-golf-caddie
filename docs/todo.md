# Todo — working on now

Items move here from `docs/Backlog.md` when work starts, and from here into `docs/changelog.md` once the issue is closed.

## US05 · Short game guidance

The owner's rules are decided in `docs/decisions/short-game-own-rules.md`, and the US05 acceptance criteria in `docs/Backlog.md` are revised to match (2026-11-12). The docs are done; the code is not.

- [x] Decision record, backlog acceptance criteria, `CLAUDE.md` lie rule and architecture §5 updated.
- [ ] Open a GitHub issue with the revised Given/When/Then criteria and a definition of done, labeled with the backlog version and US05.
- [ ] Rewrite `shortgame.js` as `shortGameApproach()`: four lies, four shots, club and strength, precedence, rough 1.15, slope bands, short-sided and obstacle checks. Export it for tests.
- [ ] `short-game.html`: label the map as a placeholder, read the golfer's bag, show the club, strength, reason and putt ball line, add the small "Move Pin" button, and handle a tap outside the 30-yard area.
- [ ] Tests mapped to US05 AC1 to AC11 (the rules, precedence, sand without a Sand Wedge, fringe putt with no bag check, slope and rough strengths).
- [ ] Confirm the placeholders flagged in the decision record (short-sided under 5 yards, slope bands, no water drawn, nearest-loft fallback, no strength on a putt).
- [ ] Browser check at 375 px.
