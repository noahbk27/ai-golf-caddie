# Golf Decision System

A mobile-first golf app that helps recreational golfers make better club and shot decisions on the course by suggesting appropriate shots based on distance, lie, and match conditions.

## Who it's for

The recreational golfer who:
- Asks their friend what club to hit
- Regrets club and short-game decisions after the round
- Doesn't have a systematic decision-making process
- Plays matches where aggressive vs. conservative strategy matters
- Wants to improve their score through better decision-making, not just swing mechanics

They are not a pro. They play once or twice a week, use a rangefinder, and want something they can pull out between shots without a steep learning curve.

## What it does

**Core decision-making system**
- **Club recommendation** — suggests the right club based on distance, lie (fairway/rough/sand), and current score
- **Short game guidance** — bird's-eye view of the area around the green with recommended approach (chip, pitch, pitch-and-run)
- **Putting line and speed** — slope visualization and suggested putting line and force for greens
- **Competitive match mode** — adjusts shot recommendations based on whether the golfer is up or down in the match
- **Shot learning** — learns from actual results to improve recommendations over time

**Account and personalization**
- Sign in with email and password
- Manage handicap and club distances (carry ranges for each club)
- Start a round by selecting a course
- Auto-detect hole via GPS or manually select
- Track scores and match results


## Interviews and research

Two interviews with recreational golfers uncovered:

**Interview 01** — Relies on asking friends for club advice; lacks systematic decision-making; regrets short-game choices; feels anxious about putting.

**Interview 02** — Uses a rangefinder but misjudges carry distance; drops down a club off the fairway without a clear rationale; conflates shot selection with physical alignment.

Both identified decision-making — not swing mechanics — as the primary blocker to lower scores.

## Status

Through CP-M2 (Sep 27). Concept brief, interview notes, edited backlog, and the PRD are in. Next: Lab 4 architecture map (Oct 1) and CP-M3 (Oct 11).

| Milestone | File | State |
| --- | --- | --- |
| CP-M1 | docs/01-concept-brief.md | done |
| W03 | docs/research/ | done |
| Lab 3 | docs/backlog.md | done |
| CP-M2 | docs/02-prd.md | done |
| CP-M3 | docs/03-architecture.md | not started |
| CP-M4 | src/, tests/, docs/test-plan.md | not started |
| Live URL | — | not yet |


## Repository map

```
golf-decision-system/
├── README.md                 what it is, who it's for, live URL, how to run it
├── CLAUDE.md                 standing context for the agent
└── docs/
    ├── 01-concept-brief.md   CP-M1
    ├── 02-prd.md             CP-M2
    ├── backlog.md            Lab 3 — stories, AC, MoSCoW, MVP slice
    ├── research/             interview notes — Week 3
    │   ├── interview-01.md
    │   └── interview-02.md
    ├── design/               ui notes, wireframes
    └── decisions/            one short file per decision that could have gone the other way
```

## Key decisions (so far)

**Why personal sign-in and handicap setup?** Both golfers personalize their approach — one relies on recent club success (I1-#1), the other uses a rangefinder but misjudges distance (I2-#1). Storing handicap and club distance ranges lets the system adapt to each golfer's actual carry distances and skill level.

**Why club recommendation before putting?** Both interviews reported regret about club selection and short-game decisions (I1-#2, I1-#3, I2-#2). Putting came up as hard (I1-#5), and it is in the MVP slice alongside club recommendation and short game. Club recommendation is built first because it comes up on nearly every hole, while putting comes up only once the ball is on the green. Club and approach decisions are the more frequent blocker, so they get built and tested first.

**Why focus on decision-making, not swing mechanics?** Both interviews framed their problems as "what club should I hit?" and "what shot should I play?" — not swing technique. I1-#3 and I2-#3 both mention outcomes tied to decisions, not mechanics. The system solves the decision problem first.

**Why competitive mode is Should, not Must?** Interview 01 plays matches and admits strategy changes when losing (I1-#4 "have to try risky shots"), but this is a niche use case. The MVP serves solo rounds first; match logic is an add-on for golfers who play competitively.