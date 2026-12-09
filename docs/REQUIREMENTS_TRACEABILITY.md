# Requirements Traceability Matrix

Status Legend (PRD Section 22):
- `IMPLEMENTED`: Code/configuration exists; implementation not yet fully validated.
- `TESTED`: Required automated and relevant physical-device tests passed with evidence.
- `PARTIALLY IMPLEMENTED`: Only part of the requirement is complete.
- `UNVERIFIED`: Implementation or compatibility has not been adequately tested.
- `BLOCKED`: Cannot proceed due to external dependency, policy, or technical blocker.
- `UNSUPPORTED`: Capability unavailable or intentionally excluded for the stated configuration.

## Feature-Level Matrix (Appendix C Baseline)

| Feature | Requirement IDs | Security Controls | E2E Scenarios | Target Phase | Source Files | Test Case(s) | Evidence | Status |
|---|---|---|---|---|---|---|---|---|
| F-01 Authentication & Account | `AUTH-01` to `AUTH-06` | `SEC-IA-01` to `06`, `SEC-OP-02` | E1, E20 | 2, 9 | *Pending Phase 1-2* | *Pending* | — | `UNVERIFIED` |
| F-02 Device Reg, Pairing & Contacts | `PAIR-01` to `PAIR-07` | `SEC-PR-01` to `05`, `SEC-AC-01` | E2, E21 | 3, 9 | *Pending Phase 2-3* | *Pending* | — | `UNVERIFIED` |
| F-03 Voice Calling & Notifications | `CALL-01` to `CALL-10` | `SEC-AC-01`, `05`, `SEC-TM-01` to `05`, `SEC-SG-01` to `05` | E3–E6, E12, E15, E16 | 4, 8, 9 | *Pending Phase 3-4* | *Pending* | — | `UNVERIFIED` |
| F-04 Remote Assistance & Consent | `REMOTE-01` to `REMOTE-10` | `SEC-AC-01` to `08`, `SEC-OP-01` | E7, E11, E13, E19 | 6, 7, 9 | *Pending Phase 5-6* | *Pending* | — | `UNVERIFIED` |
| F-05 Screen Sharing | `SCREEN-01` to `SCREEN-11` | `SEC-SC-01` to `06`, `SEC-AC-02`, `06`, `07` | E8, E9, E12, E14, E17 | 5, 6, 9 | *Pending Phase 4-6* | *Pending* | — | `UNVERIFIED` |
| F-06 Remote Interaction | `CONTROL-01` to `CONTROL-12` | `SEC-RC-01` to `08`, `SEC-PH-02` | E10, E11, E14, E17, E19 | 5, 7, 9 | *Pending Phase 4-7* | *Pending* | — | `UNVERIFIED` |
| F-07 Concurrent Media & Quality | `MEDIA-01` to `MEDIA-07` | `SEC-TM-01` to `05`, `SEC-AC-07`, `SEC-SC-03` | E13, E15, E16, E18 | 8, 9 | *Pending Phase 7-8* | *Pending* | — | `UNVERIFIED` |
| F-08 Capability Diagnostics & OEM | `DIAG-01` to `DIAG-05` | `SEC-PH-04`, `SEC-DP-06` | E18 | 5, 9 | *Pending Phase 4-5* | *Pending* | — | `UNVERIFIED` |
| F-09 History, Settings & Data | `DATA-01` to `DATA-06` | `SEC-DP-01` to `06`, `SEC-OP-01`, `SEC-IA-05` | E20 | 9, 10 | *Pending Phase 2-9* | *Pending* | — | `UNVERIFIED` |
| F-10 Abuse Prevention | `ABUSE-01` to `ABUSE-05` | `SEC-AB-01` to `04`, `SEC-IA-04`, `SEC-PR-03` | E21 | 3, 9 | *Pending Phase 3-9* | *Pending* | — | `UNVERIFIED` |

## Detailed Requirement IDs

### F-01 Authentication (`AUTH-01` to `AUTH-06`)
- `AUTH-01`: Registration, login, logout, recovery, token refresh — `UNVERIFIED`
- `AUTH-02`: Immutable server-assigned `userId`, no mandatory phone number — `UNVERIFIED`
- `AUTH-03`: Android Keystore-backed credential storage — `UNVERIFIED`
- `AUTH-04`: Account deletion and device/session revocation — `UNVERIFIED`
- `AUTH-05`: Rate limits, abuse detection, re-verification for sensitive actions — `UNVERIFIED`
- `AUTH-06`: Privacy of email, phone, device IDs from unauthorized users — `UNVERIFIED`

### F-02 Pairing & Devices (`PAIR-01` to `PAIR-07`)
- `PAIR-01`: Multi-device registration per account with policy limit and capability snapshot — `UNVERIFIED`
- `PAIR-02`: Invitations by approved identifier and expiring one-time pairing codes — `UNVERIFIED`
- `PAIR-03`: Recipient approval required before trusted relationship exists — `UNVERIFIED`
- `PAIR-04`: CSPRNG codes, short-lived, single-use, attempt-limited, hashed at rest, anti-replay/enumeration — `UNVERIFIED`
- `PAIR-05`: Approval UI shows issuer identity and device details — `UNVERIFIED`
- `PAIR-06`: Remove contacts, block users, revoke devices with immediate session termination — `UNVERIFIED`
- `PAIR-07`: Server-side re-authorization on every call and remote-session request — `UNVERIFIED`

### F-03 Voice Calling (`CALL-01` to `CALL-10`)
- `CALL-01`: One-to-one outgoing and incoming internet voice calls — `UNVERIFIED`
- `CALL-02`: Full call state machine (Initiating, Ringing, Accepted, Connecting, Connected, Reconnecting, Rejected/Busy, Missed/Timed out, Failed, Ended) — `UNVERIFIED`
- `CALL-03`: WebRTC audio with Opus codec — `UNVERIFIED`
- `CALL-04`: Mute/unmute, speaker/earpiece selection, duration, connection state, end-call controls — `UNVERIFIED`
- `CALL-05`: Wired and Bluetooth audio routes (`BLUETOOTH_CONNECT` on Android 12+) — `UNVERIFIED`
- `CALL-06`: Audio focus, communication mode, AEC, NS, AGC — `UNVERIFIED`
- `CALL-07`: Transient network recovery (ICE restart, TURN fallback) and Reconnecting/Failed states — `UNVERIFIED`
- `CALL-08`: FCM incoming-call notifications + backend state reconciliation — `UNVERIFIED`
- `CALL-09`: Background execution, notification permission, foreground-service compliance — `UNVERIFIED`
- `CALL-10`: Voice calls work without MediaProjection or Accessibility permissions — `UNVERIFIED`

### F-04 Remote Assistance & Consent (`REMOTE-01` to `REMOTE-10`)
- `REMOTE-01`: Bidirectional assistance requests among trusted contacts — `UNVERIFIED`
- `REMOTE-02`: Request displays requester identity, target device, requested capabilities — `UNVERIFIED`
- `REMOTE-03`: Explicit recipient approval/rejection — `UNVERIFIED`
- `REMOTE-04`: Voice acceptance never grants screen or control — `UNVERIFIED`
- `REMOTE-05`: Independent consent and revocation for screen sharing vs remote interaction — `UNVERIFIED`
- `REMOTE-06`: Consent scoped to session, peer, device, capability, expiry, nonce — `UNVERIFIED`
- `REMOTE-07`: Request expiry and cancellation; stale approvals rejected — `UNVERIFIED`
- `REMOTE-08`: One-step Stop Sharing, Disable Control, Revoke Session, End Call — `UNVERIFIED`
- `REMOTE-09`: Server-side per-event authorization and escalation rejection — `UNVERIFIED`
- `REMOTE-10`: Immutable audit trail for consent and termination events — `UNVERIFIED`

### F-05 Screen Sharing (`SCREEN-01` to `SCREEN-11`)
- `SCREEN-01`: Android `MediaProjection` via Kotlin module + typed RN bridge — `UNVERIFIED`
- `SCREEN-02`: In-app explanation before Android system prompt — `UNVERIFIED`
- `SCREEN-03`: Capture starts only after in-app approval + system consent — `UNVERIFIED`
- `SCREEN-04`: `foregroundServiceType="mediaProjection"` + persistent notification — `UNVERIFIED`
- `SCREEN-05`: Visible in-app indicator + persistent system notification — `UNVERIFIED`
- `SCREEN-06`: Visible Stop Sharing action in app and notification — `UNVERIFIED`
- `SCREEN-07`: Stop capture on revocation, projection loss, service failure, session end, expiry — `UNVERIFIED`
- `SCREEN-08`: Orientation, resolution, density, insets, frame pacing, encoder handling — `UNVERIFIED`
- `SCREEN-09`: Adaptive resolution, frame rate, bitrate — `UNVERIFIED`
- `SCREEN-10`: Detect/report `FLAG_SECURE`/protected content without bypass — `UNVERIFIED`
- `SCREEN-11`: No recording or frame persistence by default — `UNVERIFIED`

### F-06 Remote Interaction (`CONTROL-01` to `CONTROL-12`)
- `CONTROL-01`: Optional and independent of voice and screen sharing — `UNVERIFIED`
- `CONTROL-02`: Manual `AccessibilityService` enablement in Android Settings — `UNVERIFIED`
- `CONTROL-03`: Disclosure screen before Settings routing — `UNVERIFIED`
- `CONTROL-04`: Separate session-specific in-app control consent — `UNVERIFIED`
- `CONTROL-05`: Public Accessibility APIs only (`dispatchGesture`) — `UNVERIFIED`
- `CONTROL-06`: Allowlisted gestures: `tap`, `longPress`, `swipe`, `scroll`, `drag` — `UNVERIFIED`
- `CONTROL-07`: Coordinate validation and transform for density, orientation, insets, display size — `UNVERIFIED`
- `CONTROL-08`: Reject malformed, out-of-bounds, stale, replayed, unauthorized commands — `UNVERIFIED`
- `CONTROL-09`: Persistent indicator and one-step Disable Control — `UNVERIFIED`
- `CONTROL-10`: Immediate stop on revoke, session end, service disconnect, expiry, or screen-share stop — `UNVERIFIED`
- `CONTROL-11`: No shell, hidden API, keylogging, credential extraction, clipboard access — `UNVERIFIED`
- `CONTROL-12`: Google Play AccessibilityService policy declaration & compliance review — `UNVERIFIED`

### F-07 Concurrent Media (`MEDIA-01` to `MEDIA-07`)
- `MEDIA-01`: Coordinated WebRTC audio + screen video — `UNVERIFIED`
- `MEDIA-02`: WebRTC Data Channel for authorized remote interaction — `UNVERIFIED`
- `MEDIA-03`: Telemetry for packet loss, jitter, RTT, bitrate, FPS, encoder load — `UNVERIFIED`
- `MEDIA-04`: Voice prioritized over screen video under constrained bandwidth — `UNVERIFIED`
- `MEDIA-05`: Ordered screen quality degradation before voice degrades — `UNVERIFIED`
- `MEDIA-06`: Deterministic resource cleanup on stop/end — `UNVERIFIED`
- `MEDIA-07`: Prevention of duplicate services, orphan sessions, stale connections — `UNVERIFIED`

### F-08 Capability Diagnostics (`DIAG-01` to `DIAG-05`)
- `DIAG-01`: Collect Section 8.1 device capability inventory — `UNVERIFIED`
- `DIAG-02`: Versioned `Supported` / `Degraded` / `Unsupported` classification — `UNVERIFIED`
- `DIAG-03`: Disable only affected feature with plain-language reason — `UNVERIFIED`
- `DIAG-04`: Advisory, user-controlled OEM battery/background guidance — `UNVERIFIED`
- `DIAG-05`: Live diagnostics and permissions status screens with Settings routes — `UNVERIFIED`

### F-09 History, Settings & Data Controls (`DATA-01` to `DATA-06`)
- `DATA-01`: Call and session history matching backend records — `UNVERIFIED`
- `DATA-02`: Trusted devices, active sessions, permissions status with immediate revoke — `UNVERIFIED`
- `DATA-03`: Data deletion and account deletion controls — `UNVERIFIED`
- `DATA-04`: Published retention schedule and automated enforcement — `UNVERIFIED`
- `DATA-05`: Accurate privacy policy, in-app disclosures, store Data safety declarations — `UNVERIFIED`
- `DATA-06`: Help and troubleshooting covering every denial and failure state — `UNVERIFIED`

### F-10 Abuse Prevention (`ABUSE-01` to `ABUSE-05`)
- `ABUSE-01`: Bidirectional block and report — `UNVERIFIED`
- `ABUSE-02`: Abuse report storage with category, status, evidence references — `UNVERIFIED`
- `ABUSE-03`: Suspicious behavior detection and throttling — `UNVERIFIED`
- `ABUSE-04`: Account enforcement (warning, restriction, suspension) — `UNVERIFIED`
- `ABUSE-05`: Scam warning and verified requester identity on assistance approval — `UNVERIFIED`
