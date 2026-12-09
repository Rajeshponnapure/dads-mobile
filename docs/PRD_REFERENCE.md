# PRD Reference Summary (`Android_Remote_Assistance_PRD_v1_1.docx`)

- **Authoritative Source:** `Android_Remote_Assistance_PRD_v1_1.docx` (Version 1.1, December 2026)
- **Product:** Android Remote Assistance & Real-Time Voice Calling
- **Core Architecture:** Single Android application built with **React Native + TypeScript**, using **Kotlin** strictly as the Android-native integration layer (`MediaProjection`, `AccessibilityService`, foreground services, audio routing, device capability inspection), **WebRTC** (Opus audio, VP8/H.264 screen video, Data Channel for gestures, STUN/TURN), **Node.js + TypeScript** backend, **Socket.IO** signaling, and **Firebase** (Auth, Cloud Firestore, FCM).
- **Mandatory Full-Functionality Standard (Section 5):** Every in-scope feature (F-01 through F-10) must be implemented completely with no stubs, mocks, or hidden flags, must pass all acceptance criteria including denial/revocation/error branches, and must only be marked `TESTED` with recorded evidence.

## 1. Feature Catalog (F-01 to F-10)

| Feature ID | Feature | Requirement IDs | Key Security Controls | E2E Scenarios |
|---|---|---|---|---|
| F-01 | Authentication and Account | `AUTH-01` to `AUTH-06` | `SEC-IA-01` to `SEC-IA-06`, `SEC-OP-02` | E1, E20 |
| F-02 | Device Registration, Pairing and Trusted Contacts | `PAIR-01` to `PAIR-07` | `SEC-PR-01` to `SEC-PR-05`, `SEC-AC-01`, `SEC-IA-04` | E2, E21 |
| F-03 | Voice Calling and Incoming-Call Notifications | `CALL-01` to `CALL-10` | `SEC-AC-01`, `SEC-AC-05`, `SEC-TM-01` to `05`, `SEC-SG-01` to `05`, `SEC-PH-04` | E3–E6, E12, E15, E16 |
| F-04 | Remote Assistance Request and Consent | `REMOTE-01` to `REMOTE-10` | `SEC-AC-01` to `SEC-AC-08`, `SEC-SG-03`, `SEC-SG-04`, `SEC-OP-01` | E7, E11, E13, E19 |
| F-05 | Screen Sharing | `SCREEN-01` to `SCREEN-11` | `SEC-SC-01` to `SEC-SC-06`, `SEC-AC-02`, `06`, `07`, `SEC-PH-04` | E8, E9, E12, E14, E17 |
| F-06 | Remote Interaction | `CONTROL-01` to `CONTROL-12` | `SEC-RC-01` to `SEC-RC-08`, `SEC-PH-02`, `SEC-AC-02`, `06`, `07` | E10, E11, E14, E17, E19 |
| F-07 | Concurrent Media and Adaptive Quality | `MEDIA-01` to `MEDIA-07` | `SEC-TM-01` to `SEC-TM-05`, `SEC-AC-07`, `SEC-SC-03` | E13, E15, E16, E18 |
| F-08 | Capability Diagnostics and OEM Guidance | `DIAG-01` to `DIAG-05` | `SEC-PH-04`, `SEC-DP-06` | E18 |
| F-09 | History, Settings and Data Controls | `DATA-01` to `DATA-06` | `SEC-DP-01` to `SEC-DP-06`, `SEC-OP-01`, `SEC-IA-05` | E20 |
| F-10 | Abuse Prevention: Block and Report | `ABUSE-01` to `ABUSE-05` | `SEC-AB-01` to `SEC-AB-04`, `SEC-IA-04`, `SEC-PR-03` | E21 |

## 2. Six-Layer Capability & Consent Model (Section 12.4)

1. **L1 Trusted relationship:** Recipient approves invitation or one-time pairing code. Permits calling and assistance requests only. Ends on remove/block/revoke.
2. **L2 Call acceptance:** Callee taps Accept. One call, voice only. Ends when call ends.
3. **L3 Assistance approval:** Device owner approves a specific request in-app. Bound to one session, one peer, one target device, named capabilities, nonce, and expiry.
4. **L4 Screen-capture consent:** Android `MediaProjection` system prompt per projection session. Ends on Stop Sharing, system revocation, service stop, or session end.
5. **L5 Accessibility enablement:** Device owner manually enables `AccessibilityService` in Android Settings. Device-level capability; accepts no commands on its own.
6. **L6 Session control consent:** Device owner approves remote interaction for the session in-app. Allowlisted gestures only (`tap`, `longPress`, `swipe`, `scroll`, `drag`). Ends on Disable Control, session end, expiry, or L4/L5 loss.

**Capability Requirements:**
- **Voice call:** `L1 + L2`
- **Screen sharing:** `L1 + L3 + L4`
- **Remote interaction:** `L1 + L3 + L4 + L5 + L6`

## 3. Out-of-Scope Boundaries (Section 3.2)
- No iOS, desktop, or browser clients.
- No PSTN/cellular calling or SMS replacement.
- No unattended access, stealth mode, hidden recording, covert mic use, or persistent background control.
- No root, hidden APIs, exploits, or bypassing `FLAG_SECURE`/DRM/system dialogs.
- No group calls, multi-controller sessions, or remote file transfer.
