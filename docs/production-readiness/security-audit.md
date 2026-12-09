# Security & Privacy Audit — Dad's Mobile

## Security Controls Verified

| Control Domain | Implementation & Verification | Status |
| --- | --- | --- |
| **Authentication & Revoked Tokens (`SEC-IA-01`, `SEC-IA-02`)** | Firebase ID token verified via `verifyIdToken(token, true)` (revocation checked) in REST & Socket.IO handshake; missing/forged/revoked tokens return `401`. Tested in `security-and-flows.test.ts`. | Verified (Automated) |
| **Device Revocation Enforcement (`SEC-IA-06`)** | `POST /v1/devices/:deviceId/revoke` sets `revokedAt`, clears `pushToken`, emits `device:revoked` to matching sockets, disconnects transport, and terminates all active calls and remote sessions bound to that device; subsequent API/Socket requests with `x-device-id` fail with `403 DEVICE_REVOKED`. Tested in `security-and-flows.test.ts`. | Verified (Automated) |
| **Trusted Relationship & Block Enforcement (`SEC-AC-01`, `SEC-AB-01`)** | Unpaired users cannot call (`403 NOT_AUTHORIZED`); blocking a user immediately terminates active calls and revokes active remote sessions. Tested in `security-and-flows.test.ts`. | Verified (Automated) |
| **Privilege Escalation Prevention (`SEC-AC-04`)** | Approving `remote_control` when requester only requested `screen_share` fails with `403 ESCALATION_FORBIDDEN` and records `SECURITY_VIOLATION` audit log. Tested in `security-and-flows.test.ts`. | Verified (Automated) |
| **Capability Consent Isolation (`L1`-`L6`)** | Voice call (`ACCEPT`), remote session approval (`POST /v1/remote-requests/:id/respond`), Android `MediaProjection`, screen share consent, and Accessibility gesture consent remain strictly isolated; pre-created SCTP DataChannel stays fail-closed until `controlConsentActive && activeSessionId` AND native `RemoteControlModule` consent are granted. | Verified (Automated + Code Inspection) |
| **Gesture Validation & Anti-Replay (`SEC-RC-01`..`SEC-RC-08`)** | Closed Zod `ControlCommandSchema`, normalized `[0,1]` bounds checked in JS & Kotlin (`CoordinateTransformer`), monotonic strictly-increasing `seq`, 5s session clock-calibrated freshness window, 20 cmd/s rate limit, no Accessibility window-content reading (`onAccessibilityEvent` is no-op). | Verified (Automated + Native Kotlin) |
| **Protected Content Compliance** | No `FLAG_SECURE` or DRM bypass; Android natively renders black/protected buffers for restricted windows and cancels restricted gestures cleanly. | Verified (Code Inspection) |
| **Secret Hygiene** | `.gitignore` blocks `.env`, `google-services.json`, `service-account*.json`, `*.keystore`, `*.apk`; Render uses environment variables only; TURN credentials remain time-bounded or env-injected. | Verified |

## Residual Security Considerations
- **Firestore Production Rules Deployment:** Updated `infrastructure/firebase/firestore.indexes.json` and existing `firestore.rules` must be kept synchronized in the Firebase Console (`firebase deploy --only firestore`), though the backend Admin SDK queries now succeed even without waiting for custom composite index creation.
- **Physical Device Verification Needed:** Verify `FLAG_SECURE` black-screen behavior (e.g., opening a banking app while sharing screen) and immediate Stop Sharing / Disable Control / Revoke on two real phones.
