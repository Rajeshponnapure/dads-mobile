import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RTCView, type MediaStream } from 'react-native-webrtc';
import {
  AppButton,
  Avatar,
  Card,
  FadeSlideIn,
  PulseHalo,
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
        <FadeSlideIn>
          <Card>
            <Text style={[styles.heading, { color: theme.colors.text }]}>
              No Active Call
            </Text>
            <Text
              style={[styles.bodyText, { color: theme.colors.textSecondary }]}
            >
              Choose a trusted contact from Home to start a voice call, video
              call, or remote assistance session.
            </Text>
          </Card>
        </FadeSlideIn>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <FadeSlideIn>
        {/* Incoming Call View (Callee only) */}
        {isRinging && isCallee && (
          <Card style={styles.centeredCard}>
            <PulseHalo active color={theme.colors.primary} size={82}>
              <Avatar name={peerDisplayName} size={82} />
            </PulseHalo>
            <Text style={[styles.heading, { color: theme.colors.text }]}>
              {peerDisplayName}
            </Text>
            <Text style={[styles.callTypeTag, { color: theme.colors.primary }]}>
              Incoming {callTypeLabel}
            </Text>
            <StatusBadge
              label="Audio/Video only — screen sharing requires separate consent"
              tone="neutral"
            />
            <View style={styles.ringActions}>
              <AppButton
                title="Accept"
                variant="secondary"
                flex
                onPress={onAcceptCall}
              />
              <AppButton
                title="Decline"
                variant="danger"
                flex
                onPress={onRejectCall}
              />
            </View>
          </Card>
        )}

        {/* Outgoing Call Ringing View (Caller only) */}
        {isRinging && !isCallee && (
          <Card style={styles.centeredCard}>
            <PulseHalo active color={theme.colors.primary} size={82}>
              <Avatar name={peerDisplayName} size={82} />
            </PulseHalo>
            <Text style={[styles.heading, { color: theme.colors.text }]}>
              {peerDisplayName}
            </Text>
            <Text style={[styles.callTypeTag, { color: theme.colors.primary }]}>
              Calling ({callTypeLabel})...
            </Text>
            <Text
              style={[styles.bodyText, { color: theme.colors.textSecondary }]}
            >
              Ringing on their device
            </Text>
            <AppButton
              title="Cancel Call"
              variant="danger"
              onPress={onEndCall}
            />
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
          <Card style={styles.spacerCard}>
            <View style={styles.callHeader}>
              <Avatar name={peerDisplayName} size={48} />
              <View style={styles.flex}>
                <Text style={[styles.heading, { color: theme.colors.text }]}>
                  {peerDisplayName}
                </Text>
                <Text
                  style={[
                    styles.metaText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {callTypeLabel} · {formatDuration(elapsedSec)} ·{' '}
                  {connectionState}
                  {telemetry
                    ? ` · ${telemetry.rttMs}ms${telemetry.audioInBytes > 0 && telemetry.audioOutBytes > 0 ? ' · 2-Way Audio' : ''}`
                    : ''}
                </Text>
              </View>
            </View>

            <View style={styles.rowWrap}>
              <AppButton
                title={isMuted ? 'Unmute' : 'Mute'}
                variant={isMuted ? 'secondary' : 'outline'}
                compact
                flex
                onPress={onToggleMute}
              />
              <AppButton
                title={isCameraOn ? 'Camera Off' : 'Camera On'}
                variant={isCameraOn ? 'primary' : 'outline'}
                compact
                flex
                onPress={onToggleCamera}
              />
              {isCameraOn && (
                <AppButton
                  title="Flip"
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
                  variant={audioRoute === r ? 'tonal' : 'outline'}
                  compact
                  onPress={() => onSelectAudioRoute(r)}
                />
              ))}
            </View>

            <AppButton title="End Call" variant="danger" onPress={onEndCall} />
          </Card>
        )}

        {/* Incoming Remote Assistance Approval Card */}
        {pendingRequest && (
          <Card
            style={{
              ...styles.warningCard,
              ...styles.spacerCard,
              borderColor: theme.colors.warning,
            }}
          >
            <Text style={[styles.heading, { color: theme.colors.warning }]}>
              Remote Assistance Request
            </Text>
            <Text style={[styles.bodyText, { color: theme.colors.text }]}>
              {pendingRequest.requesterDisplayName} is requesting:{' '}
              <Text style={styles.bold}>
                {pendingRequest.requestedCapabilities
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
                styles.scamNotice,
                { backgroundColor: theme.colors.errorSoft },
              ]}
            >
              <Text
                style={[styles.scamNoticeText, { color: theme.colors.error }]}
              >
                Safety Notice: Approve only if you trust this caller. Never
                share banking apps or OTP codes. You can stop at any time.
              </Text>
            </View>
            <View style={styles.rowWrap}>
              <AppButton
                title="Approve Screen Only"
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
            <Card style={styles.spacerCard}>
              <Text style={[styles.subheading, { color: theme.colors.text }]}>
                Remote Assistance
              </Text>
              <Text
                style={[styles.bodyText, { color: theme.colors.textSecondary }]}
              >
                Need to view {peerDisplayName}'s phone screen or help tap
                through settings?
              </Text>
              <View style={styles.rowWrap}>
                <AppButton
                  title="Request Screen View"
                  variant="tonal"
                  compact
                  flex
                  onPress={() => onRequestAssistance(['screen_share'])}
                />
                <AppButton
                  title="Request Screen + Touch"
                  variant="outline"
                  compact
                  flex
                  onPress={() =>
                    onRequestAssistance(['screen_share', 'remote_control'])
                  }
                />
              </View>
            </Card>
          )}

        {activeSession && (
          <Card style={styles.spacerCard}>
            <Text style={[styles.subheading, { color: theme.colors.text }]}>
              Remote Assistance Session Active
            </Text>
            <AppButton
              title="Open Remote Device Viewer & Controls"
              onPress={onOpenRemoteViewer}
            />
          </Card>
        )}
      </FadeSlideIn>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  heading: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  subheading: { fontSize: 16, fontWeight: '700' },
  bodyText: { fontSize: 13, lineHeight: 19 },
  metaText: { fontSize: 12, marginTop: 2 },
  callTypeTag: { fontSize: 14, fontWeight: '700' },
  centeredCard: { alignItems: 'center', paddingVertical: 28, gap: 12 },
  ringActions: { flexDirection: 'row', gap: 12, width: '100%', marginTop: 8 },
  callHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  spacerCard: { marginTop: 14 },
  warningCard: { borderWidth: 1.5 },
  scamNotice: { padding: 12, borderRadius: 12 },
  scamNoticeText: { fontWeight: '600', fontSize: 12, lineHeight: 17 },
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
