import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import auth from '@react-native-firebase/auth';
import type {
  CallRecord,
  RemoteSessionRecord,
} from '@remote-assist/shared-types';
import {
  APP_BRAND,
  AppButton,
  Card,
  FormField,
  formatReadableDate,
  ScreenContainer,
  SearchBar,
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
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'ALL' | 'CALLS' | 'SESSIONS'>(
    'ALL',
  );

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

  const q = searchQuery.trim().toLowerCase();
  const filteredCalls = calls.filter(c => {
    if (!q) return true;
    const isOutgoing = me ? c.callerId === me.userId : true;
    const peerId = isOutgoing ? c.calleeId : c.callerId;
    const peerLabel = (peerNames[peerId] ?? 'Trusted Contact').toLowerCase();
    const typeLabel = (c.callType ?? 'audio').toLowerCase();
    return (
      peerLabel.includes(q) ||
      typeLabel.includes(q) ||
      c.state.toLowerCase().includes(q)
    );
  });

  const filteredSessions = sessions.filter(s => {
    if (!q) return true;
    const isHelper = me ? s.requesterId === me.userId : true;
    const peerId = isHelper ? s.targetUserId : s.requesterId;
    const peerLabel = (peerNames[peerId] ?? 'Trusted Contact').toLowerCase();
    return (
      peerLabel.includes(q) ||
      s.status.toLowerCase().includes(q) ||
      s.approvedCapabilities.join(' ').toLowerCase().includes(q)
    );
  });

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={load}>
      <Card>
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search history by name, type, or status"
        />
        <View style={styles.permRow}>
          {(
            [
              { key: 'ALL', label: 'All Activity' },
              { key: 'CALLS', label: `Calls (${calls.length})` },
              { key: 'SESSIONS', label: `Remote Assist (${sessions.length})` },
            ] as const
          ).map(tab => (
            <AppButton
              key={tab.key}
              title={tab.label}
              variant={filterTab === tab.key ? 'tonal' : 'outline'}
              compact
              onPress={() => setFilterTab(tab.key)}
            />
          ))}
        </View>
      </Card>

      {errorMsg && (
        <Card>
          <Text style={[styles.heading, { color: theme.colors.error }]}>
            Could Not Load History
          </Text>
          <Text
            style={[styles.bodyText, { color: theme.colors.textSecondary }]}
          >
            {errorMsg}
          </Text>
          <AppButton title="Retry" variant="outline" compact onPress={load} />
        </Card>
      )}

      {(filterTab === 'ALL' || filterTab === 'CALLS') && (
        <Card>
          <Text style={[styles.heading, { color: theme.colors.text }]}>
            Recent Calls
          </Text>
          {filteredCalls.length === 0 ? (
            <Text
              style={[styles.bodyText, { color: theme.colors.textSecondary }]}
            >
              {refreshing
                ? 'Loading calls...'
                : q
                  ? 'No calls match your search.'
                  : 'No calls recorded yet.'}
            </Text>
          ) : (
            filteredCalls.map(c => {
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
                      {isOutgoing ? 'Outgoing' : 'Incoming'} · {peerLabel}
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
                    style={[
                      styles.metaText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    {typeLabel} · {formatReadableDate(c.createdAt)}
                    {c.terminationReason ? ` · ${c.terminationReason}` : ''}
                  </Text>
                </View>
              );
            })
          )}
        </Card>
      )}

      {(filterTab === 'ALL' || filterTab === 'SESSIONS') && (
        <Card>
          <Text style={[styles.heading, { color: theme.colors.text }]}>
            Remote Assistance Sessions
          </Text>
          {filteredSessions.length === 0 ? (
            <Text
              style={[styles.bodyText, { color: theme.colors.textSecondary }]}
            >
              {refreshing
                ? 'Loading sessions...'
                : q
                  ? 'No remote sessions match your search.'
                  : 'No remote sessions recorded yet.'}
            </Text>
          ) : (
            filteredSessions.map(s => {
              const isHelper = me ? s.requesterId === me.userId : true;
              const peerId = isHelper ? s.targetUserId : s.requesterId;
              const peerLabel = peerNames[peerId] ?? 'Trusted Contact';
              const capLabels = s.approvedCapabilities
                .map(cap =>
                  cap === 'screen_share' ? 'Screen View' : 'Touch Control',
                )
                .join(' + ');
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
                    style={[
                      styles.metaText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    {formatReadableDate(s.startedAt)} · {capLabels}
                  </Text>
                </View>
              );
            })
          )}
        </Card>
      )}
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
              {cap.manufacturer} {cap.model} · Android {cap.androidVersion} (API{' '}
              {cap.apiLevel})
            </Text>
            <Text
              style={[styles.bodyText, { color: theme.colors.textSecondary }]}
            >
              Screen: {cap.screenWidthPx}×{cap.screenHeightPx} ({cap.densityDpi}{' '}
              dpi) · RAM: {cap.totalMemoryMb} MB
            </Text>
            <Text
              style={[styles.bodyText, { color: theme.colors.textSecondary }]}
            >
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
                  : 'Background Advisory: Battery optimization enabled'
              }
              tone={cap.batteryOptimizationIgnored ? 'success' : 'neutral'}
            />
          </>
        ) : (
          <Text
            style={[styles.bodyText, { color: theme.colors.textSecondary }]}
          >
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
          title="7. Accessibility Settings (Required for Remote Control)"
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
    setStatusMsg(null);
    const cleanName = displayName.trim();
    const cleanHandle = publicHandle.trim().toLowerCase();
    if (cleanName.length < 2 || cleanName.length > 60) {
      setStatusMsg({
        text: 'Display Name must be between 2 and 60 characters.',
        ok: false,
      });
      return;
    }
    if (!/^[a-z0-9_]{3,32}$/.test(cleanHandle)) {
      setStatusMsg({
        text: 'Username must be 3–32 characters using lowercase letters, numbers, or underscores.',
        ok: false,
      });
      return;
    }
    setSaving(true);
    try {
      await api.updateProfile({
        displayName: cleanName,
        publicHandle: cleanHandle,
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

  const handleContactSupport = () => {
    const subject = encodeURIComponent(
      `${APP_BRAND.name} Support (@${user?.publicHandle ?? 'user'})`,
    );
    const body = encodeURIComponent(
      `Account Handle: @${user?.publicHandle ?? 'unknown'}\nService Domain: ${APP_BRAND.domain}\n\nHow can we help?\n`,
    );
    Linking.openURL(
      `mailto:${APP_BRAND.supportEmail}?subject=${subject}&body=${body}`,
    ).catch(() => {
      Alert.alert(
        'Contact Support',
        `Email us at ${APP_BRAND.supportEmail} for assistance with ${APP_BRAND.name} (${APP_BRAND.domain}).`,
      );
    });
  };

  return (
    <ScreenContainer keyboardAvoiding>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Your Profile
        </Text>
        <FormField
          label="Full Name"
          placeholder="Display Name (e.g. Dad)"
          autoCapitalize="words"
          maxLength={60}
          value={displayName}
          onChangeText={setDisplayName}
        />
        <FormField
          label="Username"
          prefix="@"
          placeholder="lowercase letters, numbers, _"
          autoCapitalize="none"
          maxLength={32}
          value={publicHandle}
          onChangeText={t =>
            setPublicHandle(t.toLowerCase().replace(/[^a-z0-9_]/g, ''))
          }
        />
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <Text style={[styles.switchTitle, { color: theme.colors.text }]}>
              Allow Search Discovery
            </Text>
            <Text
              style={[styles.metaText, { color: theme.colors.textSecondary }]}
            >
              Let family search for your @username
            </Text>
          </View>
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
          <Text style={[styles.switchTitle, { color: theme.colors.text }]}>
            Dark Theme
          </Text>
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
          {APP_BRAND.name} · Guide & Contact
        </Text>
        <Text style={[styles.metaText, { color: theme.colors.textSecondary }]}>
          Domain: {APP_BRAND.domain} · Version {APP_BRAND.version}
        </Text>
        <Text style={[styles.helpText, { color: theme.colors.textSecondary }]}>
          • Calls delayed on Xiaomi/Redmi? Open Diagnostics → Battery
          Optimization → No restrictions.{'\n'}• Black screen on banking apps?
          Android blocks capture on protected screens automatically.{'\n'}•
          Remote gestures inactive? Ensure Screen Sharing is ON and{' '}
          {APP_BRAND.name} Accessibility is enabled in Android Settings.
        </Text>
        <View style={styles.permRow}>
          <AppButton
            title="Contact Support"
            variant="tonal"
            compact
            flex
            onPress={handleContactSupport}
          />
          <AppButton
            title="Share App Details"
            variant="outline"
            compact
            flex
            onPress={() =>
              Share.share({
                message: `Install ${APP_BRAND.name} (${APP_BRAND.domain}) and add me with username @${user?.publicHandle ?? ''}`,
              }).catch(() => undefined)
            }
          />
        </View>
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.error }]}>
          Account Security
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
            <FormField
              label="Confirm Password"
              placeholder="Enter password to permanently delete"
              secureTextEntry
              showPasswordToggle
              value={reauthPassword}
              onChangeText={setReauthPassword}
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
          <Text style={[styles.bodyText, { color: theme.colors.error }]}>
            {deleteError}
          </Text>
        )}
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heading: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  deviceTitle: { fontSize: 15, fontWeight: '700' },
  metaText: { fontSize: 12 },
  bodyText: { fontSize: 13, lineHeight: 19 },
  switchTitle: { fontSize: 15, fontWeight: '600' },
  row: { paddingVertical: 10, borderBottomWidth: 1, gap: 6 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  permRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reauthBox: { gap: 10, marginTop: 4 },
  helpText: { fontSize: 13, lineHeight: 20 },
});
