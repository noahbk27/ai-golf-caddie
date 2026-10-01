# Club distance is a single yardage, not a min–max range

**Date.** 2026-10-01 · **Status.** Decided — supersedes US02's written acceptance criteria in `docs/Backlog.md`.

## What changed

US02, as written in the backlog, has the golfer enter a carry distance **range** per club — a minimum and a maximum yardage (e.g., "7 Iron: 140–165 yards") — with two negative cases: a blank minimum ("Minimum distance is required") and a minimum greater than the maximum ("Minimum cannot exceed maximum").

The build in `src/` now asks for **one number per club** — a single carry distance in yards — with one negative case: a blank distance ("Distance is required").

## Why

Direct instruction from the product owner while reviewing the US02 implementation: a golfer should not have to enter a range for each club, one number is enough.

## What it protects

Fewer fields per club means faster setup — a golfer adding 15 clubs fills in one number each instead of two, which matters more for an app whose own constraint (PRD §5) is "recommendations under 10 seconds" and a course-first ethos generally. A range also implies a precision the MVP's recommendation logic (US04) doesn't need yet: picking a club by nearest single distance is simpler than reasoning over overlapping ranges, and a golfer can always treat the number as "the distance I expect this club to cover," which is how most golfers already think about a club ("my 7 iron is a 155").

## What it costs

The original range captured real variance — a 7 iron might carry anywhere from 140 to 165 depending on the swing. A single number loses that spread. If recommendation quality (G1, G2 in the PRD) suffers from this simplification once US04 is built, revisit: the range model can come back as a Should/Could without changing the storage shape much (`distance` becomes `{min, max}` again).

## Backlog impact — not yet applied

`docs/Backlog.md` US02's acceptance criteria still describe the range model verbatim. They should be edited to:

- "when I tap on it, then I can input a carry distance in yards (e.g., '7 Iron: 155 yards')."
- "Given I leave the distance blank, when I submit, then the club is not saved and I see 'Distance is required'." (negative)
- Drop the "minimum cannot exceed maximum" AC — there's no second number for it to conflict with.

Leaving this unedited until confirmed, since the backlog is also the CP-M4 test-plan source of truth and shouldn't drift from a single conversation without a deliberate pass.
