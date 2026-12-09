import * as Keychain from 'react-native-keychain';

const SERVICE_ID = 'com.remoteassist.auth.keystore';

/**
 * SEC-IA-03: Stores device identity & session metadata in Android Keystore-backed Keychain.
 * Never logs or exposes raw secrets.
 */
export async function saveSecureValue(key: string, value: string): Promise<void> {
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
  const existing = await getSecureValue('device_id');
  if (existing) return existing;
  const created = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  await saveSecureValue('device_id', created);
  return created;
}
