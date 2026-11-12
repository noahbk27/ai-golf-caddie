# Short game follows the golfer's own rules

**Date.** 2026-11-12 · **Status.** Decided. Supersedes the three-tier distance rule in `docs/03-architecture.md` §5 (chip, pitch and run, pitch) and the "approach options" wording of US05 AC3.

## What changed

`recommendApproach(distance, lie)` picked one of three tiers from the distance (10 and 20 yards), nudged by the lie. It now follows rules set by the product owner. The function is `shortGameApproach()` (the name `CLAUDE.md` already uses) and returns one shot, a club, a swing strength and a reason.

**Lies (short game only).** Fringe, fairway, rough, sand. The golfer taps the ball on the map and the app reads the lie from where it landed; there is no separate lie picker. The fringe is a one-yard band between the rough and the green, drawn only so a ball close to the green is easy to tap. These are not the five lies of club selection (`club-selection-own-rules.md`).

**Shots (outputs).**

| Shot | Loft | Club | How the distance is made |
| --- | --- | --- | --- |
| Putt | none | Putter, never checked against the bag | Rolled; the line is shown on the map and in words |
| Bump & run | low | Pitching Wedge | All distance from rollout |
| Chip | medium | Gap Wedge | A balance of carry and roll |
| Pitch | high | Sand Wedge, else Lob Wedge | Almost all distance from carry |

**Which shot, in this order (first match wins).**

1. Ball in the sand: Sand Wedge, or the owned club with the most loft if there is none. The shot is a Pitch.
2. Ball on the fringe: Putt.
3. An obstacle (sand or water) between the ball and the pin, or the pin is short-sided (little green between the ball and the pin): Pitch.
4. The pin has plenty of green to work with: Bump & run.
5. Otherwise by distance to the pin: 10 yards or less Chip, 11 to 20 yards Bump & run, over 20 yards Pitch (the old cutoffs, kept).

**Swing strength.** A percent of a full swing, to the nearest 5%, never above 100: the target distance divided by the full-swing distance of the shot's club from the golfer's own bag. The target is the distance to the pin, adjusted for the lie and the green:

- **Rough adds distance in the short game**, the opposite of a full shot. Rough factor 1.15: the target is distance divided by 1.15, so the swing is lighter. Fairway 1.0. Sand gets no lie factor.
- **Green slope along the line from the ball to the pin.** Uphill raises the target: slight +5%, moderate +10%, steep +15%. Downhill lowers it: slight -7%, moderate -15%, steep -25%. A flat green changes nothing.

**What the app works out on its own.** From the ball position, the pin position and the green geometry the app derives the distance, the lie, the slope along the line, whether the pin is short-sided and whether an obstacle sits between the two. The golfer enters none of it. A "Move Pin" button, small but noticeable and never required, lets the golfer tap a new pin position when the pin has moved; everything is recomputed from it.

**Putt guidance.** A putt shows the ball line on the map (ball to pin) and the same line in words. Detailed read, break and speed stay with US06 putting.

**Never a club the golfer doesn't own** applies to every club above except the putter. If the shot's club isn't in the bag, the owned club nearest in loft is used and the reason says so (assumption, see below).

## Placeholders (confirmed by the owner 2026-11-12)

Every number below is a placeholder, not measured, and the schematic green is not a real course. Output is illustrative.

- Short-sided means under 5 yards of green between the ball and the pin. **Plenty of green means 12 yards or more.** Between the two, the distance cutoffs decide. The owner gave no number for "plenty", and without one the distance cutoffs could never apply.
- Slope bands by grade along the line: slight up to 2%, moderate over 2% up to 4%, steep over 4%. A line under 0.5% counts as flat and changes nothing. The schematic green carries one fixed slope for now: a 5% fall line toward the bottom of the map, so a ball above the pin plays downhill and a ball below it plays uphill.
- The strength never drops below 5%, so a very short shot doesn't say "0% power".
- The schematic has a bunker but no water. Water is supported in the rules and the geometry, with none drawn yet.
- The "nearest in loft" fallback when a chip or pitch club isn't owned. The owner specified a fallback only for sand.
- A putt shows no strength percent.

## Why

Direct instruction from the product owner, who wants short-game advice to match how they would play each shot: a putt from the fringe, a high soft pitch when short-sided or over a bunker, a low runner when there is room, and a lighter swing because rough adds distance here.

## Alternatives considered

- **Keep the three distance tiers and add the lie.** Simple, but it leaves AC4 failing (fairway and rough alike past 20 yards) and gives no club or swing strength.
- **Make the golfer pick lie, slope, pin position and obstacle.** More taps on the course for information the map already holds.

## What it costs

- `shortgame.js` is rewritten and `short-game.html` gains the club, strength, ball-line and Move Pin parts. The page must pass the golfer's bag in, so it reads the profile like `recommend.html` does.
- `GEOMETRY` grows a fringe band, a green slope, the pin as a movable value and an obstacle list. These are the seam for a real course map later.
- Output depends on the golfer's own club distances, so a golfer with no wedges gets a fallback club, or a shot with no club.
- US05 AC3 and AC4 are rewritten and AC5 onward added (see the backlog).

## Docs impact

- `docs/Backlog.md` US05: acceptance criteria rewritten.
- `CLAUDE.md`: the lie rule gains the short-game lies.
- `docs/03-architecture.md` §5 and its change log.
- `docs/todo.md`: the US05 checklist.
- Code, tests and the `short-game.html` placeholder label change with the issue that implements them.
