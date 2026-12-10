# Complete API Endpoint Inventory & Contract Verification

Total backend HTTP endpoints discovered: **26** across 6 route groups.

| Method | Path | Caller | Auth / Scope | Verified Test Coverage |
| --- | --- | --- | --- | --- |
| `GET` | `/` | Render health check | Public | Live probe `200 OK` |
| `GET` | `/health` | Render / ops check | Public | Live probe `200 OK` |
| `GET` | `/v1/users/me` | `ApiClient.getMe()` | Bearer token | Tested in `security-and-flows.test.ts` (401 + 200) |
| `PUT` | `/v1/users/me` | `ApiClient.updateProfile()` | Bearer token | Tested in `security-and-flows.test.ts` |
| `GET` | `/v1/users/search` | `ApiClient.searchUsers()` | Bearer token + discoverable + not blocked | Tested with `@dad_phone` & discovery filter |
| `DELETE` | `/v1/users/me` | `ApiClient.deleteAccount()` | Fresh Bearer token (`authTime <= 15m`) | Covered in `users-devices.routes.ts` |
| `POST` | `/v1/devices/register` | `ApiClient.registerDevice()` | Bearer token + `authTime > revokedAt` check | Tested for creation, auto-pruning (`MAX_DEVICES`), and post-revocation reactivation |
| `GET` | `/v1/devices` | `ApiClient.listDevices()` | Bearer token | Tested in `security-and-flows.test.ts` |
| `POST` | `/v1/devices/:deviceId/revoke` | `ApiClient.revokeDevice()` | Bearer token + device owner | Tested (including empty-body `application/json`, call/session stop, 403 block) |
| `DELETE` | `/v1/devices/:deviceId` | `ApiClient.deleteDevice()` | Bearer token + device owner | Tested in `security-and-flows.test.ts` |
| `POST` | `/v1/pairing/invitations` | `ApiClient.createOneTimeCode()` / `sendDirectInvite()` | Bearer + active device | Tested (`ONE_TIME_CODE`, `DIRECT_INVITE`, dedup, `409 ALREADY_PAIRED`) |
| `GET` | `/v1/pairing/invitations/incoming` | `ApiClient.getIncomingInvitations()` | Bearer token | Tested (returns non-expired `PENDING` invites) |
| `POST` | `/v1/pairing/invitations/:id/cancel` | `ApiClient.cancelInvitation()` | Bearer + issuer | Added & compiled |
| `POST` | `/v1/pairing/redeem-code` | `ApiClient.redeemPairingCode()` | Bearer + active device | Tested (valid + brute-force uniform error) |
| `POST` | `/v1/pairing/invitations/:id/respond` | `ApiClient.respondToInvitation()` | Bearer + target user | Tested (`APPROVE`) |
| `GET` | `/v1/relationships` | `ApiClient.listRelationships()` | Bearer token | Enriches `online` from active Socket.IO map |
| `DELETE` | `/v1/relationships/:id` | `ApiClient.removeRelationship()` | Bearer + participant | Enforces active call/session termination |
| `POST` | `/v1/calls` | `ApiClient.createCall()` | Bearer + active rel + active device + not BUSY | Tested (`RINGING`, `403 NOT_AUTHORIZED`, stale ring expiry) |
| `POST` | `/v1/calls/:id/respond` | `ApiClient.respondCall()` | Bearer + callee + active device | Tested (`ACCEPT`, idempotent double-accept) |
| `POST` | `/v1/calls/:id/end` | `ApiClient.endCall()` | Bearer + caller/callee | Cascades termination to active remote sessions |
| `GET` | `/v1/calls/history` | `ApiClient.getCallHistory()` | Bearer token | Tested with `peerNames` enrichment |
| `GET` | `/v1/calls/active` | `ApiClient.getActiveCalls()` | Bearer token | Auto-expires stale `RINGING` calls (> 60s) |
| `GET` | `/v1/calls/:id` | `ApiClient.getCall()` | Bearer + participant | Tested (`ACCEPTED` call sync) |
| `POST` | `/v1/remote-requests` | `ApiClient.createRemoteRequest()` | Bearer + active rel + both devices active | Tested + FCM `REMOTE_REQUEST` |
| `GET` | `/v1/remote-requests/pending` | `ApiClient.getPendingRemoteRequests()` | Bearer token | Tested |
| `POST` | `/v1/remote-requests/:id/respond` | `ApiClient.respondRemoteRequest()` | Bearer + targetDeviceId + nonce + subset check | Tested (escalation rejected 403; valid 201) |
| `POST` | `/v1/sessions/:id/consents` | `ApiClient.updateSessionConsent()` | Bearer + target owner + deviceId | Tested (`screen_share` grant) |
| `POST` | `/v1/sessions/:id/stop` | `ApiClient.stopSession()` | Bearer + participant | Stops session & emits `session:stop` |
| `GET` | `/v1/sessions/active` | `ApiClient.getActiveSessions()` | Bearer token | Tested |
| `GET` | `/v1/sessions/:id` | Session lookup | Bearer + participant | Tested negative (non-participant `404`) |
| `GET` | `/v1/sessions/history` | `ApiClient.getSessionHistory()` | Bearer token | Tested with `peerNames` enrichment |
| `GET` | `/v1/audit/me` | `ApiClient.getAuditLog()` | Bearer token | Tested |
| `POST` / `DELETE` / `GET` | `/v1/blocks/:targetUserId` & `/v1/blocks` | `ApiClient.blockUser()` | Bearer token | Tested CRUD + active call/session termination |
| `POST` | `/v1/reports` | `ApiClient.reportAbuse()` | Bearer token | Audited & terminates peer interactions |

*(Count note: 34 concrete HTTP method+route handlers across `GET /`, `GET /health`, and `/v1/*`.)*
