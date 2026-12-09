# Signaling & WebRTC Data Channel Protocol

## 1. Socket.IO Handshake Authentication (`SEC-SG-01`)
Client connects over TLS (`wss://`) passing `auth: { token: <Firebase_ID_Token>, deviceId: <string> }`.
Server verifies token (`checkRevoked = true`), account status, device non-revoked status, and max 5 concurrent connections per user.

## 2. Signaling Events
- `call:invite` (server -> callee): `{ call, callerDisplayName }`
- `call:accept` / `call:reject` / `call:end` (server -> peer): `{ call }`
- `rtc:offer` / `rtc:answer` (peer <-> server <-> peer): `{ callId, sdp, type }` (max 32KB SDP, participant-verified)
- `rtc:ice-candidate` (peer <-> server <-> peer): `{ callId, candidate, sdpMid, sdpMLineIndex }` (max 2KB candidate)
- `remote:request` (server -> target): `{ request }`
- `remote:decision` (server -> requester): `{ requestId, decision, session? }`
- `consent:grant` / `consent:revoke` (server -> requester): `{ sessionId, capability, activeCapabilities }`
- `session:stop` (server -> peer): `{ sessionId, reason }`

## 3. WebRTC Data Channel Control Contract (`SEC-RC-01` to `SEC-RC-05`)
Closed JSON schema (`ControlCommandSchema`):
```json
{
  "version": 1,
  "sessionId": "sess_...",
  "deviceId": "dev_...",
  "seq": 42,
  "ts": 1733420000000,
  "type": "tap | longPress | swipe | scroll | drag",
  "start": { "x": 0.5, "y": 0.5 },
  "end": { "x": 0.5, "y": 0.2 },
  "durationMs": 300
}
```
Validation rules enforced on receiver before `AccessibilityService.dispatchGesture`:
1. Active `remote_control` + `screen_share` consent in current session.
2. `AccessibilityService` connected and enabled.
3. `sessionId` and `deviceId` match active session.
4. `seq > lastSeq` (strictly increasing, anti-replay).
5. `|now - ts| <= 3000ms` (freshness).
6. Coordinates in `[0.0, 1.0]`, rate `<= 20 cmd/sec`.
