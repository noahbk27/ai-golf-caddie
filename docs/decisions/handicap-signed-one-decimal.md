# Handicap is a signed number with one decimal, not a whole number

**Date.** 2026-10-01 · **Status.** Decided and built — supersedes "Handicap is a whole number" in `docs/02-prd.md` §6 (fixed in PRD v1.3, 2026-12-10).

## What changed

The PRD's golfer path said "Add handicap (whole number)". The build stores a **signed number with one decimal place**, where **negative means a plus handicap** (a golfer better than scratch). `parseHandicap` in `src/assets/profile-logic.js` reads what the golfer types, `formatHandicap` shows it back:

- "12" is stored as 12 and shown as "12.0"; "12.46" is stored as 12.5.
- "+2.3" and "-2.3" both mean a plus handicap: both save as -2.3 and show as "+2.3" (nobody types a double negative).
- Above 54 it is capped at 54. An unreadable entry is refused with the form's error message.

## Why

A handicap index is quoted to one decimal ("12.4", "+2.3"), and plus handicaps exist, so a whole non-negative number cannot hold what a golfer actually has. Storing it signed keeps one number line, with the plus sign only a display convention. This reason comes from the comments in `profile-logic.js` and from how handicaps are quoted; the commit that built it (`7538a38`, 2026-10-01) did not record a separate instruction. **Confirmed by the owner, 2026-12-10.**

## What it protects

A golfer with a plus handicap or a decimal one can type what is on their card and see it come back the same, which matters for trust (G3 in the PRD).

## What it costs

- A signed number needs the two-way parse and format above; a bug there would show a plus handicap as a minus.
- The handicap is **stored but not used**: `recommendClub(clubs, distance, lie)` and `shortGameApproach()` take no handicap, so it does not yet change any recommendation. The PRD's line that it "calibrates recommendations" is corrected in v1.3 to say so.

## Docs and tests

- `docs/02-prd.md` §6 step 2 and §7 (v1.3). `docs/03-architecture.md` §3 (the Profile row) and §9.
- Tests: `src/test/profile.test.js` ("parseHandicap treats +2.3 and -2.3 as the same plus handicap", "formatHandicap shows plus handicaps with a '+' and one decimal").
