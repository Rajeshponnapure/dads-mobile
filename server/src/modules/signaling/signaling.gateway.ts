import { Server as SocketIOServer, type Socket } from 'socket.io';
import type { Server as HttpServer } from 'node:http';
import {
  SignalingIceCandidateSchema,
  SignalingMediaMetaSchema,
  SignalingSdpSchema,
} from '@remote-assist/validation';
import type { AuthVerifier } from '../../plugins/auth.js';
import type { DataStore } from '../../store/data-store.js';

interface SocketMeta {
  userId: string;
  deviceId: string;
}

const MAX_CONNECTIONS_PER_USER = 5;

export class SignalingGateway {
  private io: SocketIOServer | null = null;
  private userSockets = new Map<string, Set<Socket>>();

  constructor(
    private readonly verifier: AuthVerifier,
    private readonly store: DataStore,
    private readonly corsOrigin: string,
  ) {}

  attach(httpServer: HttpServer): SocketIOServer {
    const io = new SocketIOServer(httpServer, {
      cors: { origin: this.corsOrigin === '*' ? true : this.corsOrigin },
      maxHttpBufferSize: 64 * 1024, // 64KB cap (SEC-SG-02)
    });

    // SEC-SG-01: Authenticate every Socket.IO handshake
    io.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth?.token;
        const deviceId = socket.handshake.auth?.deviceId;
        if (typeof token !== 'string' || typeof deviceId !== 'string' || !deviceId) {
          return next(new Error('UNAUTHORIZED'));
        }
        const identity = await this.verifier.verifyIdToken(token);
        const user = await this.store.getUser(identity.uid);
        if (user && (user.status === 'SUSPENDED' || user.status === 'DELETED')) {
          return next(new Error('ACCOUNT_DISABLED'));
        }
        const device = await this.store.getDevice(identity.uid, deviceId);
        if (device && device.revokedAt !== null) {
          return next(new Error('DEVICE_REVOKED'));
        }

        const existing = this.userSockets.get(identity.uid);
        if (existing && existing.size >= MAX_CONNECTIONS_PER_USER) {
          return next(new Error('CONNECTION_LIMIT_EXCEEDED'));
        }

        (socket.data as SocketMeta) = { userId: identity.uid, deviceId };
        return next();
      } catch {
        return next(new Error('UNAUTHORIZED'));
      }
    });

    io.on('connection', (socket) => {
      const meta = socket.data as SocketMeta;
      let set = this.userSockets.get(meta.userId);
      const wasOffline = !set || set.size === 0;
      if (!set) {
        set = new Set<Socket>();
        this.userSockets.set(meta.userId, set);
      }
      set.add(socket);

      if (wasOffline) {
        this.broadcastPresence(meta.userId, true).catch(() => undefined);
      }

      // SEC-TM-04 / SEC-SG-02: Validate SDP routing to call participants only
      socket.on('rtc:offer', async (payload: unknown) => {
        const parsed = SignalingSdpSchema.safeParse(payload);
        if (!parsed.success || parsed.data.type !== 'offer') return;
        const call = await this.store.getCall(parsed.data.callId);
        if (!call || (call.callerId !== meta.userId && call.calleeId !== meta.userId)) return;
        if (call.endedAt !== null) return;
        const peerId = call.callerId === meta.userId ? call.calleeId : call.callerId;
        this.emitToUser(peerId, 'rtc:offer', {
          callId: call.callId,
          fromUserId: meta.userId,
          sdp: parsed.data.sdp,
          type: 'offer',
        });
      });

      socket.on('rtc:answer', async (payload: unknown) => {
        const parsed = SignalingSdpSchema.safeParse(payload);
        if (!parsed.success || parsed.data.type !== 'answer') return;
        const call = await this.store.getCall(parsed.data.callId);
        if (!call || (call.callerId !== meta.userId && call.calleeId !== meta.userId)) return;
        if (call.endedAt !== null) return;
        const peerId = call.callerId === meta.userId ? call.calleeId : call.callerId;
        this.emitToUser(peerId, 'rtc:answer', {
          callId: call.callId,
          fromUserId: meta.userId,
          sdp: parsed.data.sdp,
          type: 'answer',
        });
      });

      socket.on('rtc:ice-candidate', async (payload: unknown) => {
        const parsed = SignalingIceCandidateSchema.safeParse(payload);
        if (!parsed.success) return;
        const call = await this.store.getCall(parsed.data.callId);
        if (!call || (call.callerId !== meta.userId && call.calleeId !== meta.userId)) return;
        if (call.endedAt !== null) return;
        const peerId = call.callerId === meta.userId ? call.calleeId : call.callerId;
        this.emitToUser(peerId, 'rtc:ice-candidate', {
          callId: call.callId,
          fromUserId: meta.userId,
          candidate: parsed.data.candidate,
          sdpMid: parsed.data.sdpMid,
          sdpMLineIndex: parsed.data.sdpMLineIndex,
        });
      });

      socket.on('rtc:media-meta', async (payload: unknown) => {
        const parsed = SignalingMediaMetaSchema.safeParse(payload);
        if (!parsed.success) return;
        const call = await this.store.getCall(parsed.data.callId);
        if (!call || (call.callerId !== meta.userId && call.calleeId !== meta.userId)) return;
        if (call.endedAt !== null) return;
        const peerId = call.callerId === meta.userId ? call.calleeId : call.callerId;
        this.emitToUser(peerId, 'rtc:media-meta', {
          callId: call.callId,
          fromUserId: meta.userId,
          videoKind: parsed.data.videoKind,
          ...(parsed.data.screenWidthPx ? { screenWidthPx: parsed.data.screenWidthPx } : {}),
          ...(parsed.data.screenHeightPx ? { screenHeightPx: parsed.data.screenHeightPx } : {}),
        });
      });

      socket.on('disconnect', () => {
        const current = this.userSockets.get(meta.userId);
        if (current) {
          current.delete(socket);
          if (current.size === 0) {
            this.userSockets.delete(meta.userId);
            this.broadcastPresence(meta.userId, false).catch(() => undefined);
          }
        }
      });
    });

    this.io = io;
    return io;
  }

  isUserOnline(userId: string): boolean {
    const sockets = this.userSockets.get(userId);
    return Boolean(sockets && sockets.size > 0);
  }

  private async broadcastPresence(userId: string, online: boolean): Promise<void> {
    const rels = await this.store.listActiveRelationshipsForUser(userId);
    for (const rel of rels) {
      const peerId = rel.requesterId === userId ? rel.recipientId : rel.requesterId;
      this.emitToUser(peerId, 'presence:update', { userId, online });
    }
  }

  emitToUser(userId: string, event: string, data: unknown): void {
    const sockets = this.userSockets.get(userId);
    if (!sockets) return;
    for (const s of sockets) {
      s.emit(event, data);
    }
  }

  disconnectDevice(userId: string, deviceId: string): void {
    const sockets = this.userSockets.get(userId);
    if (!sockets) return;
    for (const s of sockets) {
      if ((s.data as SocketMeta).deviceId === deviceId) {
        s.emit('device:revoked', { deviceId, reason: 'DEVICE_REVOKED' });
        sockets.delete(s);
        setTimeout(() => s.disconnect(true), 80);
      }
    }
    if (sockets.size === 0) {
      this.userSockets.delete(userId);
      this.broadcastPresence(userId, false).catch(() => undefined);
    }
  }

  disconnectUser(userId: string): void {
    const sockets = this.userSockets.get(userId);
    if (!sockets) return;
    for (const s of sockets) {
      s.disconnect(true);
    }
    this.userSockets.delete(userId);
  }
}
