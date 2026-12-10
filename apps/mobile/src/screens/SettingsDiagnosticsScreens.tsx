import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import auth from '@react-native-firebase/auth';
import type {
  CallRecord,
  RemoteSessionRecord,
} from '@remote-assist/shared-types';
import {
  AppButton,
  Card,
  formatReadableDate,
  ScreenContainer,
  StatusBadge,
  useTheme,
} from '../components/UI';
import { useAppStore } from '../state/useAppStore';
import { ApiError, type ApiClient } from '../services/ApiClient';
import {
  DeviceCapabilitiesBridge,
  IncomingCallBridge,
} from '../native/NativeModules';
import {
  checkPermissionStatus,
  requestBluetoothPermission,
  requestCameraPermission,
  requestMicrophonePermission,
  requestNotificationPermission,
  type PermissionOutcome,
} from '../services/RuntimePermissions';

export function HistoryScreen({ api }: { api: ApiClient }) {
  const theme = useTheme();
  const me = useAppStore(s => s.user);
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [sessions, setSessions] = useState<RemoteSessionRecord[]>([]);
  const [peerNames, setPeerNames] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    setRefreshing(true);
    setErrorMsg(null);
    try {
      const [c, s] = await Promise.all([
        api.getCallHistory(),
        api.getSessionHistory(),
      ]);
      setCalls(c.calls);
      setSessions(s.sessions);
      setPeerNames({ ...(c.peerNames ?? {}), ...(s.peerNames ?? {}) });
    } catch (e) {
      setErrorMsg(
        e instanceof Error ? e.message : 'Unable to load activity history.',
      );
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
      {errorMsg && (
        <Card>
          <Text style={[styles.heading, { color: theme.colors.error }]}>
            Could Not Load History
          </Text>
          <Text style={{ color: theme.colors.textSecondary }}>{errorMsg}</Text>
          <AppButton title="Retry" variant="outline" compact onPress={load} />
        </Card>
      )}

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Recent Calls
        </Text>
        {calls.length === 0 ? (
          <Text style={{ color: theme.colors.textSecondary }}>
            {refreshing ? 'Loading calls...' : 'No calls recorded yet.'}
          </Text>
        ) : (
          calls.map(c => {
            const isOutgoing = me ? c.callerId === me.userId : true;
            const peerId = isOutgoing ? c.calleeId : c.callerId;
            const peerLabel = peerNames[peerId] ?? 'Trusted Contact';
            const typeLabel =
              c.callType === 'video'
                ? 'Video Call'
                : c.callType === 'remote_assist'
                  ? 'Remote Assistance'
                  : 'Voice Call';
            return (
              <View
                key={c.callId}
                style={[styles.row, { borderColor: theme.colors.border }]}
              >
                <View style={styles.rowBetween}>
                  <Text
                    style={[styles.deviceTitle, { color: theme.colors.text }]}
                  >
                    {isOutgoing ? '↗' : '↙'} {peerLabel} • {typeLabel}
                  </Text>
                  <StatusBadge
                    label={c.state}
                    tone={
                      c.state === 'ENDED' || c.state === 'CONNECTED'
                        ? 'success'
                        : 'warning'
                    }
                  />
                </View>
                <Text
                  style={{ color: theme.colors.textSecondary, fontSize: 12 }}
                >
                  {formatReadableDate(c.createdAt)}
                  {c.terminationReason ? ` • ${c.terminationReason}` : ''}
                </Text>
              </View>
            );
          })
        )}
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Remote Assistance Sessions
        </Text>
        {sessions.length === 0 ? (
          <Text style={{ color: theme.colors.textSecondary }}>
            {refreshing
              ? 'Loading sessions...'
              : 'No remote sessions recorded yet.'}
          </Text>
        ) : (
          sessions.map(s => {
            const isHelper = me ? s.requesterId === me.userId : true;
            const peerId = isHelper ? s.targetUserId : s.requesterId;
            const peerLabel = peerNames[peerId] ?? 'Trusted Contact';
            return (
              <View
                key={s.sessionId}
                style={[styles.row, { borderColor: theme.colors.border }]}
              >
                <View style={styles.rowBetween}>
                  <Text
                    style={[styles.deviceTitle, { color: theme.colors.text }]}
                  >
                    {isHelper ? 'Helped' : 'Assisted by'} {peerLabel}
                  </Text>
                  <StatusBadge
                    label={s.status}
                    tone={s.status === 'ACTIVE' ? 'success' : 'neutral'}
                  />
                </View>
                <Text
                  style={{ color: theme.colors.textSecondary, fontSize: 13 }}
                >
                  {formatReadableDate(s.startedAt)} • Capabilities:{' '}
                  {s.approvedCapabilities.join(', ')}
                </Text>
              </View>
            );
          })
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
  const cap = useAppStore(s => s.capabilities);
  const [perms, setPerms] = useState({
    mic: false,
    camera: false,
    notifications: false,
    bluetooth: false,
  });
  const [fullScreenOk, setFullScreenOk] = useState(true);

  const syncPerms = async () => {
    const [p, fs] = await Promise.all([
      checkPermissionStatus(),
      IncomingCallBridge.canUseFullScreenIntent().catch(() => true),
    ]);
    setPerms(p);
    setFullScreenOk(fs);
    await onRefreshCapabilities();
  };

  useEffect(() => {
    syncPerms().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePermissionPrompt = async (
    label: string,
    requester: () => Promise<PermissionOutcome>,
  ) => {
    const outcome = await requester();
    await syncPerms();
    if (outcome === 'NEVER_ASK_AGAIN') {
      Alert.alert(
        `${label} Blocked`,
        `${label} was previously denied with "Don't ask again". Open Android App Settings to allow it.`,
        [
          {
            text: 'Open Settings',
            onPress: () => DeviceCapabilitiesBridge.openAppDetailsSettings(),
          },
          { text: 'Cancel', style: 'cancel' },
        ],
      );
    } else if (outcome === 'DENIED') {
      Alert.alert(
        `${label} Denied`,
        `${label} is needed for this feature to work.`,
      );
    }
  };

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Phone Compatibility
        </Text>
        {cap ? (
          <>
            <Text style={[styles.deviceTitle, { color: theme.colors.text }]}>
              {cap.manufacturer} {cap.model} • Android {cap.androidVersion} (API{' '}
              {cap.apiLevel})
            </Text>
            <Text style={{ color: theme.colors.textSecondary }}>
              Screen: {cap.screenWidthPx}×{cap.screenHeightPx} ({cap.densityDpi}{' '}
              dpi) • RAM: {cap.totalMemoryMb} MB
            </Text>
            <Text style={{ color: theme.colors.textSecondary }}>
              Video Encoders:{' '}
              {cap.supportedVideoCodecs.join(', ') || 'Software fallback'}
            </Text>
            <StatusBadge
              label={`Voice: ${cap.voiceCalling.status} — ${cap.voiceCalling.reason}`}
              tone={
                cap.voiceCalling.status === 'SUPPORTED' ? 'success' : 'warning'
              }
            />
            <StatusBadge
              label={`Screen Share: ${cap.screenSharing.status} — ${cap.screenSharing.reason}`}
              tone={
                cap.screenSharing.status === 'SUPPORTED' ? 'success' : 'warning'
              }
            />
            <StatusBadge
              label={`Remote Control: ${cap.remoteInteraction.status} — ${cap.remoteInteraction.reason}`}
              tone={
                cap.remoteInteraction.status === 'SUPPORTED'
                  ? 'success'
                  : 'neutral'
              }
            />
            <StatusBadge
              label={
                cap.batteryOptimizationIgnored
                  ? 'Background Reliability: Battery Unrestricted'
                  : 'Background Advisory: Battery optimization enabled (optional for killed-app ringing)'
              }
              tone={cap.batteryOptimizationIgnored ? 'success' : 'neutral'}
            />
          </>
        ) : (
          <Text style={{ color: theme.colors.textSecondary }}>
            Collecting device capabilities...
          </Text>
        )}
        <AppButton title="Refresh Diagnostics" onPress={() => syncPerms()} />
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          System Permissions & Setup
        </Text>
        <View style={styles.permRow}>
          <StatusBadge
            label={`Mic: ${perms.mic ? 'Granted' : 'Needed'}`}
            tone={perms.mic ? 'success' : 'error'}
          />
          <StatusBadge
            label={`Notifications: ${perms.notifications ? 'Granted' : 'Needed'}`}
            tone={perms.notifications ? 'success' : 'warning'}
          />
          <StatusBadge
            label={`Camera: ${perms.camera ? 'Granted' : 'Optional'}`}
            tone={perms.camera ? 'success' : 'neutral'}
          />
          <StatusBadge
            label={`Bluetooth: ${perms.bluetooth ? 'Granted' : 'Optional'}`}
            tone={perms.bluetooth ? 'success' : 'neutral'}
          />
          <StatusBadge
            label={`Lockscreen Calls: ${fullScreenOk ? 'Allowed' : 'Needed'}`}
            tone={fullScreenOk ? 'success' : 'warning'}
          />
        </View>
        <AppButton
          title={
            perms.mic
              ? 'Microphone: Granted'
              : '1. Allow Microphone (System Prompt)'
          }
          variant={perms.mic ? 'outline' : 'primary'}
          onPress={() =>
            handlePermissionPrompt('Microphone', requestMicrophonePermission)
          }
        />
        <AppButton
          title={
            perms.notifications
              ? 'Notifications: Granted'
              : '2. Allow Notifications (System Prompt)'
          }
          variant={perms.notifications ? 'outline' : 'primary'}
          onPress={() =>
            handlePermissionPrompt(
              'Notifications',
              requestNotificationPermission,
            )
          }
        />
        <AppButton
          title={
            perms.camera ? 'Camera: Granted' : '3. Allow Camera (System Prompt)'
          }
          variant="outline"
          onPress={() =>
            handlePermissionPrompt('Camera', requestCameraPermission)
          }
        />
        <AppButton
          title={
            perms.bluetooth
              ? 'Bluetooth Audio: Granted'
              : '4. Allow Bluetooth Audio (System Prompt)'
          }
          variant="outline"
          onPress={() =>
            handlePermissionPrompt(
              'Bluetooth Audio',
              requestBluetoothPermission,
            )
          }
        />
        <AppButton
          title={
            fullScreenOk
              ? 'Full-Screen Call Alerts: Allowed'
              : '5. Allow Full-Screen Incoming Calls (Settings)'
          }
          variant="outline"
          onPress={() => IncomingCallBridge.openFullScreenIntentSettings()}
        />
        <AppButton
          title="6. Battery Optimization Exemption (Optional)"
          variant="outline"
          onPress={() =>
            DeviceCapabilitiesBridge.openBatteryOptimizationSettings()
          }
        />
        <AppButton
          title="7. Accessibility Settings (Required only for Remote Control)"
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
  const user = useAppStore(s => s.user);
  const isDark = useAppStore(s => s.isDarkTheme);
  const toggleTheme = useAppStore(s => s.toggleTheme);

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [publicHandle, setPublicHandle] = useState(user?.publicHandle ?? '');
  const [discoverable, setDiscoverable] = useState(user?.discoverable ?? false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [reauthPassword, setReauthPassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    text: string;
    ok: boolean;
  } | null>(null);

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
      setStatusMsg({
        text: e instanceof Error ? e.message : 'Failed to update profile',
        ok: false,
      });
    } finally {
      setSaving(false);
    }
  };

  const finalizeLocalWipeAndSignOut = async () => {
    const store = useAppStore.getState();
    store.setActiveCall(null);
    store.setActiveSession(null);
    store.setPendingRemoteRequest(null);
    store.setDevices([]);
    store.setRelationships([]);
    store.setIncomingInvitations([]);
    store.setUser(null);
    await auth()
      .currentUser?.delete()
      .catch(() => undefined);
    await auth()
      .signOut()
      .catch(() => undefined);
    onSignedOut();
  };

  const executeDeleteAccount = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteAccount();
      await finalizeLocalWipeAndSignOut();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'REAUTH_REQUIRED') {
        setNeedsReauth(true);
        setDeleteError(
          'For security, enter your account password below to permanently delete your account.',
        );
      } else {
        setDeleteError(
          e instanceof Error
            ? e.message
            : 'Could not delete account right now.',
        );
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleReauthAndDelete = async () => {
    const currentUser = auth().currentUser;
    if (!currentUser?.email) {
      setDeleteError('Please sign out and sign back in, then delete again.');
      return;
    }
    if (!reauthPassword) {
      setDeleteError('Enter your password first.');
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      const cred = auth.EmailAuthProvider.credential(
        currentUser.email,
        reauthPassword,
      );
      await currentUser.reauthenticateWithCredential(cred);
      await currentUser.getIdToken(true);
      await api.deleteAccount();
      setNeedsReauth(false);
      setReauthPassword('');
      await finalizeLocalWipeAndSignOut();
    } catch (e) {
      setDeleteError(
        e instanceof Error ? e.message : 'Password verification failed.',
      );
    } finally {
      setDeleting(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Delete Account & All Data?',
      'This permanently deletes your account, email login, profile, devices, trusted contacts, and history from Firebase.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: () => {
            executeDeleteAccount().catch(() => undefined);
          },
        },
      ],
    );
  };

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Your Profile
        </Text>
        <TextInput
          placeholder="Display Name (e.g. Dad)"
          placeholderTextColor={theme.colors.textSecondary}
          value={displayName}
          onChangeText={setDisplayName}
          style={[
            styles.input,
            {
              color: theme.colors.text,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.background,
            },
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
            {
              color: theme.colors.text,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.background,
            },
          ]}
        />
        <View style={styles.switchRow}>
          <Text style={{ color: theme.colors.text }}>
            Allow Search Discovery
          </Text>
          <Switch value={discoverable} onValueChange={setDiscoverable} />
        </View>
        <AppButton
          title="Save Profile"
          onPress={handleSaveProfile}
          loading={saving}
        />
        {statusMsg && (
          <Text
            style={{
              color: statusMsg.ok ? theme.colors.success : theme.colors.error,
            }}
          >
            {statusMsg.text}
          </Text>
        )}
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Appearance & Management
        </Text>
        <View style={styles.switchRow}>
          <Text style={{ color: theme.colors.text }}>Dark Theme</Text>
          <Switch value={isDark} onValueChange={toggleTheme} />
        </View>
        <AppButton
          title="Manage Trusted Contacts"
          variant="outline"
          onPress={() => onNavigate('Contacts')}
        />
        <AppButton
          title="Manage Registered Devices"
          variant="outline"
          onPress={() => onNavigate('Devices')}
        />
        <AppButton
          title="Compatibility & Permissions"
          variant="outline"
          onPress={() => onNavigate('Diagnostics')}
        />
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Help & Troubleshooting
        </Text>
        <Text style={[styles.helpText, { color: theme.colors.textSecondary }]}>
          • Calls delayed on Xiaomi/Redmi? Open Diagnostics → Battery
          Optimization and choose "No restrictions".{'\n'}• Black screen on
          banking apps? Android's FLAG_SECURE blocks capture on sensitive apps.
          {'\n'}• Remote gestures not tapping? Make sure Screen Sharing is
          active AND Dad's Mobile Accessibility is enabled in Settings.
        </Text>
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.error }]}>
          Account
        </Text>
        <AppButton
          title="Sign Out"
          variant="outline"
          onPress={async () => {
            await auth()
              .signOut()
              .catch(() => undefined);
            onSignedOut();
          }}
        />
        <AppButton
          title="Delete Account & Data"
          variant="danger"
          loading={deleting}
          onPress={confirmDelete}
        />
        {needsReauth && (
          <View style={styles.reauthBox}>
            <TextInput
              placeholder="Confirm your password to delete"
              placeholderTextColor={theme.colors.textSecondary}
              secureTextEntry
              value={reauthPassword}
              onChangeText={setReauthPassword}
              style={[
                styles.input,
                {
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                  backgroundColor: theme.colors.background,
                },
              ]}
            />
            <AppButton
              title="Verify & Permanently Delete"
              variant="danger"
              loading={deleting}
              onPress={handleReauthAndDelete}
            />
          </View>
        )}
        {deleteError && (
          <Text style={{ color: theme.colors.error }}>{deleteError}</Text>
        )}
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 19, fontWeight: '800' },
  deviceTitle: { fontSize: 15, fontWeight: '700' },
  row: { paddingVertical: 10, borderBottomWidth: 1, gap: 6 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  permRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reauthBox: { gap: 8, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  helpText: { fontSize: 13, lineHeight: 20 },
});
