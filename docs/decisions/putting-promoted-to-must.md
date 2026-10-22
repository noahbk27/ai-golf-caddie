# Putting guidance (US06) moves from Should to Must

**Date.** 2026-10-22 · **Status.** Decided — supersedes the Should placement in `docs/02-prd.md` and `docs/Backlog.md`'s original MoSCoW, and the "outside the slice" framing in `docs/03-architecture.md` v0.2.

## What changed

US06, putting guidance with slope and line, was a Should: built only after the Must slice (US01–US05, US08) was demonstrable end to end, and explicitly kept off the target architecture map ("`putting.js` stays in the prototype only because it was built. It is not ported until the Must stories work.").

It's now a Must. The MVP slice is seven stories, not six: US01, US02, US03, US04, US05, US08, US06.

## Why

Direct product decision — `CLAUDE.md`'s MVP slice line was updated first, and this record and the other docs follow it.

The original reasons for Should still have partial merit (see "What it costs" below), but they were never strong enough to be a Won't, and both interviews independently named putting as the hardest part of the decision-making problem this app exists to solve (I1-#5: "putting is probably the hardest part"). The concern that kept it out of Must — "it requires elevation data and GPS accuracy" (PRD §8) — turned out not to block an MVP-quality version: `putting.js` derives a deterministic per-hole slope from a hash of course + hole rather than real contour data, the same category of placeholder already accepted for US04's lie factors and US05's green geometry. If that placeholder pattern is acceptable for Must features, it was never a real reason to hold putting back.

## What it protects

Keeping US06 in the MVP recording means the demo covers the single pain point both interviews called hardest, not just the two they called most frequent (club selection, short game). It also means CP-M4's test plan has to cover putting's acceptance criteria with the same rigor as the rest of the Must slice, rather than it being optional, "nice if it works" coverage.

## What it costs

- **Seven MVP stories instead of six** for CP-M4 (Nov 22) — more surface area under the same deadline, and less slack if the Flutter port (tripwire, architecture §7) runs behind.
- **Putting's placeholder slope is now load-bearing**, not a bonus feature's placeholder. If the synthetic slope data reads as obviously fake in the Dec 11 demo, it reflects on a Must story, not a Should.
- **The Flutter port gains a fourth pure function** (`puttingGuidance()`, alongside `recommendClub()` and `shortGameApproach()`) that has to ship by Nov 22, not whenever time allows after the Shoulds.

## Docs updated to match

- `docs/02-prd.md` — §4 requirements table, §6 golfer's path (new step 6), §8 (open question resolved), §9 (six → seven stories), version bump to 1.1, change log.
- `docs/Backlog.md` — MoSCoW table (US06 moved to Must), "Why Should isn't Must" reworded, MVP slice chain and its demo description.
- `docs/03-architecture.md` — MVP slice range in the intro, the prototype map's putting.html comment, added `puttingGuidance()` to the target Flutter/Firebase map and the box table, added a putting row to the data model, added US06's algorithm to §5, tripwire story count (six → seven), the risks section's synthetic-data bullet, §9's resolved-questions table, version bump to 0.3, change log.

Not updated: `README.md` still describes putting as something that "can follow once GPS and elevation data are integrated" (under "Why club recommendation before putting?"). That line is now stale, but `README.md` isn't one of the truth-bearing docs listed in `CLAUDE.md`, so it was left alone pending a decision on whether to revise it too.
