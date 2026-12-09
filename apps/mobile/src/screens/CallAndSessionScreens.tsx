import React, { useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { RTCView, type MediaStream } from 'react-native-webrtc';
import { AppButton, Card, ScreenContainer, StatusBadge, useTheme } from '../components/UI';
import { useAppStore } from '../state/useAppStore';
import { DeviceCapabilitiesBridge, type AudioRoute } from '../native/NativeModules';

export function CallScreen({
  remoteStream,
  onAcceptCall,
  onRejectCall,
  onEndCall,
  onToggleMute,
  onSelectAudioRoute,
  onRequestAssistance,
  onApproveAssistance,
  onRejectAssistance,
  onStartScreenShare,
  onStopScreenShare,
  onEnableRemoteControl,
  onDisableRemoteControl,
  onRevokeSession,
  onSendGesture,
}: {
  remoteStream: MediaStream | null;
  onAcceptCall: () => void;
  onRejectCall: () => void;
  onEndCall: () => void;
  onToggleMute: () => void;
  onSelectAudioRoute: (r: AudioRoute) => void;
  onRequestAssistance: (caps: Array<'screen_share' | 'remote_control'>) => void;
  onApproveAssistance: (caps: Array<'screen_share' | 'remote_control'>) => void;
  onRejectAssistance: () => void;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
  onEnableRemoteControl: () => void;
  onDisableRemoteControl: () => void;
  onRevokeSession: () => void;
  onSendGesture: (
    type: 'tap' | 'longPress' | 'swipe',
    start: { x: number; y: number },
    end?: { x: number; y: number },
    durationMs?: number,
  ) => void;
}) {
  const theme = useTheme();
  const activeCall = useAppStore((s) => s.activeCall);
  const callerName = useAppStore((s) => s.incomingCallCallerName);
  const isMuted = useAppStore((s) => s.isMuted);
  const audioRoute = useAppStore((s) => s.audioRoute);
  const availableRoutes = useAppStore((s) => s.availableAudioRoutes);
  const connectionState = useAppStore((s) => s.connectionState);
  const telemetry = useAppStore((s) => s.telemetry);
  const qualityTier = useAppStore((s) => s.qualityTier);
  const pendingRequest = useAppStore((s) => s.pendingRemoteRequest);
  const activeSession = useAppStore((s) => s.activeSession);
  const accessibilityConnected = useAppStore((s) => s.accessibilityConnected);
  const protectedContentDetected = useAppStore((s) => s.protectedContentDetected);

  const [viewerSize, setViewerSize] = useState({ width: 1, height: 1 });
  const touchStart = useRef<{ x: number; y: number; time: number } | null>(null);

  const canSendGestures = Boolean(activeSession?.activeCapabilities.includes('remote_control'));

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => canSendGestures,
    onPanResponderGrant: (evt) => {
      touchStart.current = {
        x: evt.nativeEvent.locationX / Math.max(1, viewerSize.width),
        y: evt.nativeEvent.locationY / Math.max(1, viewerSize.height),
        time: Date.now(),
      };
    },
    onPanResponderRelease: (evt) => {
      if (!touchStart.current || !canSendGestures) return;
      const endX = evt.nativeEvent.locationX / Math.max(1, viewerSize.width);
      const endY = evt.nativeEvent.locationY / Math.max(1, viewerSize.height);
      const dt = Date.now() - touchStart.current.time;
      const dx = Math.abs(endX - touchStart.current.x);
      const dy = Math.abs(endY - touchStart.current.y);

      const clamp = (n: number) => Math.max(0, Math.min(1, n));
      const start = { x: clamp(touchStart.current.x), y: clamp(touchStart.current.y) };
      const end = { x: clamp(endX), y: clamp(endY) };

      if (dx < 0.03 && dy < 0.03) {
        onSendGesture(dt > 450 ? 'longPress' : 'tap', start, undefined, dt);
      } else {
        onSendGesture('swipe', start, end, Math.max(150, Math.min(1500, dt)));
      }
      touchStart.current = null;
    },
  });

  if (!activeCall && !pendingRequest && !activeSession) {
    return (
      <ScreenContainer>
        <Card>
          <Text style={[styles.heading, { color: theme.colors.text }]}>No Active Call or Session</Text>
        </Card>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      {/* Incoming Call View */}
      {activeCall?.state === 'RINGING' && callerName && (
        <Card>
          <Text style={[styles.heading, { color: theme.colors.text }]}>Incoming Voice Call</Text>
          <Text style={{ color: theme.colors.textSecondary }}>From: {callerName}</Text>
          <StatusBadge label="Voice only — does not share screen or control" tone="neutral" />
          <View style={styles.rowWrap}>
            <AppButton title="Accept Voice Call" onPress={onAcceptCall} />
            <AppButton title="Reject" variant="danger" onPress={onRejectCall} />
          </View>
        </Card>
      )}

      {/* Active / Outgoing Voice Call Controls */}
      {activeCall && activeCall.endedAt === null && !(activeCall.state === 'RINGING' && callerName) && (
        <Card>
          <Text style={[styles.heading, { color: theme.colors.text }]}>
            Voice Call ({activeCall.state})
          </Text>
          <Text style={{ color: theme.colors.textSecondary }}>
            WebRTC: {connectionState} {telemetry ? `• RTT ${telemetry.rttMs}ms • ${telemetry.candidateType}` : ''}
          </Text>
          <View style={styles.rowWrap}>
            <AppButton
              title={isMuted ? 'Unmute Mic' : 'Mute Mic'}
              variant={isMuted ? 'secondary' : 'outline'}
              onPress={onToggleMute}
            />
            {availableRoutes.map((r) => (
              <AppButton
                key={r}
                title={r.toUpperCase()}
                variant={audioRoute === r ? 'primary' : 'outline'}
                onPress={() => onSelectAudioRoute(r)}
              />
            ))}
          </View>
          <AppButton title="End Call" variant="danger" onPress={onEndCall} />
        </Card>
      )}

      {/* SEC-AB-04: Incoming Remote Assistance Approval Card with Scam Warning */}
      {pendingRequest && (
        <Card style={{ borderColor: theme.colors.warning, borderWidth: 2 }}>
          <Text style={[styles.heading, { color: theme.colors.warning }]}>
            Remote Assistance Request
          </Text>
          <Text style={{ color: theme.colors.text }}>
            Requester: {pendingRequest.requesterDisplayName}{'\n'}
            Requested capabilities: {pendingRequest.requestedCapabilities.join(', ')}
          </Text>
          <Text style={{ color: theme.colors.error, fontWeight: '600' }}>
            Safety Notice: Only approve remote assistance from someone you trust. Never share banking screens or one-time passwords. You can stop sharing or disable control at any time.
          </Text>
          <View style={styles.rowWrap}>
            <AppButton
              title="Approve Screen Share Only"
              onPress={() => onApproveAssistance(['screen_share'])}
            />
            {pendingRequest.requestedCapabilities.includes('remote_control') && (
              <AppButton
                title="Approve Screen + Control"
                variant="secondary"
                onPress={() => onApproveAssistance(['screen_share', 'remote_control'])}
              />
            )}
            <AppButton title="Reject" variant="danger" onPress={onRejectAssistance} />
          </View>
        </Card>
      )}

      {/* Request Remote Assistance from Peer */}
      {activeCall && activeCall.endedAt === null && !activeSession && !pendingRequest && (
        <Card>
          <Text style={[styles.subheading, { color: theme.colors.text }]}>Remote Assistance</Text>
          <Text style={{ color: theme.colors.textSecondary }}>
            Need to see their screen or help navigate? Send an explicit request for their approval.
          </Text>
          <View style={styles.rowWrap}>
            <AppButton
              title="Request Screen Share"
              variant="outline"
              onPress={() => onRequestAssistance(['screen_share'])}
            />
            <AppButton
              title="Request Screen + Control"
              variant="outline"
              onPress={() => onRequestAssistance(['screen_share', 'remote_control'])}
            />
          </View>
        </Card>
      )}

      {/* Active Remote Session Dashboard */}
      {activeSession && (
        <Card>
          <Text style={[styles.heading, { color: theme.colors.text }]}>Remote Session Dashboard</Text>
          <Text style={{ color: theme.colors.textSecondary }}>
            Quality: {qualityTier} {telemetry ? `(${telemetry.videoFps} fps / ${telemetry.videoBitrateKbps} kbps)` : ''}
          </Text>
          <View style={styles.rowWrap}>
            <StatusBadge
              label={activeSession.activeCapabilities.includes('screen_share') ? 'Screen Sharing ON' : 'Screen Sharing OFF'}
              tone={activeSession.activeCapabilities.includes('screen_share') ? 'success' : 'neutral'}
            />
            <StatusBadge
              label={activeSession.activeCapabilities.includes('remote_control') ? 'Remote Control ON' : 'Remote Control OFF'}
              tone={activeSession.activeCapabilities.includes('remote_control') ? 'warning' : 'neutral'}
            />
          </View>

          {activeSession.approvedCapabilities.includes('screen_share') &&
            !activeSession.activeCapabilities.includes('screen_share') && (
              <AppButton title="Start Screen Sharing (System Prompt)" onPress={onStartScreenShare} />
            )}

          {activeSession.activeCapabilities.includes('screen_share') && (
            <AppButton title="Stop Sharing" variant="danger" onPress={onStopScreenShare} />
          )}

          {activeSession.approvedCapabilities.includes('remote_control') &&
            activeSession.activeCapabilities.includes('screen_share') &&
            !activeSession.activeCapabilities.includes('remote_control') && (
              accessibilityConnected ? (
                <AppButton
                  title="Enable Session Remote Control"
                  variant="secondary"
                  onPress={onEnableRemoteControl}
                />
              ) : (
                <AppButton
                  title="Enable Accessibility in Android Settings"
                  variant="outline"
                  onPress={() => DeviceCapabilitiesBridge.openAccessibilitySettings()}
                />
              )
            )}

          {activeSession.activeCapabilities.includes('remote_control') && (
            <AppButton title="Disable Control" variant="danger" onPress={onDisableRemoteControl} />
          )}

          <AppButton title="Revoke Entire Session" variant="danger" onPress={onRevokeSession} />
        </Card>
      )}

      {/* Remote Screen Viewer + Touch Gesture Capture */}
      {remoteStream && (
        <Card>
          <Text style={[styles.subheading, { color: theme.colors.text }]}>
            Remote Screen {canSendGestures ? '(Tap / Long Press / Swipe Enabled)' : '(View Only)'}
          </Text>
          {protectedContentDetected && (
            <StatusBadge label="Protected Content (FLAG_SECURE) — Hidden by Android" tone="warning" />
          )}
          <View
            style={styles.viewerBox}
            onLayout={(e: LayoutChangeEvent) =>
              setViewerSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })
            }
            {...panResponder.panHandlers}
          >
            <RTCView streamURL={remoteStream.toURL()} style={styles.rtcView} objectFit="contain" />
          </View>
        </Card>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '700' },
  subheading: { fontSize: 16, fontWeight: '700' },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  viewerBox: {
    width: '100%',
    height: 460,
    backgroundColor: '#000000',
    borderRadius: 8,
    overflow: 'hidden',
  },
  rtcView: { width: '100%', height: '100%' },
});
