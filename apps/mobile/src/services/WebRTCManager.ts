import {
  mediaDevices,
  MediaStream,
  RTCIceCandidate,
  RTCPeerConnection,
  RTCSessionDescription,
} from 'react-native-webrtc';
import type {
  ControlCommand,
  TurnIceServerConfig,
} from '@remote-assist/shared-types';
import {
  ControlCommandSchema,
  isCommandFresh,
} from '@remote-assist/validation';
import {
  AudioRoutingBridge,
  RemoteControlBridge,
} from '../native/NativeModules';
import type { SignalingClient } from './SignalingClient';

export interface MediaTelemetry {
  rttMs: number;
  packetLossPct: number;
  videoBitrateKbps: number;
  videoFps: number;
  audioInBytes: number;
  audioOutBytes: number;
  candidateType: 'direct' | 'relay' | 'unknown';
}

export type VideoQualityTier = 'HIGH_720P' | 'MEDIUM_540P' | 'LOW_360P';
export type RemoteVideoKind = 'camera' | 'screen' | 'none';

/**
 * Coordinates WebRTC voice (Opus), two-way camera video, MediaProjection screen sharing,
 * and authorized remote-control Data Channel with voice-first adaptive quality.
 */
export class WebRTCManager {
  private pc: RTCPeerConnection | null = null;
  private localAudioStream: MediaStream | null = null;
  private localCameraStream: MediaStream | null = null;
  private cameraSender: ReturnType<RTCPeerConnection['addTrack']> | null = null;
  private localScreenStream: MediaStream | null = null;
  private screenSender: ReturnType<RTCPeerConnection['addTrack']> | null = null;
  private remoteAudioTrack: {
    kind?: string;
    enabled?: boolean;
    id?: string;
  } | null = null;
  private remoteVideoStream: MediaStream | null = null;
  private controlChannel: ReturnType<
    RTCPeerConnection['createDataChannel']
  > | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private currentQualityTier: VideoQualityTier = 'HIGH_720P';
  private activeCallId: string | null = null;
  private activeSessionId: string | null = null;
  private controlConsentActive = false;
  private outgoingSeq = 0;
  private sessionClockOffsetMs: number | null = null;
  private isPolite = false;
  private makingOffer = false;
  private hasRemoteDescription = false;
  private offerChain: Promise<void> = Promise.resolve();
  private pendingOffer: { callId: string; sdp: string } | null = null;
  private pendingIceCandidates: Array<{
    callId?: string;
    candidate: string;
    sdpMid: string | null;
    sdpMLineIndex: number | null;
  }> = [];

  constructor(
    private readonly signaling: SignalingClient,
    private readonly callbacks: {
      onConnectionStateChange: (state: string) => void;
      onLocalCameraStream: (stream: MediaStream | null) => void;
      onRemoteStream: (stream: MediaStream | null) => void;
      onScreenShareEndedBySystem: () => void;
      onTelemetry: (telemetry: MediaTelemetry, tier: VideoQualityTier) => void;
      onControlCommandRejected: (reason: string) => void;
      onControlFeedback?: (ok: boolean, error?: string) => void;
    },
  ) {}

  hasRemoteAudioTrack(): boolean {
    return Boolean(this.remoteAudioTrack);
  }

  async initPeerConnection(
    callId: string,
    iceServers: TurnIceServerConfig[],
    withVideo = false,
    isInitiator = false,
  ): Promise<void> {
    // Preserve any remote offer/ICE packets that already arrived for this exact callId while setting up
    await this.cleanupAll(callId);
    this.activeCallId = callId;
    this.isPolite = !isInitiator;
    this.hasRemoteDescription = false;

    const validServers = iceServers
      .filter(s => Array.isArray(s.urls) && s.urls.length > 0)
      .map(s => ({
        urls: s.urls,
        ...(s.username ? { username: s.username } : {}),
        ...(s.credential ? { credential: s.credential } : {}),
      }));
    const pc = new RTCPeerConnection({
      iceServers:
        validServers.length > 0
          ? validServers
          : [{ urls: 'stun:stun.l.google.com:19302' }],
    });

    (
      pc as unknown as {
        onicecandidate: (e: { candidate: RTCIceCandidate | null }) => void;
      }
    ).onicecandidate = event => {
      if (event.candidate && this.activeCallId) {
        this.signaling.emit('rtc:ice-candidate', {
          callId: this.activeCallId,
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid ?? null,
          sdpMLineIndex: event.candidate.sdpMLineIndex ?? null,
        });
      }
    };

    (
      pc as unknown as { onconnectionstatechange: () => void }
    ).onconnectionstatechange = () => {
      const state =
        (pc as unknown as { connectionState?: string }).connectionState ??
        'unknown';
      this.callbacks.onConnectionStateChange(state);
    };

    (
      pc as unknown as {
        ontrack: (e: {
          track?: {
            kind?: string;
            id?: string;
            enabled?: boolean;
            onended?: () => void;
            onunmute?: () => void;
          };
          streams?: MediaStream[];
        }) => void;
      }
    ).ontrack = event => {
      const track = event.track;
      const incomingStream = event.streams?.[0];

      if (track?.kind === 'audio') {
        track.enabled = true;
        this.remoteAudioTrack = track;
        return;
      }

      if (track?.kind === 'video') {
        // Construct a fresh MediaStream carrying this video track so RTCView rebinds cleanly
        // even when streams[] is empty in Unified Plan renegotiations.
        const tracksToWrap = [track] as unknown as ConstructorParameters<
          typeof MediaStream
        >[0];
        const freshVideoStream = new MediaStream(tracksToWrap);
        this.remoteVideoStream = freshVideoStream;
        this.callbacks.onRemoteStream(freshVideoStream);

        track.onended = () => {
          if (this.remoteVideoStream === freshVideoStream) {
            this.remoteVideoStream = null;
            this.callbacks.onRemoteStream(null);
          }
        };
        track.onunmute = () => {
          this.callbacks.onRemoteStream(freshVideoStream);
        };
        return;
      }

      if (incomingStream) {
        this.remoteVideoStream = incomingStream;
        this.callbacks.onRemoteStream(incomingStream);
      }
    };

    (
      pc as unknown as {
        ondatachannel: (e: {
          channel: ReturnType<RTCPeerConnection['createDataChannel']> | null;
        }) => void;
      }
    ).ondatachannel = event => {
      const ch = event.channel;
      if (ch && ch.label === 'remote-control') {
        this.attachDataChannelListeners(ch);
      }
    };

    await AudioRoutingBridge.startCallAudio();
    const audioStream = await mediaDevices.getUserMedia({
      audio: true,
      video: false,
    });
    this.localAudioStream = audioStream;
    for (const track of audioStream.getAudioTracks()) {
      track.enabled = true;
      pc.addTrack(track, audioStream);
    }

    // Pre-create DataChannel on initiator so SCTP m=application is negotiated in Offer #1.
    // Control gestures remain fail-closed until session consent is explicitly granted.
    if (isInitiator) {
      const preChannel = pc.createDataChannel('remote-control', {
        ordered: true,
      });
      this.attachDataChannelListeners(preChannel);
    }

    if (withVideo) {
      await this.attachLocalCamera(pc, callId);
    }

    this.pc = pc;
    this.startTelemetryLoop();

    if (this.pendingOffer && this.pendingOffer.callId === callId) {
      const offer = this.pendingOffer;
      this.pendingOffer = null;
      await this.handleRemoteOffer(offer.callId, offer.sdp);
    }
    await this.flushPendingIceCandidates();
  }

  private async flushPendingIceCandidates(): Promise<void> {
    if (
      !this.pc ||
      !this.hasRemoteDescription ||
      this.pendingIceCandidates.length === 0
    ) {
      return;
    }
    const queued = [...this.pendingIceCandidates];
    this.pendingIceCandidates = [];
    for (const c of queued) {
      if (c.callId && this.activeCallId && c.callId !== this.activeCallId)
        continue;
      await this.pc
        .addIceCandidate(
          new RTCIceCandidate({
            candidate: c.candidate,
            sdpMid: c.sdpMid ?? undefined,
            sdpMLineIndex: c.sdpMLineIndex ?? undefined,
          }),
        )
        .catch(() => undefined);
    }
  }

  private async attachLocalCamera(
    pc: RTCPeerConnection,
    callId: string,
  ): Promise<boolean> {
    try {
      const camStream = await mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: 640,
          height: 480,
          frameRate: 24,
        },
      });
      const vTrack = camStream.getVideoTracks()[0];
      if (!vTrack) {
        camStream.release();
        return false;
      }
      this.localCameraStream = camStream;
      this.cameraSender = pc.addTrack(vTrack, camStream);
      this.callbacks.onLocalCameraStream(camStream);
      this.signaling.emit('rtc:media-meta', { callId, videoKind: 'camera' });
      return true;
    } catch {
      return false;
    }
  }

  async toggleCamera(enabled: boolean): Promise<boolean> {
    if (!this.pc || !this.activeCallId) return false;
    if (enabled) {
      if (this.localCameraStream) {
        for (const t of this.localCameraStream.getVideoTracks()) {
          t.enabled = true;
        }
        this.signaling.emit('rtc:media-meta', {
          callId: this.activeCallId,
          videoKind: this.localScreenStream ? 'screen' : 'camera',
        });
        return true;
      }
      const added = await this.attachLocalCamera(this.pc, this.activeCallId);
      if (added) {
        await this.createAndSendOffer(this.activeCallId);
      }
      return added;
    } else {
      if (this.localCameraStream) {
        for (const t of this.localCameraStream.getVideoTracks()) {
          t.enabled = false;
        }
      }
      this.signaling.emit('rtc:media-meta', {
        callId: this.activeCallId,
        videoKind: this.localScreenStream ? 'screen' : 'none',
      });
      return false;
    }
  }

  switchCamera(): void {
    const track = this.localCameraStream?.getVideoTracks()[0] as
      | (ReturnType<MediaStream['getVideoTracks']>[number] & {
          _switchCamera?: () => void;
        })
      | undefined;
    track?._switchCamera?.();
  }

  async createAndSendOffer(callId: string): Promise<void> {
    this.offerChain = this.offerChain
      .then(async () => {
        if (!this.pc || this.activeCallId !== callId) return;
        this.makingOffer = true;
        try {
          const offer = await this.pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true,
          });
          await this.pc.setLocalDescription(offer);
          this.signaling.emit('rtc:offer', {
            callId,
            sdp: offer.sdp,
            type: 'offer',
          });
        } finally {
          this.makingOffer = false;
        }
      })
      .catch(() => undefined);
    return this.offerChain;
  }

  async handleRemoteOffer(callId: string, sdp: string): Promise<void> {
    if (!this.pc) {
      this.pendingOffer = { callId, sdp };
      return;
    }
    const pcState =
      (this.pc as unknown as { signalingState?: string }).signalingState ??
      'stable';
    const offerCollision = this.makingOffer || pcState !== 'stable';
    if (offerCollision && !this.isPolite) {
      // Impolite peer discards colliding offer; polite peer applies implicit rollback cleanly
      return;
    }
    await this.pc.setRemoteDescription(
      new RTCSessionDescription({ type: 'offer', sdp }),
    );
    this.hasRemoteDescription = true;
    await this.flushPendingIceCandidates();
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    this.signaling.emit('rtc:answer', {
      callId,
      sdp: answer.sdp,
      type: 'answer',
    });
  }

  async handleRemoteAnswer(sdp: string): Promise<void> {
    if (!this.pc) return;
    await this.pc.setRemoteDescription(
      new RTCSessionDescription({ type: 'answer', sdp }),
    );
    this.hasRemoteDescription = true;
    await this.flushPendingIceCandidates();
  }

  async handleRemoteIceCandidate(
    candidate: string,
    sdpMid: string | null,
    sdpMLineIndex: number | null,
    callId?: string,
  ): Promise<void> {
    if (!this.pc || !this.hasRemoteDescription) {
      this.pendingIceCandidates.push({
        callId,
        candidate,
        sdpMid,
        sdpMLineIndex,
      });
      return;
    }
    await this.pc.addIceCandidate(
      new RTCIceCandidate({
        candidate,
        sdpMid: sdpMid ?? undefined,
        sdpMLineIndex: sdpMLineIndex ?? undefined,
      }),
    );
  }

  async triggerIceRestart(callId: string): Promise<void> {
    if (!this.pc) return;
    const offer = await this.pc.createOffer({ iceRestart: true });
    await this.pc.setLocalDescription(offer);
    this.signaling.emit('rtc:offer', {
      callId,
      sdp: offer.sdp,
      type: 'offer',
    });
  }

  setMuted(muted: boolean): void {
    if (!this.localAudioStream) return;
    for (const track of this.localAudioStream.getAudioTracks()) {
      track.enabled = !muted;
    }
  }

  /**
   * SCREEN-01 to SCREEN-03: Starts MediaProjection screen capture ONLY after L3+L4 consent.
   */
  async startScreenShare(
    callId: string,
    screenWidthPx?: number,
    screenHeightPx?: number,
  ): Promise<boolean> {
    if (!this.pc) return false;
    await this.stopScreenShare();

    // Pause camera sender during screen sharing so the remote peer receives the shared screen cleanly
    if (this.cameraSender && this.pc) {
      try {
        this.pc.removeTrack(this.cameraSender);
      } catch {
        // ignore
      }
      this.cameraSender = null;
    }

    const screenStream = await (
      mediaDevices.getDisplayMedia as () => Promise<MediaStream>
    )();
    const videoTrack = screenStream.getVideoTracks()[0];
    if (!videoTrack) {
      screenStream.release();
      return false;
    }

    (videoTrack as unknown as { onended: () => void }).onended = () => {
      this.stopScreenShare().catch(() => undefined);
      this.callbacks.onScreenShareEndedBySystem();
    };

    this.localScreenStream = screenStream;
    this.screenSender = this.pc.addTrack(videoTrack, screenStream);
    this.signaling.emit('rtc:media-meta', {
      callId,
      videoKind: 'screen',
      ...(screenWidthPx ? { screenWidthPx } : {}),
      ...(screenHeightPx ? { screenHeightPx } : {}),
    });
    await this.createAndSendOffer(callId);
    return true;
  }

  async stopScreenShare(renegotiate = false): Promise<void> {
    const hadScreen = Boolean(this.screenSender || this.localScreenStream);
    if (this.pc && this.screenSender) {
      try {
        this.pc.removeTrack(this.screenSender);
      } catch {
        // ignore
      }
      this.screenSender = null;
    }
    if (this.localScreenStream) {
      for (const track of this.localScreenStream.getTracks()) {
        track.stop();
      }
      this.localScreenStream.release();
      this.localScreenStream = null;
    }
    if (this.activeCallId && hadScreen) {
      this.signaling.emit('rtc:media-meta', {
        callId: this.activeCallId,
        videoKind: 'none',
      });
      if (renegotiate && this.pc) {
        await this.createAndSendOffer(this.activeCallId);
      }
    }
    await this.disableRemoteControl();
  }

  async openControlDataChannel(sessionId: string): Promise<void> {
    if (!this.pc || !this.activeCallId) return;
    this.activeSessionId = sessionId;
    this.outgoingSeq = 0;
    const readyState = (
      this.controlChannel as unknown as { readyState?: string } | null
    )?.readyState;
    if (
      this.controlChannel &&
      (readyState === 'open' || readyState === 'connecting')
    ) {
      return;
    }
    const ch = this.pc.createDataChannel('remote-control', { ordered: true });
    this.attachDataChannelListeners(ch);
    await this.createAndSendOffer(this.activeCallId);
  }

  setReceiverControlConsent(sessionId: string | null, enabled: boolean): void {
    this.activeSessionId = sessionId;
    this.controlConsentActive = enabled;
    this.sessionClockOffsetMs = null;
  }

  async disableRemoteControl(): Promise<void> {
    this.controlConsentActive = false;
    this.sessionClockOffsetMs = null;
  }

  sendControlGesture(
    sessionId: string,
    targetDeviceId: string,
    type: ControlCommand['type'],
    start: { x: number; y: number },
    end?: { x: number; y: number },
    durationMs?: number,
    scaleDirection?: 'in' | 'out',
  ): boolean {
    if (
      !this.controlChannel ||
      (this.controlChannel as unknown as { readyState?: string }).readyState !==
        'open'
    ) {
      this.callbacks.onControlFeedback?.(
        false,
        'Control channel is still connecting. Please wait a second.',
      );
      return false;
    }
    this.outgoingSeq += 1;
    const cmd: ControlCommand = {
      version: 1,
      sessionId,
      deviceId: targetDeviceId,
      seq: this.outgoingSeq,
      ts: Date.now(),
      type,
      start,
      ...(end ? { end } : {}),
      ...(durationMs !== undefined ? { durationMs } : {}),
      ...(scaleDirection ? { scaleDirection } : {}),
    };
    this.controlChannel.send(JSON.stringify(cmd));
    return true;
  }

  private attachDataChannelListeners(
    ch: NonNullable<typeof this.controlChannel>,
  ): void {
    this.controlChannel = ch;
    (ch as unknown as { onmessage: (e: { data: string }) => void }).onmessage =
      async event => {
        try {
          const raw = JSON.parse(event.data) as Record<string, unknown>;
          if (raw && raw.kind === 'control-ack') {
            this.callbacks.onControlFeedback?.(
              Boolean(raw.ok),
              typeof raw.error === 'string' ? raw.error : undefined,
            );
            return;
          }
          if (!this.controlConsentActive || !this.activeSessionId) {
            this.callbacks.onControlCommandRejected('CONSENT_INACTIVE');
            ch.send(
              JSON.stringify({
                kind: 'control-ack',
                ok: false,
                error: 'CONSENT_INACTIVE',
              }),
            );
            return;
          }
          const parsed = ControlCommandSchema.safeParse(raw);
          if (
            !parsed.success ||
            parsed.data.sessionId !== this.activeSessionId
          ) {
            this.callbacks.onControlCommandRejected(
              'SCHEMA_OR_SESSION_MISMATCH',
            );
            return;
          }
          const nowMs = Date.now();
          if (this.sessionClockOffsetMs === null) {
            const drift = nowMs - parsed.data.ts;
            if (Math.abs(drift) > 300_000) {
              this.callbacks.onControlCommandRejected('STALE_COMMAND');
              ch.send(
                JSON.stringify({
                  kind: 'control-ack',
                  seq: parsed.data.seq,
                  ok: false,
                  error: 'CLOCK_SKEW',
                }),
              );
              return;
            }
            this.sessionClockOffsetMs = drift;
          }
          if (
            !isCommandFresh(
              parsed.data.ts,
              nowMs - this.sessionClockOffsetMs,
              5000,
            )
          ) {
            this.callbacks.onControlCommandRejected('STALE_COMMAND');
            return;
          }
          await RemoteControlBridge.dispatchRemoteGesture(parsed.data);
          ch.send(
            JSON.stringify({
              kind: 'control-ack',
              seq: parsed.data.seq,
              ok: true,
            }),
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'DISPATCH_ERROR';
          this.callbacks.onControlCommandRejected(msg);
          try {
            ch.send(
              JSON.stringify({ kind: 'control-ack', ok: false, error: msg }),
            );
          } catch {
            // ignore
          }
        }
      };
  }

  private startTelemetryLoop(): void {
    if (this.statsTimer) clearInterval(this.statsTimer);
    this.statsTimer = setInterval(async () => {
      if (!this.pc) return;
      try {
        const stats = (await this.pc.getStats()) as unknown as Map<
          string,
          Record<string, unknown>
        >;
        let rttMs = 0;
        let packetLossPct = 0;
        let audioInBytes = 0;
        let audioOutBytes = 0;
        let candidateType: MediaTelemetry['candidateType'] = 'unknown';

        stats.forEach(report => {
          if (
            report.type === 'candidate-pair' &&
            report.state === 'succeeded'
          ) {
            if (typeof report.currentRoundTripTime === 'number') {
              rttMs = Math.round(report.currentRoundTripTime * 1000);
            }
          }
          if (
            report.type === 'remote-inbound-rtp' &&
            typeof report.fractionLost === 'number'
          ) {
            packetLossPct = Math.round(report.fractionLost * 100);
          }
          if (
            report.type === 'inbound-rtp' &&
            report.kind === 'audio' &&
            typeof report.bytesReceived === 'number'
          ) {
            audioInBytes = report.bytesReceived;
          }
          if (
            report.type === 'outbound-rtp' &&
            report.kind === 'audio' &&
            typeof report.bytesSent === 'number'
          ) {
            audioOutBytes = report.bytesSent;
          }
          if (
            report.type === 'local-candidate' &&
            typeof report.candidateType === 'string'
          ) {
            candidateType =
              report.candidateType === 'relay' ? 'relay' : 'direct';
          }
        });

        if (rttMs > 300 || packetLossPct > 5) {
          this.currentQualityTier =
            this.currentQualityTier === 'HIGH_720P'
              ? 'MEDIUM_540P'
              : 'LOW_360P';
        } else if (rttMs < 150 && packetLossPct < 2) {
          this.currentQualityTier = 'HIGH_720P';
        }

        const fps =
          this.currentQualityTier === 'HIGH_720P'
            ? 24
            : this.currentQualityTier === 'MEDIUM_540P'
              ? 15
              : 10;
        const bitrate =
          this.currentQualityTier === 'HIGH_720P'
            ? 1200
            : this.currentQualityTier === 'MEDIUM_540P'
              ? 650
              : 320;

        this.callbacks.onTelemetry(
          {
            rttMs,
            packetLossPct,
            videoBitrateKbps: bitrate,
            videoFps: fps,
            audioInBytes,
            audioOutBytes,
            candidateType,
          },
          this.currentQualityTier,
        );
      } catch {
        // ignore stats read errors during teardown
      }
    }, 3000);
  }

  async cleanupAll(preserveForCallId?: string): Promise<void> {
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    await this.stopScreenShare();
    if (this.localCameraStream) {
      for (const track of this.localCameraStream.getTracks()) {
        track.stop();
      }
      this.localCameraStream.release();
      this.localCameraStream = null;
      this.callbacks.onLocalCameraStream(null);
    }
    this.cameraSender = null;
    if (this.localAudioStream) {
      for (const track of this.localAudioStream.getTracks()) {
        track.stop();
      }
      this.localAudioStream.release();
      this.localAudioStream = null;
    }
    if (this.controlChannel) {
      try {
        this.controlChannel.close();
      } catch {
        // ignore
      }
      this.controlChannel = null;
    }
    this.remoteAudioTrack = null;
    if (this.remoteVideoStream) {
      this.remoteVideoStream = null;
      this.callbacks.onRemoteStream(null);
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        // ignore
      }
      this.pc = null;
    }
    this.activeCallId = null;
    this.activeSessionId = null;
    this.sessionClockOffsetMs = null;
    this.makingOffer = false;
    this.isPolite = false;
    this.hasRemoteDescription = false;
    if (!preserveForCallId || this.pendingOffer?.callId !== preserveForCallId) {
      this.pendingOffer = null;
    }
    this.pendingIceCandidates = preserveForCallId
      ? this.pendingIceCandidates.filter(
          c => !c.callId || c.callId === preserveForCallId,
        )
      : [];
    await AudioRoutingBridge.stopCallAudio().catch(() => undefined);
  }
}
