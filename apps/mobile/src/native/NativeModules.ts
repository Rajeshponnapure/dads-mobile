import {
  DeviceEventEmitter,
  NativeModules,
  type EmitterSubscription,
} from 'react-native';
import type {
  CallType,
  ControlCommand,
  DeviceCapabilitySnapshot,
} from '@remote-assist/shared-types';

export type AudioRoute = 'earpiece' | 'speaker' | 'wired' | 'bluetooth';

interface DeviceCapabilitiesNative {
  getStableDeviceId(): Promise<string>;
  getCapabilityInventory(): Promise<DeviceCapabilitySnapshot>;
  openAccessibilitySettings(): Promise<boolean>;
  openAppDetailsSettings(): Promise<boolean>;
  openBatteryOptimizationSettings(): Promise<boolean>;
}

interface AudioRoutingNative {
  startCallAudio(): Promise<boolean>;
  setAudioRoute(route: AudioRoute): Promise<AudioRoute>;
  getAvailableRoutes(): Promise<AudioRoute[]>;
  stopCallAudio(): Promise<boolean>;
}

interface ScreenShareControlNative {
  updateSessionNotification(
    peerName: string,
    voiceActive: boolean,
    screenActive: boolean,
    controlActive: boolean,
  ): Promise<boolean>;
  stopSessionNotification(): Promise<boolean>;
}

interface RemoteControlNative {
  isAccessibilityEnabled(): Promise<boolean>;
  setSessionControlConsent(
    sessionId: string,
    deviceId: string,
    enabled: boolean,
  ): Promise<boolean>;
  dispatchRemoteGesture(command: ControlCommand): Promise<boolean>;
}

export interface NativePendingCallAction {
  action: 'ACCEPT' | 'REJECT';
  callId: string;
  callerName: string;
  callType: CallType;
}

interface IncomingCallNative {
  startRinging(
    callId: string,
    callerName: String,
    callType: CallType,
  ): Promise<boolean>;
  stopRinging(): Promise<boolean>;
  consumePendingCallAction(): Promise<NativePendingCallAction | null>;
  canUseFullScreenIntent(): Promise<boolean>;
  openFullScreenIntentSettings(): Promise<boolean>;
}

export const DeviceCapabilitiesBridge: DeviceCapabilitiesNative =
  NativeModules.DeviceCapabilitiesModule;
export const AudioRoutingBridge: AudioRoutingNative =
  NativeModules.AudioRoutingModule;
export const ScreenShareControlBridge: ScreenShareControlNative =
  NativeModules.ScreenShareControlModule;
export const RemoteControlBridge: RemoteControlNative =
  NativeModules.RemoteControlModule;
export const IncomingCallBridge: IncomingCallNative =
  NativeModules.IncomingCallModule;

export function addNotificationActionListener(
  cb: (action: 'STOP_SHARING' | 'DISABLE_CONTROL' | 'END_ALL') => void,
): EmitterSubscription {
  return DeviceEventEmitter.addListener(
    'RemoteAssistNotificationAction',
    (evt: { action: 'STOP_SHARING' | 'DISABLE_CONTROL' | 'END_ALL' }) => {
      cb(evt.action);
    },
  );
}

export function addAccessibilityStatusListener(
  cb: (connected: boolean) => void,
): EmitterSubscription {
  return DeviceEventEmitter.addListener(
    'RemoteControlAccessibilityChanged',
    (evt: { connected: boolean }) => {
      cb(evt.connected);
    },
  );
}

export function addIncomingCallActionListener(
  cb: (evt: NativePendingCallAction) => void,
): EmitterSubscription {
  return DeviceEventEmitter.addListener('IncomingCallNativeAction', cb);
}
