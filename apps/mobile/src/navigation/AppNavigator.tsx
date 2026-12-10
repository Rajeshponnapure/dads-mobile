import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  Modal,
  StatusBar,
  StyleSheet,
  Text,
  ToastAndroid,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MediaStream } from 'react-native-webrtc';
import type { CallType, ControlCommand } from '@remote-assist/shared-types';
import {
  APP_BRAND,
  AppButton,
  Avatar,
  FadeSlideIn,
  MinimalIcon,
  SafetyBanner,
  useTheme,
  type MinimalIconName,
} from '../components/UI';
import {
  AuthScreen,
  OnboardingScreen,
  PrivacyDisclosuresScreen,
  SplashScreen,
} from '../screens/OnboardingAuthScreens';
import {
  HomeDashboardScreen,
  PairingScreen,
  TrustedContactsAndDevicesScreen,
  UserDiscoveryScreen,
} from '../screens/ContactsPairingScreens';
import { CallScreen } from '../screens/CallAndSessionScreens';
import { RemoteViewerScreen } from '../screens/RemoteViewerScreen';
import {
  DiagnosticsAndPermissionsScreen,
  HistoryScreen,
  SettingsAndHelpScreen,
} from '../screens/SettingsDiagnosticsScreens';
import type { ApiClient } from '../services/ApiClient';
import type { AudioRoute } from '../native/NativeModules';
import { useAppStore } from '../state/useAppStore';

export type RouteName =
  | 'Splash'
  | 'Onboarding'
  | 'Disclosures'
  | 'Auth'
  | 'Home'
  | 'Discovery'
  | 'Pairing'
  | 'Contacts'
  | 'Devices'
  | 'Call'
  | 'RemoteViewer'
  | 'History'
  | 'Diagnostics'
  | 'Settings';

const TAB_ROUTES: Array<{
  route: RouteName;
  label: string;
  icon: MinimalIconName;
}> = [
  { route: 'Home', label: 'Home', icon: 'home' },
  { route: 'Pairing', label: 'Pair', icon: 'pair' },
  { route: 'History', label: 'History', icon: 'history' },
  { route: 'Settings', label: 'Settings', icon: 'settings' },
];

const ROUTE_TITLES: Partial<Record<RouteName, string>> = {
  Home: APP_BRAND.name,
  Pairing: 'Pair & Invitations',
  Discovery: 'Find Users',
  Contacts: 'Trusted Contacts',
  Devices: 'My Devices',
  Call: 'Call',
  RemoteViewer: 'Remote Assistance',
  History: 'Activity History',
  Diagnostics: 'Phone Diagnostics',
  Settings: 'Settings & Support',
};

export function AppNavigator({
  route,
  navigate,
  goBack,
  api,
  localCameraStream,
  remoteStream,
  actions,
}: {
  route: RouteName;
  navigate: (r: RouteName) => void;
  goBack: () => boolean;
  api: ApiClient;
  localCameraStream: MediaStream | null;
  remoteStream: MediaStream | null;
  actions: {
    refreshAll: () => Promise<void>;
    refreshCapabilities: () => Promise<void>;
    startCall: (peerId: string, peerName: string, callType: CallType) => void;
    acceptCall: () => void;
    rejectCall: () => void;
    endCall: () => void;
    toggleMute: () => void;
    toggleCamera: () => void;
    switchCamera: () => void;
    selectAudioRoute: (r: AudioRoute) => void;
    requestAssistance: (caps: Array<'screen_share' | 'remote_control'>) => void;
    approveAssistance: (caps: Array<'screen_share' | 'remote_control'>) => void;
    rejectAssistance: () => void;
    startScreenShare: () => void;
    stopScreenShare: () => void;
    enableRemoteControl: () => void;
    disableRemoteControl: () => void;
    revokeSession: () => void;
    onDeviceRevoked: (deviceId: string) => Promise<void> | void;
    sendGesture: (
      type: ControlCommand['type'],
      start: { x: number; y: number },
      end?: { x: number; y: number },
      durationMs?: number,
      scaleDirection?: 'in' | 'out',
    ) => void;
  };
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'recovery'>(
    'login',
  );
  const [discoverySeed, setDiscoverySeed] = useState('');
  const [lastBackPress, setLastBackPress] = useState(0);
  const activeCall = useAppStore(s => s.activeCall);
  const activeSession = useAppStore(s => s.activeSession);
  const pendingRemoteRequest = useAppStore(s => s.pendingRemoteRequest);
  const incomingInvitations = useAppStore(s => s.incomingInvitations);
  const deviceId = useAppStore(s => s.deviceId);
  const [respondingInvId, setRespondingInvId] = useState<string | null>(null);
  const isAuthFlow = ['Splash', 'Onboarding', 'Disclosures', 'Auth'].includes(
    route,
  );
  const isTabRoot = ['Home', 'Pairing', 'History', 'Settings'].includes(route);
  const showBack = !isAuthFlow && !isTabRoot;
  const showBottomTabs =
    !isAuthFlow && route !== 'Call' && route !== 'RemoteViewer';
  const firstInvite =
    !pendingRemoteRequest &&
    !activeCall &&
    !isAuthFlow &&
    incomingInvitations.length > 0
      ? incomingInvitations[0]
      : null;

  const respondInvitationModal = async (
    invId: string,
    decision: 'APPROVE' | 'REJECT',
  ) => {
    if (!deviceId) return;
    setRespondingInvId(invId);
    try {
      await api.respondToInvitation(invId, decision, deviceId);
      useAppStore.getState().removeIncomingInvitation(invId);
      await actions.refreshAll().catch(() => undefined);
    } finally {
      setRespondingInvId(null);
    }
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (goBack()) {
        return true;
      }
      if (route === 'Home') {
        const hasLiveSession = Boolean(
          (activeCall && activeCall.endedAt === null) || activeSession,
        );
        if (hasLiveSession) {
          ToastAndroid.show(
            'Call or session is active. Tap End Call or End Session before exiting.',
            ToastAndroid.SHORT,
          );
          return true;
        }
        const now = Date.now();
        if (now - lastBackPress < 2000) {
          return false;
        }
        setLastBackPress(now);
        ToastAndroid.show(
          `Press Back again to exit ${APP_BRAND.name}`,
          ToastAndroid.SHORT,
        );
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [activeCall, activeSession, goBack, lastBackPress, route]);

  const openDiscoveryWithQuery = (seed = '') => {
    setDiscoverySeed(seed);
    navigate('Discovery');
  };

  return (
    <View style={[styles.shell, { backgroundColor: theme.colors.background }]}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />

      <View
        style={[
          styles.topSafeArea,
          {
            paddingTop: Math.max(insets.top, 10),
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.border,
          },
          isAuthFlow ? styles.topSafeAreaNoBorder : undefined,
        ]}
      >
        <SafetyBanner
          onStopSharing={actions.stopScreenShare}
          onDisableControl={actions.disableRemoteControl}
          onEndCall={actions.endCall}
          onOpenCall={() => navigate(activeSession ? 'RemoteViewer' : 'Call')}
        />

        {!isAuthFlow && (
          <View style={styles.header}>
            {showBack ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Go Back"
                onPress={() => goBack()}
                style={styles.backBtn}
                hitSlop={8}
              >
                <MinimalIcon
                  name="back"
                  color={theme.colors.primary}
                  size={16}
                />
                <Text
                  style={[styles.backText, { color: theme.colors.primary }]}
                >
                  Back
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.backPlaceholder} />
            )}

            <View style={styles.headerCenter}>
              <Text
                style={[styles.headerTitle, { color: theme.colors.text }]}
                numberOfLines={1}
              >
                {ROUTE_TITLES[route] ?? route}
              </Text>
              {route === 'Home' ? (
                <Text
                  style={[styles.headerSub, { color: theme.colors.textMuted }]}
                >
                  {APP_BRAND.domain}
                </Text>
              ) : null}
            </View>

            {route === 'Home' ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Find Users"
                onPress={() => openDiscoveryWithQuery('')}
                style={styles.headerRightBtn}
                hitSlop={8}
              >
                <MinimalIcon
                  name="search"
                  color={theme.colors.primary}
                  size={18}
                />
              </TouchableOpacity>
            ) : (
              <View style={styles.backPlaceholder} />
            )}
          </View>
        )}
      </View>

      <View style={styles.content}>
        {route === 'Splash' && <SplashScreen />}
        {route === 'Onboarding' && (
          <OnboardingScreen
            onContinue={() => navigate('Disclosures')}
            onSkipToSignIn={() => {
              setAuthMode('login');
              navigate('Auth');
            }}
          />
        )}
        {route === 'Disclosures' && (
          <PrivacyDisclosuresScreen onAccept={() => navigate('Auth')} />
        )}
        {route === 'Auth' && (
          <AuthScreen
            mode={authMode}
            onSwitchMode={setAuthMode}
            onAuthSuccess={() => {
              actions.refreshAll().catch(() => undefined);
              navigate('Home');
            }}
          />
        )}
        {route === 'Home' && (
          <FadeSlideIn key="Home" style={styles.content}>
            <HomeDashboardScreen
              api={api}
              onStartCall={actions.startCall}
              onNavigate={screen => navigate(screen as RouteName)}
              onSearchDirectory={q => openDiscoveryWithQuery(q)}
              onRefresh={actions.refreshAll}
            />
          </FadeSlideIn>
        )}
        {route === 'Discovery' && (
          <FadeSlideIn key="Discovery" style={styles.content}>
            <UserDiscoveryScreen
              api={api}
              initialQuery={discoverySeed}
              onOpenPairing={() => navigate('Pairing')}
            />
          </FadeSlideIn>
        )}
        {route === 'Pairing' && (
          <FadeSlideIn key="Pairing" style={styles.content}>
            <PairingScreen
              api={api}
              onRefresh={actions.refreshAll}
              onOpenDiscovery={() => openDiscoveryWithQuery('')}
            />
          </FadeSlideIn>
        )}
        {route === 'Contacts' && (
          <FadeSlideIn key="Contacts" style={styles.content}>
            <TrustedContactsAndDevicesScreen
              api={api}
              mode="contacts"
              onStartCall={actions.startCall}
              onOpenPairing={() => navigate('Pairing')}
              onRefresh={actions.refreshAll}
            />
          </FadeSlideIn>
        )}
        {route === 'Devices' && (
          <FadeSlideIn key="Devices" style={styles.content}>
            <TrustedContactsAndDevicesScreen
              api={api}
              mode="devices"
              onRefresh={actions.refreshAll}
              onDeviceRevoked={actions.onDeviceRevoked}
            />
          </FadeSlideIn>
        )}
        {route === 'Call' && (
          <CallScreen
            localCameraStream={localCameraStream}
            remoteStream={remoteStream}
            onAcceptCall={actions.acceptCall}
            onRejectCall={actions.rejectCall}
            onEndCall={actions.endCall}
            onToggleMute={actions.toggleMute}
            onToggleCamera={actions.toggleCamera}
            onSwitchCamera={actions.switchCamera}
            onSelectAudioRoute={actions.selectAudioRoute}
            onRequestAssistance={actions.requestAssistance}
            onApproveAssistance={actions.approveAssistance}
            onRejectAssistance={actions.rejectAssistance}
            onOpenRemoteViewer={() => navigate('RemoteViewer')}
          />
        )}
        {route === 'RemoteViewer' && (
          <RemoteViewerScreen
            remoteStream={remoteStream}
            onStartScreenShare={actions.startScreenShare}
            onStopScreenShare={actions.stopScreenShare}
            onEnableRemoteControl={actions.enableRemoteControl}
            onDisableRemoteControl={actions.disableRemoteControl}
            onRevokeSession={actions.revokeSession}
            onSendGesture={actions.sendGesture}
            onBackToCall={() => navigate('Call')}
          />
        )}
        {route === 'History' && (
          <FadeSlideIn key="History" style={styles.content}>
            <HistoryScreen api={api} />
          </FadeSlideIn>
        )}
        {route === 'Diagnostics' && (
          <FadeSlideIn key="Diagnostics" style={styles.content}>
            <DiagnosticsAndPermissionsScreen
              onRefreshCapabilities={actions.refreshCapabilities}
            />
          </FadeSlideIn>
        )}
        {route === 'Settings' && (
          <FadeSlideIn key="Settings" style={styles.content}>
            <SettingsAndHelpScreen
              api={api}
              onNavigate={s => navigate(s as RouteName)}
              onSignedOut={() => navigate('Auth')}
              onProfileSaved={actions.refreshAll}
            />
          </FadeSlideIn>
        )}
      </View>

      {showBottomTabs ? (
        <View
          style={[
            styles.bottomBar,
            {
              paddingBottom: Math.max(insets.bottom, 10),
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          {TAB_ROUTES.map(t => {
            const active = route === t.route;
            const tint = active
              ? theme.colors.primary
              : theme.colors.textSecondary;
            return (
              <TouchableOpacity
                key={t.route}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => navigate(t.route)}
                style={[
                  styles.tabItem,
                  active
                    ? { backgroundColor: theme.colors.primarySoft }
                    : undefined,
                ]}
              >
                <View
                  style={[
                    styles.tabIndicator,
                    active
                      ? { backgroundColor: theme.colors.primary }
                      : styles.tabIndicatorIdle,
                  ]}
                />
                <MinimalIcon name={t.icon} color={tint} size={17} />
                <Text
                  style={[
                    styles.tabLabel,
                    active ? styles.tabLabelActive : styles.tabLabelIdle,
                    { color: tint },
                  ]}
                >
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : (
        <View style={{ height: insets.bottom }} />
      )}

      {/* Global Incoming Remote Assistance Popup Modal */}
      <Modal
        visible={Boolean(pendingRemoteRequest)}
        transparent
        animationType="fade"
        onRequestClose={actions.rejectAssistance}
      >
        {pendingRemoteRequest && (
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.warning,
                },
              ]}
            >
              <View style={styles.modalHeader}>
                <Avatar
                  name={pendingRemoteRequest.requesterDisplayName}
                  size={48}
                />
                <View style={styles.content}>
                  <Text
                    style={[styles.modalTitle, { color: theme.colors.text }]}
                  >
                    Remote Assistance Request
                  </Text>
                  <Text style={{ color: theme.colors.textSecondary }}>
                    From {pendingRemoteRequest.requesterDisplayName}
                  </Text>
                </View>
              </View>

              <Text style={[styles.modalCopy, { color: theme.colors.text }]}>
                Requesting:{' '}
                <Text style={styles.boldText}>
                  {pendingRemoteRequest.requestedCapabilities
                    .map(c =>
                      c === 'screen_share'
                        ? 'Live Screen View'
                        : 'Remote Touch Gestures',
                    )
                    .join(' + ')}
                </Text>
              </Text>

              <View
                style={[
                  styles.modalSafetyBox,
                  { backgroundColor: theme.colors.errorSoft },
                ]}
              >
                <Text
                  style={[
                    styles.modalSafetyText,
                    { color: theme.colors.error },
                  ]}
                >
                  Safety Check: Approve only if you trust this caller. Never
                  open banking apps or share OTPs. You can stop at any time.
                </Text>
              </View>

              <View style={styles.modalActions}>
                <AppButton
                  title="Approve Screen Only"
                  onPress={() => actions.approveAssistance(['screen_share'])}
                />
                {pendingRemoteRequest.requestedCapabilities.includes(
                  'remote_control',
                ) && (
                  <AppButton
                    title="Approve Screen + Touch Control"
                    variant="secondary"
                    onPress={() =>
                      actions.approveAssistance([
                        'screen_share',
                        'remote_control',
                      ])
                    }
                  />
                )}
                <AppButton
                  title="Decline Request"
                  variant="danger"
                  onPress={actions.rejectAssistance}
                />
              </View>
            </View>
          </View>
        )}
      </Modal>

      {/* Global Incoming Pairing Invitation Popup Modal */}
      <Modal
        visible={Boolean(firstInvite)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (firstInvite)
            respondInvitationModal(firstInvite.invitationId, 'REJECT');
        }}
      >
        {firstInvite && (
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.primary,
                },
              ]}
            >
              <View style={styles.modalHeader}>
                <Avatar name={firstInvite.issuerDisplayName} size={48} />
                <View style={styles.content}>
                  <Text
                    style={[styles.modalTitle, { color: theme.colors.text }]}
                  >
                    Trusted Contact Invitation
                  </Text>
                  <Text style={{ color: theme.colors.textSecondary }}>
                    From {firstInvite.issuerDisplayName} (
                    {firstInvite.issuerDeviceName})
                  </Text>
                </View>
              </View>

              <Text style={[styles.modalCopy, { color: theme.colors.text }]}>
                Accepting adds {firstInvite.issuerDisplayName} as a trusted
                contact so you can call each other. Screen sharing and remote
                control still require separate consent every time.
              </Text>

              <View style={styles.modalActions}>
                <AppButton
                  title="Accept & Pair"
                  loading={respondingInvId === firstInvite.invitationId}
                  onPress={() =>
                    respondInvitationModal(firstInvite.invitationId, 'APPROVE')
                  }
                />
                <AppButton
                  title="Decline"
                  variant="danger"
                  disabled={respondingInvId === firstInvite.invitationId}
                  onPress={() =>
                    respondInvitationModal(firstInvite.invitationId, 'REJECT')
                  }
                />
              </View>
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1 },
  topSafeArea: { borderBottomWidth: 1 },
  topSafeAreaNoBorder: { borderBottomWidth: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  backBtn: {
    minWidth: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 4,
  },
  backPlaceholder: { minWidth: 72 },
  headerRightBtn: {
    minWidth: 72,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  headerCenter: { alignItems: 'center', flex: 1 },
  backText: { fontSize: 15, fontWeight: '600' },
  headerTitle: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  headerSub: { fontSize: 11, fontWeight: '500', marginTop: 1 },
  content: { flex: 1 },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 6,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    gap: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 5,
    paddingBottom: 7,
    borderRadius: 14,
    gap: 4,
  },
  tabIndicator: {
    width: 24,
    height: 3,
    borderRadius: 999,
    marginBottom: 1,
  },
  tabIndicatorIdle: { backgroundColor: 'transparent' },
  tabLabel: { fontSize: 11 },
  tabLabelActive: { fontWeight: '700' },
  tabLabelIdle: { fontWeight: '500' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 20,
    gap: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  modalCopy: { fontSize: 14, lineHeight: 20 },
  boldText: { fontWeight: '700' },
  modalSafetyBox: {
    padding: 12,
    borderRadius: 12,
  },
  modalSafetyText: { fontWeight: '600', fontSize: 12, lineHeight: 17 },
  modalActions: {
    gap: 10,
  },
});
