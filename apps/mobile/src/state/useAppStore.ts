import { create } from 'zustand';
import type {
  CallRecord,
  DeviceCapabilitySnapshot,
  DeviceRecord,
  PairingInvitationSummary,
  RemoteAccessRequest,
  RemoteSessionRecord,
  TrustedRelationship,
  PublicUserSummary,
  UserProfile,
} from '@remote-assist/shared-types';
import type { AudioRoute } from '../native/NativeModules';
import type {
  MediaTelemetry,
  RemoteVideoKind,
  VideoQualityTier,
} from '../services/WebRTCManager';

export type ConnectionPhase =
  | 'INITIALIZING'
  | 'AUTHENTICATING'
  | 'SYNCHRONIZING'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'DEGRADED'
  | 'RECONNECTING'
  | 'OFFLINE'
  | 'ERROR';

export interface SignupProfileDraft {
  displayName: string;
  publicHandle: string;
  discoverable: boolean;
}

export interface AppState {
  isDarkTheme: boolean;
  toggleTheme: () => void;

  // Auth & Device & Connection State Machine
  authReady: boolean;
  serverConnected: boolean;
  deviceRegistered: boolean;
  connectionPhase: ConnectionPhase;
  initError: string | null;
  pendingSignupProfile: SignupProfileDraft | null;
  user: UserProfile | null;
  deviceId: string | null;
  capabilities: DeviceCapabilitySnapshot | null;
  devices: DeviceRecord[];
  setAuthReady: (ready: boolean) => void;
  setServerConnected: (connected: boolean) => void;
  setDeviceRegistered: (registered: boolean) => void;
  setConnectionPhase: (phase: ConnectionPhase, error?: string | null) => void;
  setPendingSignupProfile: (draft: SignupProfileDraft | null) => void;
  setUser: (user: UserProfile | null) => void;
  setDeviceId: (id: string) => void;
  setCapabilities: (cap: DeviceCapabilitySnapshot) => void;
  setDevices: (devices: DeviceRecord[]) => void;

  // Contacts & Pairing
  relationships: Array<
    TrustedRelationship & { online?: boolean; peer: PublicUserSummary }
  >;
  incomingInvitations: PairingInvitationSummary[];
  setRelationships: (
    rels: Array<
      TrustedRelationship & { online?: boolean; peer: PublicUserSummary }
    >,
  ) => void;
  setPeerOnline: (userId: string, online: boolean) => void;
  setIncomingInvitations: (invs: PairingInvitationSummary[]) => void;
  addIncomingInvitation: (inv: PairingInvitationSummary) => void;
  removeIncomingInvitation: (invitationId: string) => void;

  // Active Call & Video
  activeCall: CallRecord | null;
  incomingCallCallerName: string | null;
  isMuted: boolean;
  isCameraOn: boolean;
  remoteVideoKind: RemoteVideoKind;
  remoteScreenSize: { width: number; height: number } | null;
  audioRoute: AudioRoute;
  availableAudioRoutes: AudioRoute[];
  connectionState: string;
  telemetry: MediaTelemetry | null;
  qualityTier: VideoQualityTier;
  setActiveCall: (call: CallRecord | null, callerName?: string | null) => void;
  setMuted: (muted: boolean) => void;
  setCameraOn: (on: boolean) => void;
  setRemoteVideoMeta: (
    kind: RemoteVideoKind,
    size?: { width: number; height: number } | null,
  ) => void;
  setAudioRoute: (route: AudioRoute) => void;
  setAvailableAudioRoutes: (routes: AudioRoute[]) => void;
  setConnectionState: (state: string) => void;
  setTelemetry: (t: MediaTelemetry, tier: VideoQualityTier) => void;

  // Remote Assistance & 6-Layer Consent
  pendingRemoteRequest: RemoteAccessRequest | null;
  activeSession: RemoteSessionRecord | null;
  accessibilityConnected: boolean;
  protectedContentDetected: boolean;
  controlStatusMessage: string | null;
  setPendingRemoteRequest: (req: RemoteAccessRequest | null) => void;
  setActiveSession: (session: RemoteSessionRecord | null) => void;
  setAccessibilityConnected: (connected: boolean) => void;
  setProtectedContentDetected: (detected: boolean) => void;
  setControlStatusMessage: (msg: string | null) => void;
}

export const useAppStore = create<AppState>(set => ({
  isDarkTheme: false,
  toggleTheme: () => set(s => ({ isDarkTheme: !s.isDarkTheme })),

  authReady: false,
  serverConnected: false,
  deviceRegistered: false,
  connectionPhase: 'INITIALIZING',
  initError: null,
  pendingSignupProfile: null,
  user: null,
  deviceId: null,
  capabilities: null,
  devices: [],
  setAuthReady: authReady => set({ authReady }),
  setServerConnected: serverConnected => set({ serverConnected }),
  setDeviceRegistered: deviceRegistered => set({ deviceRegistered }),
  setConnectionPhase: (connectionPhase, initError = null) =>
    set({ connectionPhase, initError }),
  setPendingSignupProfile: pendingSignupProfile =>
    set({ pendingSignupProfile }),
  setUser: user => set({ user }),
  setDeviceId: deviceId => set({ deviceId }),
  setCapabilities: capabilities => set({ capabilities }),
  setDevices: devices => set({ devices }),

  relationships: [],
  incomingInvitations: [],
  setRelationships: relationships => set({ relationships }),
  setPeerOnline: (userId, online) =>
    set(s => ({
      relationships: s.relationships.map(r =>
        r.peer.userId === userId ? { ...r, online } : r,
      ),
    })),
  setIncomingInvitations: incomingInvitations => set({ incomingInvitations }),
  addIncomingInvitation: inv =>
    set(s => ({
      incomingInvitations: s.incomingInvitations.some(
        i => i.invitationId === inv.invitationId,
      )
        ? s.incomingInvitations
        : [inv, ...s.incomingInvitations],
    })),
  removeIncomingInvitation: invitationId =>
    set(s => ({
      incomingInvitations: s.incomingInvitations.filter(
        i => i.invitationId !== invitationId,
      ),
    })),

  activeCall: null,
  incomingCallCallerName: null,
  isMuted: false,
  isCameraOn: false,
  remoteVideoKind: 'none',
  remoteScreenSize: null,
  audioRoute: 'earpiece',
  availableAudioRoutes: ['earpiece', 'speaker'],
  connectionState: 'idle',
  telemetry: null,
  qualityTier: 'HIGH_720P',
  setActiveCall: (activeCall, callerName = null) =>
    set({ activeCall, incomingCallCallerName: callerName }),
  setMuted: isMuted => set({ isMuted }),
  setCameraOn: isCameraOn => set({ isCameraOn }),
  setRemoteVideoMeta: (remoteVideoKind, remoteScreenSize = null) =>
    set(s => ({
      remoteVideoKind,
      remoteScreenSize: remoteScreenSize ?? s.remoteScreenSize,
    })),
  setAudioRoute: audioRoute => set({ audioRoute }),
  setAvailableAudioRoutes: availableAudioRoutes =>
    set({ availableAudioRoutes }),
  setConnectionState: connectionState => set({ connectionState }),
  setTelemetry: (telemetry, qualityTier) => set({ telemetry, qualityTier }),

  pendingRemoteRequest: null,
  activeSession: null,
  accessibilityConnected: false,
  protectedContentDetected: false,
  controlStatusMessage: null,
  setPendingRemoteRequest: pendingRemoteRequest =>
    set({ pendingRemoteRequest }),
  setActiveSession: activeSession => set({ activeSession }),
  setAccessibilityConnected: accessibilityConnected =>
    set({ accessibilityConnected }),
  setProtectedContentDetected: protectedContentDetected =>
    set({ protectedContentDetected }),
  setControlStatusMessage: controlStatusMessage =>
    set({ controlStatusMessage }),
}));
