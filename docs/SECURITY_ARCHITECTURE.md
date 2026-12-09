# Security Architecture

## 1. Core Security Principles (PRD Section 12.1)
- **Consent is the gate:** Nothing beyond voice happens without explicit, scoped, revocable consent.
- **Server is authoritative:** Identity, relationships, consent records, and call/session state transitions are enforced server-side.
- **Fail closed:** On uncertainty, network loss during state transition, permission revocation, or invalid message, sensitive capabilities stop immediately.
- **Least privilege & zero bypass:** No root, hidden APIs, `FLAG_SECURE` bypass, or silent permission escalation.

## 2. Six-Layer Consent Model (PRD Section 12.4)
| Layer | Mechanism | Scope | Revocation / Expiry |
|---|---|---|---|
| L1 | Trusted Relationship | Mutual user pair | Remove contact / block / account deletion |
| L2 | Call Acceptance | Single call (voice only) | Either participant ends call |
| L3 | In-App Assistance Approval | Single session, peer, device, capabilities, nonce | Stop / Revoke / Expiry / Session end |
| L4 | Android `MediaProjection` | Single projection session | Stop Sharing / System revocation / FGS stop |
| L5 | Android `AccessibilityService` | Device-level (manual Settings) | User disables in Android Settings |
| L6 | Session Control Consent | Single session, allowlisted gestures | Disable Control / L4 or L5 loss / Expiry |

## 3. Control Catalog Mapping
- **Identity & Access (`SEC-IA-01` to `06`):** Firebase ID token verification on every REST request and Socket.IO handshake; short-lived session credentials; Android Keystore-backed storage (`react-native-keychain`) excluded from Android backups (`allowBackup="false"` + `data_extraction_rules.xml`); progressive rate limiting; re-verification for deletion/device revocation.
- **Pairing (`SEC-PR-01` to `05`):** 8-character CSPRNG alphanumeric codes stored only as SHA-256/HMAC hashes; 10-minute TTL; single-use; max 5 failed attempts before lockout; uniform anti-enumeration responses; immediate active-session termination on remove/block/revoke.
- **Authorization & Consent (`SEC-AC-01` to `08`):** Per-request server re-authorization; monotonic call/session state machines with idempotency keys; consent bound to `(userId, requesterDeviceId, targetDeviceId, sessionId, capability, nonce, expiresAt, version)`; immutable `AuditEvent` records with server timestamps.
- **Transport & Media (`SEC-TM-01` to `06`):** HTTPS/WSS only (`usesCleartextTraffic="false"` + `network_security_config.xml`); DTLS-SRTP media; short-lived TURN credentials (max 1 hour TTL, never embedded permanently); SDP/ICE participant & size validation.
- **Signaling (`SEC-SG-01` to `05`):** Authenticated Socket.IO; Zod closed-schema validation; server-generated IDs; sequence numbers & freshness window; per-event rate limits & per-user connection caps.
- **Remote Control (`SEC-RC-01` to `08`):** Closed allowlist (`tap`, `longPress`, `swipe`, `scroll`, `drag`); normalized `[0..1]` coordinate bounds + pixel transform for density/orientation/insets; freshness window (`<= 3000ms`) + strictly increasing `seq`; rate limit (`<= 20 cmd/sec`); no shell/keylogging/clipboard; `filterTouchesWhenObscured="true"` on consent & Stop controls (`SEC-PH-02`).
- **Screen Capture (`SEC-SC-01` to `06`):** Fresh `MediaProjection` result per session; foreground service + persistent notification; `FLAG_SECURE` respected & reported; zero frame persistence/logging.
- **Data Protection (`SEC-DP-01` to `06`):** Default-deny Firestore rules (`request.auth != null`, client cannot write `consentRecords`, `auditEvents`, `calls`, `remoteSessions` directly); log redaction filter stripping tokens/secrets/PII.
