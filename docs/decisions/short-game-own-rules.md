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
- The schematic has a bunker but no water. Water is drawn on traced holes only (Farmington Woods, #94, see "Water and the collar on Farmington Woods" below).
- The "nearest in loft" fallback when a chip or pitch club isn't owned. The owner specified a fallback only for sand.
- A putt shows no strength percent.

## Real greens on Drumlins (#78, 2026-12-09)

On a hole whose course has traced shapes (`holeShapes`, on Drumlins and Farmington Woods), the short-game map is drawn from them instead of the placeholder. The rules above do not change; what changes is where the lie comes from.

- **Lies on a traced hole, in this order:** sand (a bunker oval), green (the green oval), fringe (the one-yard band round the green), fairway (inside a fairway oval), else rough. The placeholder map keeps its own order (sand, green, fringe, the rough rectangle, else fairway).
- **Rough is everything the ovals do not cover.** The owner: the lightest green in the OpenStreetMap screenshots is rough, the darker green is fairway, and everything that is not green, fairway, bunker or tee is rough. So the 1.15 rough factor can apply on Drumlins.
- **The fringe.** The owner's note "the fringe counts as fairway" is read as: the collar of fairway colour round a green is part of the fairway ovals. The one-yard fringe band, and its rule "ball on the fringe: putt", are unchanged. **Confirmed by the owner on 2026-12-09:** the fringe is not rough, and a ball in the one-yard band next to the green is still putted.
- **Shapes are ovals**: width across, depth along a bearing, rotation in degrees clockwise from north, offsets in yards east and north of the green's centre. No polygons; the tap logic is the same ellipse test with a rotation.
- **The map is drawn play-up**, the line of play (tee to green) pointing up the screen. Distance and lie do not depend on this.
- **Placeholders that stay:** slope and grade (a 5% fall toward the bottom of the map), the one-yard fringe, the distance cutoffs.
- **Source and credit:** traced by colour from OpenStreetMap screenshots, © OpenStreetMap contributors (ODbL); approximate and not surveyed. The page's legend, "Drumlins, hole N · Shapes approximate, from © OpenStreetMap contributors · Dashed ring: 30 yards" (shortened by the owner on 2026-12-09), says so and links the credit to https://www.openstreetmap.org/copyright. No map tiles are loaded and the recommendation path still has no network call.
## Water and the collar on Farmington Woods (#94, 2026-12-10)

Farmington Woods is the second traced course. Two rules are new; the rest of the section above applies unchanged. Both were the owner's call on 2026-12-10.

- **Water.** A hole's shape may list `water` ovals (at most 8), the ponds and thin streams traced from the blue in the OpenStreetMap screenshots. Only water that lies inside the 60 by 52 yard map is traced (the ponds on holes 4 and 18 are 40 or more yards from the green, so they are not).
  - **Lies on a traced hole, in this order:** sand, green, fringe, **water**, fairway, else rough. Water comes after the fringe so an approximate oval that clips a green's edge never makes a putt read "water", and before the fairway so water wins over the collar.
  - **A ball in water** is not a shot: the answer is "Penalty drop", the reason is "In the water: take a penalty drop.", with no club and no power. The app names no rule (stroke and distance, lateral relief) because that depends on the course.
  - **Water between the ball and the pin** sets the same obstacle flag as a bunker, so the shot is a Pitch ("with sand or water in the way"). Water that only clips the green does not count where the line runs over the green, and a ball already in water is not "in the way" of itself.
  - **Grey and beige areas** (roads, parking, land off the course) are not traced and give no message; they read rough like anything no oval covers. Out of bounds depends on local rules the app cannot know.
- **The collar.** Each hole's fairway list starts with a collar: an oval centred on the green, with the green's rotation, wider and deeper by twice the measured gap between the green's edge and the darker fairway in the screenshot (the narrowest clear gap, the 10th percentile of the distances where the fairway is not touching the green). It counts as fairway, and the one-yard fringe band is unchanged. Holes 7 and 15, with no fairway near the green, use the median measured gap (2.0 yards). Holes 9 and 16, where the fairway touches the green, have no gap and no collar. Hole 17's gap (5.3 yards) is the largest: its strip ends well short of the green.
- **The fairway is one vertical oval (owner, 2026-12-10, after the first previews).** The connected fairway ovals looked odd, so each hole's fairway, besides the collar, is a single oval that is vertical on the play-up map (its rotation is the tee-to-green bearing), runs up from the bottom edge of the map along the line of play, is as wide as the fairway in the screenshot (the median width across one-yard slices) and stops where the fairway actually ends. Its lower end is carried half a width past the bottom edge so it meets the edge at nearly full width. Where it ends short of the green and its collar, the gap reads rough. Holes 7 and 15 have no fairway in the frame, so only the collar is drawn. **Hole 4 has no fairway oval either** (owner, 2026-12-10, after the second previews): the collar only. **On holes 9 and 16**, where the fairway wraps the green, the oval stops at the front of the green (the lowest point of the green on the oval's centre line, 16.4 and 14.4 yards below the pin), so nothing behind the green reads as fairway.
- **Sand never overlaps a green or a collar (owner, 2026-12-10).** On Farmington Woods a bunker that dipped into a collar was moved straight out from the green's centre, a tenth of a yard at a time until clear plus one step, keeping its traced size: hole 2 bunker 1 by 0.3 yards, hole 8 bunker 1 by 1.7, hole 13 bunker 1 by 1.6, hole 14 bunkers 1 and 3 by 1.1 and 1.3, hole 17 bunker 1 by 0.6. No bunker overlapped a green itself, on either course. A test fails if any Farmington Woods bunker overlaps a green or a collar. Drumlins was checked and no bunker there overlaps a green or either of its two collars; it was not changed.
- **Long greens.** Holes 4, 10 and 11 have greens 44 to 47 yards long; the owner checked hole 4 on the course and they stay as traced.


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

- `docs/backlog.md` US05: acceptance criteria rewritten.
- `CLAUDE.md`: the lie rule gains the short-game lies.
- `docs/03-architecture.md` §5 and its change log.
- `docs/todo.md`: the US05 checklist.
- Code, tests and the `short-game.html` placeholder label change with the issue that implements them.

**Applied in:** `3c47120` (2026-11-12, the short game built on these rules), `18ba9f9` (2026-11-12, the owner confirmed the placeholders), the traced Drumlins maps in #75 and #78 (PRs #76, #79 and #80, 2026-12-09) and the traced Farmington Woods maps in #91, #94 and #97 (PRs #92, #95 and #98, 2026-12-09 and 2026-12-10).
