import { PermissionsAndroid, Platform } from 'react-native';

export type PermissionOutcome = 'GRANTED' | 'DENIED' | 'NEVER_ASK_AGAIN';

async function requestSingle(permission: Parameters<typeof PermissionsAndroid.request>[0], title: string, message: string): Promise<PermissionOutcome> {
  if (Platform.OS !== 'android') return 'GRANTED';
  const already = await PermissionsAndroid.check(permission);
  if (already) return 'GRANTED';

  const result = await PermissionsAndroid.request(permission, {
    title,
    message,
    buttonPositive: 'Allow',
    buttonNegative: 'Not Now',
  });

  if (result === PermissionsAndroid.RESULTS.GRANTED) return 'GRANTED';
  if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) return 'NEVER_ASK_AGAIN';
  return 'DENIED';
}

export async function requestMicrophonePermission(): Promise<PermissionOutcome> {
  return requestSingle(
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    'Microphone Permission Needed',
    "Dad's Mobile needs microphone access only when you place or answer an internet voice or video call.",
  );
}

export async function requestCameraPermission(): Promise<PermissionOutcome> {
  return requestSingle(
    PermissionsAndroid.PERMISSIONS.CAMERA,
    'Camera Permission Needed',
    "Dad's Mobile needs camera access only when you turn on video during a video call.",
  );
}

export async function requestNotificationPermission(): Promise<PermissionOutcome> {
  if (Platform.OS !== 'android' || Platform.Version < 33) return 'GRANTED';
  return requestSingle(
    PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    'Notification Permission Needed',
    'Notifications alert you to incoming voice calls and show a persistent indicator while screen sharing is active.',
  );
}

export async function requestBluetoothPermission(): Promise<PermissionOutcome> {
  if (Platform.OS !== 'android' || Platform.Version < 31) return 'GRANTED';
  return requestSingle(
    PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
    'Bluetooth Audio Permission',
    'Allow Bluetooth access to route voice calls through your paired headset or earbuds.',
  );
}
