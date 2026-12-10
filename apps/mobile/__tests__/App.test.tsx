import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { APP_BRAND, FormField } from '../src/components/UI';
import { AuthScreen } from '../src/screens/OnboardingAuthScreens';
import { useAppStore } from '../src/state/useAppStore';
import { mapTouchToNormalizedScreen } from '../src/utils/coordinateMapping';

jest.mock('@react-native-firebase/auth', () => () => ({
  signInWithEmailAndPassword: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  sendPasswordResetEmail: jest.fn(),
}));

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

test('Store tracks pending signup profile draft and clears it', () => {
  useAppStore.getState().setPendingSignupProfile({
    displayName: 'Dad',
    publicHandle: 'dad_phone',
    discoverable: true,
  });
  expect(useAppStore.getState().pendingSignupProfile).toEqual({
    displayName: 'Dad',
    publicHandle: 'dad_phone',
    discoverable: true,
  });
  useAppStore.getState().setPendingSignupProfile(null);
  expect(useAppStore.getState().pendingSignupProfile).toBeNull();
});

test('FormField toggles password visibility between Show and Hide', () => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  act(() => {
    tree = ReactTestRenderer.create(
      <FormField
        label="Password"
        value="secret123"
        onChangeText={() => undefined}
        secureTextEntry
        showPasswordToggle
      />,
    );
  });

  const inputBefore = tree.root.findByType('TextInput' as never);
  expect(inputBefore.props.secureTextEntry).toBe(true);

  const toggleBtn = tree.root.find(
    node => node.props.accessibilityLabel === 'Show password',
  );
  act(() => {
    toggleBtn.props.onPress();
  });

  const inputAfter = tree.root.findByType('TextInput' as never);
  expect(inputAfter.props.secureTextEntry).toBe(false);
  expect(
    tree.root.find(node => node.props.accessibilityLabel === 'Hide password'),
  ).toBeTruthy();

  act(() => {
    tree.unmount();
  });
});

test("AuthScreen renders Dad's Mobile branding, all signup fields, and password toggles", () => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  act(() => {
    tree = ReactTestRenderer.create(
      <AuthScreen
        mode="register"
        onSwitchMode={() => undefined}
        onAuthSuccess={() => undefined}
      />,
    );
  });

  const texts = tree.root
    .findAllByType('Text' as never)
    .map(n => n.props.children)
    .flat()
    .join(' ');

  expect(texts).toContain(APP_BRAND.name);
  expect(texts).toContain(APP_BRAND.domain);
  expect(texts).toContain('Full Name *');
  expect(texts).toContain('Username *');
  expect(texts).toContain('Email Address *');
  expect(texts).toContain('Password *');
  expect(texts).toContain('Confirm Password *');
  expect(texts).toContain('Allow Search Discovery');
  expect(texts).toContain('Consent & Privacy Rules *');

  const formFields = tree.root.findAllByType(FormField);
  const passwordFields = formFields.filter(f => f.props.showPasswordToggle);
  expect(passwordFields.length).toBe(2);

  const inputs = tree.root.findAllByType('TextInput' as never);
  expect(inputs.length).toBe(5);
  expect(inputs[3].props.secureTextEntry).toBe(true);
  expect(inputs[4].props.secureTextEntry).toBe(true);

  act(() => {
    tree.unmount();
  });
});

test('AuthScreen login mode provides password visibility toggle', () => {
  let tree!: ReactTestRenderer.ReactTestRenderer;
  act(() => {
    tree = ReactTestRenderer.create(
      <AuthScreen
        mode="login"
        onSwitchMode={() => undefined}
        onAuthSuccess={() => undefined}
      />,
    );
  });

  const passwordFields = tree.root
    .findAllByType(FormField)
    .filter(f => f.props.showPasswordToggle);
  expect(passwordFields.length).toBe(1);

  const toggleBtn = passwordFields[0].findByProps({
    accessibilityLabel: 'Show password',
  });
  act(() => {
    toggleBtn.props.onPress();
  });
  expect(
    passwordFields[0].findByType('TextInput' as never).props.secureTextEntry,
  ).toBe(false);

  act(() => {
    tree.unmount();
  });
});
