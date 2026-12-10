import React, { useEffect, useState } from 'react';
import {
  Alert,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type {
  CallRecord,
  CallType,
  PublicUserSummary,
} from '@remote-assist/shared-types';
import {
  AppButton,
  Avatar,
  Card,
  formatReadableDate,
  ScreenContainer,
  StatusBadge,
  useTheme,
} from '../components/UI';
import { useAppStore } from '../state/useAppStore';
import { requestEssentialCallPermissions } from '../services/RuntimePermissions';
import { DeviceCapabilitiesBridge } from '../native/NativeModules';
import type { ApiClient } from '../services/ApiClient';

export function HomeDashboardScreen({
  api,
  onStartCall,
  onNavigate,
  onRefresh,
}: {
  api: ApiClient;
  onStartCall: (peerId: string, peerName: string, callType: CallType) => void;
  onNavigate: (screen: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const theme = useTheme();
  const user = useAppStore(s => s.user);
  const connectionPhase = useAppStore(s => s.connectionPhase);
  const initError = useAppStore(s => s.initError);
  const capabilities = useAppStore(s => s.capabilities);
  const relationships = useAppStore(s => s.relationships);
  const devices = useAppStore(s => s.devices);
  const incomingInvitations = useAppStore(s => s.incomingInvitations);
  const [refreshing, setRefreshing] = useState(false);
  const [recentCalls, setRecentCalls] = useState<CallRecord[]>([]);

  const badgeLabel =
    connectionPhase === 'CONNECTED' && user
      ? 'Online'
      : connectionPhase === 'DEGRADED'
        ? 'Limited'
        : connectionPhase === 'RECONNECTING'
          ? 'Reconnecting'
          : connectionPhase === 'OFFLINE' || connectionPhase === 'ERROR'
            ? 'Offline'
            : 'Connecting';
  const badgeTone =
    connectionPhase === 'CONNECTED' && user
      ? 'success'
      : connectionPhase === 'OFFLINE' || connectionPhase === 'ERROR'
        ? 'error'
        : 'warning';

  useEffect(() => {
    if (!user) return;
    api
      .getCallHistory()
      .then(res => setRecentCalls(res.calls.slice(0, 3)))
      .catch(() => undefined);
  }, [api, user]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
      const res = await api
        .getCallHistory()
        .catch(() => ({ calls: [] as CallRecord[] }));
      setRecentCalls(res.calls.slice(0, 3));
    } finally {
      setRefreshing(false);
    }
  };

  const activeDevices = devices.filter(d => d.revokedAt === null);

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={handleRefresh}>
      {/* User Profile Container */}
      <Card>
        <View style={styles.profileRow}>
          <Avatar name={user?.displayName ?? 'U'} size={52} />
          <View style={styles.flex}>
            <Text style={[styles.heading, { color: theme.colors.text }]}>
              {user
                ? user.displayName
                : connectionPhase === 'ERROR' || connectionPhase === 'OFFLINE'
                  ? 'Connection Issue'
                  : 'Initializing Profile...'}
            </Text>
            <Text style={{ color: theme.colors.textSecondary }}>
              {user
                ? `@${user.publicHandle} • ID: ${user.userId.slice(0, 8)}`
                : connectionPhase === 'ERROR' || connectionPhase === 'OFFLINE'
                  ? 'Tap Retry below to sync your account'
                  : 'Syncing profile with server...'}
            </Text>
          </View>
          <StatusBadge label={badgeLabel} tone={badgeTone} />
        </View>

        {(connectionPhase === 'ERROR' ||
          connectionPhase === 'OFFLINE' ||
          connectionPhase === 'DEGRADED') && (
          <View
            style={[
              styles.feedbackBox,
              { backgroundColor: theme.colors.errorSoft },
            ]}
          >
            <Text style={{ color: theme.colors.error, fontWeight: '700' }}>
              {initError ??
                'Connection to server interrupted. Pull down or tap Retry.'}
            </Text>
            <View style={styles.rowWrap}>
              <AppButton
                title="Retry Connection"
                compact
                loading={refreshing}
                onPress={handleRefresh}
              />
              {connectionPhase === 'DEGRADED' && (
                <AppButton
                  title="Your Devices"
                  variant="outline"
                  compact
                  onPress={() => onNavigate('Devices')}
                />
              )}
            </View>
          </View>
        )}

        {capabilities && (
          <TouchableOpacity
            onPress={() => onNavigate('Diagnostics')}
            style={styles.rowWrap}
          >
            <StatusBadge
              label={`Voice: ${capabilities.voiceCalling.status}`}
              tone={
                capabilities.voiceCalling.status === 'SUPPORTED'
                  ? 'success'
                  : capabilities.voiceCalling.status === 'DEGRADED'
                    ? 'warning'
                    : 'error'
              }
            />
            <StatusBadge
              label={`Screen: ${capabilities.screenSharing.status}`}
              tone={
                capabilities.screenSharing.status === 'SUPPORTED'
                  ? 'success'
                  : capabilities.screenSharing.status === 'DEGRADED'
                    ? 'warning'
                    : 'error'
              }
            />
            <StatusBadge
              label={`Gestures: ${capabilities.remoteInteraction.status}`}
              tone={
                capabilities.remoteInteraction.status === 'SUPPORTED'
                  ? 'success'
                  : 'neutral'
              }
            />
          </TouchableOpacity>
        )}
      </Card>

      {/* Quick Native Permission Prompt Banner when critical permissions are missing (BUG-007) */}
      {capabilities &&
        (!capabilities.micPermissionGranted ||
          !capabilities.notificationPermissionGranted) && (
          <Card
            style={{ ...styles.alertCard, borderColor: theme.colors.warning }}
          >
            <Text style={[styles.subheading, { color: theme.colors.warning }]}>
              Allow Call & Notification Permissions
            </Text>
            <Text style={{ color: theme.colors.textSecondary }}>
              Grant Microphone and Notification permissions using Android's
              native system dialog so incoming calls ring and work immediately.
            </Text>
            <AppButton
              title="Allow Permissions Now"
              onPress={async () => {
                const res = await requestEssentialCallPermissions();
                await onRefresh();
                if (
                  res.mic === 'NEVER_ASK_AGAIN' ||
                  res.notifications === 'NEVER_ASK_AGAIN'
                ) {
                  Alert.alert(
                    'Open Settings',
                    'Some permissions were permanently denied. Allow them in Android Settings.',
                    [
                      {
                        text: 'Open Settings',
                        onPress: () =>
                          DeviceCapabilitiesBridge.openAppDetailsSettings(),
                      },
                      { text: 'Cancel', style: 'cancel' },
                    ],
                  );
                }
              }}
            />
          </Card>
        )}

      {/* Pending Invitations Alert */}
      {incomingInvitations.length > 0 && (
        <Card
          style={{ ...styles.alertCard, borderColor: theme.colors.warning }}
        >
          <Text style={[styles.subheading, { color: theme.colors.warning }]}>
            {incomingInvitations.length} Pending Pairing Invitation(s)
          </Text>
          <AppButton
            title="Review Invitations"
            variant="secondary"
            onPress={() => onNavigate('Pairing')}
          />
        </Card>
      )}

      {/* Contacts & Quick Connection Container */}
      <Card>
        <View style={styles.sectionHeader}>
          <Text style={[styles.subheading, { color: theme.colors.text }]}>
            Trusted Contacts
          </Text>
          <TouchableOpacity onPress={() => onNavigate('Pairing')}>
            <Text style={[styles.linkText, { color: theme.colors.primary }]}>
              + Add Contact
            </Text>
          </TouchableOpacity>
        </View>

        {relationships.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
              No trusted contacts yet
            </Text>
            <Text
              style={[styles.emptyDesc, { color: theme.colors.textSecondary }]}
            >
              Tap Pair Phones below to link your phone and your father's phone
              with an 8-character code.
            </Text>
            <AppButton
              title="Pair Phones"
              onPress={() => onNavigate('Pairing')}
            />
          </View>
        ) : (
          relationships.map(rel => (
            <View
              key={rel.relationshipId}
              style={[styles.contactCard, { borderColor: theme.colors.border }]}
            >
              <View style={styles.contactTop}>
                <Avatar name={rel.peer.displayName} size={44} />
                <View style={styles.flex}>
                  <Text
                    style={[styles.contactName, { color: theme.colors.text }]}
                  >
                    {rel.peer.displayName}
                  </Text>
                  <Text style={{ color: theme.colors.textSecondary }}>
                    @{rel.peer.publicHandle}
                  </Text>
                </View>
                <StatusBadge
                  label={rel.online ? 'Online' : 'Offline'}
                  tone={rel.online ? 'success' : 'neutral'}
                />
              </View>
              <View style={styles.rowWrap}>
                <AppButton
                  title="Audio Call"
                  compact
                  onPress={() =>
                    onStartCall(rel.peer.userId, rel.peer.displayName, 'audio')
                  }
                />
                <AppButton
                  title="Video Call"
                  variant="secondary"
                  compact
                  onPress={() =>
                    onStartCall(rel.peer.userId, rel.peer.displayName, 'video')
                  }
                />
                <AppButton
                  title="Remote Assist"
                  variant="outline"
                  compact
                  onPress={() =>
                    onStartCall(
                      rel.peer.userId,
                      rel.peer.displayName,
                      'remote_assist',
                    )
                  }
                />
              </View>
            </View>
          ))
        )}
      </Card>

      {/* Recent Calls Container */}
      <Card>
        <View style={styles.sectionHeader}>
          <Text style={[styles.subheading, { color: theme.colors.text }]}>
            Recent Calls
          </Text>
          <TouchableOpacity onPress={() => onNavigate('History')}>
            <Text style={[styles.linkText, { color: theme.colors.primary }]}>
              View All
            </Text>
          </TouchableOpacity>
        </View>
        {recentCalls.length === 0 ? (
          <Text style={{ color: theme.colors.textSecondary }}>
            No recent calls yet.
          </Text>
        ) : (
          recentCalls.map(c => (
            <View
              key={c.callId}
              style={[styles.recentRow, { borderColor: theme.colors.border }]}
            >
              <Text style={[styles.recentTitle, { color: theme.colors.text }]}>
                {(c.callType ?? 'audio').toUpperCase()} • {c.state}
              </Text>
              <Text style={{ color: theme.colors.textSecondary }}>
                {formatReadableDate(c.createdAt)}
              </Text>
            </View>
          ))
        )}
      </Card>

      {/* Connected Devices & Quick Actions Container */}
      <Card>
        <View style={styles.sectionHeader}>
          <Text style={[styles.subheading, { color: theme.colors.text }]}>
            Your Devices ({activeDevices.length} Active)
          </Text>
          <TouchableOpacity onPress={() => onNavigate('Devices')}>
            <Text style={[styles.linkText, { color: theme.colors.primary }]}>
              Manage
            </Text>
          </TouchableOpacity>
        </View>
        <View style={styles.rowWrap}>
          <AppButton
            title="Find Users"
            variant="outline"
            compact
            onPress={() => onNavigate('Discovery')}
          />
          <AppButton
            title="Diagnostics"
            variant="outline"
            compact
            onPress={() => onNavigate('Diagnostics')}
          />
          <AppButton
            title="Contacts"
            variant="outline"
            compact
            onPress={() => onNavigate('Contacts')}
          />
        </View>
      </Card>
    </ScreenContainer>
  );
}

export function UserDiscoveryScreen({ api }: { api: ApiClient }) {
  const theme = useTheme();
  const deviceId = useAppStore(s => s.deviceId);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicUserSummary[]>([]);
  const [statusMsg, setStatusMsg] = useState<{
    text: string;
    ok: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [invitedIds, setInvitedIds] = useState<Record<string, boolean>>({});

  const handleSearch = async () => {
    setStatusMsg(null);
    setLoading(true);
    try {
      const res = await api.searchUsers(query.trim().replace(/^@+/, ''));
      setResults(res.users);
      if (res.users.length === 0) {
        setStatusMsg({
          text: 'No discoverable user found. Ask them to turn on Allow Search Discovery in Settings, or use a Pairing Code.',
          ok: false,
        });
      }
    } catch (e) {
      setStatusMsg({
        text: e instanceof Error ? e.message : 'Search failed',
        ok: false,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleInvite = async (u: PublicUserSummary) => {
    if (!deviceId) {
      setStatusMsg({
        text: 'Phone registration is still completing. Return Home and tap Retry.',
        ok: false,
      });
      return;
    }
    setInvitingId(u.userId);
    setStatusMsg(null);
    try {
      await api.sendDirectInvite(deviceId, u.userId);
      setInvitedIds(prev => ({ ...prev, [u.userId]: true }));
      setStatusMsg({
        text: `Invitation sent to ${u.displayName}! They can tap Accept on the popup or Pair tab.`,
        ok: true,
      });
    } catch (e) {
      setStatusMsg({
        text: e instanceof Error ? e.message : 'Could not send invitation',
        ok: false,
      });
    } finally {
      setInvitingId(null);
    }
  };

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Find Trusted Users
        </Text>
        <Text style={{ color: theme.colors.textSecondary }}>
          Enter the user's handle or display name. Users are hidden by default
          unless they enable Search Discovery in Settings.
        </Text>
        <TextInput
          placeholder="Handle or name (e.g. dad_phone)"
          placeholderTextColor={theme.colors.textSecondary}
          autoCapitalize="none"
          value={query}
          onChangeText={setQuery}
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
          title="Search Users"
          onPress={handleSearch}
          loading={loading}
        />
        {statusMsg && (
          <View
            style={[
              styles.feedbackBox,
              {
                backgroundColor: statusMsg.ok
                  ? theme.colors.successSoft
                  : theme.colors.errorSoft,
              },
            ]}
          >
            <Text
              style={{
                color: statusMsg.ok ? theme.colors.success : theme.colors.error,
              }}
            >
              {statusMsg.text}
            </Text>
          </View>
        )}
        {results.map(u => (
          <View
            key={u.userId}
            style={[styles.contactRow, { borderColor: theme.colors.border }]}
          >
            <Avatar name={u.displayName} size={38} />
            <View style={styles.flex}>
              <Text style={[styles.contactName, { color: theme.colors.text }]}>
                {u.displayName}
              </Text>
              <Text style={{ color: theme.colors.textSecondary }}>
                @{u.publicHandle}
              </Text>
            </View>
            <AppButton
              title={invitedIds[u.userId] ? 'Invited' : 'Invite'}
              variant={invitedIds[u.userId] ? 'outline' : 'primary'}
              compact
              loading={invitingId === u.userId}
              onPress={() => handleInvite(u)}
            />
          </View>
        ))}
      </Card>
    </ScreenContainer>
  );
}

export function PairingScreen({
  api,
  onRefresh,
}: {
  api: ApiClient;
  onRefresh: () => Promise<void>;
}) {
  const theme = useTheme();
  const deviceId = useAppStore(s => s.deviceId);
  const incomingInvitations = useAppStore(s => s.incomingInvitations);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [redeemInput, setRedeemInput] = useState('');
  const [feedback, setFeedback] = useState<{
    text: string;
    ok: boolean;
  } | null>(null);
  const [loadingGen, setLoadingGen] = useState(false);
  const [loadingRedeem, setLoadingRedeem] = useState(false);

  const handleGenerate = async () => {
    if (!deviceId) return;
    setFeedback(null);
    setLoadingGen(true);
    try {
      const res = await api.createOneTimeCode(deviceId);
      setGeneratedCode(res.oneTimeCode);
    } catch (e) {
      setFeedback({
        text: e instanceof Error ? e.message : 'Failed to generate code',
        ok: false,
      });
    } finally {
      setLoadingGen(false);
    }
  };

  const handleRedeem = async () => {
    if (!deviceId) return;
    setFeedback(null);
    setLoadingRedeem(true);
    try {
      const res = await api.redeemPairingCode(
        redeemInput.trim().toUpperCase(),
        deviceId,
      );
      setFeedback({
        text: `Paired with ${res.issuer.displayName} (${res.issuer.deviceName})`,
        ok: true,
      });
      setRedeemInput('');
      await onRefresh();
    } catch (e) {
      setFeedback({
        text:
          e instanceof Error ? e.message : 'Invalid or expired pairing code',
        ok: false,
      });
    } finally {
      setLoadingRedeem(false);
    }
  };

  const handleRespond = async (
    invId: string,
    decision: 'APPROVE' | 'REJECT',
  ) => {
    if (!deviceId) return;
    try {
      await api.respondToInvitation(invId, decision, deviceId);
      await onRefresh();
    } catch (e) {
      setFeedback({
        text: e instanceof Error ? e.message : 'Could not respond',
        ok: false,
      });
    }
  };

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Share a Pairing Code
        </Text>
        <Text style={{ color: theme.colors.textSecondary }}>
          Generate a single-use 8-character code (valid for 10 minutes) and
          enter it on your father's phone.
        </Text>
        <AppButton
          title="Generate One-Time Code"
          onPress={handleGenerate}
          loading={loadingGen}
        />
        {generatedCode && (
          <View
            style={[
              styles.codeBox,
              { backgroundColor: theme.colors.primarySoft },
            ]}
          >
            <Text style={[styles.codeText, { color: theme.colors.primary }]}>
              {generatedCode}
            </Text>
            <AppButton
              title="Share Code"
              variant="outline"
              compact
              onPress={() =>
                Share.share({
                  message: `Use this one-time code in Dad's Mobile to pair with me: ${generatedCode}`,
                }).catch(() => undefined)
              }
            />
          </View>
        )}
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Enter a Pairing Code
        </Text>
        <TextInput
          placeholder="8-character code (e.g. ABCD2345)"
          placeholderTextColor={theme.colors.textSecondary}
          autoCapitalize="characters"
          maxLength={8}
          value={redeemInput}
          onChangeText={setRedeemInput}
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
          title="Pair Contact"
          onPress={handleRedeem}
          loading={loadingRedeem}
        />
        {feedback && (
          <View
            style={[
              styles.feedbackBox,
              {
                backgroundColor: feedback.ok
                  ? theme.colors.successSoft
                  : theme.colors.errorSoft,
              },
            ]}
          >
            <Text
              style={{
                color: feedback.ok ? theme.colors.success : theme.colors.error,
              }}
            >
              {feedback.text}
            </Text>
          </View>
        )}
      </Card>

      {incomingInvitations.map(inv => (
        <Card key={inv.invitationId}>
          <Text style={[styles.subheading, { color: theme.colors.text }]}>
            Invitation from {inv.issuerDisplayName}
          </Text>
          <Text style={{ color: theme.colors.textSecondary }}>
            Device: {inv.issuerDeviceName}
          </Text>
          <View style={styles.rowWrap}>
            <AppButton
              title="Approve"
              compact
              onPress={() => handleRespond(inv.invitationId, 'APPROVE')}
            />
            <AppButton
              title="Reject"
              variant="danger"
              compact
              onPress={() => handleRespond(inv.invitationId, 'REJECT')}
            />
          </View>
        </Card>
      ))}
    </ScreenContainer>
  );
}

export function TrustedContactsAndDevicesScreen({
  api,
  mode,
  onRefresh,
  onDeviceRevoked,
}: {
  api: ApiClient;
  mode: 'contacts' | 'devices';
  onRefresh: () => Promise<void>;
  onDeviceRevoked?: (deviceId: string) => Promise<void> | void;
}) {
  const theme = useTheme();
  const relationships = useAppStore(s => s.relationships);
  const devices = useAppStore(s => s.devices);
  const currentDeviceId = useAppStore(s => s.deviceId);
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const [reportDesc, setReportDesc] = useState('');
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [clearingRevoked, setClearingRevoked] = useState(false);

  const confirmAndRevokeDevice = (
    targetId: string,
    label: string,
    isCurrentPhone: boolean,
  ) => {
    Alert.alert(
      isCurrentPhone ? 'Revoke This Phone?' : 'Revoke Device?',
      isCurrentPhone
        ? 'Revoking this phone will immediately end all active calls/sessions and sign this device out.'
        : `Revoking "${label}" will disconnect it immediately and block future access until re-paired.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke Device',
          style: 'destructive',
          onPress: async () => {
            setBusyDeviceId(targetId);
            try {
              await api.revokeDevice(targetId);
              if (onDeviceRevoked) {
                await onDeviceRevoked(targetId);
              } else if (!isCurrentPhone) {
                await onRefresh();
              }
            } catch (e) {
              Alert.alert(
                'Revoke Failed',
                e instanceof Error ? e.message : 'Could not revoke device.',
              );
            } finally {
              setBusyDeviceId(null);
            }
          },
        },
      ],
    );
  };

  const confirmAndDeleteDevice = (
    targetId: string,
    label: string,
    isCurrentPhone: boolean,
  ) => {
    Alert.alert(
      isCurrentPhone ? 'Delete This Phone?' : 'Delete Device?',
      isCurrentPhone
        ? 'Deleting this device removes it from your device list, stops active calls/sessions, and signs out this phone.'
        : `Permanently remove "${label}" from your Registered Devices list?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: async () => {
            setBusyDeviceId(targetId);
            try {
              await api.deleteDevice(targetId);
              if (isCurrentPhone && onDeviceRevoked) {
                await onDeviceRevoked(targetId);
              } else {
                await onRefresh();
              }
            } catch (e) {
              Alert.alert(
                'Delete Failed',
                e instanceof Error ? e.message : 'Could not delete device.',
              );
            } finally {
              setBusyDeviceId(null);
            }
          },
        },
      ],
    );
  };

  const handleDeleteAllRevoked = async () => {
    const revokedList = devices.filter(d => d.revokedAt !== null);
    if (revokedList.length === 0) return;
    Alert.alert(
      'Delete All Revoked Devices?',
      `Permanently remove ${revokedList.length} revoked device record(s) from your account?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete All',
          style: 'destructive',
          onPress: async () => {
            setClearingRevoked(true);
            try {
              for (const d of revokedList) {
                await api.deleteDevice(d.deviceId);
              }
              await onRefresh();
            } catch (e) {
              Alert.alert(
                'Cleanup Failed',
                e instanceof Error
                  ? e.message
                  : 'Could not delete some devices.',
              );
            } finally {
              setClearingRevoked(false);
            }
          },
        },
      ],
    );
  };

  if (mode === 'devices') {
    const revokedCount = devices.filter(d => d.revokedAt !== null).length;
    return (
      <ScreenContainer>
        <Card>
          <View style={styles.sectionHeader}>
            <Text style={[styles.heading, { color: theme.colors.text }]}>
              Registered Devices
            </Text>
            {revokedCount > 0 && (
              <AppButton
                title={`Clear Revoked (${revokedCount})`}
                variant="outline"
                compact
                loading={clearingRevoked}
                onPress={handleDeleteAllRevoked}
              />
            )}
          </View>
          {devices.length === 0 ? (
            <Text style={{ color: theme.colors.textSecondary }}>
              No registered devices found.
            </Text>
          ) : (
            devices.map(d => {
              const isCurrent = d.deviceId === currentDeviceId;
              return (
                <View
                  key={d.deviceId}
                  style={[
                    styles.contactRow,
                    { borderColor: theme.colors.border },
                  ]}
                >
                  <View style={styles.flex}>
                    <Text
                      style={[styles.contactName, { color: theme.colors.text }]}
                    >
                      {d.deviceName} {isCurrent ? '(This Phone)' : ''}
                    </Text>
                    <Text style={{ color: theme.colors.textSecondary }}>
                      {d.manufacturer} {d.model} • Android {d.androidVersion}{' '}
                      (API {d.apiLevel})
                    </Text>
                    <StatusBadge
                      label={d.revokedAt ? 'Revoked' : 'Active'}
                      tone={d.revokedAt ? 'error' : 'success'}
                    />
                  </View>
                  <View style={styles.colGap}>
                    {!d.revokedAt && (
                      <AppButton
                        title="Revoke"
                        variant="outline"
                        compact
                        loading={busyDeviceId === d.deviceId}
                        onPress={() =>
                          confirmAndRevokeDevice(
                            d.deviceId,
                            d.deviceName,
                            isCurrent,
                          )
                        }
                      />
                    )}
                    <AppButton
                      title="Delete"
                      variant="danger"
                      compact
                      loading={busyDeviceId === d.deviceId}
                      onPress={() =>
                        confirmAndDeleteDevice(
                          d.deviceId,
                          d.deviceName,
                          isCurrent,
                        )
                      }
                    />
                  </View>
                </View>
              );
            })
          )}
        </Card>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Manage Trusted Contacts
        </Text>
        {relationships.length === 0 ? (
          <Text style={{ color: theme.colors.textSecondary }}>
            No trusted contacts yet.
          </Text>
        ) : (
          relationships.map(rel => (
            <View
              key={rel.relationshipId}
              style={[styles.contactRow, { borderColor: theme.colors.border }]}
            >
              <Avatar name={rel.peer.displayName} size={38} />
              <View style={styles.flex}>
                <Text
                  style={[styles.contactName, { color: theme.colors.text }]}
                >
                  {rel.peer.displayName}
                </Text>
                <Text style={{ color: theme.colors.textSecondary }}>
                  @{rel.peer.publicHandle}
                </Text>
              </View>
              <View style={styles.colGap}>
                <AppButton
                  title="Remove"
                  variant="outline"
                  compact
                  onPress={() => {
                    Alert.alert(
                      'Remove Trusted Contact?',
                      `Remove ${rel.peer.displayName} from your trusted contacts?`,
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Remove',
                          style: 'destructive',
                          onPress: async () => {
                            try {
                              await api.removeRelationship(rel.relationshipId);
                              await onRefresh();
                            } catch (e) {
                              Alert.alert(
                                'Remove Failed',
                                e instanceof Error
                                  ? e.message
                                  : 'Could not remove contact',
                              );
                            }
                          },
                        },
                      ],
                    );
                  }}
                />
                <AppButton
                  title="Block"
                  variant="danger"
                  compact
                  onPress={() => setReportTarget(rel.peer.userId)}
                />
              </View>
            </View>
          ))
        )}
      </Card>
      {reportTarget && (
        <Card>
          <Text style={[styles.subheading, { color: theme.colors.error }]}>
            Block & Report User
          </Text>
          <TextInput
            placeholder="Reason for blocking/reporting"
            placeholderTextColor={theme.colors.textSecondary}
            value={reportDesc}
            onChangeText={setReportDesc}
            style={[
              styles.input,
              {
                color: theme.colors.text,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.background,
              },
            ]}
          />
          <View style={styles.rowWrap}>
            <AppButton
              title="Block & Submit Report"
              variant="danger"
              onPress={async () => {
                try {
                  await api.reportAbuse({
                    reportedUserId: reportTarget,
                    category: 'HARASSMENT',
                    description:
                      reportDesc.trim().length >= 5
                        ? reportDesc.trim()
                        : 'User reported and blocked',
                    sessionId: null,
                    callId: null,
                    alsoBlock: true,
                  });
                  setReportTarget(null);
                  setReportDesc('');
                  await onRefresh();
                } catch (e) {
                  Alert.alert(
                    'Report Failed',
                    e instanceof Error ? e.message : 'Could not block user',
                  );
                }
              }}
            />
            <AppButton
              title="Cancel"
              variant="outline"
              onPress={() => {
                setReportTarget(null);
                setReportDesc('');
              }}
            />
          </View>
        </Card>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  colGap: { gap: 6 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  alertCard: { borderWidth: 1.5 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  linkText: { fontSize: 14, fontWeight: '700' },
  heading: { fontSize: 20, fontWeight: '800' },
  subheading: { fontSize: 16, fontWeight: '800' },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  contactCard: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  contactTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  contactName: { fontSize: 16, fontWeight: '700' },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  recentTitle: { fontSize: 13, fontWeight: '700' },
  emptyBox: { paddingVertical: 12, gap: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  emptyDesc: { fontSize: 13, lineHeight: 19 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  codeBox: { padding: 16, borderRadius: 12, alignItems: 'center', gap: 10 },
  codeText: { fontSize: 30, fontWeight: '800', letterSpacing: 4 },
  feedbackBox: { padding: 12, borderRadius: 10 },
});
