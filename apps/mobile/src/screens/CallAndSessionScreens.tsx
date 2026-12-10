import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RTCView, type MediaStream } from 'react-native-webrtc';
import {
  AppButton,
  Avatar,
  Card,
  ScreenContainer,
  StatusBadge,
  useTheme,
} from '../components/UI';
import { useAppStore } from '../state/useAppStore';
import type { AudioRoute } from '../native/NativeModules';

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export function CallScreen({
  localCameraStream,
  remoteStream,
  onAcceptCall,
  onRejectCall,
  onEndCall,
  onToggleMute,
  onToggleCamera,
  onSwitchCamera,
  onSelectAudioRoute,
  onRequestAssistance,
  onApproveAssistance,
  onRejectAssistance,
  onOpenRemoteViewer,
}: {
  localCameraStream: MediaStream | null;
  remoteStream: MediaStream | null;
  onAcceptCall: () => void;
  onRejectCall: () => void;
  onEndCall: () => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onSelectAudioRoute: (r: AudioRoute) => void;
  onRequestAssistance: (caps: Array<'screen_share' | 'remote_control'>) => void;
  onApproveAssistance: (caps: Array<'screen_share' | 'remote_control'>) => void;
  onRejectAssistance: () => void;
  onOpenRemoteViewer: () => void;
}) {
  const theme = useTheme();
  const user = useAppStore(s => s.user);
  const activeCall = useAppStore(s => s.activeCall);
  const peerDisplayName =
    useAppStore(s => s.incomingCallCallerName) ?? 'Trusted Contact';
  const isMuted = useAppStore(s => s.isMuted);
  const isCameraOn = useAppStore(s => s.isCameraOn);
  const remoteVideoKind = useAppStore(s => s.remoteVideoKind);
  const audioRoute = useAppStore(s => s.audioRoute);
  const availableRoutes = useAppStore(s => s.availableAudioRoutes);
  const connectionState = useAppStore(s => s.connectionState);
  const telemetry = useAppStore(s => s.telemetry);
  const pendingRequest = useAppStore(s => s.pendingRemoteRequest);
  const activeSession = useAppStore(s => s.activeSession);

  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (
      !activeCall ||
      activeCall.state === 'RINGING' ||
      activeCall.endedAt !== null
    ) {
      setElapsedSec(0);
      return;
    }
    const timer = setInterval(() => setElapsedSec(prev => prev + 1), 1000);
    return () => clearInterval(timer);
  }, [activeCall]);

  const isCallee = Boolean(
    activeCall && user && activeCall.calleeId === user.userId,
  );
  const isRinging = Boolean(activeCall && activeCall.state === 'RINGING');
  const callTypeLabel =
    activeCall?.callType === 'video'
      ? 'Video Call'
      : activeCall?.callType === 'remote_assist'
        ? 'Remote Assistance Call'
        : 'Voice Call';

  if (!activeCall && !pendingRequest && !activeSession) {
    return (
      <ScreenContainer>
        <Card>
          <Text style={[styles.heading, { color: theme.colors.text }]}>
            No Active Call
          </Text>
          <Text style={{ color: theme.colors.textSecondary }}>
            Choose a contact from Home to start an audio call, video call, or
            remote assistance session.
          </Text>
        </Card>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      {/* Incoming Call View (Callee only) */}
      {isRinging && isCallee && (
        <Card style={styles.centeredCard}>
          <Avatar name={peerDisplayName} size={78} />
          <Text style={[styles.heading, { color: theme.colors.text }]}>
            {peerDisplayName}
          </Text>
          <Text style={{ color: theme.colors.primary, fontWeight: '700' }}>
            Incoming {callTypeLabel}
          </Text>
          <StatusBadge
            label="Voice/Video only — screen sharing requires separate consent"
            tone="neutral"
          />
          <View style={styles.rowWrap}>
            <AppButton
              title="Accept"
              variant="secondary"
              onPress={onAcceptCall}
            />
            <AppButton
              title="Decline"
              variant="danger"
              onPress={onRejectCall}
            />
          </View>
        </Card>
      )}

      {/* Outgoing Call Ringing View (Caller only) */}
      {isRinging && !isCallee && (
        <Card style={styles.centeredCard}>
          <Avatar name={peerDisplayName} size={78} />
          <Text style={[styles.heading, { color: theme.colors.text }]}>
            {peerDisplayName}
          </Text>
          <Text style={{ color: theme.colors.primary, fontWeight: '700' }}>
            Calling ({callTypeLabel})...
          </Text>
          <Text style={{ color: theme.colors.textSecondary }}>
            Ringing on their device
          </Text>
          <AppButton title="Cancel Call" variant="danger" onPress={onEndCall} />
        </Card>
      )}

      {/* Live Video Call Canvas */}
      {activeCall &&
        activeCall.endedAt === null &&
        !isRinging &&
        (isCameraOn || remoteVideoKind === 'camera') && (
          <Card style={styles.videoCard}>
            <View style={styles.videoStage}>
              {remoteStream && remoteVideoKind === 'camera' ? (
                <RTCView
                  streamURL={remoteStream.toURL()}
                  style={styles.remoteVideo}
                  objectFit="cover"
                />
              ) : (
                <View style={styles.videoPlaceholder}>
                  <Avatar name={peerDisplayName} size={72} />
                  <Text style={styles.videoWaitingText}>
                    Waiting for {peerDisplayName}'s camera
                  </Text>
                </View>
              )}
              {localCameraStream && isCameraOn && (
                <View style={styles.localPip}>
                  <RTCView
                    streamURL={localCameraStream.toURL()}
                    style={styles.localPipVideo}
                    objectFit="cover"
                    mirror
                  />
                </View>
              )}
            </View>
          </Card>
        )}

      {/* Active Call Controls */}
      {activeCall && activeCall.endedAt === null && !isRinging && (
        <Card>
          <View style={styles.callHeader}>
            <Avatar name={peerDisplayName} size={48} />
            <View style={styles.flex}>
              <Text style={[styles.heading, { color: theme.colors.text }]}>
                {peerDisplayName}
              </Text>
              <Text style={{ color: theme.colors.textSecondary }}>
                {callTypeLabel} • {formatDuration(elapsedSec)} •{' '}
                {connectionState}
                {telemetry
                  ? ` • ${telemetry.rttMs}ms${telemetry.audioInBytes > 0 && telemetry.audioOutBytes > 0 ? ' • 2-Way Audio' : ''}`
                  : ''}
              </Text>
            </View>
          </View>

          <View style={styles.rowWrap}>
            <AppButton
              title={isMuted ? 'Unmute Mic' : 'Mute Mic'}
              variant={isMuted ? 'secondary' : 'outline'}
              compact
              onPress={onToggleMute}
            />
            <AppButton
              title={isCameraOn ? 'Camera Off' : 'Camera On'}
              variant={isCameraOn ? 'primary' : 'outline'}
              compact
              onPress={onToggleCamera}
            />
            {isCameraOn && (
              <AppButton
                title="Flip Camera"
                variant="outline"
                compact
                onPress={onSwitchCamera}
              />
            )}
          </View>

          <View style={styles.rowWrap}>
            {availableRoutes.map(r => (
              <AppButton
                key={r}
                title={r.toUpperCase()}
                variant={audioRoute === r ? 'primary' : 'outline'}
                compact
                onPress={() => onSelectAudioRoute(r)}
              />
            ))}
          </View>

          <AppButton title="End Call" variant="danger" onPress={onEndCall} />
        </Card>
      )}

      {/* SEC-AB-04: Incoming Remote Assistance Approval Card */}
      {pendingRequest && (
        <Card
          style={{ ...styles.warningCard, borderColor: theme.colors.warning }}
        >
          <Text style={[styles.heading, { color: theme.colors.warning }]}>
            Remote Assistance Request
          </Text>
          <Text style={{ color: theme.colors.text }}>
            {pendingRequest.requesterDisplayName} is requesting:{' '}
            <Text style={styles.bold}>
              {pendingRequest.requestedCapabilities.join(' + ')}
            </Text>
          </Text>
          <View
            style={[
              styles.scamNotice,
              { backgroundColor: theme.colors.errorSoft },
            ]}
          >
            <Text
              style={[styles.scamNoticeText, { color: theme.colors.error }]}
            >
              Safety Notice: Only approve remote assistance from someone you
              trust. Never share banking screens or OTP codes. You can stop
              sharing at any time.
            </Text>
          </View>
          <View style={styles.rowWrap}>
            <AppButton
              title="Approve Screen Share"
              compact
              onPress={() => onApproveAssistance(['screen_share'])}
            />
            {pendingRequest.requestedCapabilities.includes(
              'remote_control',
            ) && (
              <AppButton
                title="Approve Screen + Control"
                variant="secondary"
                compact
                onPress={() =>
                  onApproveAssistance(['screen_share', 'remote_control'])
                }
              />
            )}
            <AppButton
              title="Decline"
              variant="danger"
              compact
              onPress={onRejectAssistance}
            />
          </View>
        </Card>
      )}

      {/* Request Remote Assistance or Open Dedicated Viewer */}
      {activeCall &&
        activeCall.endedAt === null &&
        !isRinging &&
        !activeSession &&
        !pendingRequest && (
          <Card>
            <Text style={[styles.subheading, { color: theme.colors.text }]}>
              Remote Assistance
            </Text>
            <Text style={{ color: theme.colors.textSecondary }}>
              Need to view {peerDisplayName}'s phone screen or help tap through
              settings?
            </Text>
            <View style={styles.rowWrap}>
              <AppButton
                title="Request Screen View"
                variant="outline"
                compact
                onPress={() => onRequestAssistance(['screen_share'])}
              />
              <AppButton
                title="Request Screen + Gestures"
                variant="outline"
                compact
                onPress={() =>
                  onRequestAssistance(['screen_share', 'remote_control'])
                }
              />
            </View>
          </Card>
        )}

      {activeSession && (
        <Card>
          <Text style={[styles.subheading, { color: theme.colors.text }]}>
            Remote Assistance Session Active
          </Text>
          <AppButton
            title="Open Remote Device Viewer & Controls"
            onPress={onOpenRemoteViewer}
          />
        </Card>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  heading: { fontSize: 20, fontWeight: '800' },
  subheading: { fontSize: 16, fontWeight: '800' },
  centeredCard: { alignItems: 'center', paddingVertical: 24, gap: 12 },
  callHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  warningCard: { borderWidth: 2 },
  scamNotice: { padding: 12, borderRadius: 10 },
  scamNoticeText: { fontWeight: '700', fontSize: 13 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  videoCard: { padding: 0, overflow: 'hidden' },
  videoStage: {
    width: '100%',
    height: 360,
    backgroundColor: '#020617',
  },
  remoteVideo: { width: '100%', height: '100%' },
  videoPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  videoWaitingText: { color: '#94A3B8', fontSize: 14, fontWeight: '600' },
  localPip: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 104,
    height: 144,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: '#0F172A',
  },
  localPipVideo: { width: '100%', height: '100%' },
});
