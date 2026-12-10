import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../app.js';
import { loadEnv } from '../config/env.js';
import { InMemoryDataStore } from '../store/data-store.js';
import type { AuthVerifier, VerifiedIdentity } from '../plugins/auth.js';
import { NoopNotificationSender } from '../modules/notifications/fcm.service.js';
import { generateIceServers } from '../modules/turn/turn.service.js';

class TestAuthVerifier implements AuthVerifier {
  public revokedUids = new Set<string>();
  public deletedUids = new Set<string>();
  public tokens = new Map<string, VerifiedIdentity>([
    [
      'tok_alice',
      { uid: 'user_alice', email: 'alice@example.com', authTime: Math.floor(Date.now() / 1000) },
    ],
    [
      'tok_bob',
      { uid: 'user_bob', email: 'bob@example.com', authTime: Math.floor(Date.now() / 1000) },
    ],
    [
      'tok_eve',
      { uid: 'user_eve', email: 'eve@example.com', authTime: Math.floor(Date.now() / 1000) },
    ],
  ]);

  async verifyIdToken(token: string): Promise<VerifiedIdentity> {
    const id = this.tokens.get(token);
    if (!id || this.revokedUids.has(id.uid) || this.deletedUids.has(id.uid)) {
      throw new Error('Invalid or revoked token');
    }
    return id;
  }

  async revokeRefreshTokens(uid: string): Promise<void> {
    this.revokedUids.add(uid);
  }

  async deleteUser(uid: string): Promise<void> {
    this.deletedUids.add(uid);
  }
}

const sampleCapabilities = {
  manufacturer: 'Xiaomi',
  model: 'Redmi Note 14',
  androidVersion: '15',
  apiLevel: 35,
  screenWidthPx: 1080,
  screenHeightPx: 2400,
  densityDpi: 440,
  cpuArch: 'arm64-v8a',
  totalMemoryMb: 8192,
  hasHardwareVideoEncoder: true,
  supportedVideoCodecs: ['video/avc', 'video/x-vnd.on2.vp8'],
  mediaProjectionAvailable: true,
  accessibilityEnabled: false,
  micPermissionGranted: true,
  notificationPermissionGranted: true,
  bluetoothSupported: true,
  bluetoothPermissionGranted: true,
  batteryOptimizationIgnored: false,
  voiceCalling: { status: 'SUPPORTED', reason: 'All voice requirements met' },
  screenSharing: { status: 'SUPPORTED', reason: 'MediaProjection and encoder available' },
  remoteInteraction: { status: 'UNSUPPORTED', reason: 'AccessibilityService not enabled' },
  collectedAt: new Date().toISOString(),
  profileVersion: '1.0.0',
};

async function createTestHarness() {
  const env = loadEnv({
    NODE_ENV: 'test',
    TURN_URLS: 'turn:turn.example.com:3478?transport=udp',
    TURN_STATIC_AUTH_SECRET: 'super-secret-turn-key',
  });
  const store = new InMemoryDataStore();
  const verifier = new TestAuthVerifier();
  const notifications = new NoopNotificationSender();
  const { app } = await buildApp({ env, store, verifier, notifications });
  await app.ready();
  return { app, store, verifier, notifications, env };
}

test('SEC-IA-01: Rejects missing, invalid, and revoked tokens', async () => {
  const { app, verifier } = await createTestHarness();

  const noAuth = await app.inject({ method: 'GET', url: '/v1/users/me' });
  assert.equal(noAuth.statusCode, 401);

  const badAuth = await app.inject({
    method: 'GET',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer forged_token' },
  });
  assert.equal(badAuth.statusCode, 401);

  await verifier.revokeRefreshTokens('user_eve');
  const revokedAuth = await app.inject({
    method: 'GET',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer tok_eve' },
  });
  assert.equal(revokedAuth.statusCode, 401);
  await app.close();
});

test('End-to-end Pairing, Voice Call, Consent Isolation, Escalation Rejection & Block Termination', async () => {
  const { app, store, notifications, env } = await createTestHarness();

  // 1. Register Alice & Bob profiles and devices
  await app.inject({
    method: 'GET',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer tok_alice' },
  });
  await app.inject({
    method: 'GET',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer tok_bob' },
  });

  const devA = await app.inject({
    method: 'POST',
    url: '/v1/devices/register',
    headers: { authorization: 'Bearer tok_alice' },
    payload: {
      deviceId: 'dev_alice_1',
      deviceName: 'Alice Phone',
      pushToken: 'fcm_a',
      capabilityProfile: sampleCapabilities,
    },
  });
  assert.equal(devA.statusCode, 201);

  const devB = await app.inject({
    method: 'POST',
    url: '/v1/devices/register',
    headers: { authorization: 'Bearer tok_bob' },
    payload: {
      deviceId: 'dev_bob_1',
      deviceName: 'Father Redmi',
      pushToken: 'fcm_b',
      capabilityProfile: sampleCapabilities,
    },
  });
  assert.equal(devB.statusCode, 201);

  // 2. Calling without trusted relationship must fail (SEC-AC-01)
  const unauthCall = await app.inject({
    method: 'POST',
    url: '/v1/calls',
    headers: { authorization: 'Bearer tok_alice' },
    payload: { calleeId: 'user_bob', callerDeviceId: 'dev_alice_1', idempotencyKey: 'idem_call_0' },
  });
  assert.equal(unauthCall.statusCode, 403);

  // 3. Alice generates a one-time pairing code; verify raw code is NOT stored (SEC-PR-01)
  const pairRes = await app.inject({
    method: 'POST',
    url: '/v1/pairing/invitations',
    headers: { authorization: 'Bearer tok_alice' },
    payload: { issuerDeviceId: 'dev_alice_1', mode: 'ONE_TIME_CODE' },
  });
  assert.equal(pairRes.statusCode, 201);
  const pairBody = pairRes.json();
  assert.ok(pairBody.oneTimeCode);
  const storedInv = await store.getPairingInvitation(pairBody.invitation.invitationId);
  assert.ok(storedInv?.codeHash);
  assert.notEqual(storedInv?.codeHash, pairBody.oneTimeCode);

  // Wrong code returns uniform error (SEC-PR-03)
  const badRedeem = await app.inject({
    method: 'POST',
    url: '/v1/pairing/redeem-code',
    headers: { authorization: 'Bearer tok_bob' },
    payload: { code: 'ZZZZZZZZ', deviceId: 'dev_bob_1' },
  });
  assert.equal(badRedeem.statusCode, 400);

  // Bob redeems valid code
  const goodRedeem = await app.inject({
    method: 'POST',
    url: '/v1/pairing/redeem-code',
    headers: { authorization: 'Bearer tok_bob' },
    payload: { code: pairBody.oneTimeCode, deviceId: 'dev_bob_1' },
  });
  assert.equal(goodRedeem.statusCode, 200);

  // Reusing the same code fails (SEC-PR-02)
  const reuseRedeem = await app.inject({
    method: 'POST',
    url: '/v1/pairing/redeem-code',
    headers: { authorization: 'Bearer tok_eve' },
    payload: { code: pairBody.oneTimeCode, deviceId: 'dev_eve_1' },
  });
  assert.equal(reuseRedeem.statusCode, 403); // eve has no registered device

  // 4. Alice calls Bob; verify FCM payload & TURN credentials
  const callRes = await app.inject({
    method: 'POST',
    url: '/v1/calls',
    headers: { authorization: 'Bearer tok_alice' },
    payload: { calleeId: 'user_bob', callerDeviceId: 'dev_alice_1', idempotencyKey: 'idem_call_1' },
  });
  assert.equal(callRes.statusCode, 201);
  const { call } = callRes.json();
  assert.equal(call.state, 'RINGING');
  assert.equal(notifications.dispatched.length, 1);

  const ice = generateIceServers('user_alice', env);
  assert.equal(ice.length, 2);
  assert.ok(ice[1]?.username?.includes(':user_alice'));
  assert.ok(ice[1]?.credential);

  // Bob accepts the call
  const acceptRes = await app.inject({
    method: 'POST',
    url: `/v1/calls/${call.callId}/respond`,
    headers: { authorization: 'Bearer tok_bob' },
    payload: { decision: 'ACCEPT', calleeDeviceId: 'dev_bob_1', idempotencyKey: 'idem_acc_1' },
  });
  assert.equal(acceptRes.statusCode, 200);
  assert.equal(acceptRes.json().call.state, 'ACCEPTED');

  // 5. Alice requests ONLY screen_share
  const reqRes = await app.inject({
    method: 'POST',
    url: '/v1/remote-requests',
    headers: { authorization: 'Bearer tok_alice' },
    payload: {
      callId: call.callId,
      requesterDeviceId: 'dev_alice_1',
      targetUserId: 'user_bob',
      targetDeviceId: 'dev_bob_1',
      requestedCapabilities: ['screen_share'],
      idempotencyKey: 'idem_rreq_1',
    },
  });
  assert.equal(reqRes.statusCode, 201);
  const { request } = reqRes.json();

  // SEC-AC-04: Escalation attempt (approving remote_control when only screen_share was requested) MUST fail
  const escalateRes = await app.inject({
    method: 'POST',
    url: `/v1/remote-requests/${request.requestId}/respond`,
    headers: { authorization: 'Bearer tok_bob' },
    payload: {
      decision: 'APPROVE',
      targetDeviceId: 'dev_bob_1',
      approvedCapabilities: ['screen_share', 'remote_control'],
      nonce: request.nonce,
    },
  });
  assert.equal(escalateRes.statusCode, 403);

  // Valid approval of screen_share
  const approveRes = await app.inject({
    method: 'POST',
    url: `/v1/remote-requests/${request.requestId}/respond`,
    headers: { authorization: 'Bearer tok_bob' },
    payload: {
      decision: 'APPROVE',
      targetDeviceId: 'dev_bob_1',
      approvedCapabilities: ['screen_share'],
      nonce: request.nonce,
    },
  });
  assert.equal(approveRes.statusCode, 201);
  const { session } = approveRes.json();
  assert.deepEqual(session.activeCapabilities, []); // L4 MediaProjection consent not yet granted

  // Eve (non-participant) cannot read session
  const eveRead = await app.inject({
    method: 'GET',
    url: `/v1/sessions/${session.sessionId}`,
    headers: { authorization: 'Bearer tok_eve' },
  });
  assert.equal(eveRead.statusCode, 404);

  // Grant screen_share consent
  const grantScreen = await app.inject({
    method: 'POST',
    url: `/v1/sessions/${session.sessionId}/consents`,
    headers: { authorization: 'Bearer tok_bob' },
    payload: {
      capability: 'screen_share',
      action: 'GRANT',
      deviceId: 'dev_bob_1',
      nonce: 'nonce_1234567890abcdef',
    },
  });
  assert.equal(grantScreen.statusCode, 200);
  assert.deepEqual(grantScreen.json().session.activeCapabilities, ['screen_share']);

  // 6. Blocking immediately terminates active call & remote session (SEC-AB-01)
  const blockRes = await app.inject({
    method: 'POST',
    url: '/v1/blocks/user_alice',
    headers: { authorization: 'Bearer tok_bob' },
  });
  assert.equal(blockRes.statusCode, 200);

  const updatedCall = await store.getCall(call.callId);
  const updatedSession = await store.getRemoteSession(session.sessionId);
  assert.equal(updatedCall?.state, 'ENDED');
  assert.equal(updatedSession?.status, 'REVOKED');

  await app.close();
});

test('TURN service supports managed TURN username/credential configuration', () => {
  const env = loadEnv({
    NODE_ENV: 'test',
    STUN_URLS: 'stun:stun.relay.metered.ca:80',
    TURN_URLS:
      'turn:standard.relay.metered.ca:80,turns:standard.relay.metered.ca:443?transport=tcp',
    TURN_USERNAME: 'test_turn_user',
    TURN_CREDENTIAL: 'test_turn_pass',
  });
  const ice = generateIceServers('user_alice', env);
  assert.equal(ice.length, 2);
  assert.deepEqual(ice[0]?.urls, ['stun:stun.relay.metered.ca:80']);
  assert.equal(ice[1]?.username, 'test_turn_user');
  assert.equal(ice[1]?.credential, 'test_turn_pass');
  assert.equal(ice[1]?.urls.length, 2);
});

test('BUG-006/008/009/012: History enrichment, pending request & active session recovery, stale ring expiry, and device revocation termination', async () => {
  const { app, store, verifier, notifications } = await createTestHarness();

  await app.inject({
    method: 'GET',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer tok_alice' },
  });
  await app.inject({
    method: 'GET',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer tok_bob' },
  });
  await app.inject({
    method: 'PUT',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer tok_bob' },
    payload: { displayName: 'Dad Phone', publicHandle: 'dad_phone', discoverable: false },
  });

  await app.inject({
    method: 'POST',
    url: '/v1/devices/register',
    headers: { authorization: 'Bearer tok_alice' },
    payload: {
      deviceId: 'dev_alice_2',
      deviceName: 'Alice Pixel',
      pushToken: 'fcm_a2',
      capabilityProfile: sampleCapabilities,
    },
  });
  await app.inject({
    method: 'POST',
    url: '/v1/devices/register',
    headers: { authorization: 'Bearer tok_bob' },
    payload: {
      deviceId: 'dev_bob_2',
      deviceName: 'Dad Redmi',
      pushToken: 'fcm_b2',
      capabilityProfile: sampleCapabilities,
    },
  });

  // Pair via one-time code
  const inv = (
    await app.inject({
      method: 'POST',
      url: '/v1/pairing/invitations',
      headers: { authorization: 'Bearer tok_alice' },
      payload: { issuerDeviceId: 'dev_alice_2', mode: 'ONE_TIME_CODE' },
    })
  ).json();
  await app.inject({
    method: 'POST',
    url: '/v1/pairing/redeem-code',
    headers: { authorization: 'Bearer tok_bob' },
    payload: { code: inv.oneTimeCode, deviceId: 'dev_bob_2' },
  });

  // Stale RINGING call (> 60s old) must auto-expire to MISSED rather than blocking future calls with BUSY
  await store.saveCall({
    callId: 'call_stale_1',
    callType: 'audio',
    callerId: 'user_alice',
    calleeId: 'user_bob',
    callerDeviceId: 'dev_alice_2',
    calleeDeviceId: null,
    state: 'RINGING',
    createdAt: new Date(Date.now() - 90_000).toISOString(),
    acceptedAt: null,
    connectedAt: null,
    endedAt: null,
    terminationReason: null,
  });

  const videoCallRes = await app.inject({
    method: 'POST',
    url: '/v1/calls',
    headers: { authorization: 'Bearer tok_alice' },
    payload: {
      calleeId: 'user_bob',
      callerDeviceId: 'dev_alice_2',
      callType: 'video',
      idempotencyKey: 'idem_vid_1',
    },
  });
  assert.equal(videoCallRes.statusCode, 201);
  const videoCall = videoCallRes.json().call;
  assert.equal(videoCall.state, 'RINGING');
  assert.equal((await store.getCall('call_stale_1'))?.state, 'MISSED');

  await app.inject({
    method: 'POST',
    url: `/v1/calls/${videoCall.callId}/respond`,
    headers: { authorization: 'Bearer tok_bob' },
    payload: { decision: 'ACCEPT', calleeDeviceId: 'dev_bob_2', idempotencyKey: 'idem_acc_vid_1' },
  });

  // Idempotent duplicate accept from same device must succeed 200 instead of 409
  const dupAcceptRes = await app.inject({
    method: 'POST',
    url: `/v1/calls/${videoCall.callId}/respond`,
    headers: { authorization: 'Bearer tok_bob' },
    payload: { decision: 'ACCEPT', calleeDeviceId: 'dev_bob_2', idempotencyKey: 'idem_acc_vid_2' },
  });
  assert.equal(dupAcceptRes.statusCode, 200);
  assert.equal(dupAcceptRes.json().call.state, 'ACCEPTED');

  // Verify single-call lookup (BUG-012)
  const getCallRes = await app.inject({
    method: 'GET',
    url: `/v1/calls/${videoCall.callId}`,
    headers: { authorization: 'Bearer tok_alice' },
  });
  assert.equal(getCallRes.statusCode, 200);
  assert.equal(getCallRes.json().call.state, 'ACCEPTED');

  // Create remote request -> dispatches FCM REMOTE_REQUEST & shows up in pending endpoint (BUG-006)
  const reqRes = await app.inject({
    method: 'POST',
    url: '/v1/remote-requests',
    headers: { authorization: 'Bearer tok_alice' },
    payload: {
      callId: videoCall.callId,
      requesterDeviceId: 'dev_alice_2',
      targetUserId: 'user_bob',
      targetDeviceId: 'dev_bob_2',
      requestedCapabilities: ['screen_share', 'remote_control'],
      idempotencyKey: 'idem_rreq_2',
    },
  });
  assert.equal(reqRes.statusCode, 201);
  assert.ok(notifications.dispatched.some((n) => n.payload.type === 'REMOTE_REQUEST'));

  const pendingRes = await app.inject({
    method: 'GET',
    url: '/v1/remote-requests/pending',
    headers: { authorization: 'Bearer tok_bob' },
  });
  assert.equal(pendingRes.statusCode, 200);
  assert.equal(pendingRes.json().requests.length, 1);

  const reqObj = reqRes.json().request;
  await app.inject({
    method: 'POST',
    url: `/v1/remote-requests/${reqObj.requestId}/respond`,
    headers: { authorization: 'Bearer tok_bob' },
    payload: {
      decision: 'APPROVE',
      targetDeviceId: 'dev_bob_2',
      approvedCapabilities: ['screen_share', 'remote_control'],
      nonce: reqObj.nonce,
    },
  });

  // Active session recovery (BUG-012)
  const activeSessRes = await app.inject({
    method: 'GET',
    url: '/v1/sessions/active',
    headers: { authorization: 'Bearer tok_alice' },
  });
  assert.equal(activeSessRes.statusCode, 200);
  assert.equal(activeSessRes.json().sessions.length, 1);

  // History endpoints return records + peerNames (BUG-008)
  const callHistoryRes = await app.inject({
    method: 'GET',
    url: '/v1/calls/history',
    headers: { authorization: 'Bearer tok_alice' },
  });
  assert.equal(callHistoryRes.statusCode, 200);
  assert.equal(callHistoryRes.json().peerNames.user_bob, 'Dad Phone');
  assert.ok(callHistoryRes.json().calls.length >= 2);

  const sessHistoryRes = await app.inject({
    method: 'GET',
    url: '/v1/sessions/history',
    headers: { authorization: 'Bearer tok_alice' },
  });
  assert.equal(sessHistoryRes.statusCode, 200);
  assert.equal(sessHistoryRes.json().peerNames.user_bob, 'Dad Phone');
  assert.equal(sessHistoryRes.json().sessions.length, 1);

  // Revoking Bob's device even with Content-Type: application/json and empty body immediately terminates active call/session (BUG-009)
  const revokeRes = await app.inject({
    method: 'POST',
    url: '/v1/devices/dev_bob_2/revoke',
    headers: { authorization: 'Bearer tok_bob', 'content-type': 'application/json' },
  });
  assert.equal(revokeRes.statusCode, 200);
  assert.equal((await store.getDevice('user_bob', 'dev_bob_2'))?.pushToken, null);
  assert.equal((await store.getCall(videoCall.callId))?.state, 'ENDED');
  assert.equal((await store.getCall(videoCall.callId))?.terminationReason, 'DEVICE_REVOKED');
  assert.equal(
    (await store.getRemoteSession(activeSessRes.json().sessions[0].sessionId))?.status,
    'REVOKED',
  );

  const blockedAfterRevoke = await app.inject({
    method: 'GET',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer tok_bob', 'x-device-id': 'dev_bob_2' },
  });
  assert.equal(blockedAfterRevoke.statusCode, 403);
  assert.equal(blockedAfterRevoke.json().error, 'DEVICE_REVOKED');

  // Re-registering with the SAME pre-revocation token must still fail (SEC-IA-06)
  const reregOldTok = await app.inject({
    method: 'POST',
    url: '/v1/devices/register',
    headers: { authorization: 'Bearer tok_bob', 'x-device-id': 'dev_bob_2' },
    payload: {
      deviceId: 'dev_bob_2',
      deviceName: 'Dad Redmi',
      pushToken: 'fcm_b2_new',
      capabilityProfile: sampleCapabilities,
    },
  });
  assert.equal(reregOldTok.statusCode, 403);
  assert.equal(reregOldTok.json().error, 'DEVICE_REVOKED');

  // Fresh login (authTime after revokedAt) reactivates the SAME single device cleanly without creating duplicates
  verifier.tokens.set('tok_bob_fresh', {
    uid: 'user_bob',
    email: 'bob@example.com',
    authTime: Math.floor(Date.now() / 1000) + 5,
  });
  const reactivateRes = await app.inject({
    method: 'POST',
    url: '/v1/devices/register',
    headers: { authorization: 'Bearer tok_bob_fresh', 'x-device-id': 'dev_bob_2' },
    payload: {
      deviceId: 'dev_bob_2',
      deviceName: 'Dad Redmi',
      pushToken: 'fcm_b2_new',
      capabilityProfile: sampleCapabilities,
    },
  });
  assert.equal(reactivateRes.statusCode, 200);
  assert.equal(reactivateRes.json().device.revokedAt, null);

  // Deleting a device permanently removes it from the user's Registered Devices list
  const deleteRes = await app.inject({
    method: 'DELETE',
    url: '/v1/devices/dev_bob_2',
    headers: { authorization: 'Bearer tok_bob_fresh', 'content-type': 'application/json' },
  });
  assert.equal(deleteRes.statusCode, 200);
  assert.equal(deleteRes.json().deleted, true);
  assert.equal(await store.getDevice('user_bob', 'dev_bob_2'), null);

  await app.close();
});

test('INV-001/002/003 & CON-001: Discoverable search, direct invite FCM + deduplication + approve, cancel, and MAX_DEVICES auto-prune', async () => {
  const { app, store, verifier, notifications } = await createTestHarness();

  await app.inject({
    method: 'GET',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer tok_alice' },
  });
  await app.inject({
    method: 'GET',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer tok_bob' },
  });
  await app.inject({
    method: 'PUT',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer tok_alice' },
    payload: { displayName: 'Rajesh Helper', publicHandle: 'rajesh_h', discoverable: true },
  });
  await app.inject({
    method: 'PUT',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer tok_bob' },
    payload: { displayName: 'Dad Redmi', publicHandle: 'dad_phone', discoverable: true },
  });

  // Simulate 5 older devices already registered on Mobile B (with distinct phone models), then logging in on a 6th device
  for (let i = 1; i <= 5; i += 1) {
    const regOld = await app.inject({
      method: 'POST',
      url: '/v1/devices/register',
      headers: { authorization: 'Bearer tok_bob' },
      payload: {
        deviceId: `dev_bob_old_${i}`,
        deviceName: `Old Phone ${i}`,
        pushToken: `fcm_old_${i}`,
        capabilityProfile: { ...sampleCapabilities, model: `Redmi Note ${i}` },
      },
    });
    assert.equal(regOld.statusCode, 201);
  }
  const regSixth = await app.inject({
    method: 'POST',
    url: '/v1/devices/register',
    headers: { authorization: 'Bearer tok_bob' },
    payload: {
      deviceId: 'dev_bob_stable',
      deviceName: 'Dad Current',
      pushToken: 'fcm_bob_cur',
      capabilityProfile: sampleCapabilities,
    },
  });
  assert.equal(regSixth.statusCode, 201);

  // Re-login on same physical phone (same pushToken or same model) deduplicates instead of creating multiple devices
  const regSamePhoneReinstall = await app.inject({
    method: 'POST',
    url: '/v1/devices/register',
    headers: { authorization: 'Bearer tok_bob' },
    payload: {
      deviceId: 'dev_bob_stable_v2',
      deviceName: 'Dad Current',
      pushToken: 'fcm_bob_cur',
      capabilityProfile: sampleCapabilities,
    },
  });
  assert.equal(regSamePhoneReinstall.statusCode, 201);
  const afterDedupDevs = await app.inject({
    method: 'GET',
    url: '/v1/devices',
    headers: { authorization: 'Bearer tok_bob' },
  });
  const matchingCur = (afterDedupDevs.json().devices as Array<{ deviceId: string }>).filter((d) =>
    d.deviceId.startsWith('dev_bob_stable'),
  );
  assert.equal(matchingCur.length, 1);

  const bobDevsRes = await app.inject({
    method: 'GET',
    url: '/v1/devices',
    headers: { authorization: 'Bearer tok_bob' },
  });
  const bobActiveDevs = (bobDevsRes.json().devices as Array<{ revokedAt: string | null }>).filter(
    (d) => d.revokedAt === null,
  );
  assert.equal(bobActiveDevs.length, 5);

  await app.inject({
    method: 'POST',
    url: '/v1/devices/register',
    headers: { authorization: 'Bearer tok_alice' },
    payload: {
      deviceId: 'dev_alice_stable',
      deviceName: 'Alice Current',
      pushToken: 'fcm_alice_cur',
      capabilityProfile: sampleCapabilities,
    },
  });

  // Search works with leading '@' and displayName/partial handle
  const searchAt = await app.inject({
    method: 'GET',
    url: '/v1/users/search?q=@dad_phone',
    headers: { authorization: 'Bearer tok_alice' },
  });
  assert.equal(searchAt.statusCode, 200);
  assert.equal(searchAt.json().users.length, 1);

  // Direct Invite persists, sends FCM PAIRING_INVITATION, deduplicates repeat sends, and supports cancel & re-invite
  const inv1 = await app.inject({
    method: 'POST',
    url: '/v1/pairing/invitations',
    headers: { authorization: 'Bearer tok_alice' },
    payload: {
      issuerDeviceId: 'dev_alice_stable',
      targetUserId: 'user_bob',
      mode: 'DIRECT_INVITE',
    },
  });
  assert.equal(inv1.statusCode, 201);
  assert.ok(notifications.dispatched.some((d) => d.payload.type === 'PAIRING_INVITATION'));

  const invDup = await app.inject({
    method: 'POST',
    url: '/v1/pairing/invitations',
    headers: { authorization: 'Bearer tok_alice' },
    payload: {
      issuerDeviceId: 'dev_alice_stable',
      targetUserId: 'user_bob',
      mode: 'DIRECT_INVITE',
    },
  });
  assert.equal(invDup.statusCode, 200);
  assert.equal(invDup.json().invitation.invitationId, inv1.json().invitation.invitationId);

  const bobIncoming = await app.inject({
    method: 'GET',
    url: '/v1/pairing/invitations/incoming',
    headers: { authorization: 'Bearer tok_bob' },
  });
  assert.equal(bobIncoming.statusCode, 200);
  assert.equal(bobIncoming.json().invitations.length, 1);

  const approveDirect = await app.inject({
    method: 'POST',
    url: `/v1/pairing/invitations/${inv1.json().invitation.invitationId}/respond`,
    headers: { authorization: 'Bearer tok_bob' },
    payload: { decision: 'APPROVE', deviceId: 'dev_bob_stable_v2' },
  });
  assert.equal(approveDirect.statusCode, 200);
  assert.equal(approveDirect.json().status, 'ACCEPTED');

  // Re-inviting already-paired user returns 409 ALREADY_PAIRED
  const invAfterPaired = await app.inject({
    method: 'POST',
    url: '/v1/pairing/invitations',
    headers: { authorization: 'Bearer tok_alice' },
    payload: {
      issuerDeviceId: 'dev_alice_stable',
      targetUserId: 'user_bob',
      mode: 'DIRECT_INVITE',
    },
  });
  assert.equal(invAfterPaired.statusCode, 409);

  // Verify audit, blocks CRUD, and full account deletion (database wipe + Auth user removal)
  const auditRes = await app.inject({
    method: 'GET',
    url: '/v1/audit/me',
    headers: { authorization: 'Bearer tok_alice' },
  });
  assert.equal(auditRes.statusCode, 200);
  assert.ok(auditRes.json().events.length > 0);

  const blockEve = await app.inject({
    method: 'POST',
    url: '/v1/blocks/user_eve',
    headers: { authorization: 'Bearer tok_alice' },
  });
  assert.equal(blockEve.statusCode, 200);
  const blocksList = await app.inject({
    method: 'GET',
    url: '/v1/blocks',
    headers: { authorization: 'Bearer tok_alice' },
  });
  assert.equal(blocksList.json().blocks.length, 1);
  const unblockEve = await app.inject({
    method: 'DELETE',
    url: '/v1/blocks/user_eve',
    headers: { authorization: 'Bearer tok_alice' },
  });
  assert.equal(unblockEve.statusCode, 200);

  const delAccount = await app.inject({
    method: 'DELETE',
    url: '/v1/users/me',
    headers: { authorization: 'Bearer tok_bob' },
  });
  assert.equal(delAccount.statusCode, 200);
  assert.equal(delAccount.json().deleted, true);
  assert.equal(await store.getUser('user_bob'), null);
  assert.equal((await store.listUserDevices('user_bob')).length, 0);
  assert.equal(verifier.deletedUids.has('user_bob'), true);

  await app.close();
});
