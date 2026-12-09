# Implementation Report — BUG-001 through BUG-012 Resolution

## Summary of Code Changes

### Backend & Shared Contracts (`server/`, `infrastructure/firebase/`)
- **`server/src/store/data-store.ts`**:
  - Added `listPendingRemoteRequestsForUser(userId)` to `DataStore`, `InMemoryDataStore`, and `FirestoreDataStore`.
  - Fixed `FirestoreDataStore.listCallHistoryForUser`, `listSessionHistoryForUser`, and `listAuditEventsForUser` (`BUG-008`) to execute single-field equality queries without requiring undeployed composite indexes (`FAILED_PRECONDITION`) and sort/deduplicate deterministically in Node.js.
- **`infrastructure/firebase/firestore.indexes.json`**:
  - Added missing composite index `(requesterId ASC, startedAt DESC)` on `remoteSessions`.
- **`server/src/modules/calls/calls.routes.ts`**:
  - Added `expireStaleRingingCalls()` (`BUG-001`, `BUG-012`) so stale `RINGING` calls older than 60s transition to `MISSED` (`RING_TIMEOUT`) instead of deadlocking future calls with `CALLEE_BUSY`.
  - Enriched `GET /v1/calls/history` with `peerNames` map (`BUG-008`).
  - Added `GET /v1/calls/:id` (`BUG-012`) and broadcast `call:accept` / `call:reject` + FCM `CALL_CANCELLED` to callee devices on decision so lockscreen/notification ringing stops cleanly (`BUG-001`, `BUG-002`).
- **`server/src/modules/remote-sessions/remote-sessions.routes.ts`**:
  - Added FCM `REMOTE_REQUEST` push dispatch on `POST /v1/remote-requests` (`BUG-006`).
  - Added `GET /v1/remote-requests/pending` (`BUG-006`, `BUG-012`), `GET /v1/sessions/active` (`BUG-004`, `BUG-012`), and `peerNames` enrichment on `GET /v1/sessions/history` (`BUG-008`).
- **`server/src/modules/users/users-devices.routes.ts` & `server/src/modules/signaling/signaling.gateway.ts`**:
  - Updated `POST /v1/devices/:deviceId/revoke` (`BUG-009`) to clear `pushToken`, emit `device:revoked` on active device sockets before disconnecting, and immediately terminate all active `calls` and `remoteSessions` bound to the revoked device.

### Android Native Kotlin Layer (`apps/mobile/android/app/src/main/java/`)
- **`MainApplication.kt`**:
  - Set `WebRTCModuleOptions.getInstance().enableMediaProjectionService = true` (`BUG-003`) so `react-native-webrtc`'s `MediaProjectionService` runs as a compliant `mediaProjection` foreground service on Android 14+.
- **`DeviceCapabilitiesModule.kt`**:
  - Updated `classifyVoice()` (`BUG-010`) so granted Microphone marks `voiceCalling.status = "SUPPORTED"` rather than `DEGRADED` when optional battery exemption is not ignored.
- **`SessionForegroundService.kt`**:
  - Fixed Android 14+ foreground service type handling (`BUG-003`, `BUG-011`) to use `FOREGROUND_SERVICE_TYPE_MICROPHONE` cleanly without attempting to claim `mediaProjection` FGS without a projection token.
- **`AudioRoutingModule.kt`**:
  - Cleared `isMicrophoneMute = false` on call audio start, added automatic wired/USB/Bluetooth routing priority on API 31+, and added `TYPE_WIRED_HEADPHONES`, `TYPE_USB_HEADSET`, and `TYPE_BLE_HEADSET` support (`BUG-011`).
- **`RemoteControlAccessibilityService.kt` & `RemoteControlModule.kt`**:
  - Dispatched `performGlobalAction()` and `dispatchGesture()` on the main looper (`BUG-005`).
  - Added per-session peer clock-skew calibration (up to 5 min clock drift with 5s freshness enforcement + strict `seq` anti-replay) (`BUG-005`).
- **`IncomingCallModule.kt`, `IncomingCallActivity.kt`, `IncomingCallActionReceiver.kt`, `CallMessagingService.kt`**:
  - Persisted pending native Accept/Decline actions in `SharedPreferences` (`50s` TTL) so cold-start acceptance recovers `callId`, `callType`, and `callerName` (`BUG-001`, `BUG-002`).
  - Added high-priority Android notification creation for FCM `REMOTE_REQUEST` messages (`BUG-006`).

### React Native Mobile App (`apps/mobile/src/`, `apps/mobile/App.tsx`)
- **`WebRTCManager.ts`**:
  - Separated remote audio track tracking from video stream creation in `ontrack`, constructing a fresh `MediaStream([track])` when video tracks arrive (`BUG-003`, `BUG-011`).
  - Added polite/impolite glare handling (`makingOffer` + `isPolite`), proactive SCTP DataChannel creation on initiator + renegotiation fallback in `openControlDataChannel()`, peer clock-skew calibration in JS DataChannel receiver, `control-ack` roundtrip feedback, `audioInBytes`/`audioOutBytes` telemetry, and `stopScreenShare(true)` renegotiation (`BUG-002`, `BUG-003`, `BUG-005`, `BUG-011`).
- **`AppNavigator.tsx`, `App.tsx`, `Screens`**:
  - Added global `Modal` popup for `pendingRemoteRequest` (`BUG-006`).
  - Added `GET /v1/remote-requests/pending`, `GET /v1/sessions/active`, and caller-side `ACCEPTED` call recovery in `refreshAll()` (`BUG-004`, `BUG-012`).
  - Added live per-permission status badges & native OS dialog triggers (`DiagnosticsAndPermissionsScreen` + Home banner) (`BUG-007`).
  - Fixed `HistoryScreen` error handling and peer-name rendering (`BUG-008`).
  - Fixed `TrustedContactsAndDevicesScreen` revoke confirmation, loading/error handling, and current-device revocation logout (`BUG-009`).
  - Fixed `RemoteViewerScreen` React Hook ordering, `PanResponder` refs, and `RTCView` keyed stream rebinding (`BUG-003`, `BUG-005`).
