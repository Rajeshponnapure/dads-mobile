import * as Keychain from 'react-native-keychain';
import { DeviceCapabilitiesBridge } from '../native/NativeModules';

const SERVICE_ID = 'com.remoteassist.auth.keystore';

/**
 * SEC-IA-03: Stores device identity & session metadata in Android Keystore-backed Keychain.
 * Never logs or exposes raw secrets.
 */
export async function saveSecureValue(
  key: string,
  value: string,
): Promise<void> {
  await Keychain.setGenericPassword(key, value, {
    service: `${SERVICE_ID}.${key}`,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function getSecureValue(key: string): Promise<string | null> {
  const creds = await Keychain.getGenericPassword({
    service: `${SERVICE_ID}.${key}`,
  });
  return creds ? creds.password : null;
}

export async function clearSecureValue(key: string): Promise<void> {
  await Keychain.resetGenericPassword({
    service: `${SERVICE_ID}.${key}`,
  });
}

export async function getOrCreateDeviceId(): Promise<string> {
  // Always prefer deterministic per-phone ANDROID_ID hash so re-logins or reinstalls on the same phone
  // never create duplicate devices in Registered Devices.
  try {
    const stableId = await DeviceCapabilitiesBridge?.getStableDeviceId?.();
    if (stableId && /^dev_[a-f0-9]{16,32}$/.test(stableId)) {
      const cached = await getSecureValue('device_id').catch(() => null);
      if (cached !== stableId) {
        await saveSecureValue('device_id', stableId).catch(() => undefined);
      }
      return stableId;
    }
  } catch {
    // Fallback to Keychain cached ID in Jest or headless environments
  }
  const existing = await getSecureValue('device_id').catch(() => null);
  if (existing) return existing;
  const created = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  await saveSecureValue('device_id', created).catch(() => undefined);
  return created;
}
