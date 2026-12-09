# ADR-008: Video Calling, Native Incoming Call UI, and Extended Allowlisted Gestures

- **Date:** December 9, 2026
- **Status:** Accepted
- **Context:** Upgrade directive requires live two-way camera video calling alongside voice calling, native WhatsApp/Telegram-style incoming call UI with ringtone/full-screen intent, and extended allowlisted remote interactions (`doubleTap`, `pinch`, `globalBack`, `globalHome`).
- **Decisions:**
  1. **Camera Permission:** Add `android.permission.CAMERA` (requested just-in-time before video calls only) and `FOREGROUND_SERVICE_CAMERA` on Android 14+. Voice-only calls and screen sharing remain 100% independent of `CAMERA`.
  2. **Call Types & Consent Isolation:** Add `callType: 'audio' | 'video' | 'remote_assist'` to `CallRecord` and `CreateCallSchema`. Accepting a `remote_assist` call still grants only `L2` voice/call connection—`L3` assistance approval, `L4` MediaProjection, and `L5`/`L6` Accessibility control remain separately consented.
  3. **Incoming Call Presentation:** Use `CallMessagingService` (Kotlin `FirebaseMessagingService`) + `IncomingCallRingingService` (native `RingtoneManager` + `Vibrator` + `NotificationCompat.CallStyle.forIncomingCall` with `FullScreenIntent` and `IncomingCallActivity` over lockscreen).
  4. **Extended Allowlisted Gestures:** Extend `GestureType` with `doubleTap`, `pinch`, `globalBack`, and `globalHome` (mapped to `AccessibilityService.dispatchGesture` and `performGlobalAction(GLOBAL_ACTION_BACK / GLOBAL_ACTION_HOME)`). All other inputs remain strictly rejected.
