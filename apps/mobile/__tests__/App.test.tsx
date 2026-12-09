import { useAppStore } from '../src/state/useAppStore';

test('Store starts with isolated zero-consent state', () => {
  const state = useAppStore.getState();
  expect(state.activeCall).toBeNull();
  expect(state.activeSession).toBeNull();
  expect(state.pendingRemoteRequest).toBeNull();
  expect(state.accessibilityConnected).toBe(false);
});

test('Theme toggle switches between light and dark', () => {
  const initial = useAppStore.getState().isDarkTheme;
  useAppStore.getState().toggleTheme();
  expect(useAppStore.getState().isDarkTheme).toBe(!initial);
});
