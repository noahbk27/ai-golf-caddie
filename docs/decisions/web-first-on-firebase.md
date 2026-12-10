# Ship the web app on Firebase first; Flutter stays the later target

**Date.** 2026-10-27 · **Status.** Decided — takes the fallback named in `docs/decisions/stack-flutter-firebase.md` ("What would change my mind") ahead of its Nov 22 deadline. It does not reverse the stack decision: Flutter on Firebase is still the target.

## What changed

The stack decision says Flutter is the front end, and that if the port is not at parity by CP-M4 (Nov 22), the web prototype ships on Firebase Hosting instead. That fallback is now the plan, starting now rather than waiting for the deadline.

The back end moves first, behind the prototype's existing modules:

| Module | Today | Becomes |
|---|---|---|
| `auth.js` | Mock, plain passwords in localStorage | Firebase Authentication |
| `profile.js`, `rounds.js`, `scores.js` | localStorage | Cloud Firestore, using the shape in `docs/03-architecture.md` §3, offline persistence on |
| Hosting | Open the files locally | Firebase Hosting serves `src/` |

Pure logic (`recommendClub`, `shortGameApproach`, putting, score standing) is untouched. Work is built and tested against the Firebase emulators first. A cloud project, `firebase login` and the live deploy come last and are the owner's to do.

Tracked in GitHub issues #6 (scaffolding and emulators), #7 (security rules), #8 (US01 auth), #9 (US02 profile), #10 (US03 and US08), #11 (deploy).

## Why

A live, real-auth app was asked for directly. The documented gate is that mock auth must be replaced by Firebase Authentication before any live URL (`CLAUDE.md`, architecture §8). Going web first gets there without waiting on the Dart rewrite, and without the Android toolchain, which is not set up.

## What it protects

- The Dec 11 live URL no longer depends on finishing a full port of every screen by Nov 22.
- The data model carries over unchanged. `users/{uid}/clubs/{clubName}` and the rest are the same Firestore shape the Flutter app will read later, so this work is not thrown away by the port.
- Pages keep calling modules, never storage directly (`CLAUDE.md`), so the swap stays inside four files.

## What it costs

- **Every page that reads storage changes.** Firestore and Firebase Auth are asynchronous. `getProfile`, `getSession` and friends are synchronous today, so each page that calls them has to await.
- **No build step means CDN imports.** The Firebase web SDK is loaded as pinned ES modules from Google's CDN. A page's first load needs a network, so offline use depends on caching and has to be tested (`docs/03-architecture.md` §8, "Offline is not free").
- **The Flutter port is deferred, not cancelled.** The HTML pages still cannot be reused in Flutter, so the screens get written twice if the port happens. The architecture doc's Nov 1 tripwire is effectively taken here.
- **Two code paths to keep honest.** Until a port, the web modules are the only implementation. `recommendClub()` stays pure so the later Dart version remains a translation.

## Docs updated to match — applied

**Applied in:** the modules in #8 (PR #15, `be08d6f`), #9 (PR #16, `d7107fd`) and #10 (PR #17, `8ab67ef`) on 2026-10-28; the live deploy in #11 (`ae207a8`, 2026-12-05); the architecture doc's body in `e36bb9a` (v0.12, 2026-12-07); the README as the run steps changed (first in `713d0e8`).

- `docs/03-architecture.md` — change-log row v0.5 first; the body (§1, §7 tripwire wording, the version line) was revised in v0.12 (2026-12-07) and the front-end row in v0.21 (2026-12-10).
- `README.md` and the backlog's DEV entries (#11, #44, #50, #52, #55) describe the Firebase build. `docs/02-prd.md` needs no change for the host (§5 leaves language, framework, database and host to the architecture doc).
