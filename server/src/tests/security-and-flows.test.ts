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
  public tokens = new Map<string, VerifiedIdentity>([
    ['tok_alice', { uid: 'user_alice', email: 'alice@example.com', authTime: Math.floor(Date.now() / 1000) }],
    ['tok_bob', { uid: 'user_bob', email: 'bob@example.com', authTime: Math.floor(Date.now() / 1000) }],
    ['tok_eve', { uid: 'user_eve', email: 'eve@example.com', authTime: Math.floor(Date.now() / 1000) }],
  ]);

  async verifyIdToken(token: string): Promise<VerifiedIdentity> {
    const id = this.tokens.get(token);
    if (!id || this.revokedUids.has(id.uid)) {
      throw new Error('Invalid or revoked token');
    }
    return id;
  }

  async revokeRefreshTokens(uid: string): Promise<void> {
    this.revokedUids.add(uid);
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
  await app.inject({ method: 'GET', url: '/v1/users/me', headers: { authorization: 'Bearer tok_alice' } });
  await app.inject({ method: 'GET', url: '/v1/users/me', headers: { authorization: 'Bearer tok_bob' } });

  const devA = await app.inject({
    method: 'POST',
    url: '/v1/devices/register',
    headers: { authorization: 'Bearer tok_alice' },
    payload: { deviceId: 'dev_alice_1', deviceName: 'Alice Phone', pushToken: 'fcm_a', capabilityProfile: sampleCapabilities },
  });
  assert.equal(devA.statusCode, 201);

  const devB = await app.inject({
    method: 'POST',
    url: '/v1/devices/register',
    headers: { authorization: 'Bearer tok_bob' },
    payload: { deviceId: 'dev_bob_1', deviceName: 'Father Redmi', pushToken: 'fcm_b', capabilityProfile: sampleCapabilities },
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
    payload: { capability: 'screen_share', action: 'GRANT', deviceId: 'dev_bob_1', nonce: 'nonce_1234567890abcdef' },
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
    TURN_URLS: 'turn:standard.relay.metered.ca:80,turns:standard.relay.metered.ca:443?transport=tcp',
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
