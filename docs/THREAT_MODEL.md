# Threat Model

| Threat | Mitigation | Verification |
|---|---|---|
| Account takeover | Firebase ID token (`checkRevoked=true`), Keystore storage, `allowBackup=false`, re-auth for deletion | `SEC-IA-01` to `05` tests |
| Pairing-code guessing / enumeration | 8-char CSPRNG code, HMAC-SHA256 at rest, 10m TTL, 5-attempt lockout, uniform error responses | `security-and-flows.test.ts` |
| Unauthorized signaling / room hijacking | Socket.IO auth middleware, participant check on every `rtc:*` event | `signaling.gateway.ts` |
| Consent replay / escalation | Session/device/nonce binding, server-side subset check on approval, monotonic state | `security-and-flows.test.ts` |
| Malicious / forged control commands | Closed Zod schema, allowlisted 5 gestures, `[0..1]` bounds, `seq` anti-replay, 3s freshness, 20/s cap | `validation.test.ts` & Kotlin tests |
| Overlay / tap-jacking on consent | `filterTouchesWhenObscured="true"` on consent & stop UI | Android layout/window flags |
| Secret leakage | `.gitignore` exclusions, Pino log redaction, short-lived TURN creds | CI secret scan & env config |
