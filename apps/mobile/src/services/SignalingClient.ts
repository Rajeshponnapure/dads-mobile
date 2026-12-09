import { io, type Socket } from 'socket.io-client';

export class SignalingClient {
  private socket: Socket | null = null;

  connect(
    signalingUrl: string,
    token: string,
    deviceId: string,
    handlers: {
      onConnect?: () => void;
      onDisconnect?: (reason: string) => void;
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
      onDeviceRevoked?: (payload: unknown) => void;
    },
  ): void {
    this.disconnect();
    const s = io(signalingUrl, {
      transports: ['websocket'],
      auth: { token, deviceId },
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    s.on('connect', () => handlers.onConnect?.());
    s.on('disconnect', (r) => handlers.onDisconnect?.(r));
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
