# Architecture Decision Records (ADRs)

## ADR-001: React Native CLI vs Expo Development Builds
- **Status:** Accepted
- **Context:** The app requires deep Android-native Kotlin integrations (`MediaProjection` foreground service, `AccessibilityService` gesture dispatch, `AudioManager` routing, device capability inspection, `filterTouchesWhenObscured`, and `react-native-webrtc`).
- **Decision:** Use **React Native CLI** (`react-native` 0.76+ / 0.78+ stable with Kotlin Android project) rather than Expo Go or Expo Prebuild.
- **Consequences:** Full direct control over `android/app/src/main/`, `AndroidManifest.xml`, ProGuard/R8 rules, and native services without config-plugin fragility.

## ADR-002: Backend Framework — Fastify vs Express
- **Status:** Accepted
- **Context:** PRD allows Fastify or Express with Node.js + TypeScript and Socket.IO.
- **Decision:** Select **Fastify** (v5) with TypeScript, Zod/JSON schema validation, Pino structured logging (with redaction), and `@fastify/rate-limit`.
- **Consequences:** Lower overhead, built-in schema validation, clean plugin lifecycle, and first-class TypeScript support.

## ADR-003: Minimum & Target Android SDK Versions
- **Status:** Accepted
- **Context:** PRD targets Android 10+ baseline (`minSdkVersion 29`) and current Google Play target SDK requirements (`targetSdkVersion 35`, Android 15, with `compileSdkVersion 35` and compatibility testing on Android 14/15/16).
- **Decision:** `minSdkVersion = 29` (Android 10), `compileSdkVersion = 35`, `targetSdkVersion = 35`.
- **Consequences:** Enables `AccessibilityService.dispatchGesture` (API 24+), `MediaProjection` foreground service types (API 29+/34+), `BLUETOOTH_CONNECT` (API 31+), and `POST_NOTIFICATIONS` (API 33+) cleanly.

## ADR-004: WebRTC Library & Media Topology
- **Status:** Accepted
- **Context:** Requires WebRTC audio (Opus), screen video (`getDisplayMedia` / `MediaProjection`), and Data Channel for remote interaction.
- **Decision:** Use `react-native-webrtc` (latest maintained release) with a single coordinated `RTCPeerConnection` carrying audio track, screen video track (added/renegotiated only after L3+L4 consent), and ordered Data Channel (opened/accepted only after L5+L6 consent).
- **Consequences:** Simplifies ICE/DTLS-SRTP/TURN credential lifecycle per session while maintaining strict track/channel-level consent isolation.

## ADR-005: Adopted Proposed Security Controls (v1.1)
- **Status:** Accepted
- **Context:** PRD Section 20.1 requires deciding on Proposed security controls: `SEC-TM-06`, `SEC-SC-06`, `SEC-PH-02`, `SEC-PH-03`, `SEC-AB-04`.
- **Decision:** Adopt **all five** for the initial release:
  - `SEC-TM-06`: Explicit `network_security_config.xml` (cleartext disabled; TLS 1.2+ enforced).
  - `SEC-SC-06`: Fresh `MediaProjection` result per session (never cached/reused).
  - `SEC-PH-02`: `filterTouchesWhenObscured="true"` on consent, approval, and Stop/Disable controls.
  - `SEC-PH-03`: Release hardening (`minifyEnabled`, `shrinkResources`, `debuggable false`, `allowBackup false`, backup exclusion rules).
  - `SEC-AB-04`: Plain-language scam warning + verified requester identity on every assistance approval screen.

## ADR-006: Numeric Thresholds for Section 5 (100% Standard)
- **Status:** Accepted
- **Context:** PRD Section 20.1 requires freezing numeric thresholds.
- **Decision:**
  - **Pairing code:** 8-char CSPRNG alphanumeric (excluding ambiguous `0/O/1/I`), 10-minute TTL, max 5 attempts per code, SHA-256 hashed with server salt.
  - **Assistance request expiry:** 60 seconds default TTL.
  - **Control command freshness:** `|serverOrPeerNow - ts| <= 3000ms` (clock-skew adjusted via session handshake), strictly increasing `seq`, rate cap `20 commands/sec`.
  - **Gesture accuracy tolerance:** `<= 24px` (or `<= 1.5%` of screen dimension) after normalized `[0..1]` -> physical pixel + inset transform.
  - **Voice-priority degradation:** Step down screen video from `720p@24fps` -> `540p@15fps` -> `360p@10fps` when RTT `> 300ms` or packet loss `> 5%` or audio jitter `> 40ms`.

## ADR-007: Google Play Accessibility Policy & Distribution Strategy
- **Status:** Accepted
- **Context:** Google Play's Accessibility API policy strictly scrutinizes remote-control apps and prohibits `isAccessibilityTool="true"` for non-disability tools.
- **Decision:**
  1. Never set `isAccessibilityTool="true"`.
  2. Provide prominent in-app disclosure before routing to Android Settings.
  3. Keep Voice (F-03) and Screen Sharing (F-05) 100% independent of `AccessibilityService` so the app remains fully useful if Play Store review requires a voice+screen-only Play track while full Accessibility-enabled APK/internal track is used for personal family devices.
