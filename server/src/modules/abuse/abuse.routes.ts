import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { CreateAbuseReportSchema } from '@remote-assist/validation';
import type { RouteDeps } from '../users/users-devices.routes.js';

export async function registerAbuseRoutes(app: FastifyInstance, deps: RouteDeps): Promise<void> {
  const { store, audit, signaling, authenticate } = deps;

  async function terminatePeerInteractions(
    userId: string,
    peerId: string,
    reason: string,
  ): Promise<void> {
    const now = new Date().toISOString();
    const rel = await store.findActiveRelationship(userId, peerId);
    if (rel) {
      await store.saveRelationship({ ...rel, status: 'BLOCKED', revokedAt: now });
    }
    const activeCalls = await store.listActiveCallsForUser(userId);
    for (const c of activeCalls) {
      if (c.callerId === peerId || c.calleeId === peerId) {
        await store.saveCall({ ...c, state: 'ENDED', endedAt: now, terminationReason: reason });
        signaling.emitToUser(peerId, 'call:ended', { callId: c.callId, reason });
        signaling.emitToUser(userId, 'call:ended', { callId: c.callId, reason });
      }
    }
    const activeSessions = await store.listActiveSessionsForUser(userId);
    for (const s of activeSessions) {
      if (s.requesterId === peerId || s.targetUserId === peerId) {
        await store.saveRemoteSession({
          ...s,
          status: 'REVOKED',
          activeCapabilities: [],
          endedAt: now,
          terminationReason: reason,
        });
        signaling.emitToUser(peerId, 'session:stop', { sessionId: s.sessionId, reason });
        signaling.emitToUser(userId, 'session:stop', { sessionId: s.sessionId, reason });
      }
    }
  }

  app.post(
    '/v1/blocks/:targetUserId',
    { preHandler: authenticate as never },
    async (req, reply) => {
      const uid = req.authUser!.uid;
      const { targetUserId } = req.params as { targetUserId: string };
      if (targetUserId === uid) {
        return reply.code(400).send({ error: 'INVALID_TARGET', message: 'Cannot block yourself' });
      }

      await store.saveBlock({
        blockId: `blk_${randomUUID()}`,
        blockerId: uid,
        blockedUserId: targetUserId,
        createdAt: new Date().toISOString(),
      });
      await terminatePeerInteractions(uid, targetUserId, 'USER_BLOCKED');
      await audit.record({ actorId: uid, eventType: 'USER_BLOCKED', metadata: { targetUserId } });

      return { blocked: true, targetUserId };
    },
  );

  app.delete('/v1/blocks/:targetUserId', { preHandler: authenticate as never }, async (req) => {
    const uid = req.authUser!.uid;
    const { targetUserId } = req.params as { targetUserId: string };
    await store.removeBlock(uid, targetUserId);
    return { unblocked: true, targetUserId };
  });

  app.get('/v1/blocks', { preHandler: authenticate as never }, async (req) => {
    const blocks = await store.listBlocksByUser(req.authUser!.uid);
    return { blocks };
  });

  app.post('/v1/reports', { preHandler: authenticate as never }, async (req, reply) => {
    const parsed = CreateAbuseReportSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const uid = req.authUser!.uid;
    const report = {
      reportId: `rep_${randomUUID()}`,
      reporterId: uid,
      reportedUserId: parsed.data.reportedUserId,
      category: parsed.data.category,
      description: parsed.data.description,
      sessionId: parsed.data.sessionId,
      callId: parsed.data.callId,
      status: 'OPEN' as const,
      createdAt: new Date().toISOString(),
    };
    await store.saveAbuseReport(report);

    if (parsed.data.alsoBlock) {
      await store.saveBlock({
        blockId: `blk_${randomUUID()}`,
        blockerId: uid,
        blockedUserId: parsed.data.reportedUserId,
        createdAt: report.createdAt,
      });
      await terminatePeerInteractions(uid, parsed.data.reportedUserId, 'ABUSE_REPORTED');
    }

    await audit.record({
      actorId: uid,
      sessionId: parsed.data.sessionId,
      eventType: 'ABUSE_REPORTED',
      metadata: { reportId: report.reportId, category: report.category },
    });

    return reply.code(201).send({ reportId: report.reportId, status: report.status });
  });
}
