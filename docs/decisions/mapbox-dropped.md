# Mapbox is dropped; OpenStreetMap is the plan for the later map feature

**Date.** 2026-12-05 · **Status.** Decided. GitHub issue #47. Affects the planned map feature in issue #40 (US04c); nothing in the running app changes.

## What was decided

Mapbox is not used in this project and will not be. The Mapbox work (a satellite map for a tapped pin and GPS distance, issue #40) did not run: the satellite tiles returned 429, and the owner does not want a service that needs an outside account and a token. The branch holding that work was deleted on 2026-12-01 and none of it reached `main`.

When the map feature is built later, it will use **Leaflet with OpenStreetMap**, which needs no token. That feature is after the MVP slice (label `post-mvp` on #40). It needs its own story in `docs/backlog.md` with acceptance criteria and tests before any code or branch.

## Why it could have gone the other way

Mapbox gives satellite imagery, which would help a golfer see the green; OpenStreetMap shows a street map, where a course appears as shaded areas and no photo. Keeping Mapbox would have meant fixing the 429 (likely an account or billing matter), keeping a token out of the repo and restricting it before any live URL. The owner chose to drop it rather than carry that.

## Consequences

- **Distance to the pin stays manual entry**, as in `docs/03-architecture.md` §9. This keeps recommendations offline. Nothing changes for the golfer.
- **No token and no `src/assets/config.js`.** The local file was deleted and its `.gitignore` line removed. The owner revokes the token in their Mapbox account; the repo cannot do that.
- **The research note stays** at `docs/research/mapbox-api-notes.md` with a "not used" banner, as a record of the 2026-11-02 exploration.
- **When OpenStreetMap is built,** check its tile usage policy (attribution, light use, no heavy bulk loading) and note that satellite imagery is not part of it. The map would sit on its own screen, never on the recommendation path, which keeps its "no network call" rule.

Updated 2026-12-10: US04c built GPS distance with browser geolocation and no map, so Leaflet was not needed.
