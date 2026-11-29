# Tech Stack

This document describes the technology stack for AI Golf Caddie. The prototype in this folder is plain HTML and JavaScript (no build step) on Firebase; Flutter is the target stack. To run the prototype, see the "How to run it" section of the [root README](../README.md).

## Overview

| Layer | Technology | Role |
|---|---|---|
| Front end | [Flutter](https://flutter.dev) (Dart) | One codebase for the app UI on Android, iOS, and web |
| Back end | [Firebase](https://firebase.google.com) | Authentication, database, hosting, and cloud services |

## Flutter

Flutter is Google's UI toolkit for building apps from a single Dart codebase.

- **Language:** Dart
- **Targets:** Android, iOS, web (Windows, macOS, and Linux are also possible)
- **Key idea:** everything on screen is a widget, and `setState` rebuilds the UI when data changes
- **Hot reload:** code edits show up in the running app without a restart

## Firebase

Firebase is Google's backend platform. It removes the need to build and host our own server.

Likely services for this app:

| Service | Use in the app |
|---|---|
| Authentication | User sign-in (US01) |
| Cloud Firestore | Clubs, rounds, and scores |
| Hosting | Serving the web version |
| Cloud Functions | Server-side logic, if needed |

## How They Fit Together

Flutter draws the screens and handles user input. Firebase stores and syncs the data. The two connect through the FlutterFire packages (`firebase_core`, `firebase_auth`, `cloud_firestore`).

```
Flutter app (Dart)  <--FlutterFire-->  Firebase (Auth, Firestore, Hosting)
```

## Development Environment

| Tool | Version installed | Install location |
|---|---|---|
| Flutter SDK | 3.47.6 (Dart 3.13.5) | `C:\src\flutter` |
| Node.js / npm | 24.20.0 / 11.19.0 | `C:\Program Files\nodejs` |
| Firebase CLI | 15.33.0 | npm global folder |

### Common commands

```bash
flutter doctor          # check the Flutter setup
flutter create <name>   # start a new Flutter project
flutter run -d chrome   # run the app in Chrome
flutter analyze         # check code for problems

firebase login          # sign in to Firebase
firebase init           # set up Firebase in a project
firebase deploy         # publish to Firebase Hosting
```

## Status

- Flutter and the Firebase CLI are installed.
- The Android toolchain is not installed yet, so Android builds are not possible. Web builds work.
- The files in this folder are the HTML/JS prototype, not Flutter. Its sign-in, handicap, clubs, courses, rounds and scores run on the Firebase Authentication and Firestore emulators. Nothing is stored in localStorage.
- The Flutter app is the target; the pure logic in `assets/` (recommendation, short game, putting) is written so it can be translated to Dart.
- See `docs/decisions/stack-flutter-firebase.md` and `docs/decisions/web-first-on-firebase.md` for why.
