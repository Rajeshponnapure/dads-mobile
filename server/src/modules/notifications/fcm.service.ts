import type { CallType } from '@remote-assist/shared-types';
import type { Messaging } from 'firebase-admin/messaging';

export interface PushPayload {
  type: 'INCOMING_CALL' | 'CALL_CANCELLED' | 'REMOTE_REQUEST' | 'PAIRING_INVITATION';
  callId?: string;
  callType?: CallType;
  requestId?: string;
  invitationId?: string;
  callerId?: string;
  callerDisplayName?: string;
  expiresAt?: string;
}

export interface NotificationSender {
  sendToTokens(tokens: string[], payload: PushPayload): Promise<{ sent: number; failed: number }>;
}

export class FcmNotificationSender implements NotificationSender {
  constructor(private readonly messaging: Messaging) {}

  async sendToTokens(
    tokens: string[],
    payload: PushPayload,
  ): Promise<{ sent: number; failed: number }> {
    const uniqueTokens = Array.from(new Set(tokens.filter(Boolean)));
    if (uniqueTokens.length === 0) return { sent: 0, failed: 0 };

    const data: Record<string, string> = { type: payload.type };
    if (payload.callId) data.callId = payload.callId;
    if (payload.callType) data.callType = payload.callType;
    if (payload.requestId) data.requestId = payload.requestId;
    if (payload.invitationId) data.invitationId = payload.invitationId;
    if (payload.callerId) data.callerId = payload.callerId;
    if (payload.callerDisplayName) data.callerDisplayName = payload.callerDisplayName;
    if (payload.expiresAt) data.expiresAt = payload.expiresAt;

    const result = await this.messaging.sendEachForMulticast({
      tokens: uniqueTokens,
      data,
      android: {
        priority: 'high',
        ttl: 30_000,
      },
    });

    return { sent: result.successCount, failed: result.failureCount };
  }
}

export class NoopNotificationSender implements NotificationSender {
  public readonly dispatched: Array<{ tokens: string[]; payload: PushPayload }> = [];

  async sendToTokens(
    tokens: string[],
    payload: PushPayload,
  ): Promise<{ sent: number; failed: number }> {
    const valid = tokens.filter(Boolean);
    this.dispatched.push({ tokens: valid, payload });
    return { sent: valid.length, failed: 0 };
  }
}
