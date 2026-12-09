# API Specification (`/v1/*`)

All `/v1/*` endpoints require `Authorization: Bearer <Firebase_ID_Token>` verified via `verifyIdToken(token, true)` (`SEC-IA-01`). Requests including `x-device-id` are rejected with `403 DEVICE_REVOKED` if that device has been revoked (`SEC-IA-06`).

## Endpoints
| Method & Path | Purpose | Auth / Rules |
|---|---|---|
| `GET /health` | Service health check | Public |
| `GET /v1/users/me` | Get or initialize authenticated user profile | Authenticated owner |
| `PUT /v1/users/me` | Update display name, handle, discoverability | Authenticated owner; Zod validated |
| `GET /v1/users/search?q=` | Privacy-preserving user search | Returns `PublicUserSummary` only; excludes blocked |
| `DELETE /v1/users/me` | Delete account data, revoke tokens, end active calls/sessions | Requires fresh auth (`auth_time <= 15m`) |
| `POST /v1/devices/register` | Register/update Android device & capability snapshot | Max 5 active devices/user; revoked cannot re-register |
| `GET /v1/devices` | List user's devices | Authenticated owner |
| `POST /v1/devices/:deviceId/revoke` | Revoke device, disconnect sockets, stop sessions | Authenticated owner |
| `POST /v1/pairing/invitations` | Create direct invite or 8-char CSPRNG one-time code | Code stored only as HMAC-SHA256 hash; 10m TTL |
| `GET /v1/pairing/invitations/incoming` | List pending direct invitations | Target user |
| `POST /v1/pairing/redeem-code` | Redeem one-time code | Uniform anti-enumeration error; single-use; max 5 attempts |
| `POST /v1/pairing/invitations/:id/respond` | Approve/reject direct invitation | Target user |
| `GET /v1/relationships` | List active trusted contacts | Participant |
| `DELETE /v1/relationships/:id` | Remove trusted contact & terminate active sessions | Participant |
| `POST /v1/calls` | Initiate call + FCM push + short-lived ICE/TURN creds | Requires active relationship, no block, idempotencyKey |
| `POST /v1/calls/:id/respond` | Accept, reject, or mark busy | Intended callee; monotonic state machine |
| `POST /v1/calls/:id/end` | End/cancel/timeout call + linked remote sessions | Call participant; idempotent |
| `GET /v1/calls/active` / `history` | Active calls and call history | Participant |
| `POST /v1/remote-requests` | Request remote assistance (`screen_share` / `remote_control`) | Active relationship, 60s TTL, nonce |
| `POST /v1/remote-requests/:id/respond` | Approve/reject request (subset of requested capabilities only) | Bound target user + device + nonce |
| `POST /v1/sessions/:id/consents` | Grant or revoke L4/L6 capability consent | Target device owner only; `remote_control` requires `screen_share` |
| `POST /v1/sessions/:id/stop` | Immediately stop/revoke remote session | Session participant |
| `GET /v1/sessions/:id` / `history` | Read session state or history | Session participant |
| `POST /v1/blocks/:targetUserId` | Block user & terminate active calls/sessions | Authenticated user |
| `DELETE /v1/blocks/:targetUserId` / `GET /v1/blocks` | Unblock or list blocks | Authenticated user |
| `POST /v1/reports` | Submit abuse report (optionally blocks immediately) | Authenticated user |
| `GET /v1/audit/me` | View own security audit events | Authenticated user |
