# Production Readiness Issue Tracker

| ID | Feature | Priority | Status | Verification Scope |
| --- | --- | --- | --- | --- |
| BUG-001 | Incoming/outgoing audio call accept & reject | Critical | Fixed (Automated + Build Verified; 2-device hardware check pending) | Server tests + mobile build + physical 2-device test (`PT-02`, `PT-03`) |
| BUG-002 | Video call accept, reject & bidirectional video | Critical | Fixed (Automated + Build Verified; 2-device hardware check pending) | Server tests + TypeScript/Gradle build + physical 2-device test (`PT-04`) |
| BUG-003 | Screen sharing visibility (`MediaProjection` + `ontrack`) | Critical | Fixed (Native FGS + WebRTC `ontrack` fix compiled; 2-device hardware check pending) | `MainApplication.kt` + `WebRTCManager.ts` + physical 2-device test (`PT-06`) |
| BUG-004 | Remote assistance post-acceptance establishment | Critical | Fixed (Automated + Build Verified; 2-device hardware check pending) | Server `GET /v1/sessions/active` test + physical 2-device test (`PT-05`, `PT-06`) |
| BUG-005 | Remote gesture control (`DataChannel` + `AccessibilityService`) | Critical | Fixed (SCTP negotiation + clock-skew fix + main looper dispatch compiled; 2-device check pending) | Validation tests + Kotlin compile + physical 2-device test (`PT-07`) |
| BUG-006 | Incoming remote assistance accept/reject popup + FCM | Critical | Fixed (Automated + Build Verified; 2-device hardware check pending) | Server FCM + pending endpoint test + global Modal + physical test (`PT-05`) |
| BUG-007 | Native OS permission dialogs & live permission states | High | Fixed (UI/RuntimePermissions built; device dialog verification pending) | Jest + ESLint + TypeScript + physical device test (`PT-01`) |
| BUG-008 | Call & session history persistence, queries & UI display | High | Fixed (Automated + Build Verified; Firestore live verification pending) | Index-safe Firestore queries + server `peerNames` test + HistoryScreen build |
| BUG-009 | Device revocation (API, sockets, active calls/sessions, UI) | Critical | Fixed (Automated + Build Verified) | Server negative revocation tests + UI confirm/logout + physical test (`PT-10`) |
| BUG-010 | Voice mode classification (`SUPPORTED` vs battery advisory) | High | Fixed (Kotlin compiled; physical device UI check pending) | `DeviceCapabilitiesModule.kt` compiled + physical test (`PT-01`) |
| BUG-011 | Bidirectional audio calling (one-way audio elimination) | Critical | Fixed (Compiled; 2-device audio verification pending) | Stream/route/FGS fixes + telemetry bytes + physical test (`PT-02`) |
| BUG-012 | End-to-end call & session state synchronization | Critical | Fixed (Automated + Build Verified; 2-device hardware check pending) | Server reconciliation + stale-ring expiry test + physical 2-device test |
| CON-001..005 | Initialization divergence, stuck Connecting/@loading & Online contradiction | Critical | Fixed (Automated + Build Verified; 2-device verification pending) | Connection state machine, isolated `getMe()`, device limit auto-prune, 25s timeout + token refresh |
| INV-001..003 | Direct invitation delivery, FCM push, and global receiver popup | Critical | Fixed (Automated + Build Verified; 2-device verification pending) | Wired `onPairingInvitation`/`Accepted`, FCM `PAIRING_INVITATION`, index-safe Firestore query, global Invite modal |
| API-001 / SYNC-001 | API contract consistency & device-to-device state sync | High | Fixed (Automated + Build Verified) | Empty-body JSON support, idempotent call accept, `DELETE /v1/devices/:deviceId`, stable `ANDROID_ID` hash |
