# Risk Register

| ID | Risk / Dependency | Likelihood | Impact | Mitigation | Owner | Status |
|---|---|---|---|---|---|---|
| R-01 | Google Play Accessibility API policy rejection for remote interaction | Medium | High | Strict non-autonomous `dispatchGesture`, prominent disclosure, no `isAccessibilityTool="true"`, independent voice+screen mode | Lead / Compliance | Mitigated in design |
| R-02 | Xiaomi/Redmi MIUI/HyperOS aggressive background killing & autostart restrictions | High | High | Compliant FCM high-priority data messages, foreground services (`microphone`, `mediaProjection`), user-controlled OEM battery guidance UI | Android Eng | Open (validate on Redmi) |
| R-03 | Android 14/15/16 `MediaProjection` foreground service & permission loop | Medium | High | Declare `FOREGROUND_SERVICE_MEDIA_PROJECTION`, obtain consent intent *before* starting FGS, fresh projection per session | Android Eng | Mitigated in design |
| R-04 | JDK version mismatch on build host (OpenJDK 25 vs RN/Gradle JDK 17) | Medium | Medium | Verify Gradle toolchain / install JDK 17 if AGP/RN requires it | DevOps | To verify in Phase 1 |
| R-05 | TURN relay bandwidth cost & abuse | Medium | Medium | Short-lived HMAC TURN creds, per-session quotas, adaptive video bitrate cap, P2P-first ICE | Backend / DevOps | Mitigated in design |
| R-06 | External credentials unavailable during autonomous build (Firebase project, live coturn) | High | Medium | Build complete Firebase/coturn configs, `.env.example`, emulator tests, and document exact setup steps for user | Lead | Active |
