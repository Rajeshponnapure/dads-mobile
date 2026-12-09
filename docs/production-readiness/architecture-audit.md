# Architecture Audit — Dad's Mobile (`MOBILE CONTROL`)

## 1. Audited Technology Stack

| Layer | Confirmed Implementation | Key Files |
| --- | --- | --- |
| Mobile Framework | React Native `0.88.1` + TypeScript `5.9` + Zustand `5.0.8` | `apps/mobile/App.tsx`, `apps/mobile/src/state/useAppStore.ts`, `apps/mobile/src/navigation/AppNavigator.tsx` |
| WebRTC & Media | `react-native-webrtc` `124.0.7` (Unified Plan) + Metered STUN/TURN | `apps/mobile/src/services/WebRTCManager.ts`, `server/src/modules/turn/turn.service.ts` |
| Native Android Layer | Kotlin `2.2.0`, Compile SDK `37`, Target SDK `36`, Min SDK `29` (`applicationId "mobile.control"`, `namespace "com.remoteassist"`) | `apps/mobile/android/app/src/main/java/com/remoteassist/native/*`, `MainApplication.kt`, `MainActivity.kt` |
| Push Notifications | Firebase Cloud Messaging (`@react-native-firebase/messaging` + `firebase-admin` high-priority data messages + native `CallMessagingService`) | `apps/mobile/android/app/src/main/java/com/remoteassist/native/calls/*`, `server/src/modules/notifications/fcm.service.ts` |
| Backend API & Signaling | Node.js + TypeScript + Fastify v5 + Socket.IO v4 | `server/src/app.ts`, `server/src/modules/*`, `server/src/modules/signaling/signaling.gateway.ts` |
| Authentication & Database | Firebase Authentication + Cloud Firestore (via `firebase-admin`) | `server/src/plugins/auth.ts`, `server/src/store/data-store.ts`, `infrastructure/firebase/*` |
| Shared Contracts | Zod v3 validation + Shared TypeScript types | `packages/shared-types/src/index.ts`, `packages/validation/src/index.ts` |

## 2. End-to-End Request & Media Data Flows

```
Device A (Helper)                     Backend (Fastify + Socket.IO + Firestore)        Device B (Recipient)
─────────────────                     ─────────────────────────────────────────        ────────────────────
POST /v1/calls ─────────────────────► Validate device, trusted rel, busy check ──────► Socket.IO `call:invite` + FCM `INCOMING_CALL`
                                      Persist `calls/{callId}` (RINGING)               `CallMessagingService` -> `IncomingCallRingingManager`
                                                                                       `IncomingCallActivity` / `CallStyle` Notification

POST /v1/calls/:id/respond ◄───────── Verify calleeDeviceId & monotonic state ◄─────── Accept / Reject in UI or Notification / Lockscreen
                                      Emit `call:accept` / `call:reject`               `initPeerConnection()` + `AudioRoutingModule.startCallAudio()`

Socket `rtc:offer` / `rtc:answer` ◄── Forward SDP only between active participants ──► Bidirectional Opus audio + camera + SCTP DataChannel
Socket `rtc:ice-candidate`                                                             STUN / Metered TURN relay

POST /v1/remote-requests ───────────► Persist `remoteRequests/{id}` (nonce, 60s TTL) ─► Socket `remote:request` + (missing FCM fallback & modal popup!)
POST /v1/remote-requests/:id/respond ◄─ Validate targetDeviceId, nonce, subset caps ◄─ Recipient approves Screen / Control
POST /v1/sessions/:id/consents ──────► Emit `consent:grant` / `consent:revoke` ◄─────── Recipient grants Android MediaProjection / Accessibility
```

## 3. Structural Deficiencies Found During Audit

1. **WebRTC MediaProjection Service Disabled by Default (`MainApplication.kt` / `react-native-webrtc`):** `WebRTCModuleOptions.getInstance().enableMediaProjectionService` defaults to `false`, causing `MediaProjectionService.launch()` to no-op and triggering Android 14+ `SecurityException` or empty capture frames.
2. **Unified Plan `ontrack` Overwriting & Screen/Camera Renegotiation (`WebRTCManager.ts`):** `ontrack` overwrites `this.remoteStream` with `event.streams[0]` (ignoring empty `event.streams` and dropping/mixing audio & video tracks across renegotiations) and lacks polite/impolite glare handling (`makingOffer`).
3. **Unnegotiated SCTP DataChannel (`WebRTCManager.ts`):** Opening `remote-control` DataChannel after call connect without calling `createAndSendOffer()` (or pre-creating during initial negotiation) prevents SCTP `m=application` negotiation; additionally, cross-device wall-clock comparison (`ts` vs receiver `Date.now()`) fails whenever two phones have > 3s clock skew.
4. **Incoming Call & Request Synchronization Gaps (`App.tsx`, `IncomingCallModule.kt`, `calls.routes.ts`, `remote-sessions.routes.ts`):**
   - No global modal/popup for incoming remote assistance requests (`pendingRemoteRequest` is buried inside `CallScreen`).
   - No `GET /v1/remote-requests/pending`, `POST /v1/remote-requests/:id/cancel`, or `GET /v1/sessions/active` reconciliation endpoints, and no FCM push for `REMOTE_REQUEST`.
   - `Calls` stuck in `RINGING` block future calls indefinitely with `CALLEE_BUSY` because stale ringing calls (> 60s) are never auto-expired server-side.
   - `refreshAll()` does not reconcile already `ACCEPTED` calls on caller reconnect or clear ended calls on cold resume.
5. **Android 14+ Foreground Service & Audio Routing Issues (`SessionForegroundService.kt`, `AudioRoutingModule.kt`):**
   - `SessionForegroundService` requests `FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION` when only `screen` is true (unsafe on Android 14 without owning the MediaProjection token).
   - `AudioRoutingModule` calls deprecated `isSpeakerphoneOn = false` on modern Android, omits `TYPE_WIRED_HEADPHONES`, `TYPE_USB_HEADSET`, and `TYPE_BLE_HEADSET`, and caller never populates `availableAudioRoutes`.
6. **Firestore Query Index Trap (`server/src/store/data-store.ts`, `firestore.indexes.json`):** `listCallHistoryForUser` and `listAuditEventsForUser` use `.where(...).orderBy(...)` requiring undeployed composite indexes, while `firestore.indexes.json` omitted `(requesterId, startedAt)` on `remoteSessions` and `HistoryScreen` silently swallowed errors.
7. **Device Revocation Gaps (`users-devices.routes.ts`, `ContactsPairingScreens.tsx`):** `POST /v1/devices/:deviceId/revoke` does not terminate active calls or emit `device:revoked` before closing sockets, nor clear `pushToken`, and the UI lacks confirmation, error reporting, and current-device sign-out handling.
8. **False `DEGRADED` Voice Status & Silent Permission UX (`DeviceCapabilitiesModule.kt`, `SettingsDiagnosticsScreens.tsx`):** `classifyVoice` classifies voice calling as `DEGRADED` solely because `batteryOptimizationIgnored == false`, while runtime permission buttons provide no status badges or feedback when `NEVER_ASK_AGAIN` is hit.
