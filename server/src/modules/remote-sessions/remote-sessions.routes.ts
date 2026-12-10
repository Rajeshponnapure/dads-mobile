import type { FastifyInstance } from 'fastify';
import { randomBytes, randomUUID } from 'node:crypto';
import type {
  ConsentRecord,
  RemoteAccessRequest,
  RemoteCapability,
  RemoteSessionRecord,
} from '@remote-assist/shared-types';
import {
  ConsentActionSchema,
  CreateRemoteRequestSchema,
  RespondRemoteRequestSchema,
} from '@remote-assist/validation';
import type { RouteDeps } from '../users/users-devices.routes.js';
import type { NotificationSender } from '../notifications/fcm.service.js';

const REQUEST_TTL_MS = 60_000;
const SESSION_TTL_MS = 60 * 60 * 1000;

export interface RemoteSessionDeps extends RouteDeps {
  notifications: NotificationSender;
}

export async function registerRemoteSessionRoutes(
  app: FastifyInstance,
  deps: RemoteSessionDeps,
): Promise<void> {
  const { store, audit, signaling, notifications, authenticate } = deps;

  app.post('/v1/remote-requests', { preHandler: authenticate as never }, async (req, reply) => {
    const parsed = CreateRemoteRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const requesterId = req.authUser!.uid;
    const { callId, requesterDeviceId, targetUserId, targetDeviceId, requestedCapabilities } =
      parsed.data;

    if (requesterId === targetUserId) {
      return reply
        .code(400)
        .send({ error: 'INVALID_TARGET', message: 'Cannot request assistance from yourself' });
    }

    // SEC-AC-01: Verify active relationship & no block
    const blocked = await store.isBlockedEitherWay(requesterId, targetUserId);
    const rel = await store.findActiveRelationship(requesterId, targetUserId);
    if (blocked || !rel) {
      return reply
        .code(403)
        .send({ error: 'NOT_AUTHORIZED', message: 'Trusted relationship required' });
    }

    const reqDevice = await store.getDevice(requesterId, requesterDeviceId);
    const targetDevice = await store.getDevice(targetUserId, targetDeviceId);
    if (
      !reqDevice ||
      reqDevice.revokedAt !== null ||
      !targetDevice ||
      targetDevice.revokedAt !== null
    ) {
      return reply.code(403).send({ error: 'INVALID_DEVICE', message: 'Device not active' });
    }

    const requester = await store.getUser(requesterId);
    const now = new Date();
    const request: RemoteAccessRequest = {
      requestId: `rreq_${randomUUID()}`,
      callId,
      requesterId,
      requesterDisplayName: requester?.displayName ?? 'User',
      requesterDeviceId,
      targetUserId,
      targetDeviceId,
      requestedCapabilities: Array.from(new Set(requestedCapabilities)),
      status: 'PENDING',
      nonce: randomBytes(16).toString('hex'),
      expiresAt: new Date(now.getTime() + REQUEST_TTL_MS).toISOString(),
      createdAt: now.toISOString(),
    };

    await store.saveRemoteRequest(request);
    await audit.record({
      actorId: requesterId,
      deviceId: requesterDeviceId,
      eventType: 'REMOTE_REQUEST_CREATED',
      metadata: {
        requestId: request.requestId,
        targetUserId,
        targetDeviceId,
        capabilities: request.requestedCapabilities.join(','),
      },
    });

    signaling.emitToUser(targetUserId, 'remote:request', { request });
    const targetDevices = await store.listUserDevices(targetUserId);
    const pushTokens = targetDevices
      .filter(
        (d) => d.revokedAt === null && typeof d.pushToken === 'string' && d.pushToken.length > 0,
      )
      .map((d) => d.pushToken as string);
    if (pushTokens.length > 0) {
      await notifications
        .sendToTokens(pushTokens, {
          type: 'REMOTE_REQUEST',
          requestId: request.requestId,
          ...(callId ? { callId } : {}),
          callerId: requesterId,
          callerDisplayName: request.requesterDisplayName,
          expiresAt: request.expiresAt,
        })
        .catch(() => undefined);
    }
    return reply.code(201).send({ request });
  });

  app.get('/v1/remote-requests/pending', { preHandler: authenticate as never }, async (req) => {
    const uid = req.authUser!.uid;
    const allPending = await store.listPendingRemoteRequestsForUser(uid);
    const now = Date.now();
    const activePending: RemoteAccessRequest[] = [];
    for (const item of allPending) {
      if (now > new Date(item.expiresAt).getTime()) {
        await store.saveRemoteRequest({ ...item, status: 'EXPIRED' });
      } else {
        activePending.push(item);
      }
    }
    return { requests: activePending };
  });

  app.post(
    '/v1/remote-requests/:id/respond',
    { preHandler: authenticate as never },
    async (req, reply) => {
      const parsed = RespondRemoteRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const uid = req.authUser!.uid;
      const { id } = req.params as { id: string };
      const request = await store.getRemoteRequest(id);

      // SEC-AC-03: Strict target user, target device, and nonce binding
      if (
        !request ||
        request.targetUserId !== uid ||
        request.targetDeviceId !== parsed.data.targetDeviceId
      ) {
        return reply.code(404).send({ error: 'NOT_FOUND', message: 'Remote request not found' });
      }
      if (request.nonce !== parsed.data.nonce) {
        await audit.record({
          actorId: uid,
          deviceId: parsed.data.targetDeviceId,
          eventType: 'SECURITY_VIOLATION',
          metadata: { reason: 'NONCE_MISMATCH', requestId: id },
        });
        return reply.code(403).send({ error: 'NONCE_MISMATCH', message: 'Invalid request nonce' });
      }
      if (request.status !== 'PENDING') {
        return reply
          .code(409)
          .send({ error: 'ALREADY_RESOLVED', message: `Request is ${request.status}` });
      }
      if (Date.now() > new Date(request.expiresAt).getTime()) {
        await store.saveRemoteRequest({ ...request, status: 'EXPIRED' });
        return reply.code(410).send({ error: 'EXPIRED', message: 'Request expired' });
      }

      if (parsed.data.decision === 'REJECT') {
        const rejected = { ...request, status: 'REJECTED' as const };
        await store.saveRemoteRequest(rejected);
        await audit.record({
          actorId: uid,
          deviceId: parsed.data.targetDeviceId,
          eventType: 'REMOTE_REQUEST_REJECTED',
          metadata: { requestId: id },
        });
        signaling.emitToUser(request.requesterId, 'remote:decision', {
          requestId: id,
          decision: 'REJECT',
        });
        return { request: rejected, session: null };
      }

      // SEC-AC-04: Reject capability escalation — approvedCapabilities must be a subset of requestedCapabilities
      const requestedSet = new Set(request.requestedCapabilities);
      const approvedCapabilities: RemoteCapability[] = Array.from(
        new Set(parsed.data.approvedCapabilities),
      );
      for (const cap of approvedCapabilities) {
        if (!requestedSet.has(cap)) {
          await audit.record({
            actorId: uid,
            deviceId: parsed.data.targetDeviceId,
            eventType: 'SECURITY_VIOLATION',
            metadata: { reason: 'CAPABILITY_ESCALATION', capability: cap, requestId: id },
          });
          return reply.code(403).send({
            error: 'ESCALATION_FORBIDDEN',
            message: 'Cannot approve unrequested capability',
          });
        }
      }
      if (approvedCapabilities.length === 0) {
        return reply.code(400).send({
          error: 'VALIDATION_ERROR',
          message: 'At least one capability required to approve',
        });
      }

      const now = new Date();
      const targetDev = await store.getDevice(request.targetUserId, request.targetDeviceId);
      const sessionExpiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
      const session: RemoteSessionRecord = {
        sessionId: `sess_${randomUUID()}`,
        callId: request.callId,
        requesterId: request.requesterId,
        requesterDeviceId: request.requesterDeviceId,
        targetUserId: request.targetUserId,
        targetDeviceId: request.targetDeviceId,
        ...(targetDev?.capabilityProfile.screenWidthPx
          ? { targetScreenWidthPx: targetDev.capabilityProfile.screenWidthPx }
          : {}),
        ...(targetDev?.capabilityProfile.screenHeightPx
          ? { targetScreenHeightPx: targetDev.capabilityProfile.screenHeightPx }
          : {}),
        approvedCapabilities,
        activeCapabilities: [], // L4 MediaProjection / L6 Control consent must still be granted separately!
        status: 'ACTIVE',
        startedAt: now.toISOString(),
        expiresAt: sessionExpiresAt,
        endedAt: null,
        terminationReason: null,
      };

      await store.saveRemoteRequest({ ...request, status: 'APPROVED' });
      await store.saveRemoteSession(session);
      await audit.record({
        actorId: uid,
        deviceId: parsed.data.targetDeviceId,
        sessionId: session.sessionId,
        eventType: 'REMOTE_REQUEST_APPROVED',
        metadata: { approvedCapabilities: approvedCapabilities.join(',') },
      });

      signaling.emitToUser(request.requesterId, 'remote:decision', {
        requestId: id,
        decision: 'APPROVE',
        session,
      });

      return reply.code(201).send({ request: { ...request, status: 'APPROVED' }, session });
    },
  );

  // L4 / L6 capability-specific consent grant or revoke
  app.post(
    '/v1/sessions/:id/consents',
    { preHandler: authenticate as never },
    async (req, reply) => {
      const parsed = ConsentActionSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const uid = req.authUser!.uid;
      const { id } = req.params as { id: string };
      const session = await store.getRemoteSession(id);

      // Only the device owner (targetUserId) on the bound targetDeviceId may grant or revoke consents
      if (
        !session ||
        session.targetUserId !== uid ||
        session.targetDeviceId !== parsed.data.deviceId
      ) {
        return reply.code(403).send({
          error: 'NOT_AUTHORIZED',
          message: 'Only target device owner may modify consent',
        });
      }
      if (session.status !== 'ACTIVE' || Date.now() > new Date(session.expiresAt).getTime()) {
        return reply
          .code(409)
          .send({ error: 'SESSION_INACTIVE', message: 'Session is no longer active' });
      }
      if (!session.approvedCapabilities.includes(parsed.data.capability)) {
        await audit.record({
          actorId: uid,
          deviceId: parsed.data.deviceId,
          sessionId: id,
          eventType: 'SECURITY_VIOLATION',
          metadata: { reason: 'UNAPPROVED_CAPABILITY_GRANT', capability: parsed.data.capability },
        });
        return reply
          .code(403)
          .send({ error: 'ESCALATION_FORBIDDEN', message: 'Capability not approved in session' });
      }

      const now = new Date().toISOString();
      const existingConsents = await store.listConsentsForSession(id);
      const activeSet = new Set(session.activeCapabilities);

      if (parsed.data.action === 'GRANT') {
        // F-06 rule: remote_control requires screen_share to be active
        if (parsed.data.capability === 'remote_control' && !activeSet.has('screen_share')) {
          return reply.code(409).send({
            error: 'SCREEN_SHARE_REQUIRED',
            message: 'Remote interaction cannot be enabled without active screen sharing',
          });
        }

        const consent: ConsentRecord = {
          consentId: `cns_${randomUUID()}`,
          sessionId: id,
          capability: parsed.data.capability,
          approverUserId: uid,
          approverDeviceId: parsed.data.deviceId,
          peerUserId: session.requesterId,
          peerDeviceId: session.requesterDeviceId,
          nonce: parsed.data.nonce,
          consentVersion: existingConsents.length + 1,
          grantedAt: now,
          expiresAt: session.expiresAt,
          revokedAt: null,
        };
        await store.saveConsentRecord(consent);
        activeSet.add(parsed.data.capability);
        const updatedSession = { ...session, activeCapabilities: Array.from(activeSet) };
        await store.saveRemoteSession(updatedSession);

        await audit.record({
          actorId: uid,
          deviceId: parsed.data.deviceId,
          sessionId: id,
          eventType: 'CONSENT_GRANTED',
          metadata: { capability: parsed.data.capability, consentId: consent.consentId },
        });

        signaling.emitToUser(session.requesterId, 'consent:grant', {
          sessionId: id,
          capability: parsed.data.capability,
          activeCapabilities: updatedSession.activeCapabilities,
        });

        return { session: updatedSession, consent };
      } else {
        // REVOKE
        for (const c of existingConsents) {
          if (c.capability === parsed.data.capability && c.revokedAt === null) {
            await store.saveConsentRecord({ ...c, revokedAt: now });
          }
        }
        activeSet.delete(parsed.data.capability);
        // F-06 failure rule: stopping screen_share automatically disables remote_control
        if (parsed.data.capability === 'screen_share') {
          activeSet.delete('remote_control');
          for (const c of existingConsents) {
            if (c.capability === 'remote_control' && c.revokedAt === null) {
              await store.saveConsentRecord({ ...c, revokedAt: now });
            }
          }
        }
        const updatedSession = { ...session, activeCapabilities: Array.from(activeSet) };
        await store.saveRemoteSession(updatedSession);

        await audit.record({
          actorId: uid,
          deviceId: parsed.data.deviceId,
          sessionId: id,
          eventType: 'CONSENT_REVOKED',
          metadata: { capability: parsed.data.capability },
        });

        signaling.emitToUser(session.requesterId, 'consent:revoke', {
          sessionId: id,
          capability: parsed.data.capability,
          activeCapabilities: updatedSession.activeCapabilities,
        });

        return { session: updatedSession };
      }
    },
  );

  app.post('/v1/sessions/:id/stop', { preHandler: authenticate as never }, async (req, reply) => {
    const uid = req.authUser!.uid;
    const { id } = req.params as { id: string };
    const session = await store.getRemoteSession(id);
    if (!session || (session.requesterId !== uid && session.targetUserId !== uid)) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Session not found' });
    }
    if (session.status !== 'ACTIVE') {
      return { session };
    }
    const now = new Date().toISOString();
    const updated: RemoteSessionRecord = {
      ...session,
      status: uid === session.targetUserId ? 'REVOKED' : 'ENDED',
      activeCapabilities: [],
      endedAt: now,
      terminationReason: uid === session.targetUserId ? 'OWNER_REVOKED' : 'REQUESTER_ENDED',
    };
    await store.saveRemoteSession(updated);
    await audit.record({
      actorId: uid,
      sessionId: id,
      eventType: 'SESSION_ENDED',
      metadata: { reason: updated.terminationReason ?? 'ENDED' },
    });

    const peerId = session.requesterId === uid ? session.targetUserId : session.requesterId;
    signaling.emitToUser(peerId, 'session:stop', {
      sessionId: id,
      reason: updated.terminationReason,
    });
    return { session: updated };
  });

  app.get('/v1/sessions/:id', { preHandler: authenticate as never }, async (req, reply) => {
    const uid = req.authUser!.uid;
    const { id } = req.params as { id: string };
    const session = await store.getRemoteSession(id);
    if (!session || (session.requesterId !== uid && session.targetUserId !== uid)) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Session not found' });
    }
    return { session };
  });

  app.get('/v1/sessions/active', { preHandler: authenticate as never }, async (req) => {
    const uid = req.authUser!.uid;
    const sessions = await store.listActiveSessionsForUser(uid);
    const now = Date.now();
    const active: RemoteSessionRecord[] = [];
    for (const s of sessions) {
      if (now > new Date(s.expiresAt).getTime()) {
        await store.saveRemoteSession({
          ...s,
          status: 'EXPIRED',
          activeCapabilities: [],
          endedAt: new Date(now).toISOString(),
          terminationReason: 'SESSION_EXPIRED',
        });
      } else {
        active.push(s);
      }
    }
    return { sessions: active };
  });

  app.get('/v1/sessions/history', { preHandler: authenticate as never }, async (req) => {
    const uid = req.authUser!.uid;
    const sessions = await store.listSessionHistoryForUser(uid, 50);
    const peerIds = Array.from(
      new Set(sessions.map((s) => (s.requesterId === uid ? s.targetUserId : s.requesterId))),
    );
    const peerNames: Record<string, string> = {};
    await Promise.all(
      peerIds.map(async (pid) => {
        const u = await store.getUser(pid);
        if (u) peerNames[pid] = u.displayName;
      }),
    );
    return { sessions, peerNames };
  });

  app.get('/v1/audit/me', { preHandler: authenticate as never }, async (req) => {
    const events = await store.listAuditEventsForUser(req.authUser!.uid, 100);
    return { events };
  });
}
