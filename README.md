<div align="center">

<img src="./docs/assets/dads-mobile-hero.svg" alt="Dad's Mobile — Consent-First Android Remote Assistance & Real-Time Calling" width="100%" />

<br />

[![CI Pipeline](https://github.com/Rajeshponnapure/dads-mobile/actions/workflows/ci.yml/badge.svg)](https://github.com/Rajeshponnapure/dads-mobile/actions/workflows/ci.yml)
![Platform](https://img.shields.io/badge/Platform-Android%2010%2B%20(API%2029%2B)-3DDC84?style=flat-square&logo=android&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.88%20%2B%20TypeScript-2563EB?style=flat-square&logo=react&logoColor=white)
![Kotlin](https://img.shields.io/badge/Native%20Modules-Kotlin-7F52FF?style=flat-square&logo=kotlin&logoColor=white)
![WebRTC](https://img.shields.io/badge/Media-WebRTC%20%2B%20STUN%2FTURN-0F766E?style=flat-square)
![Backend](https://img.shields.io/badge/Backend-Node.js%20%2B%20Fastify%20%2B%20Socket.IO-111827?style=flat-square&logo=nodedotjs&logoColor=white)
![Firebase](https://img.shields.io/badge/Cloud-Firebase%20Auth%20%7C%20Firestore%20%7C%20FCM-FFCA28?style=flat-square&logo=firebase&logoColor=black)

**One unified Android app to call family, see their screen live, and guide them step-by-step — built with strict per-session consent and zero background spying.**

[How It Helps](#-how-dads-mobile-helps-you) • [What You Can Do](#-what-you-can-do-inside-the-app) • [Workflows](#-how-everything-works-under-the-hood) • [Quick Start](#-quick-start-developers) • [Docs](#-documentation--architecture)

</div>

---

## 💡 What Is Dad's Mobile?

Helping parents or family members fix a phone setting over a regular voice call is frustrating when you cannot see what is on their screen. At the same time, conventional remote-desktop tools often feel complex, require separate controller apps, or give overly broad access.

**Dad's Mobile** solves this with **one symmetrical, minimalist Android APK** installed on both phones:
- Either person can call the other.
- Either person can ask for remote help.
- **Voice, Screen Sharing, and Remote Touch Control are strictly separated** — answering a call never shares your screen, and sharing your screen never enables remote taps without separate explicit approval.

---

## 🌟 How Dad's Mobile Helps You

| Everyday Situation | How Dad's Mobile Solves It |
| --- | --- |
| **"My Wi-Fi, WhatsApp, or setting is acting up"** | Call your parent over clear Opus voice/video, request Screen View, see their exact screen live, and walk them through it — or get explicit permission to tap the setting yourself. |
| **Living miles apart (different Wi-Fi or mobile networks)** | Peer-to-peer WebRTC automatically traverses NATs via **STUN + TURN relay**, while **Socket.IO + Firebase Cloud Messaging (FCM)** wake and ring the phone reliably across any network. |
| **Fear of scammers or accidental access** | Pairing uses **8-character single-use codes** or opt-in username discovery. Banking, UPI, and OTP apps (`FLAG_SECURE`) remain **automatically blacked out by Android** and never captured. |
| **Too complicated for non-technical users** | Minimalist, high-contrast Light & Dark UI with large touch targets, plain-language prompts, and a persistent red **LIVE Safety Banner** to stop sharing or revoke touch control in one tap. |

---

## 📱 What You Can Do Inside the App

<table>
  <tr>
    <td width="50%" valign="top">

### 🔐 Account & Security
- **Full Sign-Up & Sign-In**: Full Name, `@username` handle, Email, Password + Confirm Password, **Show/Hide password toggle**, password reset, and opt-in Search Discovery.
- **Device Registry**: Track active phones, revoke compromised devices instantly, or delete stale device entries.
- **Full Account Wipe**: Permanently remove user records, contacts, history, and Firebase Auth login on request.

### 🤝 Pairing & Contacts
- **One-Time Codes**: Generate an 8-character single-use code (valid 10 minutes, max 5 tries, anti-enumeration protection) or share it via Android Share Sheet.
- **User Directory Search**: Opt-in search by `@username` or name with one-tap invitations and live Accept/Decline modal popups.
- **Safety Controls**: Remove trusted contacts or Block & Report users with immediate call/session termination.

</td>
    <td width="50%" valign="top">

### 📞 Native-Like Calling
- **Voice & Video Calls**: Full-screen lockscreen incoming call UI, continuous ringtone + vibration (`CallMessagingService` + `IncomingCallActivity`), two-way Opus audio, front/rear camera switching, and Picture-in-Picture preview.
- **Smart Audio Routing**: Switch seamlessly between **Earpiece**, **Speaker**, wired headsets, and **Bluetooth**.

### 🖥️ Live Screen Share & Touch Guidance
- **MediaProjection Streaming**: Streams the recipient's live screen over encrypted WebRTC DTLS-SRTP with Full Screen and Fit/Fill viewer modes.
- **Gesture Control (`AccessibilityService`)**: Tap, Double Tap, Long Press, Swipe, Scroll, Pinch Zoom, Back, and Home — mapped accurately from helper viewport coordinates to the recipient's exact screen density/dimensions.
- **History & Diagnostics**: Searchable Call + Session history, live hardware diagnostics, and native permission prompts.

</td>
  </tr>
</table>

---

## 🔄 How Everything Works (End-to-End Workflows)

### 1. Three-Layer Independent Consent Architecture

> **Core Security Guarantee:** Trust ≠ Calling ≠ Screen Sharing ≠ Remote Control. Every privilege escalates strictly through a fresh explicit action by the phone owner.

```mermaid
flowchart LR
    A["1. Pair Phones<br/>(8-Char Code or Search Invite)"] -->|Trusted Contact| B["2. Voice / Video Call<br/>(Opus Audio &amp; Camera Only)"]
    B -->|Helper Sends Request| C["3. In-App Safety Modal<br/>(Approve Screen or Screen + Touch)"]
    C -->|System Dialog| D["4. Android MediaProjection<br/>(Live Screen View Only)"]
    D -->|Optional Session Toggle| E["5. Android AccessibilityService<br/>(Tap, Swipe, Scroll, Back, Home)"]

    F["Persistent Safety Controls<br/>LIVE Banner &amp; Notification Actions"] -.->|1-Tap Instant Revoke| D
    F -.->|1-Tap Disable| E
    F -.->|End Everything| B

    style A fill:#1E293B,stroke:#64748B,color:#F8FAFC
    style B fill:#172554,stroke:#3B82F6,color:#EFF6FF
    style C fill:#3A2307,stroke:#F59E0B,color:#FEF3C7
    style D fill:#113836,stroke:#14B8A6,color:#CCFBF1
    style E fill:#0B301B,stroke:#22C55E,color:#DCFCE7
    style F fill:#3B1115,stroke:#EF4444,color:#FEE2E2
```

---

### 2. Call & Remote Assistance Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Helper as Helper Device
    participant API as Fastify API + Socket.IO
    participant Push as Firebase (FCM &amp; Firestore)
    actor Dad as Recipient Device (Dad)

    Helper->>API: POST /v1/calls (audio / video / remote_assist)
    API->>Push: Save Call + Dispatch high-priority FCM wake push
    API-->>Dad: socket call:invite (Full-Screen Incoming Call UI + Ring)
    Dad->>API: POST /v1/calls/:id/respond (ACCEPT)
    API-->>Helper: socket call:accept + Short-lived ICE/TURN credentials
    Helper<<->>Dad: WebRTC SDP Offer/Answer + ICE (Opus Voice / Video)

    Note over Helper,Dad: Call is active — Screen &amp; Touch remain OFF

    Helper->>API: POST /v1/remote-requests (screen_share + optional remote_control)
    API-->>Dad: socket remote:request (Safety Warning Modal)
    Dad->>API: POST /v1/remote-requests/:id/respond (APPROVE)
    Dad->>Dad: Grants Android MediaProjection System Prompt
    Dad-->>Helper: Live Screen Stream + Video Aspect Metadata
    opt Touch Control Enabled for Session
        Helper->>Dad: WebRTC DataChannel Gesture (Normalized [0..1] coords)
        Dad->>Dad: RemoteControlAccessibilityService.dispatchGesture()
    end
    Dad->>API: POST /v1/sessions/:id/stop (or Disable Control)
    API-->>Helper: socket session:stop — Media &amp; Control released immediately
```

---

### 3. System Architecture & 7 Core Product Pillars

```mermaid
flowchart TB
    subgraph Client["Android App (apps/mobile — Single APK on Both Phones)"]
      UI["Minimalist UI &amp; Design System<br/>(Light/Dark, Animations, Password Toggle, Search)"]
      RTC["WebRTCManager<br/>(Opus, Video, Screen Stream, SCTP DataChannel)"]
      KT["Native Kotlin Bridges<br/>(MediaProjection, AccessibilityService, Telecom/FCM Ring, Audio)"]
      UI <--> RTC
      RTC <--> KT
    end

    subgraph Cloud["Backend &amp; Real-Time Infrastructure (server)"]
      FAST["Fastify REST API<br/>(Auth, Pairing, Calls, Consent, Audit, Rate Limiting)"]
      SOCK["Socket.IO Gateway<br/>(Presence, Signaling, Instant Revocation)"]
      TURN["STUN / TURN Relay<br/>(Cross-Network NAT Traversal)"]
      FAST <--> SOCK
    end

    subgraph Firebase["Firebase Cloud"]
      FAUTH["Firebase Auth"]
      FSTORE["Cloud Firestore"]
      FCM["Firebase Cloud Messaging"]
    end

    UI <-->|HTTPS + Bearer ID Token| FAST
    UI <-->|WSS| SOCK
    FAST <--> FAUTH
    FAST <--> FSTORE
    FAST --> FCM
    FCM -->|Wake Lockscreen| KT
    RTC <-->|SRTP / DTLS| TURN
```

| Pillar | Implementation in Dad's Mobile |
| --- | --- |
| **Domain** | Unified **Dad's Mobile** identity across APK name, UI copy, share flows, and backend host (`dads-mobile.onrender.com`). |
| **Design** | Minimalist Light & Dark themes, consistent card hierarchy, pure-RN geometric icons (`MinimalIcon`), and smooth spring/fade animations. |
| **Speed** | Instant client-side filtering for contacts & history, quick sign-in flows, and immediate post-signup profile synchronization. |
| **Mobile** | Keyboard-safe forms (`KeyboardAvoidingView`), dynamic safe-area insets, Android hardware Back confirmation, and 48dp+ touch targets. |
| **Content** | Human-friendly error translation, step-by-step diagnostic checklists, and scam-prevention safety reminders before screen sharing. |
| **Search** | Instant contact filter on Home & Contacts, category + keyword search on History, and opt-in global `@username` directory lookup. |
| **Contact** | One-tap `Audio`, `Video`, and `Assist` cards for trusted family plus in-app Support Contact (`support@dadsmobile.app`) & app sharing. |

---

## 🛠️ Technology Stack

| Layer | Technology |
| --- | --- |
| **Mobile Framework** | React Native `0.88.1` + TypeScript (`apps/mobile`) |
| **State Management** | Zustand (`useAppStore`) |
| **Android Native Layer** | Kotlin (`MediaProjection`, `AccessibilityService`, `AudioManager`, `ForegroundService`, `FullScreenIntent` Notifications) |
| **Real-Time Media** | `react-native-webrtc` (Opus audio, H.264/VP8 video, SCTP ordered `remote-control` DataChannel) |
| **Backend Server** | Node.js 22+ + Fastify + Socket.IO (`server`) |
| **Validation & Types** | Shared monorepo workspaces (`packages/shared-types`, `packages/validation` with Zod) |
| **Database, Auth & Push** | Firebase Authentication, Cloud Firestore, Firebase Cloud Messaging |
| **NAT Traversal** | STUN + TURN / `coturn` |

---

## 🚀 Quick Start (Developers)

### Prerequisites
- **Node.js** `>= 22.11.0` and `npm >= 10`
- **Java JDK 17** & **Android SDK** (for building the Android APK)
- A **Firebase project** with Authentication (Email/Password), Cloud Firestore, and Cloud Messaging enabled

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Rajeshponnapure/dads-mobile.git
cd dads-mobile
npm ci
```

### 2. Configure Environment & Firebase

```bash
cp .env.example .env
```

1. Fill in `.env` with your `FIREBASE_PROJECT_ID`, service account credentials (or set `USE_FIREBASE_EMULATOR=true` locally), HMAC secrets (`PAIRING_HASH_SECRET`, `SESSION_TOKEN_SECRET`), and TURN/STUN credentials.
2. Place your Firebase Android config file at `apps/mobile/android/app/google-services.json` (gitignored for security).
3. Update `apps/mobile/src/config/appConfig.ts` to point `apiBaseUrl` and `signalingUrl` to your backend server URL.

> For a complete beginner-friendly walkthrough (Firebase setup, Render backend deployment, and physical phone installation), see **[SETUP.md](./SETUP.md)** and **[docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md)**.

### 3. Build, Lint & Run Automated Tests

```bash
# Check formatting, build shared packages + backend, typecheck, and lint
npm run format:check
npm run build:server
npm run typecheck
npm run lint

# Run package, server, and mobile Jest test suites
npm test
```

### 4. Start the Backend Server

```bash
npm run start --workspace=server
```

### 5. Build & Install the Android APK

```bash
cd apps/mobile/android
./gradlew assembleRelease   # or ./gradlew assembleDebug
```

Install `apps/mobile/android/app/build/outputs/apk/release/app-release.apk` (or debug APK) on **both Android phones**.

---

## 📂 Repository Structure

```text
├── .github/workflows/ci.yml        # Automated CI: Prettier, Typecheck, ESLint, Tests, Android Debug Build, Secret Scan
├── packages/
│   ├── shared-types/               # Domain models, strict Call State Machine, capability & consent types
│   └── validation/                 # Zod schemas for REST APIs, Socket.IO signaling, & gesture payloads
├── server/                         # Fastify REST API, Socket.IO signaling, FCM dispatch, TURN creds, Firestore store
├── apps/mobile/
│   ├── src/
│   │   ├── components/UI.tsx       # Minimalist design system, Pure-RN icons, Password Toggle FormField, Animations
│   │   ├── navigation/             # Bottom tabs, safe-area layout, back handler, global consent/invite modals
│   │   ├── screens/                # Onboarding, Auth, Home, Discovery, Pairing, Call, RemoteViewer, History, Diagnostics, Settings
│   │   ├── services/               # ApiClient, SignalingClient, WebRTCManager, RuntimePermissions, SecureStorage
│   │   └── state/useAppStore.ts    # Centralized Zustand state
│   └── android/app/src/main/java/  # Kotlin Native Modules:
│       ├── calls/                  #   CallMessagingService, IncomingCallActivity, IncomingCallRingingManager
│       ├── foreground/             #   SessionForegroundService, ScreenShareControlModule
│       ├── accessibility/          #   RemoteControlAccessibilityService, CoordinateTransformer
│       ├── audio/                  #   AudioRoutingModule (Earpiece / Speaker / Bluetooth)
│       └── capabilities/           #   DeviceCapabilitiesModule (Hardware/Encoder/Permission inventory)
├── infrastructure/                 # Firebase rules & indexes, coturn TURN config, Render deployment blueprint
└── docs/                           # Architecture, Security Model, OpenAPI/Signaling Specs, Testing & Play Checklist
```

---

## 📚 Documentation & Architecture

<details>
<summary><strong>Explore Full Engineering & Operations Documentation</strong></summary>

| Document | Description |
| --- | --- |
| [SETUP.md](./SETUP.md) | Step-by-step setup guide for Firebase, backend, TURN, and Android |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | System architecture, data flows, and component design |
| [docs/SECURITY_ARCHITECTURE.md](./docs/SECURITY_ARCHITECTURE.md) | 6-layer consent controls, auth verification, and token security |
| [docs/DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md) | Cloud Firestore collections, indexes, and access patterns |
| [docs/API_SPECIFICATION.md](./docs/API_SPECIFICATION.md) | REST endpoints, request/response schemas, and error codes |
| [docs/SIGNALING_PROTOCOL.md](./docs/SIGNALING_PROTOCOL.md) | Socket.IO real-time events and WebRTC offer/answer/ICE contracts |
| [docs/ANDROID_PERMISSIONS.md](./docs/ANDROID_PERMISSIONS.md) | Required Android runtime permissions & Play policy alignment |
| [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) | Production deployment guide for server, coturn, and APK/AAB signing |
| [docs/TROUBLESHOOTING.md](./docs/TROUBLESHOOTING.md) | OEM battery optimization fixes (Xiaomi/Samsung/Vivo) & WebRTC debugging |
| [docs/GOOGLE_PLAY_RELEASE_CHECKLIST.md](./docs/GOOGLE_PLAY_RELEASE_CHECKLIST.md) | Release readiness and Play Store compliance checklist |

</details>

---

## 🔒 Privacy & Safety Commitment

- **No silent background access**: Voice, screen view, and remote gestures are independent capabilities requiring active session tokens.
- **No secret commits**: `.env`, `google-services.json`, `service-account*.json`, keystores, and keys are strictly gitignored and verified via CI secret scanning (`trufflesecurity/trufflehog`).
- **Instant Owner Override**: The recipient can tap **Disable Control**, **Stop Sharing**, or **End Call** from inside the app or directly from the persistent Android notification shade at any moment.

---

<div align="center">

Built for family support · **Dad's Mobile** (`dads-mobile.onrender.com`) · Contact: `support@dadsmobile.app`

</div>
