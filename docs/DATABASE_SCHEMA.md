# Database Schema (Cloud Firestore)

See `infrastructure/firebase/firestore.rules` and `infrastructure/firebase/firestore.indexes.json`.

- `users/{userId}`: `userId`, `displayName`, `publicHandle`, `discoverable`, `status`, `createdAt`, `deletedAt`
- `users/{userId}/devices/{deviceId}`: `deviceId`, `userId`, `platform`, `deviceName`, `manufacturer`, `model`, `androidVersion`, `apiLevel`, `pushToken`, `capabilityProfile`, `revokedAt`, `createdAt`, `lastSeenAt`
- `relationships/{relationshipId}`: `relationshipId`, `requesterId`, `recipientId`, `status`, `createdAt`, `revokedAt`
- `pairingInvitations/{invitationId}`: `invitationId`, `issuerId`, `issuerDeviceId`, `targetUserId`, `mode`, `codeHash` (HMAC-SHA256 only), `attempts`, `maxAttempts`, `status`, `expiresAt`, `createdAt`, `consumedAt`
- `calls/{callId}`: `callId`, `callerId`, `calleeId`, `callerDeviceId`, `calleeDeviceId`, `state`, `createdAt`, `acceptedAt`, `connectedAt`, `endedAt`, `terminationReason`
- `remoteRequests/{requestId}`: `requestId`, `callId`, `requesterId`, `requesterDeviceId`, `targetUserId`, `targetDeviceId`, `requestedCapabilities`, `status`, `nonce`, `expiresAt`, `createdAt`
- `remoteSessions/{sessionId}`: `sessionId`, `callId`, `requesterId`, `requesterDeviceId`, `targetUserId`, `targetDeviceId`, `approvedCapabilities`, `activeCapabilities`, `status`, `startedAt`, `expiresAt`, `endedAt`, `terminationReason`
- `remoteSessions/{sessionId}/consents/{consentId}`: `consentId`, `sessionId`, `capability`, `approverUserId`, `approverDeviceId`, `peerUserId`, `peerDeviceId`, `nonce`, `consentVersion`, `grantedAt`, `expiresAt`, `revokedAt`
- `auditEvents/{eventId}`: `eventId`, `actorId`, `deviceId`, `sessionId`, `eventType`, `timestamp`, `metadata`
- `blocks/{blockId}`: `blockId`, `blockerId`, `blockedUserId`, `createdAt`
- `abuseReports/{reportId}`: `reportId`, `reporterId`, `reportedUserId`, `category`, `description`, `sessionId`, `callId`, `status`, `createdAt`
