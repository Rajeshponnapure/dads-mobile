import type { AuditEvent, AuditEventType } from '@remote-assist/shared-types';
import { randomUUID } from 'node:crypto';
import type { DataStore } from '../../store/data-store.js';

export class AuditService {
  constructor(private readonly store: DataStore) {}

  async record(params: {
    actorId: string;
    deviceId?: string | null;
    sessionId?: string | null;
    eventType: AuditEventType;
    metadata?: Record<string, string | number | boolean | null>;
  }): Promise<AuditEvent> {
    const event: AuditEvent = {
      eventId: `aud_${randomUUID()}`,
      actorId: params.actorId,
      deviceId: params.deviceId ?? null,
      sessionId: params.sessionId ?? null,
      eventType: params.eventType,
      timestamp: new Date().toISOString(),
      metadata: params.metadata ?? {},
    };
    await this.store.saveAuditEvent(event);
    return event;
  }
}
