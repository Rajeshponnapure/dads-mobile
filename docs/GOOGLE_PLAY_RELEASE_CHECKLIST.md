# Google Play Release Checklist

- [ ] Privacy Policy URL published and linked in-app and in Play Console.
- [ ] Data Safety form completed matching `docs/DATABASE_SCHEMA.md` (audio/screen frames: not collected/not stored).
- [ ] Foreground Service declarations (`microphone`, `mediaProjection`) submitted in Play Console with video demonstration.
- [ ] AccessibilityService declaration submitted:
  - `isAccessibilityTool` is NOT set (`false`/omitted).
  - Prominent in-app disclosure shown before Android Settings routing.
  - Core voice & screen sharing remain 100% functional if Accessibility is not enabled.
- [ ] Release signing keystore generated and stored outside Git (`keystore.properties` gitignored); `minifyEnabled = true` and `shrinkResources = true` enabled for Play AAB (`.\gradlew.bat bundleRelease`).
- [ ] Two-device physical E2E scenarios E1–E21 completed and recorded in `evidence/`.
