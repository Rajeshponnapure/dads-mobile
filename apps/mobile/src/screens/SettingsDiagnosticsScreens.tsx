import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import auth from '@react-native-firebase/auth';
import type { CallRecord, RemoteSessionRecord } from '@remote-assist/shared-types';
import { AppButton, Card, ScreenContainer, StatusBadge, useTheme } from '../components/UI';
import { useAppStore } from '../state/useAppStore';
import { DeviceCapabilitiesBridge } from '../native/NativeModules';
import { requestBluetoothPermission, requestMicrophonePermission, requestNotificationPermission } from '../services/RuntimePermissions';
import type { ApiClient } from '../services/ApiClient';

export function HistoryScreen({ api }: { api: ApiClient }) {
  const theme = useTheme();
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [sessions, setSessions] = useState<RemoteSessionRecord[]>([]);

  useEffect(() => {
    Promise.all([api.getCallHistory(), api.getSessionHistory()])
      .then(([c, s]) => {
        setCalls(c.calls);
        setSessions(s.sessions);
      })
      .catch(() => undefined);
  }, [api]);

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Call History</Text>
        {calls.length === 0 ? (
          <Text style={{ color: theme.colors.textSecondary }}>No calls recorded yet.</Text>
        ) : (
          calls.map((c) => (
            <View key={c.callId} style={[styles.row, { borderColor: theme.colors.border }]}>
              <Text style={{ color: theme.colors.text, fontWeight: '600' }}>
                {c.state} • {c.terminationReason ?? 'Active'}
              </Text>
              <Text style={{ color: theme.colors.textSecondary }}>{c.createdAt}</Text>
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
              <Text style={{ color: theme.colors.text, fontWeight: '600' }}>
                {s.status} • Approved: {s.approvedCapabilities.join(', ')}
              </Text>
              <Text style={{ color: theme.colors.textSecondary }}>{s.startedAt}</Text>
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
        <Text style={[styles.heading, { color: theme.colors.text }]}>Device Compatibility Diagnostics</Text>
        {cap ? (
          <>
            <Text style={{ color: theme.colors.text }}>
              {cap.manufacturer} {cap.model} • Android {cap.androidVersion} (API {cap.apiLevel})
            </Text>
            <Text style={{ color: theme.colors.textSecondary }}>
              Screen: {cap.screenWidthPx}x{cap.screenHeightPx} ({cap.densityDpi} dpi) • RAM: {cap.totalMemoryMb} MB • Arch: {cap.cpuArch}
            </Text>
            <Text style={{ color: theme.colors.textSecondary }}>
              HW Encoders: {cap.supportedVideoCodecs.join(', ') || 'None detected'}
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
        <AppButton title="Re-run Capability Check" onPress={onRefreshCapabilities} />
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Permissions & Android Settings</Text>
        <AppButton
          title="Request Microphone Permission"
          variant="outline"
          onPress={async () => {
            await requestMicrophonePermission();
            await onRefreshCapabilities();
          }}
        />
        <AppButton
          title="Request Notification Permission"
          variant="outline"
          onPress={async () => {
            await requestNotificationPermission();
            await onRefreshCapabilities();
          }}
        />
        <AppButton
          title="Request Bluetooth Audio Permission"
          variant="outline"
          onPress={async () => {
            await requestBluetoothPermission();
            await onRefreshCapabilities();
          }}
        />
        <AppButton
          title="Open Accessibility Settings (Optional)"
          variant="outline"
          onPress={() => DeviceCapabilitiesBridge.openAccessibilitySettings()}
        />
        <AppButton
          title="Open Battery Optimization Guidance (OEM)"
          variant="outline"
          onPress={() => DeviceCapabilitiesBridge.openBatteryOptimizationSettings()}
        />
        <AppButton
          title="Open App System Settings"
          variant="outline"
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
}: {
  api: ApiClient;
  onNavigate: (s: string) => void;
  onSignedOut: () => void;
}) {
  const theme = useTheme();
  const isDark = useAppStore((s) => s.isDarkTheme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Appearance & Preferences</Text>
        <View style={styles.switchRow}>
          <Text style={{ color: theme.colors.text }}>Dark Theme</Text>
          <Switch value={isDark} onValueChange={toggleTheme} />
        </View>
        <AppButton title="Manage Trusted Contacts" variant="outline" onPress={() => onNavigate('Contacts')} />
        <AppButton title="Manage Devices" variant="outline" onPress={() => onNavigate('Devices')} />
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Help & Troubleshooting</Text>
        <Text style={{ color: theme.colors.textSecondary }}>
          • Incoming calls delayed on Xiaomi/Redmi/OPPO/Vivo? Disable battery saver restrictions in Android Settings using Diagnostics → Battery Optimization.{'\n'}
          • Black screen during banking/password apps? Android's FLAG_SECURE protects sensitive screens and cannot be captured.{'\n'}
          • Remote gestures not working? Ensure both Screen Sharing and Dad's Mobile AccessibilityService are enabled and session control consent is granted.
        </Text>
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.error }]}>Account & Data Controls</Text>
        {statusMsg && <Text style={{ color: theme.colors.error }}>{statusMsg}</Text>}
        <AppButton
          title="Sign Out"
          variant="outline"
          onPress={async () => {
            await auth().signOut();
            onSignedOut();
          }}
        />
        <AppButton
          title="Delete Account & Data"
          variant="danger"
          onPress={async () => {
            try {
              await api.deleteAccount();
              await auth().signOut();
              onSignedOut();
            } catch (e) {
              setStatusMsg(e instanceof Error ? e.message : 'Account deletion requires recent sign-in');
            }
          }}
        />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 19, fontWeight: '700' },
  row: { paddingVertical: 8, borderBottomWidth: 1, gap: 4 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
