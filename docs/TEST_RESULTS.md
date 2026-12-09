# Test Results & Verification Log

| Suite | Command | Scope | Result | Notes |
|---|---|---|---|---|
| `packages/shared-types` | `npm test --workspace=packages/shared-types` | Call state machine transitions & terminal-state resurrection block | **PASS (3/3)** | Verified after final edits |
| `packages/validation` | `npm test --workspace=packages/validation` | Closed Zod schemas, out-of-bounds coords, stale `ts`, oversized ICE | **PASS (4/4)** | Verified after final edits |
| `server` (Build & Lint) | `npm run build:server && npm run lint --workspace=server` | TypeScript strict build & ESLint | **PASS (0 errors)** | Verified after final edits |
| `server` (Unit & Security) | `npm run test:server` | `SEC-IA-01` token rejection, pairing hash, anti-escalation, consent isolation, block termination, TURN credentials | **PASS (3/3)** | In-memory store + test auth verifier |
| `apps/mobile` (TS, Lint & Jest) | `npm run typecheck --workspace=apps/mobile && npm run lint --workspace=apps/mobile && npm run test:mobile` | Strict TypeScript, ESLint (0 errors), Zustand zero-consent initial state | **PASS (2/2, 0 errors)** | Verified after final edits |
| `apps/mobile` (Android Release APK) | `.\gradlew.bat assembleRelease --no-daemon` | Kotlin native modules, `processReleaseGoogleServices`, Metro JS bundle, Hermes bytecode, `lintVitalRelease` | **PASS (BUILD SUCCESSFUL in 50s)** | 369 Gradle tasks; `app-release.apk` verified |
| Secret & Git Hygiene Scan | `git ls-files` + `Select-String` across `src/` | Verify `.env`, `service-account.json`, `google-services.json`, TURN credentials not tracked or hardcoded | **PASS (0 leaks)** | Only public `debug.keystore` tracked |
| Physical-Device E2E (E1–E21) | Manual two-device validation | Your phone + father's phone | **PENDING** | Ready for live testing after installing `app-release.apk` |
