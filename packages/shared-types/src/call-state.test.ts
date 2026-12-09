import test from 'node:test';
import assert from 'node:assert/strict';
import { CALL_TERMINAL_STATES, isValidCallTransition, type CallState } from './index.js';

test('Call state machine allows valid forward transitions', () => {
  assert.equal(isValidCallTransition('INITIATING', 'RINGING'), true);
  assert.equal(isValidCallTransition('RINGING', 'ACCEPTED'), true);
  assert.equal(isValidCallTransition('ACCEPTED', 'CONNECTING'), true);
  assert.equal(isValidCallTransition('CONNECTING', 'CONNECTED'), true);
  assert.equal(isValidCallTransition('CONNECTED', 'RECONNECTING'), true);
  assert.equal(isValidCallTransition('RECONNECTING', 'CONNECTED'), true);
  assert.equal(isValidCallTransition('CONNECTED', 'ENDED'), true);
});

test('Call state machine blocks resurrection from any terminal state', () => {
  const allStates: CallState[] = [
    'INITIATING',
    'RINGING',
    'ACCEPTED',
    'CONNECTING',
    'CONNECTED',
    'RECONNECTING',
    'REJECTED',
    'BUSY',
    'MISSED',
    'TIMED_OUT',
    'UNREACHABLE',
    'FAILED',
    'ENDED',
  ];

  for (const terminal of CALL_TERMINAL_STATES) {
    for (const target of allStates) {
      assert.equal(
        isValidCallTransition(terminal, target),
        false,
        `Terminal state ${terminal} must not transition to ${target}`,
      );
    }
  }
});

test('Call state machine rejects skipping RINGING to CONNECTED', () => {
  assert.equal(isValidCallTransition('INITIATING', 'CONNECTED'), false);
  assert.equal(isValidCallTransition('RINGING', 'CONNECTED'), false);
});
