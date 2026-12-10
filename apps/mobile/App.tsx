import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert, AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import auth from '@react-native-firebase/auth';
import messaging from '@react-native-firebase/messaging';
import type { MediaStream } from 'react-native-webrtc';
import type {
  CallRecord,
  CallType,
  ControlCommand,
  RemoteAccessRequest,
  RemoteCapability,
  RemoteSessionRecord,
  TurnIceServerConfig,
} from '@remote-assist/shared-types';
import { APP_CONFIG } from './src/config/appConfig';
import { AppNavigator, type RouteName } from './src/navigation/AppNavigator';
import { ApiClient, ApiError } from './src/services/ApiClient';
import { SignalingClient } from './src/services/SignalingClient';
import {
  WebRTCManager,
  type RemoteVideoKind,
} from './src/services/WebRTCManager';
import { getOrCreateDeviceId } from './src/services/SecureStorage';
import {
  addAccessibilityStatusListener,
  addIncomingCallActionListener,
  addNotificationActionListener,
  AudioRoutingBridge,
  DeviceCapabilitiesBridge,
  IncomingCallBridge,
  RemoteControlBridge,
  ScreenShareControlBridge,
  type AudioRoute,
} from './src/native/NativeModules';
import {
  requestBluetoothPermission,
  requestCameraPermission,
  requestMicrophonePermission,
  requestNotificationPermission,
} from './src/services/RuntimePermissions';
import { useAppStore } from './src/state/useAppStore';

export default function App() {
  const [navStack, setNavStack] = useState<RouteName[]>(['Splash']);
  const route = navStack[navStack.length - 1] ?? 'Splash';

  const navigate = useCallback((next: RouteName) => {
    setNavStack(prev => {
      if (next === 'Home' || next === 'Auth' || next === 'Onboarding') {
        return [next];
      }
      if (prev[prev.length - 1] === next) return prev;
      return [...prev, next];
    });
  }, []);

  const goBack = useCallback((): boolean => {
    let handled = false;
    setNavStack(prev => {
      const current = prev[prev.length - 1];
      if (current === 'RemoteViewer') {
        handled = true;
        return prev.length > 1 ? prev.slice(0, -1) : ['Call'];
      }
      if (current === 'Call') {
        handled = true;
        return ['Home'];
      }
      if (prev.length > 1) {
        handled = true;
        return prev.slice(0, -1);
      }
      if (
        current &&
        current !== 'Home' &&
        !['Splash', 'Onboarding', 'Disclosures', 'Auth'].includes(current)
      ) {
        handled = true;
        return ['Home'];
      }
      return prev;
    });
    return handled;
  }, []);

  const [localCameraStream, setLocalCameraStream] =
    useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const iceServersRef = useRef<TurnIceServerConfig[]>([]);
  const inFlightCallDecisionRef = useRef<string | null>(null);
  const actionsRef = useRef<{
    acceptCall: (
      callIdOverride?: string,
      callTypeOverride?: CallType,
      callerNameOverride?: string,
    ) => Promise<void>;
    rejectCall: (callIdOverride?: string) => Promise<void>;
    stopScreenShare: () => Promise<void>;
    disableRemoteControl: () => Promise<void>;
    endCall: () => Promise<void>;
  } | null>(null);

  const signaling = useMemo(() => new SignalingClient(), []);

  const api = useMemo(
    () =>
      new ApiClient(
        APP_CONFIG.apiBaseUrl,
        async (forceRefresh = false) => {
          const current = auth().currentUser;
          return current ? current.getIdToken(forceRefresh) : null;
        },
        getOrCreateDeviceId,
      ),
    [],
  );

  const webrtc = useMemo(
    () =>
      new WebRTCManager(signaling, {
        onConnectionStateChange: s =>
          useAppStore.getState().setConnectionState(s),
        onLocalCameraStream: stream => setLocalCameraStream(stream),
        onRemoteStream: stream => setRemoteStream(stream),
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
              .then(res => useAppStore.getState().setActiveSession(res.session))
              .catch(() => undefined);
          }
        },
        onTelemetry: (t, tier) => useAppStore.getState().setTelemetry(t, tier),
        onControlCommandRejected: reason =>
          useAppStore.getState().setControlStatusMessage(`Rejected: ${reason}`),
        onControlFeedback: (ok, err) =>
          useAppStore
            .getState()
            .setControlStatusMessage(
              ok ? 'Gesture delivered' : (err ?? 'Gesture could not run'),
            ),
      }),
    [api, signaling],
  );

  const syncForegroundNotification = useCallback(() => {
    const state = useAppStore.getState();
    const voice = Boolean(
      state.activeCall && state.activeCall.endedAt === null,
    );
    const screen = Boolean(
      state.activeSession?.activeCapabilities.includes('screen_share'),
    );
    const control = Boolean(
      state.activeSession?.activeCapabilities.includes('remote_control'),
    );
    const peerName = state.incomingCallCallerName ?? 'Trusted Contact';
    ScreenShareControlBridge.updateSessionNotification(
      peerName,
      voice,
      screen,
      control,
    ).catch(() => undefined);
  }, []);

  const refreshCapabilities = useCallback(async () => {
    const cap = await DeviceCapabilitiesBridge.getCapabilityInventory();
    useAppStore.getState().setCapabilities(cap);
    useAppStore.getState().setAccessibilityConnected(cap.accessibilityEnabled);
    return cap;
  }, []);

  const handleForceDeviceLogout = useCallback(async () => {
    signaling.disconnect();
    await IncomingCallBridge.stopRinging().catch(() => undefined);
    useAppStore.getState().setActiveCall(null);
    useAppStore.getState().setActiveSession(null);
    useAppStore.getState().setPendingRemoteRequest(null);
    useAppStore.getState().setCameraOn(false);
    useAppStore.getState().setRemoteVideoMeta('none', null);
    await webrtc.cleanupAll();
    ScreenShareControlBridge.stopSessionNotification().catch(() => undefined);
    await auth()
      .signOut()
      .catch(() => undefined);
    Alert.alert(
      'Device Revoked',
      'Access for this phone has been revoked. Sign in again to re-register and pair if needed.',
    );
  }, [signaling, webrtc]);

  const refreshAllInFlightRef = useRef<Promise<void> | null>(null);

  const refreshAll = useCallback(async () => {
    if (refreshAllInFlightRef.current) {
      return refreshAllInFlightRef.current;
    }
    const run = async () => {
      const store = useAppStore.getState();
      if (!store.user) {
        store.setConnectionPhase('SYNCHRONIZING', null);
      }

      const devId = await getOrCreateDeviceId();
      store.setDeviceId(devId);
      const cap = await refreshCapabilities();
      const pushToken = await messaging()
        .getToken()
        .catch(() => null);

      try {
        // 1. Register / reactivate device cleanly; never crash user profile loading on non-revocation device warning
        let deviceOk = false;
        let deviceWarning: string | null = null;
        try {
          await api.registerDevice({
            deviceId: devId,
            deviceName: `${cap.manufacturer} ${cap.model}`,
            pushToken,
            capabilityProfile: cap,
          });
          deviceOk = true;
        } catch (regErr) {
          if (regErr instanceof ApiError && regErr.code === 'DEVICE_REVOKED') {
            await handleForceDeviceLogout();
            return;
          }
          deviceWarning =
            regErr instanceof Error
              ? regErr.message
              : 'Device registration pending';
        }
        useAppStore.getState().setDeviceRegistered(deviceOk);

        // 2. Always fetch core profile with bounded cold-start retry so UI never hangs on Connecting.../@loading
        let meRes: {
          user: import('@remote-assist/shared-types').UserProfile;
        } | null = null;
        let lastErr: unknown = null;
        const draftProfile = useAppStore.getState().pendingSignupProfile;
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            if (draftProfile) {
              meRes = await api.updateProfile(draftProfile);
              useAppStore.getState().setPendingSignupProfile(null);
            } else {
              meRes = await api.getMe();
            }
            break;
          } catch (err) {
            if (err instanceof ApiError && err.code === 'DEVICE_REVOKED') {
              await handleForceDeviceLogout();
              return;
            }
            lastErr = err;
            if (attempt === 0) {
              await new Promise<void>(r => setTimeout(r, 1200));
            }
          }
        }

        if (!meRes) {
          const errMsg =
            lastErr instanceof Error
              ? lastErr.message
              : 'Could not load profile from server.';
          const offline =
            lastErr instanceof ApiError &&
            (lastErr.code === 'NETWORK_ERROR' ||
              lastErr.code === 'REQUEST_TIMEOUT');
          useAppStore
            .getState()
            .setConnectionPhase(offline ? 'OFFLINE' : 'ERROR', errMsg);
          return;
        }

        useAppStore.getState().setUser(meRes.user);

        // 3. Synchronize contacts, invitations, devices, active calls & sessions independently via allSettled
        const [
          relsRes,
          invsRes,
          devsRes,
          activeCallsRes,
          pendingReqsRes,
          activeSessRes,
        ] = await Promise.allSettled([
          api.listRelationships(),
          api.getIncomingInvitations(),
          api.listDevices(),
          api.getActiveCalls(),
          api.getPendingRemoteRequests(),
          api.getActiveSessions(),
        ]);

        if (relsRes.status === 'fulfilled') {
          useAppStore.getState().setRelationships(relsRes.value.relationships);
        }
        if (invsRes.status === 'fulfilled') {
          useAppStore
            .getState()
            .setIncomingInvitations(invsRes.value.invitations);
        }
        if (devsRes.status === 'fulfilled') {
          useAppStore.getState().setDevices(devsRes.value.devices);
        }

        const activeCalls =
          activeCallsRes.status === 'fulfilled'
            ? activeCallsRes.value.calls
            : [];
        const iceServers =
          activeCallsRes.status === 'fulfilled'
            ? (activeCallsRes.value.iceServers ?? [])
            : [];
        if (iceServers.length > 0) {
          iceServersRef.current = iceServers;
        }

        const curCall = useAppStore.getState().activeCall;
        const rels = useAppStore.getState().relationships;
        const ringing = activeCalls.find(
          c => c.state === 'RINGING' && c.calleeId === meRes.user.userId,
        );
        const acceptedForCaller = activeCalls.find(
          c => c.state === 'ACCEPTED' && c.callerId === meRes.user.userId,
        );

        if (ringing && (!curCall || curCall.callId !== ringing.callId)) {
          const peer = rels.find(r => r.peer.userId === ringing.callerId)?.peer;
          useAppStore
            .getState()
            .setActiveCall(ringing, peer?.displayName ?? 'Trusted Contact');
          navigate('Call');
        } else if (
          acceptedForCaller &&
          curCall &&
          curCall.callId === acceptedForCaller.callId &&
          curCall.state === 'RINGING'
        ) {
          useAppStore
            .getState()
            .setActiveCall(
              acceptedForCaller,
              useAppStore.getState().incomingCallCallerName,
            );
          const withVideo = acceptedForCaller.callType === 'video';
          useAppStore.getState().setCameraOn(withVideo);
          await webrtc.initPeerConnection(
            acceptedForCaller.callId,
            iceServersRef.current,
            withVideo,
            true,
          );
          await webrtc.createAndSendOffer(acceptedForCaller.callId);
          const routes = await AudioRoutingBridge.getAvailableRoutes().catch(
            () => ['earpiece', 'speaker'] as AudioRoute[],
          );
          useAppStore.getState().setAvailableAudioRoutes(routes);
          syncForegroundNotification();
        } else if (
          curCall &&
          activeCallsRes.status === 'fulfilled' &&
          !activeCalls.some(c => c.callId === curCall.callId)
        ) {
          await IncomingCallBridge.stopRinging().catch(() => undefined);
          useAppStore.getState().setActiveCall(null);
          useAppStore.getState().setCameraOn(false);
          await webrtc.cleanupAll();
          syncForegroundNotification();
        }

        if (
          pendingReqsRes.status === 'fulfilled' &&
          pendingReqsRes.value.requests.length > 0
        ) {
          if (!useAppStore.getState().pendingRemoteRequest) {
            useAppStore
              .getState()
              .setPendingRemoteRequest(pendingReqsRes.value.requests[0]);
          }
        }

        if (activeSessRes.status === 'fulfilled') {
          if (activeSessRes.value.sessions.length > 0) {
            useAppStore
              .getState()
              .setActiveSession(activeSessRes.value.sessions[0]);
          } else if (useAppStore.getState().activeSession) {
            useAppStore.getState().setActiveSession(null);
          }
        }

        const latest = useAppStore.getState();
        if (!deviceOk) {
          latest.setConnectionPhase('DEGRADED', deviceWarning);
        } else if (!latest.serverConnected) {
          latest.setConnectionPhase('CONNECTING', null);
        } else {
          latest.setConnectionPhase('CONNECTED', null);
        }
      } catch (err) {
        if (err instanceof ApiError && err.code === 'DEVICE_REVOKED') {
          await handleForceDeviceLogout();
          return;
        }
        const msg =
          err instanceof Error ? err.message : 'Synchronization failed';
        useAppStore.getState().setConnectionPhase('ERROR', msg);
      }
    };

    refreshAllInFlightRef.current = run().finally(() => {
      refreshAllInFlightRef.current = null;
    });
    return refreshAllInFlightRef.current;
  }, [
    api,
    handleForceDeviceLogout,
    navigate,
    refreshCapabilities,
    syncForegroundNotification,
    webrtc,
  ]);

  const handleNativePendingCallAction = useCallback(async () => {
    const pending = await IncomingCallBridge.consumePendingCallAction().catch(
      () => null,
    );
    if (!pending || !pending.callId) return;
    if (pending.action === 'ACCEPT') {
      await actionsRef.current?.acceptCall(
        pending.callId,
        pending.callType,
        pending.callerName,
      );
      navigate('Call');
    } else if (pending.action === 'REJECT') {
      await actionsRef.current?.rejectCall(pending.callId);
    }
  }, [navigate]);

  useEffect(() => {
    const unsubAuth = auth().onAuthStateChanged(async firebaseUser => {
      if (!firebaseUser) {
        signaling.disconnect();
        useAppStore.getState().setServerConnected(false);
        useAppStore.getState().setDeviceRegistered(false);
        useAppStore.getState().setConnectionPhase('AUTHENTICATING', null);
        await webrtc.cleanupAll();
        await IncomingCallBridge.stopRinging().catch(() => undefined);
        useAppStore.getState().setUser(null);
        useAppStore.getState().setAuthReady(true);
        setNavStack(prev => {
          const cur = prev[prev.length - 1];
          return cur === 'Splash' ? ['Onboarding'] : ['Auth'];
        });
        return;
      }

      useAppStore.getState().setConnectionPhase('SYNCHRONIZING', null);
      const devId = await getOrCreateDeviceId();
      useAppStore.getState().setDeviceId(devId);

      signaling.connect(
        APP_CONFIG.signalingUrl,
        async (forceRefresh = false) => {
          const cur = auth().currentUser;
          return cur ? cur.getIdToken(forceRefresh) : null;
        },
        devId,
        {
          onConnect: () => {
            const st = useAppStore.getState();
            st.setServerConnected(true);
            if (st.user && st.deviceRegistered) {
              st.setConnectionPhase('CONNECTED', null);
            }
            // Resync pending invitations/calls upon socket connect/reconnect
            refreshAll().catch(() => undefined);
          },
          onDisconnect: () => {
            const st = useAppStore.getState();
            st.setServerConnected(false);
            if (st.user) {
              st.setConnectionPhase('RECONNECTING', null);
            }
          },
          onConnectError: msg => {
            const st = useAppStore.getState();
            st.setServerConnected(false);
            if (msg === 'DEVICE_REVOKED') {
              handleForceDeviceLogout().catch(() => undefined);
              return;
            }
            if (st.user) {
              st.setConnectionPhase('RECONNECTING', msg);
            }
          },
          onReconnectAttempt: () => {
            const st = useAppStore.getState();
            if (st.user) {
              st.setConnectionPhase('RECONNECTING', null);
            }
          },
          onPresenceUpdate: p => {
            const payload = p as { userId: string; online: boolean };
            useAppStore
              .getState()
              .setPeerOnline(payload.userId, payload.online);
          },
          onPairingInvitation: p => {
            const inv =
              p as import('@remote-assist/shared-types').PairingInvitationSummary;
            useAppStore.getState().addIncomingInvitation(inv);
          },
          onPairingCancelled: p => {
            const payload = p as { invitationId?: string };
            if (payload.invitationId) {
              useAppStore
                .getState()
                .removeIncomingInvitation(payload.invitationId);
            }
          },
          onPairingAccepted: () => {
            refreshAll().catch(() => undefined);
            Alert.alert(
              'Contact Paired',
              'Your pairing invitation was accepted! You can now call or assist each other.',
            );
          },
          onCallInvite: p => {
            const payload = p as {
              call: CallRecord;
              callerDisplayName: string;
            };
            useAppStore
              .getState()
              .setActiveCall(payload.call, payload.callerDisplayName);
            IncomingCallBridge.startRinging(
              payload.call.callId,
              payload.callerDisplayName,
              payload.call.callType ?? 'audio',
            ).catch(() => undefined);
            navigate('Call');
          },
          onCallAccept: async p => {
            const payload = p as { call: CallRecord };
            const curUser = useAppStore.getState().user;
            useAppStore
              .getState()
              .setActiveCall(
                payload.call,
                useAppStore.getState().incomingCallCallerName,
              );
            if (curUser && payload.call.callerId === curUser.userId) {
              try {
                const withVideo = payload.call.callType === 'video';
                useAppStore.getState().setCameraOn(withVideo);
                syncForegroundNotification();
                await webrtc.initPeerConnection(
                  payload.call.callId,
                  iceServersRef.current,
                  withVideo,
                  true,
                );
                await webrtc.createAndSendOffer(payload.call.callId);
                const routes =
                  await AudioRoutingBridge.getAvailableRoutes().catch(
                    () => ['earpiece', 'speaker'] as AudioRoute[],
                  );
                useAppStore.getState().setAvailableAudioRoutes(routes);
              } catch (e) {
                Alert.alert(
                  'Media Setup Failed',
                  e instanceof Error
                    ? e.message
                    : 'Could not start call audio.',
                );
              }
            }
          },
          onCallReject: async p => {
            const payload = (p ?? {}) as { call?: CallRecord };
            const curId = useAppStore.getState().activeCall?.callId;
            if (payload.call?.callId && curId && payload.call.callId !== curId)
              return;
            await IncomingCallBridge.stopRinging().catch(() => undefined);
            useAppStore.getState().setActiveCall(null);
            useAppStore.getState().setCameraOn(false);
            await webrtc.cleanupAll();
            syncForegroundNotification();
            navigate('Home');
          },
          onCallEnd: async p => {
            const payload = (p ?? {}) as { call?: CallRecord };
            const curId = useAppStore.getState().activeCall?.callId;
            if (payload.call?.callId && curId && payload.call.callId !== curId)
              return;
            await IncomingCallBridge.stopRinging().catch(() => undefined);
            useAppStore.getState().setActiveCall(null);
            useAppStore.getState().setActiveSession(null);
            useAppStore.getState().setCameraOn(false);
            useAppStore.getState().setRemoteVideoMeta('none', null);
            await webrtc.cleanupAll();
            syncForegroundNotification();
            navigate('Home');
          },
          onRtcOffer: async p => {
            const payload = p as { callId: string; sdp: string };
            await webrtc
              .handleRemoteOffer(payload.callId, payload.sdp)
              .catch(() => undefined);
          },
          onRtcAnswer: async p => {
            const payload = p as { sdp: string };
            await webrtc.handleRemoteAnswer(payload.sdp).catch(() => undefined);
          },
          onRtcIceCandidate: async p => {
            const payload = p as {
              callId?: string;
              candidate: string;
              sdpMid: string | null;
              sdpMLineIndex: number | null;
            };
            await webrtc
              .handleRemoteIceCandidate(
                payload.candidate,
                payload.sdpMid,
                payload.sdpMLineIndex,
                payload.callId,
              )
              .catch(() => undefined);
          },
          onRtcMediaMeta: p => {
            const payload = p as {
              videoKind: RemoteVideoKind;
              screenWidthPx?: number;
              screenHeightPx?: number;
            };
            const size =
              payload.screenWidthPx && payload.screenHeightPx
                ? {
                    width: payload.screenWidthPx,
                    height: payload.screenHeightPx,
                  }
                : null;
            useAppStore.getState().setRemoteVideoMeta(payload.videoKind, size);
          },
          onRemoteRequest: p => {
            const payload = p as { request: RemoteAccessRequest };
            useAppStore.getState().setPendingRemoteRequest(payload.request);
          },
          onRemoteDecision: p => {
            const payload = p as {
              decision: 'APPROVE' | 'REJECT';
              session?: RemoteSessionRecord;
            };
            if (payload.decision === 'APPROVE' && payload.session) {
              useAppStore.getState().setActiveSession(payload.session);
              navigate('RemoteViewer');
            } else {
              Alert.alert(
                'Request Declined',
                'The other user declined your remote assistance request.',
              );
            }
          },
          onConsentGrant: p => {
            const payload = p as {
              capability: RemoteCapability;
              activeCapabilities: RemoteCapability[];
            };
            const cur = useAppStore.getState().activeSession;
            if (cur) {
              useAppStore.getState().setActiveSession({
                ...cur,
                activeCapabilities: payload.activeCapabilities,
              });
              if (payload.capability === 'remote_control') {
                webrtc
                  .openControlDataChannel(cur.sessionId)
                  .catch(() => undefined);
              }
              if (payload.capability === 'screen_share') {
                navigate('RemoteViewer');
              }
            }
          },
          onConsentRevoke: p => {
            const payload = p as {
              capability: RemoteCapability;
              activeCapabilities: RemoteCapability[];
            };
            const cur = useAppStore.getState().activeSession;
            if (cur) {
              useAppStore.getState().setActiveSession({
                ...cur,
                activeCapabilities: payload.activeCapabilities,
              });
            }
            if (payload.capability === 'remote_control') {
              webrtc.disableRemoteControl().catch(() => undefined);
            }
          },
          onSessionStop: async () => {
            useAppStore.getState().setActiveSession(null);
            useAppStore.getState().setRemoteVideoMeta('none', null);
            useAppStore.getState().setControlStatusMessage(null);
            await webrtc.stopScreenShare(true);
            syncForegroundNotification();
            navigate('Call');
          },
          onDeviceRevoked: p => {
            const payload = p as { deviceId?: string };
            const curDev = useAppStore.getState().deviceId;
            if (!payload.deviceId || payload.deviceId === curDev) {
              handleForceDeviceLogout().catch(() => undefined);
            }
          },
        },
      );

      await refreshAll().catch(() => undefined);
      useAppStore.getState().setAuthReady(true);
      navigate('Home');
      handleNativePendingCallAction().catch(() => undefined);
    });

    const subNotif = addNotificationActionListener(action => {
      if (action === 'STOP_SHARING') actionsRef.current?.stopScreenShare();
      if (action === 'DISABLE_CONTROL')
        actionsRef.current?.disableRemoteControl();
      if (action === 'END_ALL') actionsRef.current?.endCall();
    });

    const subA11y = addAccessibilityStatusListener(connected => {
      useAppStore.getState().setAccessibilityConnected(connected);
      if (!connected) {
        actionsRef.current?.disableRemoteControl();
      }
    });

    const subNativeCall = addIncomingCallActionListener(evt => {
      if (evt.action === 'ACCEPT') {
        actionsRef.current
          ?.acceptCall(evt.callId, evt.callType, evt.callerName)
          .then(() => navigate('Call'));
      } else if (evt.action === 'REJECT') {
        actionsRef.current?.rejectCall(evt.callId);
      }
    });

    const unsubFcm = messaging().onMessage(async msg => {
      if (
        msg.data?.type === 'INCOMING_CALL' ||
        msg.data?.type === 'REMOTE_REQUEST' ||
        msg.data?.type === 'PAIRING_INVITATION'
      ) {
        refreshAll().catch(() => undefined);
      } else if (msg.data?.type === 'CALL_CANCELLED') {
        await IncomingCallBridge.stopRinging().catch(() => undefined);
        refreshAll().catch(() => undefined);
      }
    });

    const subAppState = AppState.addEventListener('change', nextState => {
      if (nextState === 'active' && auth().currentUser) {
        refreshAll().catch(() => undefined);
        handleNativePendingCallAction().catch(() => undefined);
      }
    });

    return () => {
      unsubAuth();
      unsubFcm();
      subAppState.remove();
      subNotif.remove();
      subA11y.remove();
      subNativeCall.remove();
    };
  }, [
    handleForceDeviceLogout,
    handleNativePendingCallAction,
    navigate,
    refreshAll,
    signaling,
    syncForegroundNotification,
    webrtc,
  ]);

  const actions = useMemo(
    () => ({
      refreshAll,
      refreshCapabilities: async () => {
        await refreshCapabilities();
      },
      startCall: async (
        peerId: string,
        peerName: string,
        callType: CallType,
      ) => {
        try {
          const mic = await requestMicrophonePermission();
          if (mic !== 'GRANTED') {
            Alert.alert(
              'Microphone Required',
              'Microphone permission is needed for calls.',
              [
                {
                  text: 'Open Settings',
                  onPress: () =>
                    DeviceCapabilitiesBridge.openAppDetailsSettings(),
                },
                { text: 'Cancel', style: 'cancel' },
              ],
            );
            return;
          }
          if (callType === 'video') {
            const cam = await requestCameraPermission();
            if (cam !== 'GRANTED') {
              Alert.alert(
                'Camera Required',
                'Camera permission is needed for video calls.',
                [
                  {
                    text: 'Open Settings',
                    onPress: () =>
                      DeviceCapabilitiesBridge.openAppDetailsSettings(),
                  },
                  { text: 'Cancel', style: 'cancel' },
                ],
              );
              return;
            }
          }
          await requestNotificationPermission();
          const devId = await getOrCreateDeviceId();
          const res = await api.createCall(
            peerId,
            devId,
            `call_${Date.now()}`,
            callType,
          );
          if (res.call.state === 'BUSY' || res.call.endedAt !== null) {
            Alert.alert(
              'Contact Unavailable',
              `${peerName} is currently on another call.`,
            );
            return;
          }
          iceServersRef.current = res.iceServers;
          useAppStore.getState().setActiveCall(res.call, peerName);
          navigate('Call');
        } catch (e) {
          Alert.alert(
            'Call Failed',
            e instanceof Error ? e.message : 'Could not start call',
          );
        }
      },
      acceptCall: async (
        callIdOverride?: string,
        callTypeOverride?: CallType,
        callerNameOverride?: string,
      ) => {
        const call = useAppStore.getState().activeCall;
        const targetCallId = callIdOverride ?? call?.callId;
        if (!targetCallId) return;
        const decisionKey = `ACCEPT:${targetCallId}`;
        if (inFlightCallDecisionRef.current === decisionKey) return;
        inFlightCallDecisionRef.current = decisionKey;
        try {
          await IncomingCallBridge.stopRinging().catch(() => undefined);
          const callType = callTypeOverride ?? call?.callType ?? 'audio';
          const callerLabel =
            callerNameOverride ?? useAppStore.getState().incomingCallCallerName;
          const devId = await getOrCreateDeviceId();
          const mic = await requestMicrophonePermission();
          if (mic !== 'GRANTED') {
            Alert.alert(
              'Microphone Required',
              'Allow microphone access to answer calls.',
              [
                {
                  text: 'Open Settings',
                  onPress: () =>
                    DeviceCapabilitiesBridge.openAppDetailsSettings(),
                },
                { text: 'Cancel', style: 'cancel' },
              ],
            );
            return;
          }
          let withVideo = callType === 'video';
          if (withVideo) {
            const cam = await requestCameraPermission();
            if (cam !== 'GRANTED') {
              withVideo = false;
            }
          }
          const res = await api.respondCall(
            targetCallId,
            'ACCEPT',
            devId,
            `acc_${targetCallId}_${devId}`,
          );
          iceServersRef.current = res.iceServers;
          useAppStore.getState().setActiveCall(res.call, callerLabel);
          useAppStore.getState().setCameraOn(withVideo);
          syncForegroundNotification();
          await webrtc.initPeerConnection(
            res.call.callId,
            res.iceServers,
            withVideo,
            false,
          );
          const routes = await AudioRoutingBridge.getAvailableRoutes().catch(
            () => ['earpiece', 'speaker'] as AudioRoute[],
          );
          useAppStore.getState().setAvailableAudioRoutes(routes);
        } catch (e) {
          Alert.alert(
            'Accept Failed',
            e instanceof Error ? e.message : 'Could not accept call',
          );
        } finally {
          if (inFlightCallDecisionRef.current === decisionKey) {
            inFlightCallDecisionRef.current = null;
          }
        }
      },
      rejectCall: async (callIdOverride?: string) => {
        const call = useAppStore.getState().activeCall;
        const targetCallId = callIdOverride ?? call?.callId;
        if (!targetCallId) return;
        const decisionKey = `REJECT:${targetCallId}`;
        if (inFlightCallDecisionRef.current === decisionKey) return;
        inFlightCallDecisionRef.current = decisionKey;
        try {
          await IncomingCallBridge.stopRinging().catch(() => undefined);
          const devId = await getOrCreateDeviceId();
          await api.respondCall(
            targetCallId,
            'REJECT',
            devId,
            `rej_${targetCallId}_${devId}`,
          );
          useAppStore.getState().setActiveCall(null);
          navigate('Home');
        } catch (e) {
          Alert.alert(
            'Error',
            e instanceof Error ? e.message : 'Could not reject call',
          );
        } finally {
          if (inFlightCallDecisionRef.current === decisionKey) {
            inFlightCallDecisionRef.current = null;
          }
        }
      },
      endCall: async () => {
        await IncomingCallBridge.stopRinging().catch(() => undefined);
        const call = useAppStore.getState().activeCall;
        if (call) {
          await api
            .endCall(call.callId, 'USER_ENDED', `end_${Date.now()}`)
            .catch(() => undefined);
        }
        useAppStore.getState().setActiveCall(null);
        useAppStore.getState().setActiveSession(null);
        useAppStore.getState().setCameraOn(false);
        useAppStore.getState().setRemoteVideoMeta('none', null);
        await webrtc.cleanupAll();
        syncForegroundNotification();
        navigate('Home');
      },
      toggleMute: () => {
        const next = !useAppStore.getState().isMuted;
        webrtc.setMuted(next);
        useAppStore.getState().setMuted(next);
      },
      toggleCamera: async () => {
        const current = useAppStore.getState().isCameraOn;
        if (!current) {
          const cam = await requestCameraPermission();
          if (cam !== 'GRANTED') {
            Alert.alert(
              'Camera Permission Required',
              'Allow camera access to share video.',
            );
            return;
          }
        }
        const active = await webrtc.toggleCamera(!current);
        useAppStore.getState().setCameraOn(active);
      },
      switchCamera: () => {
        webrtc.switchCamera();
      },
      selectAudioRoute: async (r: AudioRoute) => {
        if (r === 'bluetooth') {
          await requestBluetoothPermission();
        }
        await AudioRoutingBridge.setAudioRoute(r);
        useAppStore.getState().setAudioRoute(r);
      },
      requestAssistance: async (caps: RemoteCapability[]) => {
        try {
          const call = useAppStore.getState().activeCall;
          const devId = await getOrCreateDeviceId();
          const me = useAppStore.getState().user;
          if (!call || !me) return;
          const peerId =
            call.callerId === me.userId ? call.calleeId : call.callerId;
          const targetDev =
            call.callerId === me.userId
              ? call.calleeDeviceId
              : call.callerDeviceId;
          if (!targetDev) {
            Alert.alert(
              'Waiting for Peer',
              'The other device is still connecting.',
            );
            return;
          }
          await api.createRemoteRequest({
            callId: call.callId,
            requesterDeviceId: devId,
            targetUserId: peerId,
            targetDeviceId: targetDev,
            requestedCapabilities: caps,
            idempotencyKey: `rreq_${Date.now()}`,
          });
          Alert.alert('Request Sent', 'Waiting for the other user to approve.');
        } catch (e) {
          Alert.alert(
            'Request Failed',
            e instanceof Error ? e.message : 'Could not send request',
          );
        }
      },
      approveAssistance: async (caps: RemoteCapability[]) => {
        try {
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
          if (res.session) {
            useAppStore.getState().setActiveSession(res.session);
            navigate('RemoteViewer');
          }
        } catch (e) {
          Alert.alert(
            'Approval Failed',
            e instanceof Error ? e.message : 'Could not approve request',
          );
        }
      },
      rejectAssistance: async () => {
        try {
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
        } catch (e) {
          Alert.alert(
            'Error',
            e instanceof Error ? e.message : 'Could not reject request',
          );
        }
      },
      startScreenShare: async () => {
        const call = useAppStore.getState().activeCall;
        const session = useAppStore.getState().activeSession;
        const cap = useAppStore.getState().capabilities;
        const devId = await getOrCreateDeviceId();
        if (!call || !session) return;
        try {
          const started = await webrtc.startScreenShare(
            call.callId,
            cap?.screenWidthPx,
            cap?.screenHeightPx,
          );
          if (!started) {
            Alert.alert(
              'Screen Sharing Cancelled',
              'Permission was not granted.',
            );
            return;
          }
          useAppStore.getState().setCameraOn(false);
          const res = await api.updateSessionConsent(session.sessionId, {
            capability: 'screen_share',
            action: 'GRANT',
            deviceId: devId,
            nonce: `scr_${Date.now()}_${Math.random().toString(36).slice(2)}`,
          });
          useAppStore.getState().setActiveSession(res.session);
          syncForegroundNotification();
        } catch {
          Alert.alert(
            'Screen Sharing Unavailable',
            'MediaProjection consent was denied or unavailable.',
          );
        }
      },
      stopScreenShare: async () => {
        const session = useAppStore.getState().activeSession;
        const devId = await getOrCreateDeviceId();
        await webrtc.stopScreenShare(true);
        await RemoteControlBridge.setSessionControlConsent('', '', false).catch(
          () => undefined,
        );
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
        try {
          const session = useAppStore.getState().activeSession;
          const devId = await getOrCreateDeviceId();
          if (!session) return;
          await RemoteControlBridge.setSessionControlConsent(
            session.sessionId,
            devId,
            true,
          );
          webrtc.setReceiverControlConsent(session.sessionId, true);
          const res = await api.updateSessionConsent(session.sessionId, {
            capability: 'remote_control',
            action: 'GRANT',
            deviceId: devId,
            nonce: `ctrl_${Date.now()}_${Math.random().toString(36).slice(2)}`,
          });
          useAppStore.getState().setActiveSession(res.session);
          syncForegroundNotification();
        } catch (e) {
          Alert.alert(
            'Remote Control Error',
            e instanceof Error ? e.message : 'Could not enable remote control',
          );
        }
      },
      disableRemoteControl: async () => {
        const session = useAppStore.getState().activeSession;
        const devId = await getOrCreateDeviceId();
        await RemoteControlBridge.setSessionControlConsent('', '', false).catch(
          () => undefined,
        );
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
        await RemoteControlBridge.setSessionControlConsent('', '', false).catch(
          () => undefined,
        );
        await webrtc.stopScreenShare(true);
        if (session) {
          await api.stopSession(session.sessionId).catch(() => undefined);
        }
        useAppStore.getState().setActiveSession(null);
        useAppStore.getState().setRemoteVideoMeta('none', null);
        useAppStore.getState().setControlStatusMessage(null);
        syncForegroundNotification();
        navigate('Call');
      },
      onDeviceRevoked: async (revokedId: string) => {
        if (revokedId === useAppStore.getState().deviceId) {
          await handleForceDeviceLogout();
        } else {
          await refreshAll().catch(() => undefined);
        }
      },
      sendGesture: (
        type: ControlCommand['type'],
        start: { x: number; y: number },
        end?: { x: number; y: number },
        durationMs?: number,
        scaleDirection?: 'in' | 'out',
      ) => {
        const session = useAppStore.getState().activeSession;
        if (!session) return;
        webrtc.sendControlGesture(
          session.sessionId,
          session.targetDeviceId,
          type,
          start,
          end,
          durationMs,
          scaleDirection,
        );
      },
    }),
    [
      api,
      handleForceDeviceLogout,
      navigate,
      refreshAll,
      refreshCapabilities,
      syncForegroundNotification,
      webrtc,
    ],
  );

  actionsRef.current = actions;

  return (
    <SafeAreaProvider>
      <AppNavigator
        route={route}
        navigate={navigate}
        goBack={goBack}
        api={api}
        localCameraStream={localCameraStream}
        remoteStream={remoteStream}
        actions={actions}
      />
    </SafeAreaProvider>
  );
}
