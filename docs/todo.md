# Todo — working on now

Items move here from `docs/Backlog.md` when work starts, and from here into `docs/xchangelog.md` once the issue is closed.

## US04 — Request a club recommendation

GitHub issue: #4

Acceptance criteria (verbatim from `docs/Backlog.md`):

- Given I'm unsure which club to hit, when I request a recommendation, then the system displays a recommended club (e.g., "7 Iron").
- Given I haven't provided enough information (e.g., no distance input), when I request a recommendation, then it asks clarifying questions like "Distance to pin?" or "Are you in the fairway?".
- Given the system recommended a 7 Iron, when I believe a different club is better, then I can select a different club from my bag.
- Given I only have certain clubs in my bag, when I request a recommendation, then it only recommends clubs I actually own. (negative)
- Given I'm off the fairway, when I request a recommendation, then the suggestion accounts for my lie (fairway, rough, sand) in the club choice.

Scope note: AC3 and AC5 are no longer parked. AC5 is now covered by US04b (issue #19, merged in PR #20), which replaced the three lies with five and changed the lie factors. AC3 (override from the bag) is built in `recommend.html` but not yet verified.

To close #4:

- [ ] Browser check of `recommend.html` at 375 px with no horizontal scroll: all five lies, the swing percent, the "No club fits" result, and the override pills.
- [ ] Tests mapped to US04 AC1 to AC5. AC1, AC4 and AC5 are covered in `recommend.test.js`. AC2 (clarifying questions) and AC3 (override) are page behavior and need a written reason or a test.
- [ ] Close #4 and remove this section.
