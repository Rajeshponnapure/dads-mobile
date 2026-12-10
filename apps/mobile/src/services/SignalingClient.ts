import { io, type Socket } from 'socket.io-client';

export class SignalingClient {
  private socket: Socket | null = null;

  connect(
    signalingUrl: string,
    getToken: (forceRefresh?: boolean) => Promise<string | null>,
    deviceId: string,
    handlers: {
      onConnect?: () => void;
      onDisconnect?: (reason: string) => void;
      onConnectError?: (message: string) => void;
      onReconnectAttempt?: (attempt: number) => void;
      onCallInvite?: (payload: unknown) => void;
      onCallAccept?: (payload: unknown) => void;
      onCallReject?: (payload: unknown) => void;
      onCallEnd?: (payload: unknown) => void;
      onRtcOffer?: (payload: unknown) => void;
      onRtcAnswer?: (payload: unknown) => void;
      onRtcIceCandidate?: (payload: unknown) => void;
      onRtcMediaMeta?: (payload: unknown) => void;
      onPresenceUpdate?: (payload: unknown) => void;
      onRemoteRequest?: (payload: unknown) => void;
      onRemoteDecision?: (payload: unknown) => void;
      onConsentGrant?: (payload: unknown) => void;
      onConsentRevoke?: (payload: unknown) => void;
      onSessionStop?: (payload: unknown) => void;
      onPairingInvitation?: (payload: unknown) => void;
      onPairingAccepted?: (payload: unknown) => void;
      onPairingCancelled?: (payload: unknown) => void;
      onDeviceRevoked?: (payload: unknown) => void;
    },
  ): void {
    this.disconnect();
    let forceNextRefresh = false;
    const s = io(signalingUrl, {
      transports: ['websocket', 'polling'],
      auth: (cb) => {
        getToken(forceNextRefresh)
          .then((freshToken) => {
            forceNextRefresh = false;
            cb({ token: freshToken ?? '', deviceId });
          })
          .catch(() => cb({ token: '', deviceId }));
      },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      timeout: 20000,
    });

    s.on('connect', () => {
      forceNextRefresh = false;
      handlers.onConnect?.();
    });
    s.on('disconnect', (r) => handlers.onDisconnect?.(r));
    s.on('connect_error', (err) => {
      forceNextRefresh = true;
      handlers.onConnectError?.(err?.message ?? 'CONNECT_ERROR');
    });
    s.io.on('reconnect_attempt', (attempt) => {
      handlers.onReconnectAttempt?.(attempt);
    });
    s.on('call:invite', (p) => handlers.onCallInvite?.(p));
    s.on('call:accept', (p) => handlers.onCallAccept?.(p));
    s.on('call:reject', (p) => handlers.onCallReject?.(p));
    s.on('call:end', (p) => handlers.onCallEnd?.(p));
    s.on('rtc:offer', (p) => handlers.onRtcOffer?.(p));
    s.on('rtc:answer', (p) => handlers.onRtcAnswer?.(p));
    s.on('rtc:ice-candidate', (p) => handlers.onRtcIceCandidate?.(p));
    s.on('rtc:media-meta', (p) => handlers.onRtcMediaMeta?.(p));
    s.on('presence:update', (p) => handlers.onPresenceUpdate?.(p));
    s.on('remote:request', (p) => handlers.onRemoteRequest?.(p));
    s.on('remote:decision', (p) => handlers.onRemoteDecision?.(p));
    s.on('consent:grant', (p) => handlers.onConsentGrant?.(p));
    s.on('consent:revoke', (p) => handlers.onConsentRevoke?.(p));
    s.on('session:stop', (p) => handlers.onSessionStop?.(p));
    s.on('pairing:invitation', (p) => handlers.onPairingInvitation?.(p));
    s.on('pairing:accepted', (p) => handlers.onPairingAccepted?.(p));
    s.on('pairing:cancelled', (p) => handlers.onPairingCancelled?.(p));
    s.on('device:revoked', (p) => handlers.onDeviceRevoked?.(p));

    this.socket = s;
  }

  emit(event: string, payload: unknown): void {
    this.socket?.emit(event, payload);
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
  }
}
