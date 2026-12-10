import { PermissionsAndroid, Platform } from 'react-native';

export type PermissionOutcome = 'GRANTED' | 'DENIED' | 'NEVER_ASK_AGAIN';

async function requestSingle(
  permission: Parameters<typeof PermissionsAndroid.request>[0],
  title: string,
  message: string,
): Promise<PermissionOutcome> {
  if (Platform.OS !== 'android') return 'GRANTED';
  const already = await PermissionsAndroid.check(permission).catch(() => false);
  if (already) return 'GRANTED';

  // Retry briefly if launching from lockscreen/notification while MainActivity is still attaching
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const result = await PermissionsAndroid.request(permission, {
        title,
        message,
        buttonPositive: 'Allow',
        buttonNegative: 'Not Now',
      });
      if (result === PermissionsAndroid.RESULTS.GRANTED) return 'GRANTED';
      if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN)
        return 'NEVER_ASK_AGAIN';
      return 'DENIED';
    } catch {
      await new Promise<void>(r => setTimeout(r, 350));
    }
  }
  return 'DENIED';
}

export async function checkPermissionStatus() {
  if (Platform.OS !== 'android') {
    return { mic: true, camera: true, notifications: true, bluetooth: true };
  }
  const mic = await PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  );
  const camera = await PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.CAMERA,
  );
  const notifications =
    Platform.Version >= 33
      ? await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
        )
      : true;
  const bluetooth =
    Platform.Version >= 31
      ? await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        )
      : true;
  return { mic, camera, notifications, bluetooth };
}

export async function requestEssentialCallPermissions(): Promise<{
  mic: PermissionOutcome;
  notifications: PermissionOutcome;
}> {
  const mic = await requestMicrophonePermission();
  const notifications = await requestNotificationPermission();
  return { mic, notifications };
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
