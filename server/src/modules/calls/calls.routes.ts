import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import {
  isValidCallTransition,
  type CallRecord,
  type CallState,
} from '@remote-assist/shared-types';
import { CreateCallSchema, EndCallSchema, RespondCallSchema } from '@remote-assist/validation';
import type { RouteDeps } from '../users/users-devices.routes.js';
import type { NotificationSender } from '../notifications/fcm.service.js';
import { generateIceServers } from '../turn/turn.service.js';

export interface CallRouteDeps extends RouteDeps {
  notifications: NotificationSender;
}

const RING_TIMEOUT_MS = 60_000;

export async function registerCallRoutes(app: FastifyInstance, deps: CallRouteDeps): Promise<void> {
  const { store, audit, env, signaling, notifications, authenticate } = deps;

  async function expireStaleRingingCalls(userId: string): Promise<CallRecord[]> {
    const active = await store.listActiveCallsForUser(userId);
    const stillActive: CallRecord[] = [];
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    for (const c of active) {
      const ageMs = nowMs - new Date(c.createdAt).getTime();
      if (c.state === 'RINGING' && ageMs > RING_TIMEOUT_MS) {
        const missed: CallRecord = {
          ...c,
          state: 'MISSED',
          endedAt: nowIso,
          terminationReason: 'RING_TIMEOUT',
        };
        await store.saveCall(missed);
        signaling.emitToUser(c.callerId, 'call:end', { call: missed });
        signaling.emitToUser(c.calleeId, 'call:end', { call: missed });
      } else {
        stillActive.push(c);
      }
    }
    return stillActive;
  }

  app.post('/v1/calls', { preHandler: authenticate as never }, async (req, reply) => {
    const parsed = CreateCallSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const callerId = req.authUser!.uid;
    const { calleeId, callerDeviceId, callType, idempotencyKey } = parsed.data;

    if (callerId === calleeId) {
      return reply.code(400).send({ error: 'INVALID_TARGET', message: 'Cannot call yourself' });
    }

    const existingIdempotent = await store.findCallByIdempotency(callerId, idempotencyKey);
    if (existingIdempotent) {
      return reply
        .code(200)
        .send({ call: existingIdempotent, iceServers: generateIceServers(callerId, env) });
    }

    const callerDevice = await store.getDevice(callerId, callerDeviceId);
    if (!callerDevice || callerDevice.revokedAt !== null) {
      return reply
        .code(403)
        .send({ error: 'INVALID_DEVICE', message: 'Caller device not registered or revoked' });
    }

    // SEC-AC-01: Verify active trusted relationship and no block
    const blocked = await store.isBlockedEitherWay(callerId, calleeId);
    const rel = await store.findActiveRelationship(callerId, calleeId);
    if (blocked || !rel) {
      return reply
        .code(403)
        .send({ error: 'NOT_AUTHORIZED', message: 'No active trusted relationship' });
    }

    const callee = await store.getUser(calleeId);
    if (!callee || callee.status === 'SUSPENDED' || callee.status === 'DELETED') {
      return reply.code(404).send({ error: 'UNREACHABLE', message: 'Recipient unavailable' });
    }
    const calleeDevicesAll = await store.listUserDevices(calleeId);
    if (!calleeDevicesAll.some((d) => d.revokedAt === null)) {
      return reply.code(404).send({
        error: 'UNREACHABLE',
        message: "Recipient has no active signed-in phone. Ask them to open Dad's Mobile.",
      });
    }

    // Busy check (expire any stale uncleaned RINGING calls older than 60s first)
    const calleeActive = await expireStaleRingingCalls(calleeId);
    if (calleeActive.length > 0) {
      const busyCall: CallRecord = {
        callId: `call_${randomUUID()}`,
        callType,
        callerId,
        calleeId,
        callerDeviceId,
        calleeDeviceId: null,
        state: 'BUSY',
        createdAt: new Date().toISOString(),
        acceptedAt: null,
        connectedAt: null,
        endedAt: new Date().toISOString(),
        terminationReason: 'CALLEE_BUSY',
      };
      await store.saveCall(busyCall);
      await store.saveCallIdempotency(callerId, idempotencyKey, busyCall.callId);
      return reply.code(201).send({ call: busyCall, iceServers: [] });
    }

    const now = new Date().toISOString();
    const call: CallRecord = {
      callId: `call_${randomUUID()}`,
      callType,
      callerId,
      calleeId,
      callerDeviceId,
      calleeDeviceId: null,
      state: 'RINGING',
      createdAt: now,
      acceptedAt: null,
      connectedAt: null,
      endedAt: null,
      terminationReason: null,
    };

    await store.saveCall(call);
    await store.saveCallIdempotency(callerId, idempotencyKey, call.callId);
    await audit.record({
      actorId: callerId,
      deviceId: callerDeviceId,
      eventType: 'CALL_INITIATED',
      metadata: { callId: call.callId, calleeId, callType },
    });

    const caller = await store.getUser(callerId);
    signaling.emitToUser(calleeId, 'call:invite', {
      call,
      callerDisplayName: caller?.displayName ?? 'Caller',
    });

    // Dispatch FCM high-priority incoming call notification to active callee devices
    const calleeDevices = await store.listUserDevices(calleeId);
    const pushTokens = calleeDevices
      .filter(
        (d) => d.revokedAt === null && typeof d.pushToken === 'string' && d.pushToken.length > 0,
      )
      .map((d) => d.pushToken as string);
    if (pushTokens.length > 0) {
      await notifications.sendToTokens(pushTokens, {
        type: 'INCOMING_CALL',
        callId: call.callId,
        callType,
        callerId,
        callerDisplayName: caller?.displayName ?? 'Caller',
        expiresAt: new Date(Date.now() + 45_000).toISOString(),
      });
    }

    return reply.code(201).send({ call, iceServers: generateIceServers(callerId, env) });
  });

  app.post('/v1/calls/:id/respond', { preHandler: authenticate as never }, async (req, reply) => {
    const parsed = RespondCallSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const uid = req.authUser!.uid;
    const { id } = req.params as { id: string };
    const call = await store.getCall(id);
    if (!call || call.calleeId !== uid) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Call not found' });
    }

    const device = await store.getDevice(uid, parsed.data.calleeDeviceId);
    if (!device || device.revokedAt !== null) {
      return reply
        .code(403)
        .send({ error: 'INVALID_DEVICE', message: 'Callee device revoked or unregistered' });
    }

    const targetState: CallState =
      parsed.data.decision === 'ACCEPT'
        ? 'ACCEPTED'
        : parsed.data.decision === 'BUSY'
          ? 'BUSY'
          : 'REJECTED';

    // Idempotent if this exact device already transitioned this call to the same state
    if (call.state === targetState && call.calleeDeviceId === parsed.data.calleeDeviceId) {
      return {
        call,
        iceServers: targetState === 'ACCEPTED' ? generateIceServers(uid, env) : [],
      };
    }

    // SEC-AC-05: Monotonic state transition check
    if (!isValidCallTransition(call.state, targetState)) {
      return reply.code(409).send({
        error: 'INVALID_STATE_TRANSITION',
        message: `Cannot transition call from ${call.state} to ${targetState}`,
      });
    }

    const now = new Date().toISOString();
    const updated: CallRecord = {
      ...call,
      calleeDeviceId: parsed.data.calleeDeviceId,
      state: targetState,
      acceptedAt: targetState === 'ACCEPTED' ? now : call.acceptedAt,
      endedAt: targetState === 'ACCEPTED' ? null : now,
      terminationReason: targetState === 'ACCEPTED' ? null : `CALLEE_${targetState}`,
    };

    await store.saveCall(updated);
    await audit.record({
      actorId: uid,
      deviceId: parsed.data.calleeDeviceId,
      eventType: targetState === 'ACCEPTED' ? 'CALL_ACCEPTED' : 'CALL_REJECTED',
      metadata: { callId: call.callId },
    });

    signaling.emitToUser(
      call.callerId,
      targetState === 'ACCEPTED' ? 'call:accept' : 'call:reject',
      {
        call: updated,
      },
    );
    signaling.emitToUser(
      call.calleeId,
      targetState === 'ACCEPTED' ? 'call:accept' : 'call:reject',
      {
        call: updated,
      },
    );

    // Ensure other devices or native ringers for callee stop immediately upon decision
    const calleeDevices = await store.listUserDevices(call.calleeId);
    const pushTokens = calleeDevices
      .filter(
        (d) => d.revokedAt === null && typeof d.pushToken === 'string' && d.pushToken.length > 0,
      )
      .map((d) => d.pushToken as string);
    if (pushTokens.length > 0) {
      await notifications
        .sendToTokens(pushTokens, { type: 'CALL_CANCELLED', callId: call.callId })
        .catch(() => undefined);
    }

    return {
      call: updated,
      iceServers: targetState === 'ACCEPTED' ? generateIceServers(uid, env) : [],
    };
  });

  app.post('/v1/calls/:id/end', { preHandler: authenticate as never }, async (req, reply) => {
    const parsed = EndCallSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }
    const uid = req.authUser!.uid;
    const { id } = req.params as { id: string };
    const call = await store.getCall(id);
    if (!call || (call.callerId !== uid && call.calleeId !== uid)) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Call not found' });
    }

    if (call.endedAt !== null) {
      // Idempotent end
      return { call };
    }

    const nextState: CallState =
      parsed.data.reason === 'TIMEOUT'
        ? call.state === 'RINGING'
          ? 'MISSED'
          : 'TIMED_OUT'
        : parsed.data.reason === 'NETWORK_FAILURE'
          ? 'FAILED'
          : 'ENDED';

    if (!isValidCallTransition(call.state, nextState)) {
      return reply
        .code(409)
        .send({ error: 'INVALID_STATE_TRANSITION', message: `Cannot end from ${call.state}` });
    }

    const now = new Date().toISOString();
    const updated: CallRecord = {
      ...call,
      state: nextState,
      endedAt: now,
      terminationReason: parsed.data.reason,
    };
    await store.saveCall(updated);

    // Ending a call also terminates any linked remote assistance sessions (E13)
    const activeSessions = await store.listActiveSessionsForUser(uid);
    for (const s of activeSessions) {
      if (s.callId === call.callId) {
        await store.saveRemoteSession({
          ...s,
          status: 'ENDED',
          activeCapabilities: [],
          endedAt: now,
          terminationReason: 'CALL_ENDED',
        });
        signaling.emitToUser(s.requesterId, 'session:stop', {
          sessionId: s.sessionId,
          reason: 'CALL_ENDED',
        });
        signaling.emitToUser(s.targetUserId, 'session:stop', {
          sessionId: s.sessionId,
          reason: 'CALL_ENDED',
        });
      }
    }

    await audit.record({
      actorId: uid,
      eventType: 'CALL_ENDED',
      metadata: { callId: call.callId, reason: parsed.data.reason },
    });

    const peerId = call.callerId === uid ? call.calleeId : call.callerId;
    signaling.emitToUser(peerId, 'call:end', { call: updated });

    // If caller cancelled while ringing, also send FCM CALL_CANCELLED so native ringtone stops
    if (call.state === 'RINGING' && uid === call.callerId) {
      const calleeDevices = await store.listUserDevices(call.calleeId);
      const pushTokens = calleeDevices
        .filter(
          (d) => d.revokedAt === null && typeof d.pushToken === 'string' && d.pushToken.length > 0,
        )
        .map((d) => d.pushToken as string);
      if (pushTokens.length > 0) {
        await notifications
          .sendToTokens(pushTokens, { type: 'CALL_CANCELLED', callId: call.callId })
          .catch(() => undefined);
      }
    }

    return { call: updated };
  });

  app.get('/v1/calls/history', { preHandler: authenticate as never }, async (req) => {
    const uid = req.authUser!.uid;
    const calls = await store.listCallHistoryForUser(uid, 50);
    const peerIds = Array.from(
      new Set(calls.map((c) => (c.callerId === uid ? c.calleeId : c.callerId))),
    );
    const peerNames: Record<string, string> = {};
    await Promise.all(
      peerIds.map(async (pid) => {
        const u = await store.getUser(pid);
        if (u) peerNames[pid] = u.displayName;
      }),
    );
    return { calls, peerNames };
  });

  app.get('/v1/calls/active', { preHandler: authenticate as never }, async (req) => {
    const calls = await expireStaleRingingCalls(req.authUser!.uid);
    return {
      calls,
      iceServers: calls.length > 0 ? generateIceServers(req.authUser!.uid, env) : [],
    };
  });

  app.get('/v1/calls/:id', { preHandler: authenticate as never }, async (req, reply) => {
    const uid = req.authUser!.uid;
    const { id } = req.params as { id: string };
    const call = await store.getCall(id);
    if (!call || (call.callerId !== uid && call.calleeId !== uid)) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: 'Call not found' });
    }
    return {
      call,
      iceServers: call.endedAt === null ? generateIceServers(uid, env) : [],
    };
  });
}
