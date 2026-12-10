# Club selection follows the golfer's own rules

**Date.** 2026-11-02 · **Status.** Decided. Supersedes the "closest club" selection and the three-lie list in `CLAUDE.md` and `docs/03-architecture.md` §5. Reverses D08 correction #8 (clubbing down on a tie).

## What changed

`recommendClub(clubs, distance, lie)` picked the saved club closest to `distance / lie factor`, with fairway 1.0, rough 1.1 and sand 0.87, and clubbed down on an exact tie. It now follows rules set by the product owner:

- **Five lies, not three.** Tee, fairway, rough, deep rough, sand. Factors: tee 1.0, fairway 1.0, rough 0.92, deep rough 0.85, sand 0.87. The target is still `distance / factor`, so a factor below 1 clubs up.
- **Rough factor 1.1 becomes 0.92.** The owner says rough more often hurts distance than helps it. The old comment (rough flies the ball farther) no longer holds.
- **Between two clubs, take the longer one with a lighter swing**, shown as a percent of full power (target divided by that club's distance, to the nearest 5%). Exception: if the target is within 25% of the gap above the shorter club, take the shorter club at a full swing. Examples: 7 iron 160 and 8 iron 140, target 143, 3/20 = 15%, so 8 iron. 5 wood 240 and 3 wood 250, target 244, 4/10 = 40%, so 3 wood. The 25% test runs on the lie-adjusted target.
- **Driver only off the tee.**
- **Deep rough, and sand more than 50 yards from the pin: nothing longer than a 7 iron.** 7, 8 and 9 iron and wedges are allowed.
- **Sand within 50 yards of the pin: always the Sand Wedge.** If the golfer has none, the owned club with the most loft.
- **Never a club the golfer doesn't own** (US04 negative AC). Unchanged.

## Why

Direct instruction from the product owner, who plays the game and wants the advice to match how they would choose. The tee lie exists so the driver has a place to be recommended. The deep rough lie exists because the owner distinguishes it from plain rough.

## Alternatives considered

- **Closest club (the old rule).** Simple, but it can leave the golfer short of the pin with no hint to swing easier.
- **Smallest club that reaches the target.** Never short, but gives no tolerance for a target just past a club's distance, and no lighter-swing advice.

## What it costs

- The tie test in `src/test/recommend.test.js` (160 yards between 8 iron 140 and 6 iron 180) changes its expected result, because the longer club now wins.
- `recommendClub` returns a swing percent as well as a club, so `recommend.html` must show it.
- Every factor is a placeholder, not measured. Output is illustrative until tuned against real golfers.
- Lie selection grows from three options to five, which touches the open question on how fine-grained lie selection should be.

## Docs impact — applied in `8c0a36f` (2026-11-02)

- `CLAUDE.md`: "Three lies only" and the placeholder lie factors.
- `docs/03-architecture.md` §5 (how the club recommendation works) and its change log.
- `src/assets/recommend.js` header comments and `src/test/recommend.test.js`.

These changed with the code, in the same commit as the issue that implemented them: `8c0a36f` changed `CLAUDE.md`, `docs/03-architecture.md` §5 (v0.8), `docs/02-prd.md` (v1.2), the backlog's US04b, `src/assets/recommend.js`, `src/recommend.html` and `src/test/recommend.test.js`.
