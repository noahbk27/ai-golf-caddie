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
