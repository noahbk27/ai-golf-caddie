# Todo — working on now

Items move here from `docs/Backlog.md` when work starts, and from here into `docs/xchangelog.md` once the issue is closed.

## US08 — Record score and track statistics

GitHub issue: #1

Acceptance criteria (verbatim from `docs/Backlog.md`):

- Given I've finished a hole, when I open the app or navigate to scoring, then it prompts me to enter my score for that hole.
- Given I'm entering scores, when I view the scoring screen, then it displays hole number, par, my score, and opponent's score (if in match mode).
- Given I've entered my score, when I submit, then the app records it and the standing is updated.
- Given I enter a negative score, when I submit, then I see "Score must be 0 or greater". (negative)
- Given I've entered a score already, when I enter a different score, then the new score replaces the old one (mistakes get fixed).

Note: "opponent's score (if in match mode)" is conditional on US07 (competitive match mode), which isn't built. That part of AC2 is satisfied vacuously — there is no match mode, so no opponent row is shown — and should be revisited when US07 lands.

## US04 — Request a club recommendation

GitHub issue: #4

Acceptance criteria (verbatim from `docs/Backlog.md`):

- Given I'm unsure which club to hit, when I request a recommendation, then the system displays a recommended club (e.g., "7 Iron").
- Given I haven't provided enough information (e.g., no distance input), when I request a recommendation, then it asks clarifying questions like "Distance to pin?" or "Are you in the fairway?".
- Given the system recommended a 7 Iron, when I believe a different club is better, then I can select a different club from my bag.
- Given I only have certain clubs in my bag, when I request a recommendation, then it only recommends clubs I actually own. (negative)
- Given I'm off the fairway, when I request a recommendation, then the suggestion accounts for my lie (fairway, rough, sand) in the club choice.

Scope note: AC3 and AC5 are parked for v1. The override pills and lie factors already exist in `recommend.html` / `recommend.js`, but they are not claimed or verified in this issue.
