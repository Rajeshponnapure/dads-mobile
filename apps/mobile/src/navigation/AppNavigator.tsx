import React, { useEffect, useState } from 'react';
import { BackHandler, StatusBar, StyleSheet, Text, ToastAndroid, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MediaStream } from 'react-native-webrtc';
import type { CallType, ControlCommand } from '@remote-assist/shared-types';
import { SafetyBanner, useTheme } from '../components/UI';
import { AuthScreen, OnboardingScreen, PrivacyDisclosuresScreen, SplashScreen } from '../screens/OnboardingAuthScreens';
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

const TAB_ROUTES: Array<{ route: RouteName; label: string; icon: string }> = [
  { route: 'Home', label: 'Home', icon: '⌂' },
  { route: 'Pairing', label: 'Pair', icon: '⇄' },
  { route: 'History', label: 'History', icon: '◷' },
  { route: 'Settings', label: 'Settings', icon: '⚙' },
];

const ROUTE_TITLES: Partial<Record<RouteName, string>> = {
  Home: "Dad's Mobile",
  Pairing: 'Pair & Invitations',
  Discovery: 'Find Users',
  Contacts: 'Trusted Contacts',
  Devices: 'My Devices',
  Call: 'Call',
  RemoteViewer: 'Remote Assistance',
  History: 'Activity History',
  Diagnostics: 'Phone Diagnostics',
  Settings: 'Settings & Help',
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
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'recovery'>('login');
  const [lastBackPress, setLastBackPress] = useState(0);
  const activeCall = useAppStore((s) => s.activeCall);
  const activeSession = useAppStore((s) => s.activeSession);

  // Instruction 5: Prevent Android system Back / gesture / Accessibility Back from closing the app unexpectedly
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
          return false; // allow exit on explicit double-tap
        }
        setLastBackPress(now);
        ToastAndroid.show("Press Back again to exit Dad's Mobile", ToastAndroid.SHORT);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [activeCall, activeSession, goBack, lastBackPress, route]);

  const isAuthFlow = ['Splash', 'Onboarding', 'Disclosures', 'Auth'].includes(route);
  const isTabRoot = ['Home', 'Pairing', 'History', 'Settings'].includes(route);
  const showBack = !isAuthFlow && !isTabRoot;
  const showBottomTabs = !isAuthFlow && route !== 'Call' && route !== 'RemoteViewer';

  return (
    <View style={[styles.shell, { backgroundColor: theme.colors.background }]}>
      <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />

      <View
        style={[
          styles.topSafeArea,
          {
            paddingTop: Math.max(insets.top, 12),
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
              >
                <Text style={[styles.backText, { color: theme.colors.primary }]}>← Back</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.backPlaceholder} />
            )}
            <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
              {ROUTE_TITLES[route] ?? route}
            </Text>
            <View style={styles.backPlaceholder} />
          </View>
        )}
      </View>

      <View style={styles.content}>
        {route === 'Splash' && <SplashScreen />}
        {route === 'Onboarding' && <OnboardingScreen onContinue={() => navigate('Disclosures')} />}
        {route === 'Disclosures' && <PrivacyDisclosuresScreen onAccept={() => navigate('Auth')} />}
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
          <HomeDashboardScreen
            api={api}
            onStartCall={actions.startCall}
            onNavigate={(screen) => navigate(screen as RouteName)}
            onRefresh={actions.refreshAll}
          />
        )}
        {route === 'Discovery' && <UserDiscoveryScreen api={api} />}
        {route === 'Pairing' && <PairingScreen api={api} onRefresh={actions.refreshAll} />}
        {route === 'Contacts' && (
          <TrustedContactsAndDevicesScreen api={api} mode="contacts" onRefresh={actions.refreshAll} />
        )}
        {route === 'Devices' && (
          <TrustedContactsAndDevicesScreen api={api} mode="devices" onRefresh={actions.refreshAll} />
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
        {route === 'History' && <HistoryScreen api={api} />}
        {route === 'Diagnostics' && (
          <DiagnosticsAndPermissionsScreen onRefreshCapabilities={actions.refreshCapabilities} />
        )}
        {route === 'Settings' && (
          <SettingsAndHelpScreen
            api={api}
            onNavigate={(s) => navigate(s as RouteName)}
            onSignedOut={() => navigate('Auth')}
            onProfileSaved={actions.refreshAll}
          />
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
          {TAB_ROUTES.map((t) => {
            const active = route === t.route;
            return (
              <TouchableOpacity
                key={t.route}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => navigate(t.route)}
                style={[
                  styles.tabItem,
                  active ? { backgroundColor: theme.colors.primarySoft } : undefined,
                ]}
              >
                <View
                  style={[
                    styles.tabIndicator,
                    { backgroundColor: active ? theme.colors.primary : 'transparent' },
                  ]}
                />
                <Text
                  style={[
                    styles.tabIcon,
                    { color: active ? theme.colors.primary : theme.colors.textSecondary },
                  ]}
                >
                  {t.icon}
                </Text>
                <Text
                  style={[
                    styles.tabLabel,
                    { color: active ? theme.colors.primary : theme.colors.textSecondary },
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
    paddingVertical: 12,
  },
  backBtn: { minWidth: 68, paddingVertical: 4 },
  backPlaceholder: { minWidth: 68 },
  backText: { fontSize: 15, fontWeight: '700' },
  headerTitle: { fontSize: 17, fontWeight: '800' },
  content: { flex: 1 },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 6,
    paddingHorizontal: 10,
    borderTopWidth: 1,
    gap: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
    paddingBottom: 8,
    borderRadius: 14,
    gap: 2,
  },
  tabIndicator: {
    width: 28,
    height: 3,
    borderRadius: 999,
    marginBottom: 2,
  },
  tabIcon: { fontSize: 16, fontWeight: '800' },
  tabLabel: { fontSize: 12, fontWeight: '800' },
});
