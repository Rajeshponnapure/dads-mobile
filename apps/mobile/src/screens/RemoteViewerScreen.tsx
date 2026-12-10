import React, { useEffect, useRef, useState } from 'react';
import {
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { RTCView, type MediaStream } from 'react-native-webrtc';
import type { ControlCommand } from '@remote-assist/shared-types';
import {
  AppButton,
  Avatar,
  Card,
  FadeSlideIn,
  ScreenContainer,
  StatusBadge,
  useTheme,
} from '../components/UI';
import { useAppStore } from '../state/useAppStore';
import { DeviceCapabilitiesBridge } from '../native/NativeModules';
import { mapTouchToNormalizedScreen } from '../utils/coordinateMapping';

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60)
    .toString()
    .padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export function RemoteViewerScreen({
  remoteStream,
  onStartScreenShare,
  onStopScreenShare,
  onEnableRemoteControl,
  onDisableRemoteControl,
  onRevokeSession,
  onSendGesture,
  onBackToCall,
}: {
  remoteStream: MediaStream | null;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
  onEnableRemoteControl: () => void;
  onDisableRemoteControl: () => void;
  onRevokeSession: () => void;
  onSendGesture: (
    type: ControlCommand['type'],
    start: { x: number; y: number },
    end?: { x: number; y: number },
    durationMs?: number,
    scaleDirection?: 'in' | 'out',
  ) => void;
  onBackToCall: () => void;
}) {
  const theme = useTheme();
  const user = useAppStore(s => s.user);
  const activeSession = useAppStore(s => s.activeSession);
  const peerName =
    useAppStore(s => s.incomingCallCallerName) ?? 'Trusted Contact';
  const accessibilityConnected = useAppStore(s => s.accessibilityConnected);
  const protectedContentDetected = useAppStore(s => s.protectedContentDetected);
  const controlStatusMessage = useAppStore(s => s.controlStatusMessage);
  const telemetry = useAppStore(s => s.telemetry);
  const qualityTier = useAppStore(s => s.qualityTier);
  const remoteScreenSize = useAppStore(s => s.remoteScreenSize);

  const [fullScreen, setFullScreen] = useState(false);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [tapMode, setTapMode] = useState<'tap' | 'doubleTap' | 'longPress'>(
    'tap',
  );
  const [sessionSec, setSessionSec] = useState(0);
  const [tapFeedback, setTapFeedback] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const viewerSizeRef = useRef({ width: 1, height: 1 });
  const canSendRef = useRef(false);
  const tapModeRef = useRef(tapMode);
  const targetSizeRef = useRef({ w: 1080, h: 2400 });
  const touchStart = useRef<{ x: number; y: number; time: number } | null>(
    null,
  );
  const lastTapTime = useRef<number>(0);

  tapModeRef.current = tapMode;

  useEffect(() => {
    if (!activeSession) {
      setSessionSec(0);
      return;
    }
    const timer = setInterval(() => setSessionSec(s => s + 1), 1000);
    return () => clearInterval(timer);
  }, [activeSession]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => canSendRef.current,
      onMoveShouldSetPanResponder: () => canSendRef.current,
      onPanResponderGrant: evt => {
        touchStart.current = {
          x: evt.nativeEvent.locationX,
          y: evt.nativeEvent.locationY,
          time: Date.now(),
        };
      },
      onPanResponderRelease: evt => {
        if (!touchStart.current || !canSendRef.current) return;
        const { width, height } = viewerSizeRef.current;
        const { w: tW, h: tH } = targetSizeRef.current;
        const startPt = mapTouchToNormalizedScreen(
          touchStart.current.x,
          touchStart.current.y,
          width,
          height,
          tW,
          tH,
        );
        const endPt = mapTouchToNormalizedScreen(
          evt.nativeEvent.locationX,
          evt.nativeEvent.locationY,
          width,
          height,
          tW,
          tH,
        );
        if (!startPt || !endPt) return;

        const dt = Date.now() - touchStart.current.time;
        const dx = Math.abs(endPt.x - startPt.x);
        const dy = Math.abs(endPt.y - startPt.y);

        setTapFeedback({
          x: evt.nativeEvent.locationX,
          y: evt.nativeEvent.locationY,
        });
        setTimeout(() => setTapFeedback(null), 500);

        if (dx < 0.03 && dy < 0.03) {
          const now = Date.now();
          if (
            tapModeRef.current === 'doubleTap' ||
            now - lastTapTime.current < 280
          ) {
            onSendGesture('doubleTap', startPt);
            lastTapTime.current = 0;
          } else if (tapModeRef.current === 'longPress' || dt > 450) {
            onSendGesture('longPress', startPt, undefined, Math.max(600, dt));
          } else {
            onSendGesture('tap', startPt);
            lastTapTime.current = now;
          }
        } else {
          onSendGesture(
            'swipe',
            startPt,
            endPt,
            Math.max(160, Math.min(1200, dt)),
          );
        }
        touchStart.current = null;
      },
    }),
  ).current;

  if (!activeSession) {
    return (
      <ScreenContainer>
        <FadeSlideIn>
          <Card>
            <Text style={[styles.heading, { color: theme.colors.text }]}>
              No Active Remote Session
            </Text>
            <Text
              style={[styles.bodyText, { color: theme.colors.textSecondary }]}
            >
              Start a call and request remote assistance to view or control a
              device.
            </Text>
            <AppButton
              title="Return to Call View"
              variant="outline"
              onPress={onBackToCall}
            />
          </Card>
        </FadeSlideIn>
      </ScreenContainer>
    );
  }

  const isDeviceOwner = Boolean(
    user && activeSession.targetUserId === user.userId,
  );
  const screenActive =
    activeSession.activeCapabilities.includes('screen_share');
  const controlActive =
    activeSession.activeCapabilities.includes('remote_control');
  const canSendGestures = !isDeviceOwner && screenActive && controlActive;
  canSendRef.current = canSendGestures;

  const targetW =
    remoteScreenSize?.width ?? activeSession.targetScreenWidthPx ?? 1080;
  const targetH =
    remoteScreenSize?.height ?? activeSession.targetScreenHeightPx ?? 2400;
  targetSizeRef.current = { w: targetW, h: targetH };

  // RECIPIENT (DEVICE OWNER) INTERFACE
  if (isDeviceOwner) {
    return (
      <ScreenContainer>
        <FadeSlideIn>
          <Card>
            <View style={styles.ownerHeader}>
              <Avatar name={peerName} size={50} />
              <View style={styles.flex}>
                <Text style={[styles.heading, { color: theme.colors.text }]}>
                  {peerName}
                </Text>
                <Text
                  style={[
                    styles.metaText,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  Connected Helper · {formatTimer(sessionSec)}
                </Text>
              </View>
            </View>

            <View style={styles.badgeRow}>
              <StatusBadge
                label={
                  screenActive ? 'Your Screen Is Live' : 'Screen Sharing Paused'
                }
                tone={screenActive ? 'warning' : 'neutral'}
              />
              <StatusBadge
                label={
                  controlActive ? 'Touch Control Enabled' : 'Touch Control Off'
                }
                tone={controlActive ? 'error' : 'neutral'}
              />
            </View>

            {activeSession.approvedCapabilities.includes('screen_share') &&
              !screenActive && (
                <AppButton
                  title="Start Screen Sharing (System Prompt)"
                  onPress={onStartScreenShare}
                />
              )}

            {screenActive && (
              <AppButton
                title="Stop Sharing My Screen"
                variant="danger"
                onPress={onStopScreenShare}
              />
            )}

            {activeSession.approvedCapabilities.includes('remote_control') &&
              screenActive &&
              !controlActive &&
              (accessibilityConnected ? (
                <AppButton
                  title="Allow Remote Gestures (This Session)"
                  variant="secondary"
                  onPress={onEnableRemoteControl}
                />
              ) : (
                <AppButton
                  title="Enable Accessibility in Android Settings"
                  variant="outline"
                  onPress={() =>
                    DeviceCapabilitiesBridge.openAccessibilitySettings()
                  }
                />
              ))}

            {controlActive && (
              <AppButton
                title="Disable Remote Control Immediately"
                variant="danger"
                onPress={onDisableRemoteControl}
              />
            )}

            <View
              style={[styles.divider, { backgroundColor: theme.colors.border }]}
            />
            <AppButton
              title="End Entire Remote Session"
              variant="danger"
              onPress={onRevokeSession}
            />
            <AppButton
              title="Back to Voice / Video Call"
              variant="outline"
              onPress={onBackToCall}
            />
          </Card>
        </FadeSlideIn>
      </ScreenContainer>
    );
  }

  // HELPER (VIEWER & CONTROLLER) INTERFACE
  return (
    <ScreenContainer scroll={!fullScreen}>
      {!fullScreen && (
        <Card>
          <View style={styles.ownerHeader}>
            <View style={styles.flex}>
              <Text style={[styles.subheading, { color: theme.colors.text }]}>
                Viewing {peerName}'s Screen
              </Text>
              <Text
                style={[styles.metaText, { color: theme.colors.textSecondary }]}
              >
                {formatTimer(sessionSec)} · {qualityTier}
                {telemetry
                  ? ` · ${telemetry.rttMs}ms (${telemetry.candidateType})`
                  : ''}
              </Text>
            </View>
            <StatusBadge
              label={controlActive ? 'Control ON' : 'View Only'}
              tone={controlActive ? 'success' : 'neutral'}
            />
          </View>

          <View style={styles.badgeRow}>
            <AppButton
              title="Full Screen"
              variant="outline"
              compact
              onPress={() => setFullScreen(true)}
            />
            <AppButton
              title={fitMode === 'contain' ? 'Zoom / Fill' : 'Fit Screen'}
              variant="outline"
              compact
              onPress={() =>
                setFitMode(m => (m === 'contain' ? 'cover' : 'contain'))
              }
            />
            <AppButton
              title="Call Audio"
              variant="tonal"
              compact
              onPress={onBackToCall}
            />
            <AppButton
              title="End Session"
              variant="danger"
              compact
              onPress={onRevokeSession}
            />
          </View>
        </Card>
      )}

      <View
        style={[
          fullScreen ? styles.fullScreenViewer : styles.viewerBox,
          { borderColor: theme.colors.border },
        ]}
        onLayout={(e: LayoutChangeEvent) => {
          viewerSizeRef.current = {
            width: e.nativeEvent.layout.width,
            height: e.nativeEvent.layout.height,
          };
        }}
        {...panResponder.panHandlers}
      >
        {remoteStream &&
        remoteStream.getVideoTracks().length > 0 &&
        screenActive ? (
          <RTCView
            key={`${remoteStream.toURL()}_scr`}
            streamURL={remoteStream.toURL()}
            style={styles.rtcView}
            objectFit={fitMode}
          />
        ) : (
          <View style={styles.waitingBox}>
            <Text style={styles.waitingTitle}>
              {screenActive
                ? 'Connecting video stream...'
                : `Waiting for ${peerName} to start screen sharing`}
            </Text>
            <Text style={styles.waitingDesc}>
              {peerName} must accept Android's screen-capture prompt on their
              phone.
            </Text>
          </View>
        )}

        {protectedContentDetected && (
          <View style={styles.protectedOverlay}>
            <Text style={styles.protectedText}>
              Protected Content (FLAG_SECURE)
            </Text>
          </View>
        )}

        {tapFeedback && (
          <View
            pointerEvents="none"
            style={[
              styles.tapDot,
              {
                left: tapFeedback.x - 18,
                top: tapFeedback.y - 18,
                borderColor: theme.colors.primary,
              },
            ]}
          />
        )}

        {fullScreen && (
          <TouchableOpacity
            onPress={() => setFullScreen(false)}
            style={[
              styles.exitFullBtn,
              { backgroundColor: theme.colors.surface },
            ]}
          >
            <Text style={[styles.exitFullText, { color: theme.colors.text }]}>
              Exit Full Screen
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {!fullScreen && (
        <Card>
          <Text style={[styles.subheading, { color: theme.colors.text }]}>
            Remote Interaction Toolbar
          </Text>
          {controlStatusMessage && (
            <Text
              style={[styles.metaText, { color: theme.colors.textSecondary }]}
            >
              Control status: {controlStatusMessage}
            </Text>
          )}
          {!controlActive ? (
            <Text
              style={[styles.bodyText, { color: theme.colors.textSecondary }]}
            >
              View-only mode. The device owner must enable Accessibility and
              approve session touch control before gestures become active.
            </Text>
          ) : (
            <>
              <View style={styles.badgeRow}>
                {(['tap', 'doubleTap', 'longPress'] as const).map(m => (
                  <AppButton
                    key={m}
                    title={
                      m === 'tap'
                        ? 'Tap Mode'
                        : m === 'doubleTap'
                          ? 'Double Tap'
                          : 'Long Press'
                    }
                    variant={tapMode === m ? 'primary' : 'outline'}
                    compact
                    onPress={() => setTapMode(m)}
                  />
                ))}
              </View>
              <View style={styles.badgeRow}>
                <AppButton
                  title="Back"
                  variant="secondary"
                  compact
                  onPress={() =>
                    onSendGesture('globalBack', { x: 0.5, y: 0.5 })
                  }
                />
                <AppButton
                  title="Home"
                  variant="secondary"
                  compact
                  onPress={() =>
                    onSendGesture('globalHome', { x: 0.5, y: 0.5 })
                  }
                />
                <AppButton
                  title="Scroll Up"
                  variant="outline"
                  compact
                  onPress={() =>
                    onSendGesture(
                      'scroll',
                      { x: 0.5, y: 0.3 },
                      { x: 0.5, y: 0.7 },
                      320,
                    )
                  }
                />
                <AppButton
                  title="Scroll Down"
                  variant="outline"
                  compact
                  onPress={() =>
                    onSendGesture(
                      'scroll',
                      { x: 0.5, y: 0.7 },
                      { x: 0.5, y: 0.3 },
                      320,
                    )
                  }
                />
                <AppButton
                  title="Swipe Left"
                  variant="outline"
                  compact
                  onPress={() =>
                    onSendGesture(
                      'swipe',
                      { x: 0.85, y: 0.5 },
                      { x: 0.15, y: 0.5 },
                      260,
                    )
                  }
                />
                <AppButton
                  title="Swipe Right"
                  variant="outline"
                  compact
                  onPress={() =>
                    onSendGesture(
                      'swipe',
                      { x: 0.15, y: 0.5 },
                      { x: 0.85, y: 0.5 },
                      260,
                    )
                  }
                />
                <AppButton
                  title="Zoom In"
                  variant="outline"
                  compact
                  onPress={() =>
                    onSendGesture(
                      'pinch',
                      { x: 0.5, y: 0.5 },
                      undefined,
                      320,
                      'out',
                    )
                  }
                />
                <AppButton
                  title="Zoom Out"
                  variant="outline"
                  compact
                  onPress={() =>
                    onSendGesture(
                      'pinch',
                      { x: 0.5, y: 0.5 },
                      undefined,
                      320,
                      'in',
                    )
                  }
                />
              </View>
            </>
          )}
        </Card>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  heading: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  subheading: { fontSize: 16, fontWeight: '700' },
  metaText: { fontSize: 12, marginTop: 2 },
  bodyText: { fontSize: 13, lineHeight: 19 },
  ownerHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  divider: { height: 1, marginVertical: 4 },
  viewerBox: {
    width: '100%',
    height: 450,
    backgroundColor: '#020617',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  fullScreenViewer: {
    flex: 1,
    backgroundColor: '#020617',
  },
  rtcView: { width: '100%', height: '100%' },
  waitingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
  },
  waitingTitle: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  waitingDesc: { color: '#94A3B8', fontSize: 13, textAlign: 'center' },
  protectedOverlay: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    backgroundColor: 'rgba(217, 119, 6, 0.92)',
    padding: 8,
    borderRadius: 10,
  },
  protectedText: {
    color: '#FFFFFF',
    fontWeight: '700',
    textAlign: 'center',
    fontSize: 12,
  },
  tapDot: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2.5,
    backgroundColor: 'rgba(37, 99, 235, 0.25)',
  },
  exitFullBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  exitFullText: { fontWeight: '700', fontSize: 13 },
});
