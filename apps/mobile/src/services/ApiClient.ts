import type {
  AuditEvent,
  CallRecord,
  DeviceCapabilitySnapshot,
  DeviceRecord,
  PairingInvitationSummary,
  PublicUserSummary,
  RemoteAccessRequest,
  RemoteCapability,
  RemoteSessionRecord,
  TrustedRelationship,
  TurnIceServerConfig,
  UserProfile,
} from '@remote-assist/shared-types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export class ApiClient {
  constructor(
    private readonly baseUrl: string,
    private readonly getIdToken: (
      forceRefresh?: boolean,
    ) => Promise<string | null>,
    private readonly getDeviceId: () => Promise<string>,
    private readonly timeoutMs = 25_000,
  ) {}

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    retried401 = false,
  ): Promise<T> {
    const token = await this.getIdToken(retried401);
    if (!token) {
      throw new ApiError(401, 'NO_TOKEN', 'Authentication required');
    }
    const deviceId = await this.getDeviceId();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      'x-device-id': deviceId,
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        signal: controller.signal,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        throw new ApiError(
          504,
          'REQUEST_TIMEOUT',
          'Server request timed out. Please retry.',
        );
      }
      throw new ApiError(
        503,
        'NETWORK_ERROR',
        'Unable to reach server. Check internet connection.',
      );
    } finally {
      clearTimeout(timer);
    }

    if (res.status === 401 && !retried401) {
      return this.request<T>(method, path, body, true);
    }

    const data = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (!res.ok) {
      throw new ApiError(
        res.status,
        typeof data.error === 'string' ? data.error : 'API_ERROR',
        typeof data.message === 'string'
          ? data.message
          : `Request failed (${res.status})`,
      );
    }
    return data as T;
  }

  getMe() {
    return this.request<{ user: UserProfile }>('GET', '/v1/users/me');
  }

  updateProfile(payload: {
    displayName: string;
    publicHandle: string;
    discoverable: boolean;
  }) {
    return this.request<{ user: UserProfile }>('PUT', '/v1/users/me', payload);
  }

  searchUsers(q: string) {
    return this.request<{ users: PublicUserSummary[] }>(
      'GET',
      `/v1/users/search?q=${encodeURIComponent(q)}`,
    );
  }

  deleteAccount() {
    return this.request<{ deleted: boolean }>('DELETE', '/v1/users/me');
  }

  registerDevice(payload: {
    deviceId: string;
    deviceName: string;
    pushToken: string | null;
    capabilityProfile: DeviceCapabilitySnapshot;
  }) {
    return this.request<{ device: DeviceRecord }>(
      'POST',
      '/v1/devices/register',
      payload,
    );
  }

  listDevices() {
    return this.request<{ devices: DeviceRecord[] }>('GET', '/v1/devices');
  }

  revokeDevice(deviceId: string) {
    return this.request<{ revoked: boolean }>(
      'POST',
      `/v1/devices/${encodeURIComponent(deviceId)}/revoke`,
    );
  }

  deleteDevice(deviceId: string) {
    return this.request<{ deleted: boolean }>(
      'DELETE',
      `/v1/devices/${encodeURIComponent(deviceId)}`,
    );
  }

  createOneTimeCode(issuerDeviceId: string) {
    return this.request<{
      invitation: PairingInvitationSummary;
      oneTimeCode: string;
    }>('POST', '/v1/pairing/invitations', {
      issuerDeviceId,
      mode: 'ONE_TIME_CODE',
    });
  }

  sendDirectInvite(issuerDeviceId: string, targetUserId: string) {
    return this.request<{ invitation: PairingInvitationSummary }>(
      'POST',
      '/v1/pairing/invitations',
      {
        issuerDeviceId,
        targetUserId,
        mode: 'DIRECT_INVITE',
      },
    );
  }

  getIncomingInvitations() {
    return this.request<{ invitations: PairingInvitationSummary[] }>(
      'GET',
      '/v1/pairing/invitations/incoming',
    );
  }

  redeemPairingCode(code: string, deviceId: string) {
    return this.request<{
      relationship: TrustedRelationship;
      issuer: { userId: string; displayName: string; deviceName: string };
    }>('POST', '/v1/pairing/redeem-code', { code, deviceId });
  }

  respondToInvitation(
    invitationId: string,
    decision: 'APPROVE' | 'REJECT',
    deviceId: string,
  ) {
    return this.request<{ status: string; relationship?: TrustedRelationship }>(
      'POST',
      `/v1/pairing/invitations/${encodeURIComponent(invitationId)}/respond`,
      { decision, deviceId },
    );
  }

  cancelInvitation(invitationId: string) {
    return this.request<{ cancelled: boolean; invitationId: string }>(
      'POST',
      `/v1/pairing/invitations/${encodeURIComponent(invitationId)}/cancel`,
    );
  }

  listRelationships() {
    return this.request<{
      relationships: Array<
        TrustedRelationship & { online?: boolean; peer: PublicUserSummary }
      >;
    }>('GET', '/v1/relationships');
  }

  removeRelationship(relationshipId: string) {
    return this.request<{ removed: boolean }>(
      'DELETE',
      `/v1/relationships/${encodeURIComponent(relationshipId)}`,
    );
  }

  createCall(
    calleeId: string,
    callerDeviceId: string,
    idempotencyKey: string,
    callType: 'audio' | 'video' | 'remote_assist' = 'audio',
  ) {
    return this.request<{
      call: CallRecord;
      iceServers: TurnIceServerConfig[];
    }>('POST', '/v1/calls', {
      calleeId,
      callerDeviceId,
      callType,
      idempotencyKey,
    });
  }

  respondCall(
    callId: string,
    decision: 'ACCEPT' | 'REJECT' | 'BUSY',
    calleeDeviceId: string,
    idempotencyKey: string,
  ) {
    return this.request<{
      call: CallRecord;
      iceServers: TurnIceServerConfig[];
    }>('POST', `/v1/calls/${encodeURIComponent(callId)}/respond`, {
      decision,
      calleeDeviceId,
      idempotencyKey,
    });
  }

  endCall(
    callId: string,
    reason:
      'USER_ENDED' | 'CANCELLED' | 'TIMEOUT' | 'NETWORK_FAILURE' | 'REVOKED',
    idempotencyKey: string,
  ) {
    return this.request<{ call: CallRecord }>(
      'POST',
      `/v1/calls/${encodeURIComponent(callId)}/end`,
      {
        reason,
        idempotencyKey,
      },
    );
  }

  getCallHistory() {
    return this.request<{
      calls: CallRecord[];
      peerNames?: Record<string, string>;
    }>('GET', '/v1/calls/history');
  }

  getActiveCalls() {
    return this.request<{
      calls: CallRecord[];
      iceServers?: TurnIceServerConfig[];
    }>('GET', '/v1/calls/active');
  }

  getCall(callId: string) {
    return this.request<{
      call: CallRecord;
      iceServers?: TurnIceServerConfig[];
    }>('GET', `/v1/calls/${encodeURIComponent(callId)}`);
  }

  getPendingRemoteRequests() {
    return this.request<{ requests: RemoteAccessRequest[] }>(
      'GET',
      '/v1/remote-requests/pending',
    );
  }

  getActiveSessions() {
    return this.request<{ sessions: RemoteSessionRecord[] }>(
      'GET',
      '/v1/sessions/active',
    );
  }

  createRemoteRequest(payload: {
    callId: string | null;
    requesterDeviceId: string;
    targetUserId: string;
    targetDeviceId: string;
    requestedCapabilities: RemoteCapability[];
    idempotencyKey: string;
  }) {
    return this.request<{ request: RemoteAccessRequest }>(
      'POST',
      '/v1/remote-requests',
      payload,
    );
  }

  respondRemoteRequest(
    requestId: string,
    payload: {
      decision: 'APPROVE' | 'REJECT';
      targetDeviceId: string;
      approvedCapabilities: RemoteCapability[];
      nonce: string;
    },
  ) {
    return this.request<{
      request: RemoteAccessRequest;
      session: RemoteSessionRecord | null;
    }>(
      'POST',
      `/v1/remote-requests/${encodeURIComponent(requestId)}/respond`,
      payload,
    );
  }

  updateSessionConsent(
    sessionId: string,
    payload: {
      capability: RemoteCapability;
      action: 'GRANT' | 'REVOKE';
      deviceId: string;
      nonce: string;
    },
  ) {
    return this.request<{ session: RemoteSessionRecord }>(
      'POST',
      `/v1/sessions/${encodeURIComponent(sessionId)}/consents`,
      payload,
    );
  }

  stopSession(sessionId: string) {
    return this.request<{ session: RemoteSessionRecord }>(
      'POST',
      `/v1/sessions/${encodeURIComponent(sessionId)}/stop`,
    );
  }

  getSessionHistory() {
    return this.request<{
      sessions: RemoteSessionRecord[];
      peerNames?: Record<string, string>;
    }>('GET', '/v1/sessions/history');
  }

  blockUser(targetUserId: string) {
    return this.request<{ blocked: boolean }>(
      'POST',
      `/v1/blocks/${encodeURIComponent(targetUserId)}`,
    );
  }

  reportAbuse(payload: {
    reportedUserId: string;
    category:
      | 'HARASSMENT'
      | 'SCAM_IMPERSONATION'
      | 'UNWANTED_REQUESTS'
      | 'MALICIOUS_CONTROL'
      | 'OTHER';
    description: string;
    sessionId: string | null;
    callId: string | null;
    alsoBlock: boolean;
  }) {
    return this.request<{ reportId: string; status: string }>(
      'POST',
      '/v1/reports',
      payload,
    );
  }

  getAuditLog() {
    return this.request<{ events: AuditEvent[] }>('GET', '/v1/audit/me');
  }
}
