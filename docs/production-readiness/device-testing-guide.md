# Two-Device Physical Testing Guide — Dad's Mobile

## Prerequisites Before Testing
1. **Deploy Updated Backend to Render:** Push latest local commits (`git push`) so `https://dads-mobile.onrender.com` has the fixed `/v1/devices/:deviceId/revoke`, `/v1/remote-requests/pending`, `/v1/sessions/active`, `/v1/calls/:id`, stale call expiry, and Firestore query fixes.
2. **Install Updated APK on Both Phones:** Install `apps/mobile/android/app/build/outputs/apk/release/app-release.apk` (via USB `adb install -r` or sharing APK) on **Phone A (Helper)** and **Phone B (Dad's Phone / Recipient)**.

## Physical Device Test Matrix (Execute in Both Directions A→B and B→A)

| Test ID | Scenario & Steps | Expected Result |
| --- | --- | --- |
| **PT-01** | **Permissions Setup:** Open Home / Diagnostics on both phones, tap Microphone & Notifications prompt buttons. | Native Android runtime dialogs open immediately; after Allow, Voice shows `SUPPORTED` (no false degraded warning). |
| **PT-02** | **Background & Lockscreen Audio Call:** Lock Phone B (or put app in background). Call Phone B (`Audio Call`) from Phone A. | Full-screen `IncomingCallActivity` / `CallStyle` notification wakes Phone B, plays ringtone + vibrates. Tapping `Accept` connects bidirectional audio (confirm both speakers hear clearly & `2-Way Audio` shows). |
| **PT-03** | **Call Decline & Caller Cancel:** Call Phone B, then tap `Decline` on B (and repeat with Caller tapping `Cancel Call` on A). | Both phones stop ringing immediately and return to Home; subsequent calls do NOT fail with `CALLEE_BUSY`. |
| **PT-04** | **Two-Way Video Call:** Start `Video Call` from A to B; accept on B (grant Camera). Test Mute Mic, Camera Off/On, Flip Camera, Speaker toggle. | Both phones display live local PiP and remote camera feed; Mute stops remote audio; Camera Off freezes/clears remote video without dropping audio. |
| **PT-05** | **Incoming Remote Request Popup:** During active call on any tab (Home/Settings/Call), tap `Request Screen View` or `Request Screen + Gestures` on A. | Global modal popup immediately appears over whatever screen Phone B is on (and high-priority notification if backgrounded) with Approve Screen Only / Approve Screen + Control / Decline options. |
| **PT-06** | **Live Screen Sharing (`MediaProjection`):** On Phone B, approve & tap `Start Screen Sharing (System Prompt)`, accept Android's "Share entire screen". Minimize app on B. | Helper A's `RemoteViewerScreen` shows live real-time screen of Phone B (Settings, Home launcher, etc.). B shows persistent foreground notification with Stop Sharing / End buttons. |
| **PT-07** | **Remote Gesture Control:** On B, enable Accessibility for Dad's Mobile in Android Settings -> tap `Allow Remote Gestures (This Session)`. On A, tap icons, swipe/scroll, tap `◀ Back` and `● Home`. | Phone B performs real taps, scrolls, Back, and Home actions; Helper sees `"Gesture delivered"`. Tapping `Disable Remote Control Immediately` on B immediately blocks gestures on A. |
| **PT-08** | **Android Back Gesture & Navigation:** Press Back / edge swipe on secondary pages, during an active call, during RemoteViewer, and on Home. | Secondary pages pop cleanly; Back during call/viewer returns to Home/Call without ending session; Home requires double-tap and blocks exit while call/session is active. |
| **PT-09** | **Activity History:** Open History tab on both A and B after finishing calls and sessions. | Shows recent calls with peer name, call type (`Audio`/`Video`/`Remote Assist`), direction (`↗`/`↙`), state, and Remote Assistance Sessions without errors. |
| **PT-10** | **Device Revocation:** Open `Your Devices` -> tap `Revoke` on the second device or current phone -> confirm dialog. | Active call/session stops immediately on both phones; revoked current phone signs out cleanly with alert and cannot call backend until re-registered. |
