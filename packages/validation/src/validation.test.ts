import test from 'node:test';
import assert from 'node:assert/strict';
import { ControlCommandSchema, isCommandFresh, SignalingIceCandidateSchema } from './index.js';

test('ControlCommandSchema accepts valid tap and swipe commands', () => {
  const tap = ControlCommandSchema.safeParse({
    version: 1,
    sessionId: 'sess_123',
    deviceId: 'dev_456',
    seq: 1,
    ts: Date.now(),
    type: 'tap',
    start: { x: 0.5, y: 0.5 },
  });
  assert.equal(tap.success, true);

  const swipe = ControlCommandSchema.safeParse({
    version: 1,
    sessionId: 'sess_123',
    deviceId: 'dev_456',
    seq: 2,
    ts: Date.now(),
    type: 'swipe',
    start: { x: 0.5, y: 0.8 },
    end: { x: 0.5, y: 0.2 },
    durationMs: 300,
  });
  assert.equal(swipe.success, true);
});

test('ControlCommandSchema rejects unknown fields, out-of-bounds coords, and disallowed types', () => {
  const unknownField = ControlCommandSchema.safeParse({
    version: 1,
    sessionId: 'sess_123',
    deviceId: 'dev_456',
    seq: 1,
    ts: Date.now(),
    type: 'tap',
    start: { x: 0.5, y: 0.5 },
    shellCommand: 'rm -rf /',
  });
  assert.equal(unknownField.success, false);

  const outOfBounds = ControlCommandSchema.safeParse({
    version: 1,
    sessionId: 'sess_123',
    deviceId: 'dev_456',
    seq: 2,
    ts: Date.now(),
    type: 'tap',
    start: { x: 1.2, y: -0.1 },
  });
  assert.equal(outOfBounds.success, false);

  const badType = ControlCommandSchema.safeParse({
    version: 1,
    sessionId: 'sess_123',
    deviceId: 'dev_456',
    seq: 3,
    ts: Date.now(),
    type: 'keystroke',
    start: { x: 0.5, y: 0.5 },
  });
  assert.equal(badType.success, false);

  const pinch = ControlCommandSchema.safeParse({
    version: 1,
    sessionId: 'sess_123',
    deviceId: 'dev_456',
    seq: 4,
    ts: Date.now(),
    type: 'pinch',
    start: { x: 0.5, y: 0.5 },
    scaleDirection: 'in',
  });
  assert.equal(pinch.success, true);

  const globalBack = ControlCommandSchema.safeParse({
    version: 1,
    sessionId: 'sess_123',
    deviceId: 'dev_456',
    seq: 5,
    ts: Date.now(),
    type: 'globalBack',
    start: { x: 0.5, y: 0.5 },
  });
  assert.equal(globalBack.success, true);
});

test('isCommandFresh rejects stale commands beyond 3000ms window', () => {
  const now = 1_700_000_000_000;
  assert.equal(isCommandFresh(now - 500, now), true);
  assert.equal(isCommandFresh(now - 4500, now), false);
});

test('SignalingIceCandidateSchema rejects oversized candidate payloads', () => {
  const oversized = SignalingIceCandidateSchema.safeParse({
    callId: 'call_1',
    candidate: 'a'.repeat(3000),
    sdpMid: '0',
    sdpMLineIndex: 0,
  });
  assert.equal(oversized.success, false);
});
