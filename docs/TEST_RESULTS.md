# Test Results & Verification Log

| Suite | Command | Scope | Result | Notes |
|---|---|---|---|---|
| `packages/shared-types` | `npm test --workspace=packages/shared-types` | Call state machine transitions & terminal-state resurrection block | **PASS (3/3)** | Verified after final edits |
| `packages/validation` | `npm test --workspace=packages/validation` | Closed Zod schemas (`doubleTap`, `pinch`, `globalBack`, `globalHome`), bounds, freshness, `SignalingMediaMetaSchema` | **PASS (4/4)** | Verified after final edits |
| `server` (Build & Lint) | `npm run build:server && npm run lint --workspace=server` | TypeScript strict build & ESLint | **PASS (0 errors)** | Verified after final edits |
| `server` (Unit & Security) | `npm run test:server` | `SEC-IA-01` token rejection, pairing hash, anti-escalation, consent isolation, block termination, managed TURN credentials | **PASS (3/3)** | In-memory store + test auth verifier |
| `apps/mobile` (TS, Lint & Jest) | `npm run typecheck --workspace=apps/mobile && npm run lint --workspace=apps/mobile && npm run test:mobile` | Strict TypeScript, ESLint (0 errors), Zustand zero-consent initial state, `mapTouchToNormalizedScreen` letterbox accuracy | **PASS (3/3, 0 errors)** | Verified after final edits |
| `apps/mobile` (Android Release APK) | `.\gradlew.bat assembleRelease --no-daemon` | Native `IncomingCallActivity`, `CallMessagingService`, `IncomingCallRingingManager`, extended `RemoteControlAccessibilityService`, `MediaProjection`, Hermes bundle, `lintVitalRelease` | **PASS (BUILD SUCCESSFUL in 37s)** | 369 Gradle tasks; `app-release.apk` verified |
| Physical-Device E2E (E1–E21 + Video + Lockscreen Incoming Call) | Manual two-device validation | Your phone + father's phone | **PENDING** | Requires `git push` (to update Render backend with `callType`, `rtc:media-meta`, `presence:update`) and installing updated `app-release.apk` on both phones |
