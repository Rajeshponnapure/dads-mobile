# Test Strategy

## 1. Testing Pyramid & 100% Standard
Every in-scope feature (F-01 to F-10) requires passing unit tests, integration tests, negative security tests, and recorded physical-device validation before being marked `TESTED`.

## 2. Unit Tests
- **Shared/Validation (`packages/validation`):** Closed schema rejection of unknown fields, out-of-bounds coordinates, invalid gesture types, stale timestamps.
- **Backend (`server/`):**
  - Call state machine: all legal transitions and rejection of illegal/duplicate/resurrection transitions.
  - Pairing service: CSPRNG code hashing, expiry, single-use, attempt lockout, anti-enumeration.
  - Consent engine: 6-layer isolation, nonce/session/peer/device binding, capability escalation rejection, fail-closed checks.
  - Abuse & rate-limiting: burst detection, bidirectional block enforcement.
  - Log redaction: verifying tokens/secrets never appear in logs.
- **Mobile (`apps/mobile/`):**
  - Redux/Zustand store state machines, capability classification (`Supported` / `Degraded` / `Unsupported`), coordinate normalization math, adaptive quality controller thresholds.

## 3. Integration Tests
- **Backend API & Socket.IO:** Fastify `inject()` + Socket.IO client integration tests covering valid, expired, tampered, and revoked Firebase tokens, malformed payloads, and non-participant room access.
- **Firestore Security Rules:** Firebase Emulator Suite tests verifying default-deny and rejection of direct client writes to privileged collections (`SEC-DP-01`, `SEC-DP-02`).
- **Android Native Bridge (Kotlin):** JVM/Robolectric unit tests for `CoordinateTransformer`, `GestureCommandValidator`, `DeviceCapabilitiesCollector`, and `MediaProjection` / `AccessibilityService` state guards.

## 4. Physical-Device E2E Scenarios (E1–E21)
Executed on two physical Android devices (including user's Redmi/Xiaomi Android 15–16 device and a second Android controller phone) with evidence stored in `evidence/`.
