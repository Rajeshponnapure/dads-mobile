# Deployment Checklist — Dad's Mobile (`dads-mobile`)

## 1. Backend Service (`https://dads-mobile.onrender.com`)
- [ ] Commit and push updated workspace changes to `origin/main` so Render rebuilds `Dockerfile.server`.
- [ ] Verify `GET https://dads-mobile.onrender.com/health` returns `200 OK` after Render redeploy.
- [ ] Verify Render environment variables remain set (never committed to Git):
  - `FIREBASE_PROJECT_ID=mobile-control-23966`
  - `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` (or service account JSON secret file)
  - `STUN_URLS`, `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL`
  - `CORS_ORIGIN`

## 2. Firebase & Firestore (`mobile-control-23966`)
- [x] History, pending requests, and audit queries in `FirestoreDataStore` rewritten to require zero undeployed composite indexes.
- [ ] Optional: Deploy `infrastructure/firebase/firestore.rules` and `infrastructure/firebase/firestore.indexes.json` via `firebase deploy --only firestore` when managing indexes via CLI.

## 3. Android Mobile Release Build (`apps/mobile/android`)
- [x] `apps/mobile/android/app/google-services.json` present locally (gitignored).
- [x] `WebRTCModuleOptions.getInstance().enableMediaProjectionService = true` configured in `MainApplication.kt`.
- [x] `applicationId "mobile.control"`, `namespace "com.remoteassist"`, `targetSdkVersion = 36`, `minSdkVersion = 29`.
- [ ] For Google Play Store distribution (beyond personal testing): configure a release upload keystore in `gradle.properties` / Play App Signing (`./gradlew bundleRelease`).
- [ ] Complete Play Console AccessibilityService & Full-Screen Intent policy declarations before public Play Store submission.
