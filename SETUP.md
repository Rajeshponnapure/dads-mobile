# Complete Setup Guide — RemoteAssist (Android Remote Assistance & Voice Calling)

This guide walks you through **every remaining step** to run the backend server, configure Firebase & TURN, build the Android APK, and install it on **two Android phones** (for example, your phone and your father's phone).

> **Note:** Never commit `.env`, `google-services.json`, `service-account.json`, or `.keystore`/`.jks` files to Git. They are already listed in `.gitignore`.

---

## What Is Already Ready
- All source code (`packages/shared-types`, `packages/validation`, `server`, `apps/mobile`) is built and unit-tested.
- Android native Kotlin modules (`MediaProjection`, `AccessibilityService`, `AudioRouting`, `SessionForegroundService`, `DeviceCapabilities`) are wired in `apps/mobile/android`.
- `apps/mobile/android/app/google-services.json` is already placed and wired via the `com.google.gms.google-services` Gradle plugin.

---

## Step 1: Finish Firebase Console Setup (5 minutes)

You already created the Firebase project and downloaded `google-services.json`. Now enable the three Firebase services it uses:

1. **Enable Authentication (Email/Password):**
   - Go to **Firebase Console → Build → Authentication → Get started**.
   - Click **Sign-in method** → enable **Email/Password** → click **Save**.
2. **Create Cloud Firestore Database:**
   - Go to **Firebase Console → Build → Firestore Database → Create database**.
   - Choose a region close to you (e.g., `asia-south1` for India) and start in **Production mode**.
3. **Deploy Firestore Security Rules & Indexes:**
   - Either paste the contents of `infrastructure/firebase/firestore.rules` into **Firestore Database → Rules → Publish**, OR run via Firebase CLI:
     ```powershell
     npm install -g firebase-tools
     firebase login
     firebase use <your-firebase-project-id>
     firebase deploy --only firestore:rules,firestore:indexes
     ```
4. **Download Backend Service Account Key (for Node.js Server):**
   - Go to **Firebase Console → Project Settings (gear icon) → Service accounts**.
   - Click **Generate new private key** → save the downloaded JSON file as:
     `c:\Users\DELL\OneDrive\Desktop\MOBILE CONTROL\server\service-account.json`
   - *(This file is gitignored and used ONLY by your backend server, never inside the Android app.)*

---

## Step 2: Configure & Start the Backend Server

1. **Create `.env` from `.env.example`:**
   In the project root (`c:\Users\DELL\OneDrive\Desktop\MOBILE CONTROL`), copy `.env.example` to `.env`:
   ```powershell
   Copy-Item .env.example .env
   ```

2. **Generate secure random secrets** (run this in PowerShell and paste the two outputs into `.env`):
   ```powershell
   node -e "console.log('PAIRING_HASH_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
   node -e "console.log('SESSION_TOKEN_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
   ```

3. **Edit `.env`** and fill in your values:
   ```env
   NODE_ENV=development
   PORT=4000
   HOST=0.0.0.0
   LOG_LEVEL=info
   CORS_ORIGIN=*

   FIREBASE_PROJECT_ID=your-actual-firebase-project-id
   GOOGLE_APPLICATION_CREDENTIALS=./server/service-account.json
   USE_FIREBASE_EMULATOR=false
   # IMPORTANT: Remove or comment out FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST
   # when connecting to your real Firebase project!

   PAIRING_HASH_SECRET=<paste-64-char-hex-from-above>
   SESSION_TOKEN_SECRET=<paste-64-char-hex-from-above>

   STUN_URLS=stun:stun.l.google.com:19302
   TURN_URLS=
   TURN_STATIC_AUTH_SECRET=
   TURN_CREDENTIAL_TTL_SECONDS=3600
   ```

4. **Build and start the backend server:**
   ```powershell
   npm run build:server
   node --env-file=.env server/dist/index.js
   ```
   Verify it is running by opening `http://localhost:4000/health` in your browser. You should see `{"status":"ok",...}`.

---

## Step 3: Expose Backend Over HTTPS/WSS (Required for Two Phones)

Because Android blocks insecure `http://` traffic (`SEC-TM-01`), your phones must connect over **`https://` and `wss://`**:

### Option A: Quick Testing from Your PC (Cloudflare Tunnel / ngrok)
If you want to test immediately with your backend running on your Windows PC:
1. Install [Cloudflare Tunnel (`cloudflared`)](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) or [ngrok](https://ngrok.com/).
2. Run:
   ```powershell
   cloudflared tunnel --url http://localhost:4000
   ```
   *(Or `ngrok http 4000`)*
3. Copy the HTTPS URL it gives you (for example, `https://abc-xyz.trycloudflare.com`).

### Option B: Always-On Cloud Hosting (No Laptop Required — Recommended for Far-Apart Phones)
If you want the app to work anytime between your phone and your father's phone **without leaving your laptop turned on**:
1. Push this repository to a **private GitHub repo** (never commit `.env`, `google-services.json`, or `service-account.json` — they are already in `.gitignore`).
2. Create a free account on **Render** (or Railway / Fly.io / Google Cloud Run):
   - In Render, click **New → Blueprint** (uses `render.yaml`) or **New → Web Service** pointing to `infrastructure/deployment/Dockerfile.server`.
   - Set these environment variables in the Render dashboard:
     - `FIREBASE_PROJECT_ID` = `mobile-control-23966`
     - `FIREBASE_SERVICE_ACCOUNT_JSON` = paste the **entire single-line JSON content** of your Firebase `service-account.json` file
     - `USE_FIREBASE_EMULATOR` = `false`
     - `CORS_ORIGIN` = `*`
     - `PAIRING_HASH_SECRET` = 64-char hex secret
     - `SESSION_TOKEN_SECRET` = 64-char hex secret
     - `STUN_URLS` = `stun:stun.l.google.com:19302`
     - `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL` (see Step 4 below)
   - Copy the `https://your-service.onrender.com` URL Render gives you.
   - *(Note: Render's free tier sleeps after 15 minutes of inactivity and takes ~30 seconds to wake up on the first request; a starter paid plan or Fly.io/Railway keeps it awake instantaneously.)*

---

## Step 4: Set Up TURN Server (For Calls Across Different Networks / Mobile Data)

- **On the same Wi-Fi:** Google's free STUN (`stun:stun.l.google.com:19302`) usually connects directly without TURN.
- **Across mobile data (4G/5G) or strict home routers:** A **TURN** relay is required.
  - **Easiest (No VPS needed):** Sign up for a free/managed TURN provider (e.g., Metered TURN) and copy the `TURN_URLS` (comma-separated `turn:...` URLs), `TURN_USERNAME`, and `TURN_CREDENTIAL` into your backend environment variables (`.env` or Render dashboard).
  - **Self-hosted `coturn` (Production recommended):** Provision a Linux VPS (e.g., Oracle Cloud Always Free or \$5/mo VPS), use `infrastructure/turn/turnserver.conf`, replace `__REPLACE_WITH_TURN_STATIC_AUTH_SECRET__`, open ports `3478` (UDP/TCP), `5349` (TCP/TLS), and `49152-65535` (UDP), and set `TURN_URLS` + `TURN_STATIC_AUTH_SECRET`.

---

## Step 5: Point the Mobile App to Your Backend URL

Open `apps/mobile/src/config/appConfig.ts` and replace the placeholder URLs with your HTTPS/WSS URL from Step 3:

```ts
export const APP_CONFIG = {
  apiBaseUrl: 'https://your-backend-url.example',
  signalingUrl: 'wss://your-backend-url.example',
};
```

*(Note: Use `wss://` matching your `https://` host.)*

---

## Step 6: Build the Android APK & Install on Both Phones

1. **Build the Standalone APK** (from PowerShell — `assembleRelease` bundles the JavaScript inside the APK so the app runs on phones without needing Metro or your laptop):
   ```powershell
   $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
   $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
   cd "c:\Users\DELL\OneDrive\Desktop\MOBILE CONTROL\apps\mobile\android"
   .\gradlew.bat assembleRelease
   ```
   The standalone APK will be generated at:
   `apps\mobile\android\app\build\outputs\apk\release\app-release.apk`

   *(For Google Play Store submission, configure your own release keystore and run `.\gradlew.bat bundleRelease` — see `docs/DEPLOYMENT.md`.)*

2. **Install on Phone 1 (Your Phone) and Phone 2 (Your Father's Phone):**
   - **Via USB (ADB):** Enable *Developer Options → USB Debugging* on each phone, connect via USB, and run:
     ```powershell
     & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" install -r "apps\mobile\android\app\build\outputs\apk\release\app-release.apk"
     ```
   - **Via File Transfer / WhatsApp / Drive:** Copy `app-release.apk` to your father's phone, tap it, and allow *"Install from this source"*.

---

## Step 7: First-Time Setup on Both Phones

1. **Register Two Distinct Accounts:**
   - Open **RemoteAssist** on Phone 1 → accept Privacy Disclosures → Register with your email & password.
   - Open **RemoteAssist** on Phone 2 (father's phone) → Register with a second email & password.
2. **Pair the Two Phones:**
   - On Phone 1: Tap **Pair / Add Contact** → **Generate One-Time Code** (8-character code valid for 10 minutes).
   - On Phone 2: Tap **Pair / Add Contact** → enter the 8-character code → **Pair Contact**.
3. **Configure Xiaomi / Redmi / OEM Battery Settings (Important for Father's Phone):**
   - Open **Diagnostics** in the app.
   - Tap **Request Microphone Permission** and **Request Notification Permission**.
   - Tap **Open Battery Optimization Guidance (OEM)** and set RemoteAssist to **No restrictions** (and enable **Autostart** in MIUI/HyperOS Security settings if on Xiaomi/Redmi/POCO).
4. **Test Capabilities in Order:**
   - **Voice Call:** Tap **Call** next to the contact. Accept on the other phone. Verify two-way audio, mute, and speakerphone.
   - **Screen Sharing:** During the call, tap **Request Screen Share**. On the target phone, review the safety notice, tap **Approve Screen Share Only**, then tap **Start Screen Sharing (System Prompt)** and allow Android's screen-capture prompt.
   - **Remote Control (Optional):**
     - On the device being assisted: Open **Diagnostics → Open Accessibility Settings (Optional)** → enable **RemoteAssist** manually.
     - During a session where **Remote Control** was requested and approved, tap **Enable Session Remote Control**. You can disable it in one tap at any time via **Disable Control** in the app or notification.

---

## Troubleshooting

| Problem | Solution |
|---|---|
| App shows network error on login or pairing | Make sure the backend server is running, `APP_CONFIG.apiBaseUrl` uses `https://` (not `http://`), and `FIREBASE_PROJECT_ID` in `.env` matches `google-services.json`. |
| Gradle build complains about `google-services.json` package name | Ensure `applicationId` in `apps/mobile/android/app/build.gradle` matches the `package_name` in `google-services.json` (`mobile.control`). |
| Incoming call doesn't ring when app is closed on Redmi | Disable battery optimization for RemoteAssist and enable Autostart + Notification permissions in **Diagnostics**. |
| Black screen when sharing banking/password apps | Expected Android security behavior (`FLAG_SECURE`). RemoteAssist never bypasses protected windows. |
| No audio or black screen over 4G/5G | Set up a `coturn` TURN server (Step 4) so WebRTC can relay media when direct P2P fails. |
