import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { MediaStream } from 'react-native-webrtc';
import { SafetyBanner, useTheme } from '../components/UI';
import { AuthScreen, OnboardingScreen, PrivacyDisclosuresScreen, SplashScreen } from '../screens/OnboardingAuthScreens';
import {
  HomeDashboardScreen,
  PairingScreen,
  TrustedContactsAndDevicesScreen,
  UserDiscoveryScreen,
} from '../screens/ContactsPairingScreens';
import { CallScreen } from '../screens/CallAndSessionScreens';
import { DiagnosticsAndPermissionsScreen, HistoryScreen, SettingsAndHelpScreen } from '../screens/SettingsDiagnosticsScreens';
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
  | 'History'
  | 'Diagnostics'
  | 'Settings';

export function AppNavigator({
  route,
  setRoute,
  api,
  remoteStream,
  actions,
}: {
  route: RouteName;
  setRoute: (r: RouteName) => void;
  api: ApiClient;
  remoteStream: MediaStream | null;
  actions: {
    refreshAll: () => Promise<void>;
    refreshCapabilities: () => Promise<void>;
    startCall: (peerId: string, peerName: string) => void;
    acceptCall: () => void;
    rejectCall: () => void;
    endCall: () => void;
    toggleMute: () => void;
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
      type: 'tap' | 'longPress' | 'swipe',
      start: { x: number; y: number },
      end?: { x: number; y: number },
      durationMs?: number,
    ) => void;
  };
}) {
  const theme = useTheme();
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'recovery'>('login');
  const activeCall = useAppStore((s) => s.activeCall);
  const activeSession = useAppStore((s) => s.activeSession);
  const pendingRequest = useAppStore((s) => s.pendingRemoteRequest);

  const showBack = !['Splash', 'Onboarding', 'Disclosures', 'Auth', 'Home'].includes(route);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <SafetyBanner
        onStopSharing={actions.stopScreenShare}
        onDisableControl={actions.disableRemoteControl}
        onEndCall={actions.endCall}
      />

      {showBack && (
        <View style={[styles.header, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <TouchableOpacity onPress={() => setRoute('Home')} style={styles.backBtn}>
            <Text style={{ color: theme.colors.primary, fontWeight: '700' }}>← Home</Text>
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.colors.text }]}>{route}</Text>
          {(activeCall || activeSession || pendingRequest) && route !== 'Call' && (
            <TouchableOpacity onPress={() => setRoute('Call')}>
              <Text style={{ color: theme.colors.error, fontWeight: '700' }}>Active Session →</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {route === 'Splash' && <SplashScreen />}
      {route === 'Onboarding' && <OnboardingScreen onContinue={() => setRoute('Disclosures')} />}
      {route === 'Disclosures' && <PrivacyDisclosuresScreen onAccept={() => setRoute('Auth')} />}
      {route === 'Auth' && (
        <AuthScreen
          mode={authMode}
          onSwitchMode={setAuthMode}
          onAuthSuccess={() => {
            actions.refreshAll().catch(() => undefined);
            setRoute('Home');
          }}
        />
      )}
      {route === 'Home' && (
        <HomeDashboardScreen
          onStartCall={actions.startCall}
          onNavigate={(screen) => setRoute(screen as RouteName)}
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
          remoteStream={remoteStream}
          onAcceptCall={actions.acceptCall}
          onRejectCall={actions.rejectCall}
          onEndCall={actions.endCall}
          onToggleMute={actions.toggleMute}
          onSelectAudioRoute={actions.selectAudioRoute}
          onRequestAssistance={actions.requestAssistance}
          onApproveAssistance={actions.approveAssistance}
          onRejectAssistance={actions.rejectAssistance}
          onStartScreenShare={actions.startScreenShare}
          onStopScreenShare={actions.stopScreenShare}
          onEnableRemoteControl={actions.enableRemoteControl}
          onDisableRemoteControl={actions.disableRemoteControl}
          onRevokeSession={actions.revokeSession}
          onSendGesture={actions.sendGesture}
        />
      )}
      {route === 'History' && <HistoryScreen api={api} />}
      {route === 'Diagnostics' && (
        <DiagnosticsAndPermissionsScreen onRefreshCapabilities={actions.refreshCapabilities} />
      )}
      {route === 'Settings' && (
        <SettingsAndHelpScreen
          api={api}
          onNavigate={(s) => setRoute(s as RouteName)}
          onSignedOut={() => setRoute('Auth')}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  headerTitle: { fontSize: 16, fontWeight: '700' },
});
