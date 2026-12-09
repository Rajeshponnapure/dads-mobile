import {
  mediaDevices,
  MediaStream,
  RTCIceCandidate,
  RTCPeerConnection,
  RTCSessionDescription,
} from 'react-native-webrtc';
import type { ControlCommand, TurnIceServerConfig } from '@remote-assist/shared-types';
import { ControlCommandSchema, isCommandFresh } from '@remote-assist/validation';
import { AudioRoutingBridge, RemoteControlBridge } from '../native/NativeModules';
import type { SignalingClient } from './SignalingClient';

export interface MediaTelemetry {
  rttMs: number;
  packetLossPct: number;
  videoBitrateKbps: number;
  videoFps: number;
  candidateType: 'direct' | 'relay' | 'unknown';
}

export type VideoQualityTier = 'HIGH_720P' | 'MEDIUM_540P' | 'LOW_360P';

/**
 * Coordinates WebRTC audio (Opus), optional screen-sharing video (MediaProjection),
 * and optional authorized remote-control Data Channel with voice-first adaptive quality.
 */
export class WebRTCManager {
  private pc: RTCPeerConnection | null = null;
  private localAudioStream: MediaStream | null = null;
  private localScreenStream: MediaStream | null = null;
  private screenSender: ReturnType<RTCPeerConnection['addTrack']> | null = null;
  private remoteStream: MediaStream | null = null;
  private controlChannel: ReturnType<RTCPeerConnection['createDataChannel']> | null = null;
  private statsTimer: ReturnType<typeof setInterval> | null = null;
  private currentQualityTier: VideoQualityTier = 'HIGH_720P';
  private activeCallId: string | null = null;
  private activeSessionId: string | null = null;
  private controlConsentActive = false;
  private outgoingSeq = 0;

  constructor(
    private readonly signaling: SignalingClient,
    private readonly callbacks: {
      onConnectionStateChange: (state: string) => void;
      onRemoteStream: (stream: MediaStream | null) => void;
      onScreenShareEndedBySystem: () => void;
      onTelemetry: (telemetry: MediaTelemetry, tier: VideoQualityTier) => void;
      onControlCommandRejected: (reason: string) => void;
    },
  ) {}

  async initPeerConnection(callId: string, iceServers: TurnIceServerConfig[]): Promise<void> {
    await this.cleanupAll();
    this.activeCallId = callId;

    const pc = new RTCPeerConnection({
      iceServers: iceServers.map((s) => ({
        urls: s.urls,
        ...(s.username ? { username: s.username } : {}),
        ...(s.credential ? { credential: s.credential } : {}),
      })),
    });

    (pc as unknown as { onicecandidate: (e: { candidate: RTCIceCandidate | null }) => void }).onicecandidate = (
      event,
    ) => {
      if (event.candidate && this.activeCallId) {
        this.signaling.emit('rtc:ice-candidate', {
          callId: this.activeCallId,
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid ?? null,
          sdpMLineIndex: event.candidate.sdpMLineIndex ?? null,
        });
      }
    };

    (pc as unknown as { onconnectionstatechange: () => void }).onconnectionstatechange = () => {
      const state = (pc as unknown as { connectionState?: string }).connectionState ?? 'unknown';
      this.callbacks.onConnectionStateChange(state);
    };

    (pc as unknown as { ontrack: (e: { streams: MediaStream[] }) => void }).ontrack = (event) => {
      const stream = event.streams[0];
      if (stream) {
        this.remoteStream = stream;
        this.callbacks.onRemoteStream(stream);
      }
    };

    (pc as unknown as { ondatachannel: (e: { channel: ReturnType<RTCPeerConnection['createDataChannel']> | null }) => void }).ondatachannel = (
      event,
    ) => {
      const ch = event.channel;
      if (ch && ch.label === 'remote-control') {
        this.attachDataChannelListeners(ch);
      }
    };

    // Start voice audio only (CALL-10: no MediaProjection or Accessibility required)
    await AudioRoutingBridge.startCallAudio();
    const audioStream = await mediaDevices.getUserMedia({
      audio: true,
      video: false,
    });
    this.localAudioStream = audioStream;
    for (const track of audioStream.getAudioTracks()) {
      pc.addTrack(track, audioStream);
    }

    this.pc = pc;
    this.startTelemetryLoop();
  }

  async createAndSendOffer(callId: string): Promise<void> {
    if (!this.pc) return;
    const offer = await this.pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
    await this.pc.setLocalDescription(offer);
    this.signaling.emit('rtc:offer', {
      callId,
      sdp: offer.sdp,
      type: 'offer',
    });
  }

  async handleRemoteOffer(callId: string, sdp: string): Promise<void> {
    if (!this.pc) return;
    await this.pc.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp }));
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
    await this.pc.setRemoteDescription(new RTCSessionDescription({ type: 'answer', sdp }));
  }

  async handleRemoteIceCandidate(candidate: string, sdpMid: string | null, sdpMLineIndex: number | null): Promise<void> {
    if (!this.pc) return;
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
  async startScreenShare(callId: string): Promise<boolean> {
    if (!this.pc) return false;
    await this.stopScreenShare();

    // Launches Android's system MediaProjection consent dialog
    const screenStream = await (mediaDevices.getDisplayMedia as () => Promise<MediaStream>)();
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
    await this.createAndSendOffer(callId);
    return true;
  }

  async stopScreenShare(): Promise<void> {
    if (this.pc && this.screenSender) {
      try {
        this.pc.removeTrack(this.screenSender);
      } catch {
        // ignore if peer connection is already closed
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
    await this.disableRemoteControl();
  }

  openControlDataChannel(sessionId: string): void {
    if (!this.pc) return;
    this.activeSessionId = sessionId;
    this.outgoingSeq = 0;
    const ch = this.pc.createDataChannel('remote-control', { ordered: true });
    this.attachDataChannelListeners(ch);
  }

  setReceiverControlConsent(sessionId: string | null, enabled: boolean): void {
    this.activeSessionId = sessionId;
    this.controlConsentActive = enabled;
  }

  async disableRemoteControl(): Promise<void> {
    this.controlConsentActive = false;
    if (this.controlChannel) {
      try {
        this.controlChannel.close();
      } catch {
        // ignore
      }
      this.controlChannel = null;
    }
  }

  sendControlGesture(
    sessionId: string,
    targetDeviceId: string,
    type: ControlCommand['type'],
    start: { x: number; y: number },
    end?: { x: number; y: number },
    durationMs?: number,
  ): boolean {
    if (!this.controlChannel || (this.controlChannel as unknown as { readyState?: string }).readyState !== 'open') {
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
    };
    this.controlChannel.send(JSON.stringify(cmd));
    return true;
  }

  private attachDataChannelListeners(ch: NonNullable<typeof this.controlChannel>): void {
    this.controlChannel = ch;
    (ch as unknown as { onmessage: (e: { data: string }) => void }).onmessage = async (event) => {
      // SEC-RC-03: Fail closed if control consent is not active
      if (!this.controlConsentActive || !this.activeSessionId) {
        this.callbacks.onControlCommandRejected('CONSENT_INACTIVE');
        return;
      }
      try {
        const raw = JSON.parse(event.data) as unknown;
        const parsed = ControlCommandSchema.safeParse(raw);
        if (!parsed.success || parsed.data.sessionId !== this.activeSessionId) {
          this.callbacks.onControlCommandRejected('SCHEMA_OR_SESSION_MISMATCH');
          return;
        }
        if (!isCommandFresh(parsed.data.ts, Date.now(), 3000)) {
          this.callbacks.onControlCommandRejected('STALE_COMMAND');
          return;
        }
        await RemoteControlBridge.dispatchRemoteGesture(parsed.data);
      } catch (err) {
        this.callbacks.onControlCommandRejected(err instanceof Error ? err.message : 'DISPATCH_ERROR');
      }
    };
  }

  private startTelemetryLoop(): void {
    if (this.statsTimer) clearInterval(this.statsTimer);
    this.statsTimer = setInterval(async () => {
      if (!this.pc) return;
      try {
        const stats = (await this.pc.getStats()) as unknown as Map<string, Record<string, unknown>>;
        let rttMs = 0;
        let packetLossPct = 0;
        let candidateType: MediaTelemetry['candidateType'] = 'unknown';

        stats.forEach((report) => {
          if (report.type === 'candidate-pair' && report.state === 'succeeded') {
            if (typeof report.currentRoundTripTime === 'number') {
              rttMs = Math.round(report.currentRoundTripTime * 1000);
            }
          }
          if (report.type === 'remote-inbound-rtp' && typeof report.fractionLost === 'number') {
            packetLossPct = Math.round(report.fractionLost * 100);
          }
          if (report.type === 'local-candidate' && typeof report.candidateType === 'string') {
            candidateType = report.candidateType === 'relay' ? 'relay' : 'direct';
          }
        });

        // MEDIA-04 / ADR-006: Voice priority adaptive quality step-down
        if (rttMs > 300 || packetLossPct > 5) {
          this.currentQualityTier = this.currentQualityTier === 'HIGH_720P' ? 'MEDIUM_540P' : 'LOW_360P';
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
          { rttMs, packetLossPct, videoBitrateKbps: bitrate, videoFps: fps, candidateType },
          this.currentQualityTier,
        );
      } catch {
        // ignore stats read errors during teardown
      }
    }, 3000);
  }

  /**
   * MEDIA-06 / MEDIA-07: Deterministic cleanup of all tracks, peer connections, and audio resources.
   */
  async cleanupAll(): Promise<void> {
    if (this.statsTimer) {
      clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    await this.stopScreenShare();
    if (this.localAudioStream) {
      for (const track of this.localAudioStream.getTracks()) {
        track.stop();
      }
      this.localAudioStream.release();
      this.localAudioStream = null;
    }
    if (this.remoteStream) {
      this.remoteStream = null;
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
    await AudioRoutingBridge.stopCallAudio().catch(() => undefined);
  }
}
