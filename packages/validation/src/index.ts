import { z } from 'zod';

const idString = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/);

export const CapabilityClassificationSchema = z.enum(['SUPPORTED', 'DEGRADED', 'UNSUPPORTED']);

export const CapabilityDetailSchema = z
  .object({
    status: CapabilityClassificationSchema,
    reason: z.string().min(1).max(300),
  })
  .strict();

export const DeviceCapabilitySnapshotSchema = z
  .object({
    manufacturer: z.string().min(1).max(100),
    model: z.string().min(1).max(100),
    androidVersion: z.string().min(1).max(32),
    apiLevel: z.number().int().min(21).max(60),
    screenWidthPx: z.number().int().min(200).max(10000),
    screenHeightPx: z.number().int().min(200).max(10000),
    densityDpi: z.number().int().min(72).max(1600),
    cpuArch: z.string().min(1).max(64),
    totalMemoryMb: z.number().int().min(128).max(262144),
    hasHardwareVideoEncoder: z.boolean(),
    supportedVideoCodecs: z.array(z.string().min(1).max(64)).max(32),
    mediaProjectionAvailable: z.boolean(),
    accessibilityEnabled: z.boolean(),
    micPermissionGranted: z.boolean(),
    notificationPermissionGranted: z.boolean(),
    bluetoothSupported: z.boolean(),
    bluetoothPermissionGranted: z.boolean(),
    batteryOptimizationIgnored: z.boolean(),
    voiceCalling: CapabilityDetailSchema,
    screenSharing: CapabilityDetailSchema,
    remoteInteraction: CapabilityDetailSchema,
    collectedAt: z.string().datetime(),
    profileVersion: z.string().min(1).max(32),
  })
  .strict();

export const UpdateProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(60),
    publicHandle: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(/^[a-z0-9_]+$/),
    discoverable: z.boolean(),
  })
  .strict();

export const RegisterDeviceSchema = z
  .object({
    deviceId: idString,
    deviceName: z.string().trim().min(1).max(80),
    pushToken: z.string().min(1).max(512).nullable(),
    capabilityProfile: DeviceCapabilitySnapshotSchema,
  })
  .strict();

export const CreatePairingInvitationSchema = z
  .object({
    issuerDeviceId: idString,
    targetUserId: idString.optional(),
    mode: z.enum(['DIRECT_INVITE', 'ONE_TIME_CODE']),
  })
  .strict()
  .refine((data) => (data.mode === 'DIRECT_INVITE' ? Boolean(data.targetUserId) : true), {
    message: 'targetUserId is required for DIRECT_INVITE',
  });

export const RedeemPairingCodeSchema = z
  .object({
    code: z
      .string()
      .trim()
      .length(8)
      .regex(/^[A-Z2-9]+$/),
    deviceId: idString,
  })
  .strict();

export const RespondPairingInvitationSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
    deviceId: idString,
  })
  .strict();

export const CallTypeSchema = z.enum(['audio', 'video', 'remote_assist']);

export const CreateCallSchema = z
  .object({
    calleeId: idString,
    callerDeviceId: idString,
    callType: CallTypeSchema.default('audio'),
    idempotencyKey: z.string().min(8).max(128),
  })
  .strict();

export const RespondCallSchema = z
  .object({
    decision: z.enum(['ACCEPT', 'REJECT', 'BUSY']),
    calleeDeviceId: idString,
    idempotencyKey: z.string().min(8).max(128),
  })
  .strict();

export const EndCallSchema = z
  .object({
    reason: z.enum(['USER_ENDED', 'CANCELLED', 'TIMEOUT', 'NETWORK_FAILURE', 'REVOKED']),
    idempotencyKey: z.string().min(8).max(128),
  })
  .strict();

export const RemoteCapabilitySchema = z.enum(['screen_share', 'remote_control']);

export const CreateRemoteRequestSchema = z
  .object({
    callId: idString.nullable(),
    requesterDeviceId: idString,
    targetUserId: idString,
    targetDeviceId: idString,
    requestedCapabilities: z.array(RemoteCapabilitySchema).min(1).max(2),
    idempotencyKey: z.string().min(8).max(128),
  })
  .strict();

export const RespondRemoteRequestSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT']),
    targetDeviceId: idString,
    approvedCapabilities: z.array(RemoteCapabilitySchema).max(2),
    nonce: z.string().min(16).max(128),
  })
  .strict();

export const ConsentActionSchema = z
  .object({
    capability: RemoteCapabilitySchema,
    action: z.enum(['GRANT', 'REVOKE']),
    deviceId: idString,
    nonce: z.string().min(16).max(128),
  })
  .strict();

export const CreateAbuseReportSchema = z
  .object({
    reportedUserId: idString,
    category: z.enum([
      'HARASSMENT',
      'SCAM_IMPERSONATION',
      'UNWANTED_REQUESTS',
      'MALICIOUS_CONTROL',
      'OTHER',
    ]),
    description: z.string().trim().min(5).max(1000),
    sessionId: idString.nullable(),
    callId: idString.nullable(),
    alsoBlock: z.boolean().default(true),
  })
  .strict();

export const NormalizedPointSchema = z
  .object({
    x: z.number().finite().min(0).max(1),
    y: z.number().finite().min(0).max(1),
  })
  .strict();

export const ControlCommandSchema = z
  .object({
    version: z.literal(1),
    sessionId: idString,
    deviceId: idString,
    seq: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    ts: z.number().int().positive(),
    type: z.enum([
      'tap',
      'doubleTap',
      'longPress',
      'swipe',
      'scroll',
      'drag',
      'pinch',
      'globalBack',
      'globalHome',
    ]),
    start: NormalizedPointSchema,
    end: NormalizedPointSchema.optional(),
    durationMs: z.number().int().min(10).max(5000).optional(),
    scaleDirection: z.enum(['in', 'out']).optional(),
  })
  .strict()
  .refine(
    (cmd) => {
      if (cmd.type === 'swipe' || cmd.type === 'scroll' || cmd.type === 'drag') {
        return cmd.end !== undefined;
      }
      if (cmd.type === 'pinch') {
        return cmd.scaleDirection !== undefined;
      }
      return true;
    },
    { message: 'Missing required end coordinates or scaleDirection for gesture' },
  );

export const SignalingMediaMetaSchema = z
  .object({
    callId: idString,
    videoKind: z.enum(['camera', 'screen', 'none']),
    screenWidthPx: z.number().int().min(200).max(10000).optional(),
    screenHeightPx: z.number().int().min(200).max(10000).optional(),
  })
  .strict();

export const SignalingSdpSchema = z
  .object({
    callId: idString,
    sdp: z.string().min(10).max(32768),
    type: z.enum(['offer', 'answer']),
  })
  .strict();

export const SignalingIceCandidateSchema = z
  .object({
    callId: idString,
    candidate: z.string().min(1).max(2048),
    sdpMid: z.string().max(64).nullable(),
    sdpMLineIndex: z.number().int().min(0).max(32).nullable(),
  })
  .strict();

export function isCommandFresh(cmdTs: number, nowMs: number, maxSkewMs = 3000): boolean {
  return Math.abs(nowMs - cmdTs) <= maxSkewMs;
}
