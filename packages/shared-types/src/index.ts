export type CapabilityClassification = 'SUPPORTED' | 'DEGRADED' | 'UNSUPPORTED';

export interface CapabilityDetail {
  status: CapabilityClassification;
  reason: string;
}

export interface DeviceCapabilitySnapshot {
  manufacturer: string;
  model: string;
  androidVersion: string;
  apiLevel: number;
  screenWidthPx: number;
  screenHeightPx: number;
  densityDpi: number;
  cpuArch: string;
  totalMemoryMb: number;
  hasHardwareVideoEncoder: boolean;
  supportedVideoCodecs: string[];
  mediaProjectionAvailable: boolean;
  accessibilityEnabled: boolean;
  micPermissionGranted: boolean;
  notificationPermissionGranted: boolean;
  bluetoothSupported: boolean;
  bluetoothPermissionGranted: boolean;
  batteryOptimizationIgnored: boolean;
  voiceCalling: CapabilityDetail;
  screenSharing: CapabilityDetail;
  remoteInteraction: CapabilityDetail;
  collectedAt: string;
  profileVersion: string;
}

export type AccountStatus = 'ACTIVE' | 'WARNED' | 'RESTRICTED' | 'SUSPENDED' | 'DELETED';

export interface UserProfile {
  userId: string;
  displayName: string;
  publicHandle: string;
  discoverable: boolean;
  status: AccountStatus;
  createdAt: string;
  deletedAt: string | null;
}

export interface PublicUserSummary {
  userId: string;
  displayName: string;
  publicHandle: string;
}

export interface DeviceRecord {
  deviceId: string;
  userId: string;
  platform: 'android';
  deviceName: string;
  manufacturer: string;
  model: string;
  androidVersion: string;
  apiLevel: number;
  pushToken?: string | null;
  capabilityProfile: DeviceCapabilitySnapshot;
  revokedAt: string | null;
  createdAt: string;
  lastSeenAt: string;
}

export type RelationshipStatus = 'ACTIVE' | 'REMOVED' | 'BLOCKED';

export interface TrustedRelationship {
  relationshipId: string;
  requesterId: string;
  recipientId: string;
  status: RelationshipStatus;
  createdAt: string;
  revokedAt: string | null;
}

export type PairingInvitationStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'LOCKED';

export interface PairingInvitationSummary {
  invitationId: string;
  issuerId: string;
  issuerDisplayName: string;
  issuerDeviceName: string;
  targetUserId: string | null;
  status: PairingInvitationStatus;
  expiresAt: string;
  createdAt: string;
}

export type CallState =
  | 'INITIATING'
  | 'RINGING'
  | 'ACCEPTED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'RECONNECTING'
  | 'REJECTED'
  | 'BUSY'
  | 'MISSED'
  | 'TIMED_OUT'
  | 'UNREACHABLE'
  | 'FAILED'
  | 'ENDED';

export const CALL_TERMINAL_STATES: ReadonlySet<CallState> = new Set<CallState>([
  'REJECTED',
  'BUSY',
  'MISSED',
  'TIMED_OUT',
  'UNREACHABLE',
  'FAILED',
  'ENDED',
]);

const ALLOWED_CALL_TRANSITIONS: Record<CallState, ReadonlySet<CallState>> = {
  INITIATING: new Set<CallState>(['RINGING', 'UNREACHABLE', 'BUSY', 'FAILED', 'ENDED']),
  RINGING: new Set<CallState>([
    'ACCEPTED',
    'REJECTED',
    'BUSY',
    'MISSED',
    'TIMED_OUT',
    'FAILED',
    'ENDED',
  ]),
  ACCEPTED: new Set<CallState>(['CONNECTING', 'FAILED', 'ENDED']),
  CONNECTING: new Set<CallState>(['CONNECTED', 'RECONNECTING', 'FAILED', 'ENDED']),
  CONNECTED: new Set<CallState>(['RECONNECTING', 'FAILED', 'ENDED']),
  RECONNECTING: new Set<CallState>(['CONNECTED', 'FAILED', 'ENDED']),
  REJECTED: new Set<CallState>(),
  BUSY: new Set<CallState>(),
  MISSED: new Set<CallState>(),
  TIMED_OUT: new Set<CallState>(),
  UNREACHABLE: new Set<CallState>(),
  FAILED: new Set<CallState>(),
  ENDED: new Set<CallState>(),
};

export function isValidCallTransition(from: CallState, to: CallState): boolean {
  if (from === to) {
    return false;
  }
  return ALLOWED_CALL_TRANSITIONS[from].has(to);
}

export type CallType = 'audio' | 'video' | 'remote_assist';

export interface CallRecord {
  callId: string;
  callType: CallType;
  callerId: string;
  calleeId: string;
  callerDeviceId: string;
  calleeDeviceId: string | null;
  state: CallState;
  createdAt: string;
  acceptedAt: string | null;
  connectedAt: string | null;
  endedAt: string | null;
  terminationReason: string | null;
}

export type RemoteCapability = 'screen_share' | 'remote_control';

export type RemoteRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';

export interface RemoteAccessRequest {
  requestId: string;
  callId: string | null;
  requesterId: string;
  requesterDisplayName: string;
  requesterDeviceId: string;
  targetUserId: string;
  targetDeviceId: string;
  requestedCapabilities: RemoteCapability[];
  status: RemoteRequestStatus;
  nonce: string;
  expiresAt: string;
  createdAt: string;
}

export type RemoteSessionStatus = 'ACTIVE' | 'ENDED' | 'REVOKED' | 'EXPIRED';

export interface RemoteSessionRecord {
  sessionId: string;
  callId: string | null;
  requesterId: string;
  requesterDeviceId: string;
  targetUserId: string;
  targetDeviceId: string;
  targetScreenWidthPx?: number;
  targetScreenHeightPx?: number;
  approvedCapabilities: RemoteCapability[];
  activeCapabilities: RemoteCapability[];
  status: RemoteSessionStatus;
  startedAt: string;
  expiresAt: string;
  endedAt: string | null;
  terminationReason: string | null;
}

export interface ConsentRecord {
  consentId: string;
  sessionId: string;
  capability: RemoteCapability;
  approverUserId: string;
  approverDeviceId: string;
  peerUserId: string;
  peerDeviceId: string;
  nonce: string;
  consentVersion: number;
  grantedAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export type GestureType =
  | 'tap'
  | 'doubleTap'
  | 'longPress'
  | 'swipe'
  | 'scroll'
  | 'drag'
  | 'pinch'
  | 'globalBack'
  | 'globalHome';

export interface NormalizedPoint {
  x: number; // [0..1]
  y: number; // [0..1]
}

export interface ControlCommand {
  version: 1;
  sessionId: string;
  deviceId: string;
  seq: number;
  ts: number;
  type: GestureType;
  start: NormalizedPoint;
  end?: NormalizedPoint;
  durationMs?: number;
  scaleDirection?: 'in' | 'out';
}

export type AuditEventType =
  | 'USER_LOGIN'
  | 'DEVICE_REGISTERED'
  | 'DEVICE_REVOKED'
  | 'DEVICE_DELETED'
  | 'PAIRING_CREATED'
  | 'PAIRING_ACCEPTED'
  | 'PAIRING_REJECTED'
  | 'PAIRING_LOCKED'
  | 'RELATIONSHIP_REMOVED'
  | 'USER_BLOCKED'
  | 'CALL_INITIATED'
  | 'CALL_ACCEPTED'
  | 'CALL_REJECTED'
  | 'CALL_ENDED'
  | 'REMOTE_REQUEST_CREATED'
  | 'REMOTE_REQUEST_APPROVED'
  | 'REMOTE_REQUEST_REJECTED'
  | 'CONSENT_GRANTED'
  | 'CONSENT_REVOKED'
  | 'CAPTURE_STARTED'
  | 'CAPTURE_STOPPED'
  | 'CONTROL_ENABLED'
  | 'CONTROL_DISABLED'
  | 'SESSION_ENDED'
  | 'SECURITY_VIOLATION'
  | 'ABUSE_REPORTED'
  | 'ACCOUNT_DELETED';

export interface AuditEvent {
  eventId: string;
  actorId: string;
  deviceId: string | null;
  sessionId: string | null;
  eventType: AuditEventType;
  timestamp: string;
  metadata: Record<string, string | number | boolean | null>;
}

export interface TurnIceServerConfig {
  urls: string[];
  username?: string;
  credential?: string;
  expiresAt: string;
}

export type AbuseCategory =
  | 'HARASSMENT'
  | 'SCAM_IMPERSONATION'
  | 'UNWANTED_REQUESTS'
  | 'MALICIOUS_CONTROL'
  | 'OTHER';

export interface AbuseReport {
  reportId: string;
  reporterId: string;
  reportedUserId: string;
  category: AbuseCategory;
  description: string;
  sessionId: string | null;
  callId: string | null;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED';
  createdAt: string;
}
