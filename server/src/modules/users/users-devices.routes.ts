import type { FastifyInstance } from 'fastify';
import type { DeviceRecord, PublicUserSummary, UserProfile } from '@remote-assist/shared-types';
import { RegisterDeviceSchema, UpdateProfileSchema } from '@remote-assist/validation';
import type { DataStore } from '../../store/data-store.js';
import type { AuditService } from '../audit/audit.service.js';
import type { AuthVerifier } from '../../plugins/auth.js';
import type { AppEnv } from '../../config/env.js';
import type { SignalingGateway } from '../signaling/signaling.gateway.js';

export interface RouteDeps {
  store: DataStore;
  audit: AuditService;
  verifier: AuthVerifier;
  env: AppEnv;
  signaling: SignalingGateway;
  authenticate: (req: never, reply: never) => Promise<void>;
}

export async function registerUserDeviceRoutes(
  app: FastifyInstance,
  deps: RouteDeps,
): Promise<void> {
  const { store, audit, verifier, env, signaling, authenticate } = deps;

  app.get('/v1/users/me', { preHandler: authenticate as never }, async (req) => {
    const uid = req.authUser!.uid;
    let user = await store.getUser(uid);
    if (!user) {
      user = {
        userId: uid,
        displayName: req.authUser!.email?.split('@')[0] ?? 'User',
        publicHandle: `user_${uid.slice(0, 8).toLowerCase()}`,
        discoverable: false,
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
        deletedAt: null,
      };
      await store.saveUser(user);
    }
    return { user };
  });

  app.put('/v1/users/me', { preHandler: authenticate as never }, async (req, reply) => {
    const parsed = UpdateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const uid = req.authUser!.uid;
    const existing = await store.getUser(uid);
    const updated: UserProfile = {
      userId: uid,
      displayName: parsed.data.displayName,
      publicHandle: parsed.data.publicHandle,
      discoverable: parsed.data.discoverable,
      status: existing?.status ?? 'ACTIVE',
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      deletedAt: existing?.deletedAt ?? null,
    };
    await store.saveUser(updated);
    return { user: updated };
  });

  // AUTH-06: Privacy-preserving user search (returns only PublicUserSummary, never email/deviceId)
  app.get('/v1/users/search', { preHandler: authenticate as never }, async (req, reply) => {
    const query = (req.query as { q?: string }).q ?? '';
    if (query.trim().length < 2 || query.trim().length > 64) {
      return reply
        .code(400)
        .send({ error: 'VALIDATION_ERROR', message: 'Query must be 2-64 chars' });
    }
    const uid = req.authUser!.uid;
    const matches = await store.searchDiscoverableUsers(query, uid);
    const visible: PublicUserSummary[] = [];
    for (const u of matches) {
      const blocked = await store.isBlockedEitherWay(uid, u.userId);
      if (!blocked) {
        visible.push({
          userId: u.userId,
          displayName: u.displayName,
          publicHandle: u.publicHandle,
        });
      }
    }
    return { users: visible };
  });

  app.post('/v1/devices/register', { preHandler: authenticate as never }, async (req, reply) => {
    const parsed = RegisterDeviceSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const uid = req.authUser!.uid;
    const existingDevices = await store.listUserDevices(uid);

    // Deduplicate same-device entries (same pushToken or exact hardware/model replacement with no active distinct token)
    const incomingPush = parsed.data.pushToken;
    for (const d of existingDevices) {
      if (d.deviceId === parsed.data.deviceId) continue;
      const samePush = Boolean(incomingPush && d.pushToken && d.pushToken === incomingPush);
      const samePhoneMetadata =
        d.manufacturer === parsed.data.capabilityProfile.manufacturer &&
        d.model === parsed.data.capabilityProfile.model &&
        d.androidVersion === parsed.data.capabilityProfile.androidVersion &&
        (d.revokedAt !== null || !d.pushToken || !incomingPush || d.pushToken === incomingPush);
      if (samePush || samePhoneMetadata) {
        await terminateDeviceAccess(uid, d.deviceId, new Date().toISOString());
        await store.deleteDevice(uid, d.deviceId);
      }
    }

    const remainingDevices = await store.listUserDevices(uid);
    const activeDevices = remainingDevices.filter((d) => d.revokedAt === null);
    const existing = remainingDevices.find((d) => d.deviceId === parsed.data.deviceId);

    if (existing?.revokedAt) {
      const revokedMs = Date.parse(existing.revokedAt);
      const tokenAuthMs = (req.authUser!.authTime ?? 0) * 1000;
      // Allow the account owner to re-activate their own phone only after a fresh login post-revocation
      if (!Number.isFinite(revokedMs) || tokenAuthMs <= revokedMs) {
        return reply.code(403).send({
          error: 'DEVICE_REVOKED',
          message: 'This device was revoked. Please sign out and sign back in to re-activate it.',
        });
      }
    }

    if (!existing && activeDevices.length >= env.MAX_DEVICES_PER_USER) {
      // Automatically retire oldest inactive device(s) matching oldest lastSeenAt so legitimate phone logins
      // are never deadlocked on home screen (CON-001 / CON-003).
      const sortedOldest = [...activeDevices].sort((a, b) =>
        a.lastSeenAt.localeCompare(b.lastSeenAt),
      );
      const toRetireCount = activeDevices.length - env.MAX_DEVICES_PER_USER + 1;
      const retireNow = new Date().toISOString();
      for (const stale of sortedOldest.slice(0, toRetireCount)) {
        await store.saveDevice({ ...stale, revokedAt: retireNow, pushToken: null });
        await terminateDeviceAccess(uid, stale.deviceId, retireNow);
        await audit.record({
          actorId: uid,
          deviceId: stale.deviceId,
          eventType: 'DEVICE_REVOKED',
          metadata: { reason: 'AUTO_PRUNED_DEVICE_LIMIT' },
        });
      }
    }

    const now = new Date().toISOString();
    const record: DeviceRecord = {
      deviceId: parsed.data.deviceId,
      userId: uid,
      platform: 'android',
      deviceName: parsed.data.deviceName,
      manufacturer: parsed.data.capabilityProfile.manufacturer,
      model: parsed.data.capabilityProfile.model,
      androidVersion: parsed.data.capabilityProfile.androidVersion,
      apiLevel: parsed.data.capabilityProfile.apiLevel,
      pushToken: parsed.data.pushToken,
      capabilityProfile: parsed.data.capabilityProfile,
      revokedAt: null,
      createdAt: existing?.createdAt ?? now,
      lastSeenAt: now,
    };
    await store.saveDevice(record);
    await audit.record({
      actorId: uid,
      deviceId: record.deviceId,
      eventType: 'DEVICE_REGISTERED',
      metadata: { model: record.model, apiLevel: record.apiLevel },
    });

    return reply.code(existing ? 200 : 201).send({ device: record });
  });

  app.get('/v1/devices', { preHandler: authenticate as never }, async (req) => {
    const devices = await store.listUserDevices(req.authUser!.uid);
    return { devices };
  });

  async function terminateDeviceAccess(uid: string, deviceId: string, now: string): Promise<void> {
    signaling.disconnectDevice(uid, deviceId);

    const activeCalls = await store.listActiveCallsForUser(uid);
    for (const c of activeCalls) {
      if (c.callerDeviceId === deviceId || c.calleeDeviceId === deviceId) {
        const updatedCall = {
          ...c,
          state: 'ENDED' as const,
          endedAt: now,
          terminationReason: 'DEVICE_REVOKED',
        };
        await store.saveCall(updatedCall);
        signaling.emitToUser(c.callerId, 'call:end', { call: updatedCall });
        signaling.emitToUser(c.calleeId, 'call:end', { call: updatedCall });
      }
    }

    const activeSessions = await store.listActiveSessionsForUser(uid);
    for (const s of activeSessions) {
      if (s.requesterDeviceId === deviceId || s.targetDeviceId === deviceId) {
        await store.saveRemoteSession({
          ...s,
          status: 'REVOKED',
          activeCapabilities: [],
          endedAt: now,
          terminationReason: 'DEVICE_REVOKED',
        });
        signaling.emitToUser(s.requesterId, 'session:stop', {
          sessionId: s.sessionId,
          reason: 'DEVICE_REVOKED',
        });
        signaling.emitToUser(s.targetUserId, 'session:stop', {
          sessionId: s.sessionId,
          reason: 'DEVICE_REVOKED',
        });
      }
    }
  }

  app.post(
    '/v1/devices/:deviceId/revoke',
    { preHandler: authenticate as never },
    async (req, reply) => {
      const uid = req.authUser!.uid;
      const { deviceId } = req.params as { deviceId: string };
      const device = await store.getDevice(uid, deviceId);
      if (!device) {
        return reply.code(404).send({ error: 'NOT_FOUND', message: 'Device not found' });
      }
      const now = new Date().toISOString();
      if (!device.revokedAt) {
        await store.saveDevice({ ...device, revokedAt: now, pushToken: null });
      }

      await terminateDeviceAccess(uid, deviceId, now);

      await audit.record({
        actorId: uid,
        deviceId,
        eventType: 'DEVICE_REVOKED',
      });

      return { revoked: true, deviceId };
    },
  );

  app.delete('/v1/devices/:deviceId', { preHandler: authenticate as never }, async (req, reply) => {
    const uid = req.authUser!.uid;
    const { deviceId } = req.params as { deviceId: string };
    const device = await store.getDevice(uid, deviceId);
    if (!device) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Device not found' });
    }
    const now = new Date().toISOString();
    await terminateDeviceAccess(uid, deviceId, now);
    await store.deleteDevice(uid, deviceId);

    await audit.record({
      actorId: uid,
      deviceId,
      eventType: 'DEVICE_DELETED',
    });

    return { deleted: true, deviceId };
  });

  // AUTH-04 / DATA-03: Account deletion with immediate session & token revocation
  app.delete('/v1/users/me', { preHandler: authenticate as never }, async (req, reply) => {
    const uid = req.authUser!.uid;
    // SEC-IA-05: Require fresh authentication within last 15 minutes for account deletion
    if (req.authUser!.authTime) {
      const ageSec = Math.floor(Date.now() / 1000) - req.authUser!.authTime;
      if (ageSec > 900) {
        return reply.code(403).send({
          error: 'REAUTH_REQUIRED',
          message: 'Please re-authenticate before deleting your account',
        });
      }
    }

    const now = new Date().toISOString();
    const activeCalls = await store.listActiveCallsForUser(uid);
    for (const c of activeCalls) {
      await store.saveCall({
        ...c,
        state: 'ENDED',
        endedAt: now,
        terminationReason: 'ACCOUNT_DELETED',
      });
      const peerId = c.callerId === uid ? c.calleeId : c.callerId;
      signaling.emitToUser(peerId, 'call:ended', { callId: c.callId, reason: 'ACCOUNT_DELETED' });
    }

    const activeSessions = await store.listActiveSessionsForUser(uid);
    for (const s of activeSessions) {
      await store.saveRemoteSession({
        ...s,
        status: 'REVOKED',
        activeCapabilities: [],
        endedAt: now,
        terminationReason: 'ACCOUNT_DELETED',
      });
      const peerId = s.requesterId === uid ? s.targetUserId : s.requesterId;
      signaling.emitToUser(peerId, 'session:stop', {
        sessionId: s.sessionId,
        reason: 'ACCOUNT_DELETED',
      });
    }

    await store.deleteUserAccountData(uid);
    // Permanently remove Firebase Auth account so email is freed immediately (not merely token-revoked)
    await verifier.deleteUser(uid).catch(async () => {
      await verifier.revokeRefreshTokens(uid).catch(() => undefined);
    });
    signaling.disconnectUser(uid);

    return { deleted: true };
  });
}
