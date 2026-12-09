import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { PublicUserSummary } from '@remote-assist/shared-types';
import { AppButton, Card, ScreenContainer, StatusBadge, useTheme } from '../components/UI';
import { useAppStore } from '../state/useAppStore';
import type { ApiClient } from '../services/ApiClient';

export function HomeDashboardScreen({
  onStartCall,
  onNavigate,
}: {
  onStartCall: (peerId: string, peerName: string) => void;
  onNavigate: (screen: string) => void;
}) {
  const theme = useTheme();
  const user = useAppStore((s) => s.user);
  const capabilities = useAppStore((s) => s.capabilities);
  const relationships = useAppStore((s) => s.relationships);
  const incomingInvitations = useAppStore((s) => s.incomingInvitations);

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          {user ? `Hello, ${user.displayName}` : 'Home Dashboard'}
        </Text>
        <Text style={{ color: theme.colors.textSecondary }}>
          Handle: @{user?.publicHandle ?? 'loading'}
        </Text>
        {capabilities && (
          <View style={styles.rowWrap}>
            <StatusBadge
              label={`Voice: ${capabilities.voiceCalling.status}`}
              tone={capabilities.voiceCalling.status === 'SUPPORTED' ? 'success' : capabilities.voiceCalling.status === 'DEGRADED' ? 'warning' : 'error'}
            />
            <StatusBadge
              label={`Screen: ${capabilities.screenSharing.status}`}
              tone={capabilities.screenSharing.status === 'SUPPORTED' ? 'success' : capabilities.screenSharing.status === 'DEGRADED' ? 'warning' : 'error'}
            />
            <StatusBadge
              label={`Control: ${capabilities.remoteInteraction.status}`}
              tone={capabilities.remoteInteraction.status === 'SUPPORTED' ? 'success' : 'neutral'}
            />
          </View>
        )}
      </Card>

      {incomingInvitations.length > 0 && (
        <Card>
          <Text style={[styles.subheading, { color: theme.colors.warning }]}>
            {incomingInvitations.length} Pending Pairing Invitation(s)
          </Text>
          <AppButton title="Review Invitations" onPress={() => onNavigate('Pairing')} />
        </Card>
      )}

      <Card>
        <Text style={[styles.subheading, { color: theme.colors.text }]}>Trusted Contacts</Text>
        {relationships.length === 0 ? (
          <Text style={{ color: theme.colors.textSecondary }}>
            No trusted contacts yet. Pair with a family member or contact to place voice calls.
          </Text>
        ) : (
          relationships.map((rel) => (
            <View key={rel.relationshipId} style={[styles.contactRow, { borderColor: theme.colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.contactName, { color: theme.colors.text }]}>{rel.peer.displayName}</Text>
                <Text style={{ color: theme.colors.textSecondary }}>@{rel.peer.publicHandle}</Text>
              </View>
              <AppButton title="Call" onPress={() => onStartCall(rel.peer.userId, rel.peer.displayName)} />
            </View>
          ))
        )}
      </Card>

      <View style={styles.navGrid}>
        <AppButton title="Pair / Add Contact" variant="secondary" onPress={() => onNavigate('Pairing')} />
        <AppButton title="Find Users" variant="outline" onPress={() => onNavigate('Discovery')} />
        <AppButton title="My Devices" variant="outline" onPress={() => onNavigate('Devices')} />
        <AppButton title="Diagnostics" variant="outline" onPress={() => onNavigate('Diagnostics')} />
        <AppButton title="History" variant="outline" onPress={() => onNavigate('History')} />
        <AppButton title="Settings & Help" variant="outline" onPress={() => onNavigate('Settings')} />
      </View>
    </ScreenContainer>
  );
}

export function UserDiscoveryScreen({ api }: { api: ApiClient }) {
  const theme = useTheme();
  const deviceId = useAppStore((s) => s.deviceId);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicUserSummary[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSearch = async () => {
    setStatusMsg(null);
    try {
      const res = await api.searchUsers(query);
      setResults(res.users);
      if (res.users.length === 0) setStatusMsg('No discoverable users matched.');
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : 'Search failed');
    }
  };

  const handleInvite = async (userId: string) => {
    if (!deviceId) return;
    try {
      await api.sendDirectInvite(deviceId, userId);
      setStatusMsg('Invitation sent.');
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : 'Could not send invitation');
    }
  };

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Find Trusted Users</Text>
        <TextInput
          placeholder="Search exact handle or name"
          placeholderTextColor={theme.colors.textSecondary}
          value={query}
          onChangeText={setQuery}
          style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
        />
        <AppButton title="Search" onPress={handleSearch} />
        {statusMsg && <Text style={{ color: theme.colors.textSecondary }}>{statusMsg}</Text>}
        {results.map((u) => (
          <View key={u.userId} style={[styles.contactRow, { borderColor: theme.colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.colors.text, fontWeight: '600' }}>{u.displayName}</Text>
              <Text style={{ color: theme.colors.textSecondary }}>@{u.publicHandle}</Text>
            </View>
            <AppButton title="Invite" onPress={() => handleInvite(u.userId)} />
          </View>
        ))}
      </Card>
    </ScreenContainer>
  );
}

export function PairingScreen({ api, onRefresh }: { api: ApiClient; onRefresh: () => Promise<void> }) {
  const theme = useTheme();
  const deviceId = useAppStore((s) => s.deviceId);
  const incomingInvitations = useAppStore((s) => s.incomingInvitations);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [redeemInput, setRedeemInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!deviceId) return;
    setFeedback(null);
    try {
      const res = await api.createOneTimeCode(deviceId);
      setGeneratedCode(res.oneTimeCode);
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Failed to generate code');
    }
  };

  const handleRedeem = async () => {
    if (!deviceId) return;
    setFeedback(null);
    try {
      const res = await api.redeemPairingCode(redeemInput.trim().toUpperCase(), deviceId);
      setFeedback(`Paired with ${res.issuer.displayName} (${res.issuer.deviceName})`);
      setRedeemInput('');
      await onRefresh();
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Invalid or expired pairing code');
    }
  };

  const handleRespond = async (invId: string, decision: 'APPROVE' | 'REJECT') => {
    if (!deviceId) return;
    await api.respondToInvitation(invId, decision, deviceId);
    await onRefresh();
  };

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>One-Time Pairing Code</Text>
        <Text style={{ color: theme.colors.textSecondary }}>
          Share a single-use 8-character code (valid for 10 minutes). Pairing never grants screen or control access.
        </Text>
        <AppButton title="Generate One-Time Code" onPress={handleGenerate} />
        {generatedCode && (
          <View style={[styles.codeBox, { backgroundColor: theme.colors.surfaceVariant }]}>
            <Text style={[styles.codeText, { color: theme.colors.primary }]}>{generatedCode}</Text>
          </View>
        )}
      </Card>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Enter Pairing Code</Text>
        <TextInput
          placeholder="8-character code"
          placeholderTextColor={theme.colors.textSecondary}
          autoCapitalize="characters"
          maxLength={8}
          value={redeemInput}
          onChangeText={setRedeemInput}
          style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
        />
        <AppButton title="Pair Contact" onPress={handleRedeem} />
        {feedback && <Text style={{ color: theme.colors.text }}>{feedback}</Text>}
      </Card>

      {incomingInvitations.map((inv) => (
        <Card key={inv.invitationId}>
          <Text style={[styles.subheading, { color: theme.colors.text }]}>
            Invitation from {inv.issuerDisplayName}
          </Text>
          <Text style={{ color: theme.colors.textSecondary }}>Device: {inv.issuerDeviceName}</Text>
          <View style={styles.rowWrap}>
            <AppButton title="Approve" onPress={() => handleRespond(inv.invitationId, 'APPROVE')} />
            <AppButton title="Reject" variant="danger" onPress={() => handleRespond(inv.invitationId, 'REJECT')} />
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
}: {
  api: ApiClient;
  mode: 'contacts' | 'devices';
  onRefresh: () => Promise<void>;
}) {
  const theme = useTheme();
  const relationships = useAppStore((s) => s.relationships);
  const devices = useAppStore((s) => s.devices);
  const currentDeviceId = useAppStore((s) => s.deviceId);
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const [reportDesc, setReportDesc] = useState('');

  if (mode === 'devices') {
    return (
      <ScreenContainer>
        <Card>
          <Text style={[styles.heading, { color: theme.colors.text }]}>Registered Devices</Text>
          {devices.map((d) => (
            <View key={d.deviceId} style={[styles.contactRow, { borderColor: theme.colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.colors.text, fontWeight: '600' }}>
                  {d.deviceName} {d.deviceId === currentDeviceId ? '(This Device)' : ''}
                </Text>
                <Text style={{ color: theme.colors.textSecondary }}>
                  {d.manufacturer} {d.model} • Android {d.androidVersion} (API {d.apiLevel})
                </Text>
                <StatusBadge label={d.revokedAt ? 'Revoked' : 'Active'} tone={d.revokedAt ? 'error' : 'success'} />
              </View>
              {!d.revokedAt && (
                <AppButton
                  title="Revoke"
                  variant="danger"
                  onPress={async () => {
                    await api.revokeDevice(d.deviceId);
                    await onRefresh();
                  }}
                />
              )}
            </View>
          ))}
        </Card>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Manage Trusted Contacts</Text>
        {relationships.map((rel) => (
          <View key={rel.relationshipId} style={[styles.contactRow, { borderColor: theme.colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.colors.text, fontWeight: '600' }}>{rel.peer.displayName}</Text>
              <Text style={{ color: theme.colors.textSecondary }}>@{rel.peer.publicHandle}</Text>
            </View>
            <View style={{ gap: 6 }}>
              <AppButton
                title="Remove"
                variant="outline"
                onPress={async () => {
                  await api.removeRelationship(rel.relationshipId);
                  await onRefresh();
                }}
              />
              <AppButton
                title="Block & Report"
                variant="danger"
                onPress={() => setReportTarget(rel.peer.userId)}
              />
            </View>
          </View>
        ))}
      </Card>
      {reportTarget && (
        <Card>
          <Text style={[styles.subheading, { color: theme.colors.error }]}>Block & Report User</Text>
          <TextInput
            placeholder="Describe the issue (min 5 chars)"
            placeholderTextColor={theme.colors.textSecondary}
            value={reportDesc}
            onChangeText={setReportDesc}
            style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
          />
          <AppButton
            title="Submit Report & Block Immediately"
            variant="danger"
            onPress={async () => {
              await api.reportAbuse({
                reportedUserId: reportTarget,
                category: 'HARASSMENT',
                description: reportDesc.trim() || 'User reported and blocked',
                sessionId: null,
                callId: null,
                alsoBlock: true,
              });
              setReportTarget(null);
              setReportDesc('');
              await onRefresh();
            }}
          />
        </Card>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '700' },
  subheading: { fontSize: 16, fontWeight: '700' },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  contactName: { fontSize: 16, fontWeight: '600' },
  navGrid: { gap: 10 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  codeBox: { padding: 16, borderRadius: 8, alignItems: 'center' },
  codeText: { fontSize: 28, fontWeight: '800', letterSpacing: 4 },
});
