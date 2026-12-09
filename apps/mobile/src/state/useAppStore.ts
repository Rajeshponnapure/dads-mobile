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
import type { MediaTelemetry, VideoQualityTier } from '../services/WebRTCManager';

export interface AppState {
  isDarkTheme: boolean;
  toggleTheme: () => void;

  // Auth & Device
  authReady: boolean;
  user: UserProfile | null;
  deviceId: string | null;
  capabilities: DeviceCapabilitySnapshot | null;
  devices: DeviceRecord[];
  setAuthReady: (ready: boolean) => void;
  setUser: (user: UserProfile | null) => void;
  setDeviceId: (id: string) => void;
  setCapabilities: (cap: DeviceCapabilitySnapshot) => void;
  setDevices: (devices: DeviceRecord[]) => void;

  // Contacts & Pairing
  relationships: Array<TrustedRelationship & { peer: PublicUserSummary }>;
  incomingInvitations: PairingInvitationSummary[];
  setRelationships: (rels: Array<TrustedRelationship & { peer: PublicUserSummary }>) => void;
  setIncomingInvitations: (invs: PairingInvitationSummary[]) => void;

  // Active Call
  activeCall: CallRecord | null;
  incomingCallCallerName: string | null;
  isMuted: boolean;
  audioRoute: AudioRoute;
  availableAudioRoutes: AudioRoute[];
  connectionState: string;
  telemetry: MediaTelemetry | null;
  qualityTier: VideoQualityTier;
  setActiveCall: (call: CallRecord | null, callerName?: string | null) => void;
  setMuted: (muted: boolean) => void;
  setAudioRoute: (route: AudioRoute) => void;
  setAvailableAudioRoutes: (routes: AudioRoute[]) => void;
  setConnectionState: (state: string) => void;
  setTelemetry: (t: MediaTelemetry, tier: VideoQualityTier) => void;

  // Remote Assistance & 6-Layer Consent
  pendingRemoteRequest: RemoteAccessRequest | null;
  activeSession: RemoteSessionRecord | null;
  accessibilityConnected: boolean;
  protectedContentDetected: boolean;
  setPendingRemoteRequest: (req: RemoteAccessRequest | null) => void;
  setActiveSession: (session: RemoteSessionRecord | null) => void;
  setAccessibilityConnected: (connected: boolean) => void;
  setProtectedContentDetected: (detected: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  isDarkTheme: false,
  toggleTheme: () => set((s) => ({ isDarkTheme: !s.isDarkTheme })),

  authReady: false,
  user: null,
  deviceId: null,
  capabilities: null,
  devices: [],
  setAuthReady: (authReady) => set({ authReady }),
  setUser: (user) => set({ user }),
  setDeviceId: (deviceId) => set({ deviceId }),
  setCapabilities: (capabilities) => set({ capabilities }),
  setDevices: (devices) => set({ devices }),

  relationships: [],
  incomingInvitations: [],
  setRelationships: (relationships) => set({ relationships }),
  setIncomingInvitations: (incomingInvitations) => set({ incomingInvitations }),

  activeCall: null,
  incomingCallCallerName: null,
  isMuted: false,
  audioRoute: 'earpiece',
  availableAudioRoutes: ['earpiece', 'speaker'],
  connectionState: 'idle',
  telemetry: null,
  qualityTier: 'HIGH_720P',
  setActiveCall: (activeCall, callerName = null) =>
    set({ activeCall, incomingCallCallerName: callerName }),
  setMuted: (isMuted) => set({ isMuted }),
  setAudioRoute: (audioRoute) => set({ audioRoute }),
  setAvailableAudioRoutes: (availableAudioRoutes) => set({ availableAudioRoutes }),
  setConnectionState: (connectionState) => set({ connectionState }),
  setTelemetry: (telemetry, qualityTier) => set({ telemetry, qualityTier }),

  pendingRemoteRequest: null,
  activeSession: null,
  accessibilityConnected: false,
  protectedContentDetected: false,
  setPendingRemoteRequest: (pendingRemoteRequest) => set({ pendingRemoteRequest }),
  setActiveSession: (activeSession) => set({ activeSession }),
  setAccessibilityConnected: (accessibilityConnected) => set({ accessibilityConnected }),
  setProtectedContentDetected: (protectedContentDetected) => set({ protectedContentDetected }),
}));
