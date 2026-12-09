# Troubleshooting Guide

- **Incoming calls do not ring when app is closed (Xiaomi/Redmi/OPPO/Vivo):** Open `Diagnostics` -> `Open Battery Optimization Guidance` and set RemoteAssist to *No restrictions* / enable *Autostart* in MIUI Security settings. Also ensure Notification permission is granted.
- **Screen sharing shows a black screen in certain apps:** Those apps use Android's `FLAG_SECURE` or DRM protection. RemoteAssist intentionally respects this protection and never bypasses it.
- **Remote gestures do not execute:** Verify (1) Screen Sharing is active, (2) RemoteAssist AccessibilityService is enabled in Android Settings, and (3) Session Control Consent has been granted in the Session Dashboard.
- **MediaProjection prompt loops or fails:** Ensure notification permission is granted and `SessionForegroundService` / `MediaProjectionService` are not blocked by battery saver.
