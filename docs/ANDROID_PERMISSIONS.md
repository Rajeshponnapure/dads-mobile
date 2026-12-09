# Android Permissions & Manifest Matrix

Target SDK: **36** (Android 16) | Compile SDK: **37** | Min SDK: **29** (Android 10)

| Permission / API | Purpose | Feature | Request Timing | Denial / Revocation Behavior |
|---|---|---|---|---|
| `INTERNET` | Backend API, Socket.IO, WebRTC | All | Manifest | Offline error state shown |
| `ACCESS_NETWORK_STATE` | Connectivity & ICE recovery | F-03, F-07 | Manifest | Degrades network telemetry |
| `RECORD_AUDIO` | VoIP microphone capture | F-03 | Just-in-time before placing/answering call | Voice disabled; Settings route shown; screen/other features unaffected |
| `CAMERA` | Live camera video during video calls | Video Call | Just-in-time before placing/toggling video call | Video disabled; audio call and screen sharing continue unaffected |
| `POST_NOTIFICATIONS` | Incoming call alerts & FGS indicator (API 33+) | F-03, F-05 | Just-in-time when calling/sharing | Explains impact; offers Settings route |
| `USE_FULL_SCREEN_INTENT` | WhatsApp/Telegram-style lockscreen incoming call UI | F-03 | Manifest + Android 14+ Settings check (`canUseFullScreenIntent`) | Falls back to heads-up `CallStyle` notification; Diagnostics offers Settings route |
| `BLUETOOTH_CONNECT` | Bluetooth headset audio routing (API 31+) | F-03 | When selecting Bluetooth route | Bluetooth route hidden; earpiece/speaker work |
| `FOREGROUND_SERVICE` + `_MICROPHONE` + `_CAMERA` + `_MEDIA_PROJECTION` | Persistent active-session service (Android 14+) | F-03, Video, F-05 | Started only during active call/screen share | Fails safely if permission revoked mid-transition |
| `MediaProjection` | Live screen capture | F-05 | System prompt per session after in-app approval | Starts no capture; returns to prior state |
| `AccessibilityService` (`RemoteControlAccessibilityService`) | Public `dispatchGesture()` & `performGlobalAction()` only | F-06 | Manual user toggle in Android Settings after disclosure | Control unavailable; voice, video & screen unaffected |
| `MODIFY_AUDIO_SETTINGS`, `WAKE_LOCK`, `VIBRATE` | Audio focus/mode, call wake, incoming ring vibration | F-03 | Manifest | Standard Android audio/notification handling |
