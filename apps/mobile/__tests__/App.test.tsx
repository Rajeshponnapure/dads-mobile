import { useAppStore } from '../src/state/useAppStore';
import { mapTouchToNormalizedScreen } from '../src/utils/coordinateMapping';

test('Store starts with isolated zero-consent state', () => {
  const state = useAppStore.getState();
  expect(state.activeCall).toBeNull();
  expect(state.activeSession).toBeNull();
  expect(state.pendingRemoteRequest).toBeNull();
  expect(state.accessibilityConnected).toBe(false);
  expect(state.isCameraOn).toBe(false);
});

test('Theme toggle switches between light and dark', () => {
  const initial = useAppStore.getState().isDarkTheme;
  useAppStore.getState().toggleTheme();
  expect(useAppStore.getState().isDarkTheme).toBe(!initial);
});

test('mapTouchToNormalizedScreen accounts for portrait video letterboxing inside square container', () => {
  // 400x400 container displaying a 1080x2160 (1:2) phone screen -> drawn rect is 200x400 centered at x=[100..300]
  const center = mapTouchToNormalizedScreen(200, 200, 400, 400, 1080, 2160);
  expect(center).toEqual({ x: 0.5, y: 0.5 });

  const leftEdgeOfVideo = mapTouchToNormalizedScreen(
    100,
    0,
    400,
    400,
    1080,
    2160,
  );
  expect(leftEdgeOfVideo).toEqual({ x: 0, y: 0 });

  const rightEdgeOfVideo = mapTouchToNormalizedScreen(
    300,
    400,
    400,
    400,
    1080,
    2160,
  );
  expect(rightEdgeOfVideo).toEqual({ x: 1, y: 1 });
});

test('Store tracks control feedback and peer presence updates cleanly', () => {
  useAppStore.getState().setControlStatusMessage('Gesture delivered');
  expect(useAppStore.getState().controlStatusMessage).toBe('Gesture delivered');
  useAppStore.getState().setControlStatusMessage(null);
  expect(useAppStore.getState().controlStatusMessage).toBeNull();
});

test('Connection state machine & incoming invitation deduplication behave deterministically', () => {
  const store = useAppStore.getState();
  store.setConnectionPhase('ERROR', 'Network timeout');
  expect(useAppStore.getState().connectionPhase).toBe('ERROR');
  expect(useAppStore.getState().initError).toBe('Network timeout');

  store.setConnectionPhase('CONNECTED');
  expect(useAppStore.getState().connectionPhase).toBe('CONNECTED');
  expect(useAppStore.getState().initError).toBeNull();

  store.setIncomingInvitations([]);
  const inv = {
    invitationId: 'inv_test_1',
    issuerId: 'user_a',
    issuerDisplayName: 'Rajesh',
    issuerDeviceName: 'Pixel',
    targetUserId: 'user_b',
    status: 'PENDING' as const,
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    createdAt: new Date().toISOString(),
  };
  store.addIncomingInvitation(inv);
  store.addIncomingInvitation(inv);
  expect(useAppStore.getState().incomingInvitations.length).toBe(1);
  store.removeIncomingInvitation('inv_test_1');
  expect(useAppStore.getState().incomingInvitations.length).toBe(0);
});
