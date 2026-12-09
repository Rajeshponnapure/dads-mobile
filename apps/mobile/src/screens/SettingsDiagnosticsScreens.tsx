import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import auth from '@react-native-firebase/auth';
import type { CallRecord, RemoteSessionRecord } from '@remote-assist/shared-types';
import { AppButton, Card, formatReadableDate, ScreenContainer, StatusBadge, useTheme } from '../components/UI';
import { useAppStore } from '../state/useAppStore';
import { DeviceCapabilitiesBridge, IncomingCallBridge } from '../native/NativeModules';
import {
  requestBluetoothPermission,
  requestCameraPermission,
  requestMicrophonePermission,
  requestNotificationPermission,
} from '../services/RuntimePermissions';
import type { ApiClient } from '../services/ApiClient';

export function HistoryScreen({ api }: { api: ApiClient }) {
  const theme = useTheme();
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [sessions, setSessions] = useState<RemoteSessionRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    setRefreshing(true);
    try {
      const [c, s] = await Promise.all([api.getCallHistory(), api.getSessionHistory()]);
      setCalls(c.calls);
      setSessions(s.sessions);
    } catch {
      // ignore if offline
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={load}>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Recent Calls</Text>
        {calls.length === 0 ? (
          <Text style={{ color: theme.colors.textSecondary }}>No calls recorded yet.</Text>
        ) : (
          calls.map((c) => (
            <View key={c.callId} style={[styles.row, { borderColor: theme.colors.border }]}>
              <View style={styles.rowBetween}>
                <StatusBadge
                  label={c.state}
                  tone={c.state === 'ENDED' || c.state === 'CONNECTED' ? 'success' : 'warning'}
                />
                <Text style={{ color: theme.colors.textSecondary }}>{formatReadableDate(c.createdAt)}</Text>
              </View>
              {c.terminationReason && (
                <Text style={{ color: theme.colors.textSecondary, fontSize: 12 }}>
                  Reason: {c.terminationReason}
                </Text>
              )}
            </View>
          ))
        )}
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Remote Assistance Sessions</Text>
        {sessions.length === 0 ? (
          <Text style={{ color: theme.colors.textSecondary }}>No remote sessions recorded yet.</Text>
        ) : (
          sessions.map((s) => (
            <View key={s.sessionId} style={[styles.row, { borderColor: theme.colors.border }]}>
              <View style={styles.rowBetween}>
                <StatusBadge
                  label={s.status}
                  tone={s.status === 'ACTIVE' ? 'success' : 'neutral'}
                />
                <Text style={{ color: theme.colors.textSecondary }}>{formatReadableDate(s.startedAt)}</Text>
              </View>
              <Text style={{ color: theme.colors.textSecondary, fontSize: 13 }}>
                Capabilities: {s.approvedCapabilities.join(', ')}
              </Text>
            </View>
          ))
        )}
      </Card>
    </ScreenContainer>
  );
}

export function DiagnosticsAndPermissionsScreen({
  onRefreshCapabilities,
}: {
  onRefreshCapabilities: () => Promise<void>;
}) {
  const theme = useTheme();
  const cap = useAppStore((s) => s.capabilities);

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Phone Compatibility</Text>
        {cap ? (
          <>
            <Text style={[styles.deviceTitle, { color: theme.colors.text }]}>
              {cap.manufacturer} {cap.model} • Android {cap.androidVersion} (API {cap.apiLevel})
            </Text>
            <Text style={{ color: theme.colors.textSecondary }}>
              Screen: {cap.screenWidthPx}×{cap.screenHeightPx} ({cap.densityDpi} dpi) • RAM: {cap.totalMemoryMb} MB
            </Text>
            <Text style={{ color: theme.colors.textSecondary }}>
              Video Encoders: {cap.supportedVideoCodecs.join(', ') || 'Software fallback'}
            </Text>
            <StatusBadge
              label={`Voice: ${cap.voiceCalling.status} — ${cap.voiceCalling.reason}`}
              tone={cap.voiceCalling.status === 'SUPPORTED' ? 'success' : 'warning'}
            />
            <StatusBadge
              label={`Screen Share: ${cap.screenSharing.status} — ${cap.screenSharing.reason}`}
              tone={cap.screenSharing.status === 'SUPPORTED' ? 'success' : 'warning'}
            />
            <StatusBadge
              label={`Remote Control: ${cap.remoteInteraction.status} — ${cap.remoteInteraction.reason}`}
              tone={cap.remoteInteraction.status === 'SUPPORTED' ? 'success' : 'neutral'}
            />
          </>
        ) : (
          <Text style={{ color: theme.colors.textSecondary }}>Collecting device capabilities...</Text>
        )}
        <AppButton title="Refresh Diagnostics" onPress={onRefreshCapabilities} />
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Permissions & OEM Battery Setup</Text>
        <AppButton
          title="1. Allow Microphone (Voice Calls)"
          variant="outline"
          onPress={async () => {
            await requestMicrophonePermission();
            await onRefreshCapabilities();
          }}
        />
        <AppButton
          title="2. Allow Notifications (Incoming Calls)"
          variant="outline"
          onPress={async () => {
            await requestNotificationPermission();
            await onRefreshCapabilities();
          }}
        />
        <AppButton
          title="3. Allow Camera (Video Calls)"
          variant="outline"
          onPress={async () => {
            await requestCameraPermission();
            await onRefreshCapabilities();
          }}
        />
        <AppButton
          title="4. Allow Lockscreen Full-Screen Calls (Android 14+)"
          variant="outline"
          onPress={() => IncomingCallBridge.openFullScreenIntentSettings()}
        />
        <AppButton
          title="5. Allow Bluetooth Audio"
          variant="outline"
          onPress={async () => {
            await requestBluetoothPermission();
            await onRefreshCapabilities();
          }}
        />
        <AppButton
          title="6. Battery Optimization (Xiaomi / Redmi)"
          variant="outline"
          onPress={() => DeviceCapabilitiesBridge.openBatteryOptimizationSettings()}
        />
        <AppButton
          title="7. Accessibility Settings (Optional Control)"
          variant="outline"
          onPress={() => DeviceCapabilitiesBridge.openAccessibilitySettings()}
        />
        <AppButton
          title="Open Android App Settings"
          variant="ghost"
          onPress={() => DeviceCapabilitiesBridge.openAppDetailsSettings()}
        />
      </Card>
    </ScreenContainer>
  );
}

export function SettingsAndHelpScreen({
  api,
  onNavigate,
  onSignedOut,
  onProfileSaved,
}: {
  api: ApiClient;
  onNavigate: (s: string) => void;
  onSignedOut: () => void;
  onProfileSaved: () => Promise<void>;
}) {
  const theme = useTheme();
  const user = useAppStore((s) => s.user);
  const isDark = useAppStore((s) => s.isDarkTheme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [publicHandle, setPublicHandle] = useState(user?.publicHandle ?? '');
  const [discoverable, setDiscoverable] = useState(user?.discoverable ?? false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName);
      setPublicHandle(user.publicHandle);
      setDiscoverable(user.discoverable);
    }
  }, [user]);

  const handleSaveProfile = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      await api.updateProfile({
        displayName: displayName.trim(),
        publicHandle: publicHandle.trim().toLowerCase(),
        discoverable,
      });
      await onProfileSaved();
      setStatusMsg({ text: 'Profile saved!', ok: true });
    } catch (e) {
      setStatusMsg({ text: e instanceof Error ? e.message : 'Failed to update profile', ok: false });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Delete Account?',
      'This removes your profile, devices, and trusted contacts permanently.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.deleteAccount();
              await auth().signOut();
              onSignedOut();
            } catch (e) {
              setStatusMsg({
                text: e instanceof Error ? e.message : 'Please sign out and sign back in before deleting.',
                ok: false,
              });
            }
          },
        },
      ],
    );
  };

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Your Profile</Text>
        <TextInput
          placeholder="Display Name (e.g. Dad)"
          placeholderTextColor={theme.colors.textSecondary}
          value={displayName}
          onChangeText={setDisplayName}
          style={[
            styles.input,
            { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.background },
          ]}
        />
        <TextInput
          placeholder="Handle (lowercase letters, numbers, _)"
          placeholderTextColor={theme.colors.textSecondary}
          autoCapitalize="none"
          value={publicHandle}
          onChangeText={setPublicHandle}
          style={[
            styles.input,
            { color: theme.colors.text, borderColor: theme.colors.border, backgroundColor: theme.colors.background },
          ]}
        />
        <View style={styles.switchRow}>
          <Text style={{ color: theme.colors.text }}>Allow Search Discovery</Text>
          <Switch value={discoverable} onValueChange={setDiscoverable} />
        </View>
        <AppButton title="Save Profile" onPress={handleSaveProfile} loading={saving} />
        {statusMsg && (
          <Text style={{ color: statusMsg.ok ? theme.colors.success : theme.colors.error }}>{statusMsg.text}</Text>
        )}
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Appearance & Management</Text>
        <View style={styles.switchRow}>
          <Text style={{ color: theme.colors.text }}>Dark Theme</Text>
          <Switch value={isDark} onValueChange={toggleTheme} />
        </View>
        <AppButton title="Manage Trusted Contacts" variant="outline" onPress={() => onNavigate('Contacts')} />
        <AppButton title="Manage Registered Devices" variant="outline" onPress={() => onNavigate('Devices')} />
        <AppButton title="Compatibility & Permissions" variant="outline" onPress={() => onNavigate('Diagnostics')} />
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Help & Troubleshooting</Text>
        <Text style={[styles.helpText, { color: theme.colors.textSecondary }]}>
          • Calls delayed on Xiaomi/Redmi? Open Diagnostics → Battery Optimization and choose "No restrictions".{'\n'}
          • Black screen on banking apps? Android's FLAG_SECURE blocks capture on sensitive apps.{'\n'}
          • Remote gestures not tapping? Make sure Screen Sharing is active AND Dad's Mobile Accessibility is enabled in Settings.
        </Text>
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.error }]}>Account</Text>
        <AppButton
          title="Sign Out"
          variant="outline"
          onPress={async () => {
            await auth().signOut();
            onSignedOut();
          }}
        />
        <AppButton title="Delete Account & Data" variant="danger" onPress={confirmDelete} />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 19, fontWeight: '800' },
  deviceTitle: { fontSize: 15, fontWeight: '700' },
  row: { paddingVertical: 10, borderBottomWidth: 1, gap: 6 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  helpText: { fontSize: 13, lineHeight: 20 },
});
