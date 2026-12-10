# Stack: Flutter on the front end, Firebase on the back end

**Date.** 2026-10-16 · **Status.** Decided — see `docs/03-architecture.md` §7 (the Decisions table; §6 is the constraints table). **Partly superseded by `web-first-on-firebase.md` (2026-10-27):** the Firebase back end stands and is built; the Flutter front end is deferred, not cancelled, and the web prototype on Firebase Hosting is what ships.

**Context.** The PRD left language, framework, database, and host open (PRD §5). The golfer uses the app on a phone, on the course, often with weak signal. Recommendations must return in under 10 seconds and work offline. I am a solo builder, and the MVP is due before the live URL on Dec 11.

**Decision.** Flutter (Dart) for the UI, one codebase for Android, iOS, and web. Firebase for the back end: Authentication, Cloud Firestore, and Hosting. Recommendation logic runs on the device in Dart, not in the cloud.

**Why not the alternative.** The main alternatives were plain web or React for the front end, and my own server (FastAPI or Django) for the back end. Plain web or React gives a phone-sized site but not a real app, and I would have to build and host a server for sign-in, storage, and deployment. Firebase gives all three with no server to run, and Flutter covers phone and web from one codebase.

**What would change my mind.**
- The port costs too much time. If the Flutter rewrite is not at parity with the HTML prototype (sign-in, clubs, one recommendation) by CP-M4 on Nov 22, I ship the web prototype on Firebase Hosting and keep Flutter as the later target.
- I cannot get Android builds working (the Android toolchain is not installed yet). Without a phone target, Flutter loses its main advantage over plain web.
- Firestore offline persistence or its pricing does not hold up for on-course use, for example if a round loses scores without signal. Then I would look at a local-first database with sync.
- A real course database or GPS source (PRD §8) turns out to need server-side work that Firebase handles badly. Then I would reconsider a custom back end.
