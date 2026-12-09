# System Architecture

## 1. High-Level Architecture

The system comprises a single cross-role Android client (React Native + TypeScript + Kotlin native modules), a stateless/horizontally scalable Node.js + TypeScript backend (Fastify + Socket.IO), managed Firebase services (Auth, Cloud Firestore, FCM), and WebRTC media transport with STUN/TURN (`coturn`).

```
+-------------------------------------------------------------------+
|                   Android Client (Both Devices)                   |
|  +-------------------------------------------------------------+  |
|  | React Native + TypeScript (UI, State, WebRTC, Signaling)    |  |
|  +------------------------------+------------------------------+  |
|                                 | Typed Native Bridge             |
|  +------------------------------v------------------------------+  |
|  | Kotlin Native Layer                                         |  |
|  | - MediaProjectionService (FGS: mediaProjection)             |  |
|  | - VoiceCallForegroundService (FGS: microphone)              |  |
|  | - RemoteControlAccessibilityService (dispatchGesture)       |  |
|  | - AudioRoutingModule (AudioManager / Bluetooth / Focus)     |  |
|  | - DeviceCapabilitiesModule (Hardware, OEM, Permissions)     |  |
|  +-------------------------------------------------------------+  |
+---------+-------------------------------+-------------------------+
          | HTTPS + WSS (TLS)             | WebRTC (DTLS-SRTP + DataChannel)
          v                               v
+---------+-------------------+   +-------+-------------------------+
| Node.js + Fastify Backend   |   | Peer-to-Peer / coturn STUN/TURN |
| - REST API (/v1/*)          |   | - Short-lived HMAC TURN creds   |
| - Socket.IO Signaling       |   +---------------------------------+
| - Consent & State Engine    |
+---------+-------------------+
          |
          v
+---------+-------------------+
| Firebase Services           |
| - Firebase Auth (ID Tokens) |
| - Cloud Firestore (DB)      |
| - FCM (Incoming Call Push)  |
+-----------------------------+
```

## 2. Repository Structure

```
android-remote-assistance/
├── apps/
│   └── mobile/                  # React Native + TypeScript + Kotlin Android app
│       ├── src/
│       │   ├── app/             # App bootstrap, providers, theme
│       │   ├── navigation/      # React Navigation stacks & guards
│       │   ├── screens/         # All 28 PRD screens
│       │   ├── components/      # Material 3-inspired UI design system
│       │   ├── features/        # auth, devices, pairing, calls, remote-assistance, sessions, diagnostics, settings
│       │   ├── services/        # API client, Socket.IO, WebRTC, Keystore storage, FCM
│       │   ├── native/          # Typed wrappers for Kotlin NativeModules
│       │   ├── state/           # Store & state machines
│       │   └── theme/           # Light/Dark Material 3 tokens
│       └── android/             # Gradle project + Kotlin modules & services
├── server/                      # Node.js + TypeScript + Fastify + Socket.IO backend
│   └── src/
│       ├── modules/             # auth, users, devices, pairing, calls, remote-sessions, signaling, notifications, audit, abuse
│       ├── plugins/             # auth, rate-limit, error-handler, swagger
│       ├── config/              # typed env config & secrets
│       └── tests/               # unit & integration tests
├── packages/
│   ├── shared-types/            # Shared TypeScript interfaces, enums, state machines
│   └── validation/              # Zod schemas for REST, Socket.IO, and Data Channel commands
├── infrastructure/
│   ├── firebase/                # firestore.rules, firestore.indexes.json
│   ├── turn/                    # coturn config & deployment templates
│   ├── deployment/              # Docker, Cloud Run / Fly.io / VM manifests
│   └── monitoring/              # Alerting & metrics definitions
├── docs/                        # PRD traceability, architecture, security, test & release docs
├── evidence/                    # Test reports, build logs, screenshots, device validation records
└── .github/workflows/           # CI/CD pipelines
```

## 3. Media & Signaling Separation

- **Control Plane (HTTPS REST + Socket.IO over TLS):** Authentication, pairing, call setup/teardown, consent issuance/revocation, SDP offer/answer, ICE candidates, audit logging.
- **Media & Interaction Plane (WebRTC DTLS-SRTP):** Direct P2P when NAT traversal succeeds via STUN; falls back to `coturn` TURN relay with short-lived per-session HMAC-SHA1 credentials (`use-auth-secret`). The backend API server never relays audio or screen video frames.
- **Voice Priority Policy:** Audio uses Opus with DTX/FEC where supported and higher transport priority; when bandwidth or thermal conditions degrade, the adaptive quality controller steps down screen video resolution/FPS/bitrate before audio quality is impacted.
