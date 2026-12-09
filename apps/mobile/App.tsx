import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import auth from '@react-native-firebase/auth';
import messaging from '@react-native-firebase/messaging';
import type { MediaStream } from 'react-native-webrtc';
import type {
  CallRecord,
  RemoteAccessRequest,
  RemoteCapability,
  RemoteSessionRecord,
  TurnIceServerConfig,
} from '@remote-assist/shared-types';
import { APP_CONFIG } from './src/config/appConfig';
import { AppNavigator, type RouteName } from './src/navigation/AppNavigator';
import { ApiClient } from './src/services/ApiClient';
import { SignalingClient } from './src/services/SignalingClient';
import { WebRTCManager } from './src/services/WebRTCManager';
import { getOrCreateDeviceId } from './src/services/SecureStorage';
import {
  addAccessibilityStatusListener,
  addNotificationActionListener,
  AudioRoutingBridge,
  DeviceCapabilitiesBridge,
  RemoteControlBridge,
  ScreenShareControlBridge,
  type AudioRoute,
} from './src/native/NativeModules';
import {
  requestBluetoothPermission,
  requestMicrophonePermission,
  requestNotificationPermission,
} from './src/services/RuntimePermissions';
import { useAppStore } from './src/state/useAppStore';

export default function App() {
  const [route, setRoute] = useState<RouteName>('Splash');
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const iceServersRef = useRef<TurnIceServerConfig[]>([]);
  const actionsRef = useRef<{
    stopScreenShare: () => void;
    disableRemoteControl: () => void;
    endCall: () => void;
  } | null>(null);

  const signaling = useMemo(() => new SignalingClient(), []);

  const api = useMemo(
    () =>
      new ApiClient(
        APP_CONFIG.apiBaseUrl,
        async () => {
          const current = auth().currentUser;
          return current ? current.getIdToken() : null;
        },
        getOrCreateDeviceId,
      ),
    [],
  );

  const webrtc = useMemo(
    () =>
      new WebRTCManager(signaling, {
        onConnectionStateChange: (s) => useAppStore.getState().setConnectionState(s),
        onRemoteStream: (stream) => setRemoteStream(stream),
        onScreenShareEndedBySystem: () => {
          const session = useAppStore.getState().activeSession;
          const devId = useAppStore.getState().deviceId;
          if (session && devId) {
            api
              .updateSessionConsent(session.sessionId, {
                capability: 'screen_share',
                action: 'REVOKE',
                deviceId: devId,
                nonce: `sys_revoke_${Date.now()}`,
              })
              .then((res) => useAppStore.getState().setActiveSession(res.session))
              .catch(() => undefined);
          }
        },
        onTelemetry: (t, tier) => useAppStore.getState().setTelemetry(t, tier),
        onControlCommandRejected: () => undefined,
      }),
    [api, signaling],
  );

  const syncForegroundNotification = useCallback(() => {
    const state = useAppStore.getState();
    const voice = Boolean(state.activeCall && state.activeCall.endedAt === null);
    const screen = Boolean(state.activeSession?.activeCapabilities.includes('screen_share'));
    const control = Boolean(state.activeSession?.activeCapabilities.includes('remote_control'));
    const peerName = state.incomingCallCallerName ?? 'Trusted Contact';
    ScreenShareControlBridge.updateSessionNotification(peerName, voice, screen, control).catch(() => undefined);
  }, []);

  const refreshCapabilities = useCallback(async () => {
    const cap = await DeviceCapabilitiesBridge.getCapabilityInventory();
    useAppStore.getState().setCapabilities(cap);
    useAppStore.getState().setAccessibilityConnected(cap.accessibilityEnabled);
    return cap;
  }, []);

  const refreshAll = useCallback(async () => {
    const devId = await getOrCreateDeviceId();
    useAppStore.getState().setDeviceId(devId);
    const cap = await refreshCapabilities();
    const pushToken = await messaging().getToken().catch(() => null);

    const [meRes, relsRes, invsRes, devsRes, activeCallsRes] = await Promise.all([
      api.getMe(),
      api.listRelationships(),
      api.getIncomingInvitations(),
      api.listDevices(),
      api.getActiveCalls().catch(() => ({ calls: [] as CallRecord[] })),
    ]);
    useAppStore.getState().setUser(meRes.user);
    useAppStore.getState().setRelationships(relsRes.relationships);
    useAppStore.getState().setIncomingInvitations(invsRes.invitations);
    useAppStore.getState().setDevices(devsRes.devices);

    const ringing = activeCallsRes.calls.find(
      (c) => c.state === 'RINGING' && c.calleeId === meRes.user.userId,
    );
    if (ringing && !useAppStore.getState().activeCall) {
      const peer = relsRes.relationships.find((r) => r.peer.userId === ringing.callerId)?.peer;
      useAppStore.getState().setActiveCall(ringing, peer?.displayName ?? 'Trusted Contact');
      setRoute('Call');
    }

    await api.registerDevice({
      deviceId: devId,
      deviceName: `${cap.manufacturer} ${cap.model}`,
      pushToken,
      capabilityProfile: cap,
    });
  }, [api, refreshCapabilities]);

  useEffect(() => {
    const unsubAuth = auth().onAuthStateChanged(async (firebaseUser) => {
      if (!firebaseUser) {
        signaling.disconnect();
        await webrtc.cleanupAll();
        useAppStore.getState().setUser(null);
        useAppStore.getState().setAuthReady(true);
        setRoute((prev) => (prev === 'Splash' ? 'Onboarding' : 'Auth'));
        return;
      }

      const token = await firebaseUser.getIdToken();
      const devId = await getOrCreateDeviceId();
      useAppStore.getState().setDeviceId(devId);

      signaling.connect(APP_CONFIG.signalingUrl, token, devId, {
        onCallInvite: (p) => {
          const payload = p as { call: CallRecord; callerDisplayName: string };
          useAppStore.getState().setActiveCall(payload.call, payload.callerDisplayName);
          setRoute('Call');
        },
        onCallAccept: async (p) => {
          const payload = p as { call: CallRecord };
          useAppStore.getState().setActiveCall(payload.call);
          await webrtc.initPeerConnection(payload.call.callId, iceServersRef.current);
          await webrtc.createAndSendOffer(payload.call.callId);
          syncForegroundNotification();
        },
        onCallReject: async () => {
          useAppStore.getState().setActiveCall(null);
          await webrtc.cleanupAll();
          syncForegroundNotification();
        },
        onCallEnd: async () => {
          useAppStore.getState().setActiveCall(null);
          useAppStore.getState().setActiveSession(null);
          await webrtc.cleanupAll();
          syncForegroundNotification();
        },
        onRtcOffer: async (p) => {
          const payload = p as { callId: string; sdp: string };
          await webrtc.handleRemoteOffer(payload.callId, payload.sdp);
        },
        onRtcAnswer: async (p) => {
          const payload = p as { sdp: string };
          await webrtc.handleRemoteAnswer(payload.sdp);
        },
        onRtcIceCandidate: async (p) => {
          const payload = p as { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null };
          await webrtc.handleRemoteIceCandidate(payload.candidate, payload.sdpMid, payload.sdpMLineIndex);
        },
        onRemoteRequest: (p) => {
          const payload = p as { request: RemoteAccessRequest };
          useAppStore.getState().setPendingRemoteRequest(payload.request);
          setRoute('Call');
        },
        onRemoteDecision: (p) => {
          const payload = p as { decision: 'APPROVE' | 'REJECT'; session?: RemoteSessionRecord };
          if (payload.decision === 'APPROVE' && payload.session) {
            useAppStore.getState().setActiveSession(payload.session);
          } else {
            Alert.alert('Request Declined', 'The other user declined your remote assistance request.');
          }
        },
        onConsentGrant: (p) => {
          const payload = p as { capability: RemoteCapability; activeCapabilities: RemoteCapability[] };
          const cur = useAppStore.getState().activeSession;
          if (cur) {
            useAppStore.getState().setActiveSession({ ...cur, activeCapabilities: payload.activeCapabilities });
            if (payload.capability === 'remote_control') {
              webrtc.openControlDataChannel(cur.sessionId);
            }
          }
        },
        onConsentRevoke: (p) => {
          const payload = p as { capability: RemoteCapability; activeCapabilities: RemoteCapability[] };
          const cur = useAppStore.getState().activeSession;
          if (cur) {
            useAppStore.getState().setActiveSession({ ...cur, activeCapabilities: payload.activeCapabilities });
          }
          if (payload.capability === 'remote_control') {
            webrtc.disableRemoteControl().catch(() => undefined);
          }
        },
        onSessionStop: async () => {
          useAppStore.getState().setActiveSession(null);
          await webrtc.stopScreenShare();
          syncForegroundNotification();
        },
      });

      refreshAll().catch(() => undefined);
      useAppStore.getState().setAuthReady(true);
      setRoute('Home');
    });

    const subNotif = addNotificationActionListener((action) => {
      if (action === 'STOP_SHARING') actionsRef.current?.stopScreenShare();
      if (action === 'DISABLE_CONTROL') actionsRef.current?.disableRemoteControl();
      if (action === 'END_ALL') actionsRef.current?.endCall();
    });

    const subA11y = addAccessibilityStatusListener((connected) => {
      useAppStore.getState().setAccessibilityConnected(connected);
      if (!connected) {
        actionsRef.current?.disableRemoteControl();
      }
    });

    const unsubFcm = messaging().onMessage(async (msg) => {
      if (msg.data?.type === 'INCOMING_CALL') {
        refreshAll().catch(() => undefined);
      }
    });

    return () => {
      unsubAuth();
      unsubFcm();
      subNotif.remove();
      subA11y.remove();
    };
  }, [refreshAll, signaling, syncForegroundNotification, webrtc]);

  const actions = useMemo(
    () => ({
      refreshAll,
      refreshCapabilities: async () => {
        await refreshCapabilities();
      },
      startCall: async (peerId: string, peerName: string) => {
        const mic = await requestMicrophonePermission();
        if (mic !== 'GRANTED') {
          Alert.alert('Microphone Required', 'Microphone permission is needed for voice calls.', [
            { text: 'Open Settings', onPress: () => DeviceCapabilitiesBridge.openAppDetailsSettings() },
            { text: 'Cancel', style: 'cancel' },
          ]);
          return;
        }
        await requestNotificationPermission();
        const devId = await getOrCreateDeviceId();
        const res = await api.createCall(peerId, devId, `call_${Date.now()}`);
        iceServersRef.current = res.iceServers;
        useAppStore.getState().setActiveCall(res.call, peerName);
        setRoute('Call');
      },
      acceptCall: async () => {
        const call = useAppStore.getState().activeCall;
        const devId = await getOrCreateDeviceId();
        if (!call) return;
        const mic = await requestMicrophonePermission();
        if (mic !== 'GRANTED') {
          Alert.alert('Microphone Required', 'Allow microphone access to answer voice calls.');
          return;
        }
        const res = await api.respondCall(call.callId, 'ACCEPT', devId, `acc_${Date.now()}`);
        iceServersRef.current = res.iceServers;
        useAppStore.getState().setActiveCall(res.call);
        await webrtc.initPeerConnection(res.call.callId, res.iceServers);
        const routes = await AudioRoutingBridge.getAvailableRoutes();
        useAppStore.getState().setAvailableAudioRoutes(routes);
        syncForegroundNotification();
      },
      rejectCall: async () => {
        const call = useAppStore.getState().activeCall;
        const devId = await getOrCreateDeviceId();
        if (!call) return;
        await api.respondCall(call.callId, 'REJECT', devId, `rej_${Date.now()}`);
        useAppStore.getState().setActiveCall(null);
        setRoute('Home');
      },
      endCall: async () => {
        const call = useAppStore.getState().activeCall;
        if (call) {
          await api.endCall(call.callId, 'USER_ENDED', `end_${Date.now()}`).catch(() => undefined);
        }
        useAppStore.getState().setActiveCall(null);
        useAppStore.getState().setActiveSession(null);
        await webrtc.cleanupAll();
        syncForegroundNotification();
        setRoute('Home');
      },
      toggleMute: () => {
        const next = !useAppStore.getState().isMuted;
        webrtc.setMuted(next);
        useAppStore.getState().setMuted(next);
      },
      selectAudioRoute: async (r: AudioRoute) => {
        if (r === 'bluetooth') {
          await requestBluetoothPermission();
        }
        await AudioRoutingBridge.setAudioRoute(r);
        useAppStore.getState().setAudioRoute(r);
      },
      requestAssistance: async (caps: RemoteCapability[]) => {
        const call = useAppStore.getState().activeCall;
        const devId = await getOrCreateDeviceId();
        const me = useAppStore.getState().user;
        if (!call || !me) return;
        const peerId = call.callerId === me.userId ? call.calleeId : call.callerId;
        const targetDev = call.callerId === me.userId ? call.calleeDeviceId : call.callerDeviceId;
        if (!targetDev) return;
        await api.createRemoteRequest({
          callId: call.callId,
          requesterDeviceId: devId,
          targetUserId: peerId,
          targetDeviceId: targetDev,
          requestedCapabilities: caps,
          idempotencyKey: `rreq_${Date.now()}`,
        });
        Alert.alert('Request Sent', 'Waiting for the other user to approve.');
      },
      approveAssistance: async (caps: RemoteCapability[]) => {
        const req = useAppStore.getState().pendingRemoteRequest;
        const devId = await getOrCreateDeviceId();
        if (!req) return;
        const res = await api.respondRemoteRequest(req.requestId, {
          decision: 'APPROVE',
          targetDeviceId: devId,
          approvedCapabilities: caps,
          nonce: req.nonce,
        });
        useAppStore.getState().setPendingRemoteRequest(null);
        if (res.session) useAppStore.getState().setActiveSession(res.session);
      },
      rejectAssistance: async () => {
        const req = useAppStore.getState().pendingRemoteRequest;
        const devId = await getOrCreateDeviceId();
        if (!req) return;
        await api.respondRemoteRequest(req.requestId, {
          decision: 'REJECT',
          targetDeviceId: devId,
          approvedCapabilities: [],
          nonce: req.nonce,
        });
        useAppStore.getState().setPendingRemoteRequest(null);
      },
      startScreenShare: async () => {
        const call = useAppStore.getState().activeCall;
        const session = useAppStore.getState().activeSession;
        const devId = await getOrCreateDeviceId();
        if (!call || !session) return;
        try {
          const started = await webrtc.startScreenShare(call.callId);
          if (!started) {
            Alert.alert('Screen Sharing Cancelled', 'Permission was not granted.');
            return;
          }
          const res = await api.updateSessionConsent(session.sessionId, {
            capability: 'screen_share',
            action: 'GRANT',
            deviceId: devId,
            nonce: `scr_${Date.now()}_${Math.random().toString(36).slice(2)}`,
          });
          useAppStore.getState().setActiveSession(res.session);
          syncForegroundNotification();
        } catch {
          Alert.alert('Screen Sharing Unavailable', 'MediaProjection consent was denied or unavailable.');
        }
      },
      stopScreenShare: async () => {
        const session = useAppStore.getState().activeSession;
        const devId = await getOrCreateDeviceId();
        await webrtc.stopScreenShare();
        await RemoteControlBridge.setSessionControlConsent('', '', false).catch(() => undefined);
        if (session) {
          const res = await api
            .updateSessionConsent(session.sessionId, {
              capability: 'screen_share',
              action: 'REVOKE',
              deviceId: devId,
              nonce: `stop_scr_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            })
            .catch(() => null);
          if (res) useAppStore.getState().setActiveSession(res.session);
        }
        syncForegroundNotification();
      },
      enableRemoteControl: async () => {
        const session = useAppStore.getState().activeSession;
        const devId = await getOrCreateDeviceId();
        if (!session) return;
        await RemoteControlBridge.setSessionControlConsent(session.sessionId, devId, true);
        webrtc.setReceiverControlConsent(session.sessionId, true);
        const res = await api.updateSessionConsent(session.sessionId, {
          capability: 'remote_control',
          action: 'GRANT',
          deviceId: devId,
          nonce: `ctrl_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        });
        useAppStore.getState().setActiveSession(res.session);
        syncForegroundNotification();
      },
      disableRemoteControl: async () => {
        const session = useAppStore.getState().activeSession;
        const devId = await getOrCreateDeviceId();
        await RemoteControlBridge.setSessionControlConsent('', '', false).catch(() => undefined);
        webrtc.setReceiverControlConsent(null, false);
        await webrtc.disableRemoteControl();
        if (session) {
          const res = await api
            .updateSessionConsent(session.sessionId, {
              capability: 'remote_control',
              action: 'REVOKE',
              deviceId: devId,
              nonce: `stop_ctrl_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            })
            .catch(() => null);
          if (res) useAppStore.getState().setActiveSession(res.session);
        }
        syncForegroundNotification();
      },
      revokeSession: async () => {
        const session = useAppStore.getState().activeSession;
        await RemoteControlBridge.setSessionControlConsent('', '', false).catch(() => undefined);
        await webrtc.stopScreenShare();
        if (session) {
          await api.stopSession(session.sessionId).catch(() => undefined);
        }
        useAppStore.getState().setActiveSession(null);
        syncForegroundNotification();
      },
      sendGesture: (
        type: 'tap' | 'longPress' | 'swipe',
        start: { x: number; y: number },
        end?: { x: number; y: number },
        durationMs?: number,
      ) => {
        const session = useAppStore.getState().activeSession;
        if (!session) return;
        webrtc.sendControlGesture(session.sessionId, session.targetDeviceId, type, start, end, durationMs);
      },
    }),
    [api, refreshAll, refreshCapabilities, syncForegroundNotification, webrtc],
  );

  actionsRef.current = actions;

  return (
    <SafeAreaProvider>
      <AppNavigator
        route={route}
        setRoute={setRoute}
        api={api}
        remoteStream={remoteStream}
        actions={actions}
      />
    </SafeAreaProvider>
  );
}
