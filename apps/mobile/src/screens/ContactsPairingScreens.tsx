import React, { useEffect, useState } from 'react';
import {
  Alert,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type {
  CallRecord,
  CallType,
  PublicUserSummary,
} from '@remote-assist/shared-types';
import {
  APP_BRAND,
  AppButton,
  Avatar,
  Card,
  FormField,
  formatReadableDate,
  ScreenContainer,
  SearchBar,
  SectionHeader,
  StatusBadge,
  useTheme,
} from '../components/UI';
import { useAppStore } from '../state/useAppStore';
import { requestEssentialCallPermissions } from '../services/RuntimePermissions';
import { getOrCreateDeviceId } from '../services/SecureStorage';
import { DeviceCapabilitiesBridge } from '../native/NativeModules';
import type { ApiClient } from '../services/ApiClient';

export function HomeDashboardScreen({
  api,
  onStartCall,
  onNavigate,
  onSearchDirectory,
  onRefresh,
}: {
  api: ApiClient;
  onStartCall: (peerId: string, peerName: string, callType: CallType) => void;
  onNavigate: (screen: string) => void;
  onSearchDirectory: (query: string) => void;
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
  const [peerNames, setPeerNames] = useState<Record<string, string>>({});
  const [contactSearch, setContactSearch] = useState('');

  const badgeLabel =
    connectionPhase === 'CONNECTED' && user
      ? 'Online'
      : connectionPhase === 'DEGRADED'
        ? 'Limited'
        : connectionPhase === 'RECONNECTING'
          ? 'Reconnecting'
          : connectionPhase === 'OFFLINE' || connectionPhase === 'ERROR'
            ? 'Offline'
            : 'Syncing';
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
      .then(res => {
        setRecentCalls(res.calls.slice(0, 3));
        setPeerNames(res.peerNames ?? {});
      })
      .catch(() => undefined);
  }, [api, user]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
      const res = await api
        .getCallHistory()
        .catch(() => ({ calls: [] as CallRecord[], peerNames: {} }));
      setRecentCalls(res.calls.slice(0, 3));
      setPeerNames(res.peerNames ?? {});
    } finally {
      setRefreshing(false);
    }
  };

  const normalizedFilter = contactSearch
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
  const filteredContacts = normalizedFilter
    ? relationships.filter(
        r =>
          r.peer.displayName.toLowerCase().includes(normalizedFilter) ||
          r.peer.publicHandle.toLowerCase().includes(normalizedFilter),
      )
    : relationships;

  const activeDevices = devices.filter(d => d.revokedAt === null);

  return (
    <ScreenContainer refreshing={refreshing} onRefresh={handleRefresh}>
      {/* Profile & Live Status */}
      <Card>
        <View style={styles.profileRow}>
          <Avatar name={user?.displayName ?? 'DM'} size={50} />
          <View style={styles.flex}>
            <Text style={[styles.heading, { color: theme.colors.text }]}>
              {user
                ? user.displayName
                : connectionPhase === 'ERROR' || connectionPhase === 'OFFLINE'
                  ? 'Connection Issue'
                  : 'Loading Profile...'}
            </Text>
            <Text
              style={[styles.metaText, { color: theme.colors.textSecondary }]}
            >
              {user
                ? `@${user.publicHandle} · ${APP_BRAND.name}`
                : connectionPhase === 'ERROR' || connectionPhase === 'OFFLINE'
                  ? 'Tap Retry below to sync your account'
                  : 'Syncing profile...'}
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
            <Text style={[styles.errorText, { color: theme.colors.error }]}>
              {initError ??
                'Connection interrupted. Pull down or tap Retry to reconnect.'}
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
              label={`Touch: ${capabilities.remoteInteraction.status}`}
              tone={
                capabilities.remoteInteraction.status === 'SUPPORTED'
                  ? 'success'
                  : 'neutral'
              }
            />
          </TouchableOpacity>
        )}
      </Card>

      {/* Permission Setup Prompt when Mic or Notifications are missing */}
      {capabilities &&
        (!capabilities.micPermissionGranted ||
          !capabilities.notificationPermissionGranted) && (
          <Card
            style={{ ...styles.alertCard, borderColor: theme.colors.warning }}
          >
            <Text style={[styles.subheading, { color: theme.colors.warning }]}>
              Enable Call & Alert Permissions
            </Text>
            <Text
              style={[styles.bodyText, { color: theme.colors.textSecondary }]}
            >
              Grant Microphone and Notification permissions so incoming calls
              ring and connect right away.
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

      {/* Pending Invitations Banner */}
      {incomingInvitations.length > 0 && (
        <Card
          style={{ ...styles.alertCard, borderColor: theme.colors.primary }}
        >
          <Text style={[styles.subheading, { color: theme.colors.primary }]}>
            {incomingInvitations.length} Pending Pairing Invitation(s)
          </Text>
          <AppButton
            title="Review Invitations"
            variant="tonal"
            onPress={() => onNavigate('Pairing')}
          />
        </Card>
      )}

      {/* Trusted Contacts + Instant Search */}
      <Card>
        <SectionHeader
          title="Trusted Contacts"
          actionLabel="+ Pair"
          onAction={() => onNavigate('Pairing')}
        />

        <SearchBar
          value={contactSearch}
          onChangeText={setContactSearch}
          placeholder="Search contacts or find new users..."
          onSubmit={() => {
            if (
              filteredContacts.length === 0 &&
              contactSearch.trim().length >= 2
            ) {
              onSearchDirectory(contactSearch.trim());
            }
          }}
        />

        {relationships.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
              No trusted contacts yet
            </Text>
            <Text
              style={[styles.emptyDesc, { color: theme.colors.textSecondary }]}
            >
              Pair this phone with your father's phone using an 8-character code
              or search by username.
            </Text>
            <View style={styles.rowWrap}>
              <AppButton
                title="Pair with Code"
                compact
                onPress={() => onNavigate('Pairing')}
              />
              <AppButton
                title="Find Users"
                variant="outline"
                compact
                onPress={() => onSearchDirectory(contactSearch.trim())}
              />
            </View>
          </View>
        ) : filteredContacts.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
              No matching trusted contact
            </Text>
            <AppButton
              title={`Search "${contactSearch.trim()}" in Directory`}
              variant="tonal"
              compact
              onPress={() => onSearchDirectory(contactSearch.trim())}
            />
          </View>
        ) : (
          filteredContacts.map(rel => (
            <View
              key={rel.relationshipId}
              style={[styles.contactCard, { borderColor: theme.colors.border }]}
            >
              <View style={styles.contactTop}>
                <Avatar name={rel.peer.displayName} size={42} />
                <View style={styles.flex}>
                  <Text
                    style={[styles.contactName, { color: theme.colors.text }]}
                  >
                    {rel.peer.displayName}
                  </Text>
                  <Text
                    style={[
                      styles.metaText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    @{rel.peer.publicHandle}
                  </Text>
                </View>
                <StatusBadge
                  label={rel.online ? 'Online' : 'Offline'}
                  tone={rel.online ? 'success' : 'neutral'}
                />
              </View>
              <View style={styles.actionRow}>
                <AppButton
                  title="Audio"
                  compact
                  flex
                  onPress={() =>
                    onStartCall(rel.peer.userId, rel.peer.displayName, 'audio')
                  }
                />
                <AppButton
                  title="Video"
                  variant="secondary"
                  compact
                  flex
                  onPress={() =>
                    onStartCall(rel.peer.userId, rel.peer.displayName, 'video')
                  }
                />
                <AppButton
                  title="Assist"
                  variant="tonal"
                  compact
                  flex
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

      {/* Recent Activity */}
      <Card>
        <SectionHeader
          title="Recent Activity"
          actionLabel="View All"
          onAction={() => onNavigate('History')}
        />
        {recentCalls.length === 0 ? (
          <Text
            style={[styles.bodyText, { color: theme.colors.textSecondary }]}
          >
            No recent calls yet.
          </Text>
        ) : (
          recentCalls.map(c => {
            const peerId =
              user && c.callerId === user.userId ? c.calleeId : c.callerId;
            const peerLabel = peerNames[peerId] ?? 'Trusted Contact';
            const typeLabel =
              c.callType === 'video'
                ? 'Video'
                : c.callType === 'remote_assist'
                  ? 'Remote Assist'
                  : 'Voice';
            return (
              <View
                key={c.callId}
                style={[styles.recentRow, { borderColor: theme.colors.border }]}
              >
                <View style={styles.flex}>
                  <Text
                    style={[styles.recentTitle, { color: theme.colors.text }]}
                  >
                    {peerLabel} · {typeLabel}
                  </Text>
                  <Text
                    style={[
                      styles.metaText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    {c.state} · {formatReadableDate(c.createdAt)}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </Card>

      {/* Quick Actions & Connected Devices */}
      <Card>
        <SectionHeader
          title={`Devices & Tools (${activeDevices.length} Active)`}
          actionLabel="Devices"
          onAction={() => onNavigate('Devices')}
        />
        <View style={styles.rowWrap}>
          <AppButton
            title="Find Users"
            variant="outline"
            compact
            onPress={() => onSearchDirectory('')}
          />
          <AppButton
            title={`Contacts (${relationships.length})`}
            variant="outline"
            compact
            onPress={() => onNavigate('Contacts')}
          />
          <AppButton
            title="Diagnostics"
            variant="outline"
            compact
            onPress={() => onNavigate('Diagnostics')}
          />
        </View>
      </Card>
    </ScreenContainer>
  );
}

export function UserDiscoveryScreen({
  api,
  initialQuery = '',
  onOpenPairing,
}: {
  api: ApiClient;
  initialQuery?: string;
  onOpenPairing?: () => void;
}) {
  const theme = useTheme();
  const deviceId = useAppStore(s => s.deviceId);
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<PublicUserSummary[]>([]);
  const [statusMsg, setStatusMsg] = useState<{
    text: string;
    ok: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [invitedIds, setInvitedIds] = useState<Record<string, boolean>>({});

  const runSearch = async (rawQuery: string) => {
    const cleaned = rawQuery.trim().replace(/^@+/, '');
    setStatusMsg(null);
    if (cleaned.length < 2) {
      setResults([]);
      setStatusMsg({
        text: 'Enter at least 2 characters of a name or @username to search.',
        ok: false,
      });
      return;
    }
    setLoading(true);
    try {
      const res = await api.searchUsers(cleaned);
      setResults(res.users);
      if (res.users.length === 0) {
        setStatusMsg({
          text: 'No discoverable user found. Ask them to enable Search Discovery in Settings, or pair using an 8-character code.',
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

  useEffect(() => {
    if (initialQuery.trim().replace(/^@+/, '').length >= 2) {
      runSearch(initialQuery).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const handleInvite = async (u: PublicUserSummary) => {
    const devId = deviceId ?? (await getOrCreateDeviceId().catch(() => null));
    if (!devId) {
      setStatusMsg({
        text: 'Phone registration is completing. Return Home and tap Retry.',
        ok: false,
      });
      return;
    }
    setInvitingId(u.userId);
    setStatusMsg(null);
    try {
      await api.sendDirectInvite(devId, u.userId);
      setInvitedIds(prev => ({ ...prev, [u.userId]: true }));
      setStatusMsg({
        text: `Invitation sent to ${u.displayName}. They will see it on their screen or Pair tab.`,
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
          Find Users
        </Text>
        <Text style={[styles.bodyText, { color: theme.colors.textSecondary }]}>
          Search by name or @username. Only users who enable Search Discovery in
          Settings appear here.
        </Text>
        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder="Name or @username (e.g. dad_phone)"
          onSubmit={() => runSearch(query)}
          onClear={() => {
            setResults([]);
            setStatusMsg(null);
          }}
        />
        <AppButton
          title="Search Directory"
          onPress={() => runSearch(query)}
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
            <Avatar name={u.displayName} size={40} />
            <View style={styles.flex}>
              <Text style={[styles.contactName, { color: theme.colors.text }]}>
                {u.displayName}
              </Text>
              <Text
                style={[styles.metaText, { color: theme.colors.textSecondary }]}
              >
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
        {onOpenPairing ? (
          <AppButton
            title="Pair Using 8-Character Code Instead"
            variant="ghost"
            compact
            onPress={onOpenPairing}
          />
        ) : null}
      </Card>
    </ScreenContainer>
  );
}

export function PairingScreen({
  api,
  onRefresh,
  onOpenDiscovery,
}: {
  api: ApiClient;
  onRefresh: () => Promise<void>;
  onOpenDiscovery?: () => void;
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
  const [busyInvId, setBusyInvId] = useState<string | null>(null);

  const handleGenerate = async () => {
    setFeedback(null);
    const devId = deviceId ?? (await getOrCreateDeviceId().catch(() => null));
    if (!devId) {
      setFeedback({
        text: 'Phone registration is still syncing. Pull down on Home and try again.',
        ok: false,
      });
      return;
    }
    setLoadingGen(true);
    try {
      const res = await api.createOneTimeCode(devId);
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
    setFeedback(null);
    const cleaned = redeemInput.trim().toUpperCase();
    if (cleaned.length !== 8) {
      setFeedback({
        text: 'Enter the full 8-character pairing code.',
        ok: false,
      });
      return;
    }
    const devId = deviceId ?? (await getOrCreateDeviceId().catch(() => null));
    if (!devId) {
      setFeedback({
        text: 'Phone registration is still syncing. Return Home and tap Retry.',
        ok: false,
      });
      return;
    }
    setLoadingRedeem(true);
    try {
      const res = await api.redeemPairingCode(cleaned, devId);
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
    const devId = deviceId ?? (await getOrCreateDeviceId().catch(() => null));
    if (!devId) return;
    setBusyInvId(invId);
    try {
      await api.respondToInvitation(invId, decision, devId);
      useAppStore.getState().removeIncomingInvitation(invId);
      await onRefresh();
    } catch (e) {
      setFeedback({
        text: e instanceof Error ? e.message : 'Could not respond',
        ok: false,
      });
    } finally {
      setBusyInvId(null);
    }
  };

  return (
    <ScreenContainer keyboardAvoiding>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Share a One-Time Code
        </Text>
        <Text style={[styles.bodyText, { color: theme.colors.textSecondary }]}>
          Create an 8-character code (valid for 10 minutes) and enter it on your
          family member's phone.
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
                  message: `Use this one-time code in ${APP_BRAND.name} (${APP_BRAND.domain}) to pair with me: ${generatedCode}`,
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
        <FormField
          placeholder="8-character code (e.g. ABCD2345)"
          autoCapitalize="characters"
          maxLength={8}
          value={redeemInput}
          onChangeText={t => setRedeemInput(t.toUpperCase())}
          returnKeyType="done"
          onSubmitEditing={handleRedeem}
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

      {onOpenDiscovery ? (
        <Card>
          <SectionHeader title="Search by Username" />
          <Text
            style={[styles.bodyText, { color: theme.colors.textSecondary }]}
          >
            Already know their @username? Find them in {APP_BRAND.name}{' '}
            directory and send a direct invite.
          </Text>
          <AppButton
            title="Find Users"
            variant="tonal"
            onPress={onOpenDiscovery}
          />
        </Card>
      ) : null}

      {incomingInvitations.map(inv => (
        <Card key={inv.invitationId}>
          <Text style={[styles.subheading, { color: theme.colors.text }]}>
            Invitation from {inv.issuerDisplayName}
          </Text>
          <Text
            style={[styles.metaText, { color: theme.colors.textSecondary }]}
          >
            Device: {inv.issuerDeviceName}
          </Text>
          <View style={styles.rowWrap}>
            <AppButton
              title="Approve"
              compact
              loading={busyInvId === inv.invitationId}
              onPress={() => handleRespond(inv.invitationId, 'APPROVE')}
            />
            <AppButton
              title="Reject"
              variant="danger"
              compact
              disabled={busyInvId === inv.invitationId}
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
  onStartCall,
  onOpenPairing,
  onRefresh,
  onDeviceRevoked,
}: {
  api: ApiClient;
  mode: 'contacts' | 'devices';
  onStartCall?: (peerId: string, peerName: string, callType: CallType) => void;
  onOpenPairing?: () => void;
  onRefresh: () => Promise<void>;
  onDeviceRevoked?: (deviceId: string) => Promise<void> | void;
}) {
  const theme = useTheme();
  const relationships = useAppStore(s => s.relationships);
  const devices = useAppStore(s => s.devices);
  const currentDeviceId = useAppStore(s => s.deviceId);
  const [contactFilter, setContactFilter] = useState('');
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
            <Text
              style={[styles.bodyText, { color: theme.colors.textSecondary }]}
            >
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
                    <Text
                      style={[
                        styles.metaText,
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {d.manufacturer} {d.model} · Android {d.androidVersion}{' '}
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

  const normalizedFilter = contactFilter
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
  const filtered = normalizedFilter
    ? relationships.filter(
        r =>
          r.peer.displayName.toLowerCase().includes(normalizedFilter) ||
          r.peer.publicHandle.toLowerCase().includes(normalizedFilter),
      )
    : relationships;

  return (
    <ScreenContainer>
      <Card>
        <SectionHeader
          title="Trusted Contacts"
          actionLabel={onOpenPairing ? '+ Pair' : undefined}
          onAction={onOpenPairing}
        />
        <SearchBar
          value={contactFilter}
          onChangeText={setContactFilter}
          placeholder="Filter contacts by name or @handle"
        />
        {filtered.length === 0 ? (
          <Text
            style={[styles.bodyText, { color: theme.colors.textSecondary }]}
          >
            {relationships.length === 0
              ? 'No trusted contacts yet.'
              : 'No contacts match that search.'}
          </Text>
        ) : (
          filtered.map(rel => (
            <View
              key={rel.relationshipId}
              style={[styles.contactCard, { borderColor: theme.colors.border }]}
            >
              <View style={styles.contactTop}>
                <Avatar name={rel.peer.displayName} size={40} />
                <View style={styles.flex}>
                  <Text
                    style={[styles.contactName, { color: theme.colors.text }]}
                  >
                    {rel.peer.displayName}
                  </Text>
                  <Text
                    style={[
                      styles.metaText,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    @{rel.peer.publicHandle}
                  </Text>
                </View>
                <StatusBadge
                  label={rel.online ? 'Online' : 'Offline'}
                  tone={rel.online ? 'success' : 'neutral'}
                />
              </View>
              <View style={styles.rowWrap}>
                {onStartCall ? (
                  <AppButton
                    title="Call"
                    compact
                    onPress={() =>
                      onStartCall(
                        rel.peer.userId,
                        rel.peer.displayName,
                        'audio',
                      )
                    }
                  />
                ) : null}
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
          <FormField
            placeholder="Reason for blocking/reporting"
            value={reportDesc}
            onChangeText={setReportDesc}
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
  heading: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  subheading: { fontSize: 16, fontWeight: '700' },
  metaText: { fontSize: 12 },
  bodyText: { fontSize: 13, lineHeight: 19 },
  errorText: { fontSize: 13, fontWeight: '600' },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionRow: { flexDirection: 'row', gap: 8 },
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
  contactName: { fontSize: 15, fontWeight: '700' },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
  },
  recentTitle: { fontSize: 14, fontWeight: '600' },
  emptyBox: { paddingVertical: 10, gap: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '700' },
  emptyDesc: { fontSize: 13, lineHeight: 19 },
  codeBox: { padding: 16, borderRadius: 14, alignItems: 'center', gap: 10 },
  codeText: { fontSize: 28, fontWeight: '800', letterSpacing: 4 },
  feedbackBox: { padding: 12, borderRadius: 12, gap: 8 },
});
