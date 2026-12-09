# Test Results & Verification Log

| Suite | Command | Scope | Result | Notes |
|---|---|---|---|---|
| `packages/shared-types` | `npm test --workspace=packages/shared-types` | Call state machine transitions & terminal-state resurrection block | **PASS (3/3)** | Verified in session |
| `packages/validation` | `npm test --workspace=packages/validation` | Closed Zod schemas, out-of-bounds coords, stale `ts`, oversized ICE | **PASS (4/4)** | Verified in session |
| `server` | `npm run test:server` | `SEC-IA-01` token rejection, pairing hash, anti-escalation, consent isolation, block termination | **PASS (2/2)** | In-memory store + test auth verifier |
| `apps/mobile` (TS + Jest) | `npm run typecheck --workspace=apps/mobile && npm run test:mobile` | Strict TypeScript & Zustand zero-consent initial state | **PASS (2/2)** | Verified in session |
| `apps/mobile` (Android Kotlin) | `.\gradlew.bat compileDebugKotlin --no-daemon` | All Kotlin native modules (`Capabilities`, `Audio`, `FGS`, `Accessibility`) & autolinked RN deps | **PASS (BUILD SUCCESSFUL in 2m 19s)** | 91 Gradle tasks executed/up-to-date |
| Physical-Device E2E (E1–E21) | Manual two-device validation | Redmi Android 15–16 + second Android phone | **PENDING** | Blocked on Firebase project `google-services.json`, live backend/TURN URL, and physical USB/device run |
