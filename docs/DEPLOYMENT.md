# Deployment & Operations Guide

## 1. Firebase Setup (Required Before Running Live App)
1. Create a Firebase project in the Firebase Console (`Authentication` with Email/Password enabled, `Cloud Firestore`, and `Cloud Messaging`).
2. Register Android app package `com.remoteassist` and download `google-services.json` into `apps/mobile/android/app/google-services.json` (gitignored).
3. Add `id("com.google.gms.google-services")` to `apps/mobile/android/app/build.gradle` plugins when `google-services.json` is present.
4. Generate a Firebase Admin SDK service account JSON for the backend (`GOOGLE_APPLICATION_CREDENTIALS`) and deploy Firestore rules:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```

## 2. Backend Deployment
1. Build and run using `infrastructure/deployment/Dockerfile.server` (or `npm run build:server && node server/dist/index.js`).
2. Configure all environment variables from `.env.example` in your secret manager (never commit `.env`).
3. Ensure TLS (`https://` and `wss://`) is terminated at the load balancer/reverse proxy.

## 3. TURN (`coturn`) Deployment
1. Provision a Linux VM with a public static IP and DNS record (e.g. `turn.your-domain.example`).
2. Install `coturn` and apply `infrastructure/turn/turnserver.conf` with a strong `static-auth-secret` matching `TURN_STATIC_AUTH_SECRET` on the backend.
3. Open UDP/TCP `3478`, TLS `5349`, and UDP relay ports `49152-65535`.

## 4. Installing on Your Phone & Your Father's Phone
1. Set `apiBaseUrl` and `signalingUrl` in `apps/mobile/src/config/appConfig.ts` to your deployed backend URL.
2. Build a release or debug APK:
   ```powershell
   cd apps/mobile/android
   .\gradlew.bat assembleRelease   # or assembleDebug
   ```
3. Install via `adb install apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk` on both phones.
4. On your father's Redmi/Xiaomi phone, open **Diagnostics** in the app to check permissions and disable MIUI/HyperOS battery restrictions for reliable incoming calls.
