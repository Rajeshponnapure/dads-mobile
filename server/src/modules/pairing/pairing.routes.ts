import type { FastifyInstance } from 'fastify';
import { createHmac, randomInt, randomUUID } from 'node:crypto';
import type { PairingInvitationSummary, TrustedRelationship } from '@remote-assist/shared-types';
import {
  CreatePairingInvitationSchema,
  RedeemPairingCodeSchema,
  RespondPairingInvitationSchema,
} from '@remote-assist/validation';
import type { RouteDeps } from '../users/users-devices.routes.js';
import type { NotificationSender } from '../notifications/fcm.service.js';
import type { StoredPairingInvitation } from '../../store/data-store.js';

export interface PairingRouteDeps extends RouteDeps {
  notifications?: NotificationSender;
}

const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PAIRING_TTL_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;

function generateCsprngCode(length = 8): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += PAIRING_ALPHABET[randomInt(0, PAIRING_ALPHABET.length)];
  }
  return code;
}

function hashPairingCode(code: string, secret: string): string {
  return createHmac('sha256', secret).update(code.toUpperCase()).digest('hex');
}

function toSummary(inv: StoredPairingInvitation): PairingInvitationSummary {
  return {
    invitationId: inv.invitationId,
    issuerId: inv.issuerId,
    issuerDisplayName: inv.issuerDisplayName,
    issuerDeviceName: inv.issuerDeviceName,
    targetUserId: inv.targetUserId,
    status: inv.status,
    expiresAt: inv.expiresAt,
    createdAt: inv.createdAt,
  };
}

export async function registerPairingRoutes(
  app: FastifyInstance,
  deps: PairingRouteDeps,
): Promise<void> {
  const { store, audit, env, signaling, notifications, authenticate } = deps;

  app.post('/v1/pairing/invitations', { preHandler: authenticate as never }, async (req, reply) => {
    const parsed = CreatePairingInvitationSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const uid = req.authUser!.uid;
    const issuer = await store.getUser(uid);
    const device = await store.getDevice(uid, parsed.data.issuerDeviceId);
    if (!device || device.revokedAt !== null) {
      return reply
        .code(403)
        .send({ error: 'INVALID_DEVICE', message: 'Device not registered or revoked' });
    }

    if (parsed.data.mode === 'DIRECT_INVITE' && parsed.data.targetUserId) {
      if (parsed.data.targetUserId === uid) {
        return reply
          .code(400)
          .send({ error: 'INVALID_TARGET', message: 'Cannot pair with yourself' });
      }
      const existingRel = await store.findActiveRelationship(uid, parsed.data.targetUserId);
      if (existingRel) {
        return reply
          .code(409)
          .send({ error: 'ALREADY_PAIRED', message: 'You are already paired with this user' });
      }
      const blocked = await store.isBlockedEitherWay(uid, parsed.data.targetUserId);
      if (blocked) {
        // SEC-PR-03: Uniform non-revealing response
        return reply.code(201).send({
          invitation: {
            invitationId: `inv_${randomUUID()}`,
            status: 'PENDING',
            expiresAt: new Date(Date.now() + PAIRING_TTL_MS).toISOString(),
          },
        });
      }

      // Deduplicate active pending invitation to the same target user and re-dispatch notifications
      const targetPending = await store.listPendingInvitationsForUser(parsed.data.targetUserId);
      const existingPending = targetPending.find(
        (p) => p.issuerId === uid && new Date(p.expiresAt).getTime() > Date.now(),
      );
      if (existingPending) {
        const summary = toSummary(existingPending);
        signaling.emitToUser(parsed.data.targetUserId, 'pairing:invitation', summary);
        if (notifications) {
          const targetDevs = await store.listUserDevices(parsed.data.targetUserId);
          const tokens = targetDevs
            .filter(
              (d) =>
                d.revokedAt === null && typeof d.pushToken === 'string' && d.pushToken.length > 0,
            )
            .map((d) => d.pushToken as string);
          if (tokens.length > 0) {
            await notifications
              .sendToTokens(tokens, {
                type: 'PAIRING_INVITATION',
                invitationId: summary.invitationId,
                callerId: uid,
                callerDisplayName: issuer?.displayName ?? 'User',
                expiresAt: summary.expiresAt,
              })
              .catch(() => undefined);
          }
        }
        return reply.code(200).send({ invitation: summary, deduplicated: true });
      }
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + PAIRING_TTL_MS).toISOString();
    let rawCode: string | null = null;
    let codeHash: string | null = null;

    if (parsed.data.mode === 'ONE_TIME_CODE') {
      rawCode = generateCsprngCode(8);
      codeHash = hashPairingCode(rawCode, env.PAIRING_HASH_SECRET);
    }

    const invitation: StoredPairingInvitation = {
      invitationId: `inv_${randomUUID()}`,
      issuerId: uid,
      issuerDisplayName: issuer?.displayName ?? 'User',
      issuerDeviceId: device.deviceId,
      issuerDeviceName: device.deviceName,
      targetUserId: parsed.data.targetUserId ?? null,
      mode: parsed.data.mode,
      codeHash,
      attempts: 0,
      maxAttempts: MAX_CODE_ATTEMPTS,
      status: 'PENDING',
      expiresAt,
      createdAt: now.toISOString(),
      consumedAt: null,
    };

    await store.savePairingInvitation(invitation);
    await audit.record({
      actorId: uid,
      deviceId: device.deviceId,
      eventType: 'PAIRING_CREATED',
      metadata: { mode: parsed.data.mode, invitationId: invitation.invitationId },
    });

    if (invitation.targetUserId) {
      const summary = toSummary(invitation);
      signaling.emitToUser(invitation.targetUserId, 'pairing:invitation', summary);
      if (notifications) {
        const targetDevs = await store.listUserDevices(invitation.targetUserId);
        const tokens = targetDevs
          .filter(
            (d) =>
              d.revokedAt === null && typeof d.pushToken === 'string' && d.pushToken.length > 0,
          )
          .map((d) => d.pushToken as string);
        if (tokens.length > 0) {
          await notifications
            .sendToTokens(tokens, {
              type: 'PAIRING_INVITATION',
              invitationId: summary.invitationId,
              callerId: uid,
              callerDisplayName: issuer?.displayName ?? 'User',
              expiresAt: summary.expiresAt,
            })
            .catch(() => undefined);
        }
      }
    }

    return reply.code(201).send({
      invitation: toSummary(invitation),
      ...(rawCode ? { oneTimeCode: rawCode } : {}),
    });
  });

  app.get(
    '/v1/pairing/invitations/incoming',
    { preHandler: authenticate as never },
    async (req) => {
      const pending = await store.listPendingInvitationsForUser(req.authUser!.uid);
      const nowMs = Date.now();
      const active = pending.filter((p) => new Date(p.expiresAt).getTime() > nowMs);
      return { invitations: active.map(toSummary) };
    },
  );

  app.post(
    '/v1/pairing/invitations/:id/cancel',
    { preHandler: authenticate as never },
    async (req, reply) => {
      const uid = req.authUser!.uid;
      const { id } = req.params as { id: string };
      const inv = await store.getPairingInvitation(id);
      if (!inv || inv.issuerId !== uid || inv.status !== 'PENDING') {
        return reply
          .code(404)
          .send({ error: 'NOT_FOUND', message: 'Pending invitation not found' });
      }
      const cancelled = {
        ...inv,
        status: 'EXPIRED' as const,
        consumedAt: new Date().toISOString(),
      };
      await store.savePairingInvitation(cancelled);
      if (inv.targetUserId) {
        signaling.emitToUser(inv.targetUserId, 'pairing:cancelled', { invitationId: id });
      }
      return { cancelled: true, invitationId: id };
    },
  );

  // SEC-PR-01 to SEC-PR-04: Redeem one-time code with expiry, single-use, attempt limit, anti-enumeration
  app.post('/v1/pairing/redeem-code', { preHandler: authenticate as never }, async (req, reply) => {
    const parsed = RedeemPairingCodeSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: 'PAIRING_FAILED', message: 'Invalid or expired pairing code' });
    }
    const uid = req.authUser!.uid;
    const device = await store.getDevice(uid, parsed.data.deviceId);
    if (!device || device.revokedAt !== null) {
      return reply
        .code(403)
        .send({ error: 'INVALID_DEVICE', message: 'Device not registered or revoked' });
    }

    const codeHash = hashPairingCode(parsed.data.code, env.PAIRING_HASH_SECRET);
    const inv = await store.findPairingByCodeHash(codeHash);

    // Uniform failure message to prevent code enumeration (SEC-PR-03)
    if (!inv || inv.status !== 'PENDING' || inv.issuerId === uid) {
      return reply
        .code(400)
        .send({ error: 'PAIRING_FAILED', message: 'Invalid or expired pairing code' });
    }

    if (Date.now() > new Date(inv.expiresAt).getTime()) {
      await store.savePairingInvitation({ ...inv, status: 'EXPIRED' });
      return reply
        .code(400)
        .send({ error: 'PAIRING_FAILED', message: 'Invalid or expired pairing code' });
    }

    if (inv.attempts >= inv.maxAttempts) {
      await store.savePairingInvitation({ ...inv, status: 'LOCKED' });
      await audit.record({
        actorId: uid,
        eventType: 'PAIRING_LOCKED',
        metadata: { invitationId: inv.invitationId },
      });
      return reply
        .code(400)
        .send({ error: 'PAIRING_FAILED', message: 'Invalid or expired pairing code' });
    }

    const blocked = await store.isBlockedEitherWay(uid, inv.issuerId);
    if (blocked) {
      return reply
        .code(400)
        .send({ error: 'PAIRING_FAILED', message: 'Invalid or expired pairing code' });
    }

    const now = new Date().toISOString();
    await store.savePairingInvitation({
      ...inv,
      targetUserId: uid,
      status: 'ACCEPTED',
      consumedAt: now,
    });

    const existingRel = await store.findActiveRelationship(inv.issuerId, uid);
    const relationship: TrustedRelationship = existingRel ?? {
      relationshipId: `rel_${randomUUID()}`,
      requesterId: inv.issuerId,
      recipientId: uid,
      status: 'ACTIVE',
      createdAt: now,
      revokedAt: null,
    };
    if (!existingRel) {
      await store.saveRelationship(relationship);
    }

    await audit.record({
      actorId: uid,
      deviceId: device.deviceId,
      eventType: 'PAIRING_ACCEPTED',
      metadata: { invitationId: inv.invitationId, relationshipId: relationship.relationshipId },
    });

    signaling.emitToUser(inv.issuerId, 'pairing:accepted', { relationship });
    return {
      relationship,
      issuer: {
        userId: inv.issuerId,
        displayName: inv.issuerDisplayName,
        deviceName: inv.issuerDeviceName,
      },
    };
  });

  app.post(
    '/v1/pairing/invitations/:id/respond',
    { preHandler: authenticate as never },
    async (req, reply) => {
      const parsed = RespondPairingInvitationSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const uid = req.authUser!.uid;
      const { id } = req.params as { id: string };
      const inv = await store.getPairingInvitation(id);

      if (!inv || inv.targetUserId !== uid || inv.status !== 'PENDING') {
        return reply.code(404).send({ error: 'NOT_FOUND', message: 'Invitation not available' });
      }

      if (Date.now() > new Date(inv.expiresAt).getTime()) {
        await store.savePairingInvitation({ ...inv, status: 'EXPIRED' });
        return reply.code(410).send({ error: 'EXPIRED', message: 'Invitation has expired' });
      }

      const now = new Date().toISOString();
      if (parsed.data.decision === 'REJECT') {
        await store.savePairingInvitation({ ...inv, status: 'REJECTED', consumedAt: now });
        await audit.record({
          actorId: uid,
          eventType: 'PAIRING_REJECTED',
          metadata: { invitationId: inv.invitationId },
        });
        return { status: 'REJECTED' };
      }

      await store.savePairingInvitation({ ...inv, status: 'ACCEPTED', consumedAt: now });
      const existingRel = await store.findActiveRelationship(inv.issuerId, uid);
      const relationship: TrustedRelationship = existingRel ?? {
        relationshipId: `rel_${randomUUID()}`,
        requesterId: inv.issuerId,
        recipientId: uid,
        status: 'ACTIVE',
        createdAt: now,
        revokedAt: null,
      };
      if (!existingRel) {
        await store.saveRelationship(relationship);
      }

      await audit.record({
        actorId: uid,
        deviceId: parsed.data.deviceId,
        eventType: 'PAIRING_ACCEPTED',
        metadata: { invitationId: inv.invitationId, relationshipId: relationship.relationshipId },
      });

      signaling.emitToUser(inv.issuerId, 'pairing:accepted', { relationship });
      return { status: 'ACCEPTED', relationship };
    },
  );

  app.get('/v1/relationships', { preHandler: authenticate as never }, async (req) => {
    const uid = req.authUser!.uid;
    const relationships = await store.listActiveRelationshipsForUser(uid);
    const enriched = await Promise.all(
      relationships.map(async (rel) => {
        const peerId = rel.requesterId === uid ? rel.recipientId : rel.requesterId;
        const peer = await store.getUser(peerId);
        return {
          ...rel,
          online: signaling.isUserOnline(peerId),
          peer: peer
            ? {
                userId: peer.userId,
                displayName: peer.displayName,
                publicHandle: peer.publicHandle,
              }
            : { userId: peerId, displayName: 'Unknown', publicHandle: 'unknown' },
        };
      }),
    );
    return { relationships: enriched };
  });

  // SEC-PR-05: Removing a relationship immediately terminates active calls and sessions
  app.delete('/v1/relationships/:id', { preHandler: authenticate as never }, async (req, reply) => {
    const uid = req.authUser!.uid;
    const { id } = req.params as { id: string };
    const rel = await store.getRelationship(id);
    if (!rel || (rel.requesterId !== uid && rel.recipientId !== uid)) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Relationship not found' });
    }

    const now = new Date().toISOString();
    await store.saveRelationship({ ...rel, status: 'REMOVED', revokedAt: now });

    const peerId = rel.requesterId === uid ? rel.recipientId : rel.requesterId;
    const activeCalls = await store.listActiveCallsForUser(uid);
    for (const c of activeCalls) {
      if (c.callerId === peerId || c.calleeId === peerId) {
        await store.saveCall({
          ...c,
          state: 'ENDED',
          endedAt: now,
          terminationReason: 'RELATIONSHIP_REMOVED',
        });
        signaling.emitToUser(peerId, 'call:ended', {
          callId: c.callId,
          reason: 'RELATIONSHIP_REMOVED',
        });
      }
    }
    const activeSessions = await store.listActiveSessionsForUser(uid);
    for (const s of activeSessions) {
      if (s.requesterId === peerId || s.targetUserId === peerId) {
        await store.saveRemoteSession({
          ...s,
          status: 'REVOKED',
          activeCapabilities: [],
          endedAt: now,
          terminationReason: 'RELATIONSHIP_REMOVED',
        });
        signaling.emitToUser(peerId, 'session:stop', {
          sessionId: s.sessionId,
          reason: 'RELATIONSHIP_REMOVED',
        });
      }
    }

    await audit.record({
      actorId: uid,
      eventType: 'RELATIONSHIP_REMOVED',
      metadata: { relationshipId: id, peerId },
    });

    return { removed: true };
  });
}
