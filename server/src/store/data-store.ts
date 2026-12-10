import type {
  AbuseReport,
  AuditEvent,
  CallRecord,
  ConsentRecord,
  DeviceRecord,
  PairingInvitationStatus,
  RemoteAccessRequest,
  RemoteSessionRecord,
  TrustedRelationship,
  UserProfile,
} from '@remote-assist/shared-types';
import type { Firestore } from 'firebase-admin/firestore';

export interface StoredPairingInvitation {
  invitationId: string;
  issuerId: string;
  issuerDisplayName: string;
  issuerDeviceId: string;
  issuerDeviceName: string;
  targetUserId: string | null;
  mode: 'DIRECT_INVITE' | 'ONE_TIME_CODE';
  codeHash: string | null;
  attempts: number;
  maxAttempts: number;
  status: PairingInvitationStatus;
  expiresAt: string;
  createdAt: string;
  consumedAt: string | null;
}

export interface UserBlockRecord {
  blockId: string;
  blockerId: string;
  blockedUserId: string;
  createdAt: string;
}

export interface DataStore {
  // Users
  getUser(userId: string): Promise<UserProfile | null>;
  saveUser(user: UserProfile): Promise<void>;
  searchDiscoverableUsers(query: string, excludeUserId: string): Promise<UserProfile[]>;

  // Devices
  getDevice(userId: string, deviceId: string): Promise<DeviceRecord | null>;
  listUserDevices(userId: string): Promise<DeviceRecord[]>;
  saveDevice(device: DeviceRecord): Promise<void>;
  deleteDevice(userId: string, deviceId: string): Promise<void>;

  // Pairing & Relationships
  savePairingInvitation(inv: StoredPairingInvitation): Promise<void>;
  getPairingInvitation(invitationId: string): Promise<StoredPairingInvitation | null>;
  findPairingByCodeHash(codeHash: string): Promise<StoredPairingInvitation | null>;
  listPendingInvitationsForUser(userId: string): Promise<StoredPairingInvitation[]>;

  saveRelationship(rel: TrustedRelationship): Promise<void>;
  getRelationship(relationshipId: string): Promise<TrustedRelationship | null>;
  findActiveRelationship(userA: string, userB: string): Promise<TrustedRelationship | null>;
  listActiveRelationshipsForUser(userId: string): Promise<TrustedRelationship[]>;

  // Blocks & Abuse
  saveBlock(block: UserBlockRecord): Promise<void>;
  isBlockedEitherWay(userA: string, userB: string): Promise<boolean>;
  removeBlock(blockerId: string, blockedUserId: string): Promise<void>;
  listBlocksByUser(blockerId: string): Promise<UserBlockRecord[]>;
  saveAbuseReport(report: AbuseReport): Promise<void>;

  // Calls
  saveCall(call: CallRecord): Promise<void>;
  getCall(callId: string): Promise<CallRecord | null>;
  findCallByIdempotency(actorId: string, key: string): Promise<CallRecord | null>;
  saveCallIdempotency(actorId: string, key: string, callId: string): Promise<void>;
  listActiveCallsForUser(userId: string): Promise<CallRecord[]>;
  listCallHistoryForUser(userId: string, limit?: number): Promise<CallRecord[]>;

  // Remote requests, sessions & consents
  saveRemoteRequest(req: RemoteAccessRequest): Promise<void>;
  getRemoteRequest(requestId: string): Promise<RemoteAccessRequest | null>;
  listPendingRemoteRequestsForUser(userId: string): Promise<RemoteAccessRequest[]>;
  saveRemoteSession(session: RemoteSessionRecord): Promise<void>;
  getRemoteSession(sessionId: string): Promise<RemoteSessionRecord | null>;
  listActiveSessionsForUser(userId: string): Promise<RemoteSessionRecord[]>;
  listSessionHistoryForUser(userId: string, limit?: number): Promise<RemoteSessionRecord[]>;
  saveConsentRecord(consent: ConsentRecord): Promise<void>;
  listConsentsForSession(sessionId: string): Promise<ConsentRecord[]>;

  // Audit & Deletion
  saveAuditEvent(event: AuditEvent): Promise<void>;
  listAuditEventsForUser(userId: string, limit?: number): Promise<AuditEvent[]>;
  deleteUserAccountData(userId: string): Promise<void>;
}

export class InMemoryDataStore implements DataStore {
  private users = new Map<string, UserProfile>();
  private devices = new Map<string, DeviceRecord>();
  private invitations = new Map<string, StoredPairingInvitation>();
  private relationships = new Map<string, TrustedRelationship>();
  private blocks = new Map<string, UserBlockRecord>();
  private reports = new Map<string, AbuseReport>();
  private calls = new Map<string, CallRecord>();
  private callIdempotency = new Map<string, string>();
  private remoteRequests = new Map<string, RemoteAccessRequest>();
  private remoteSessions = new Map<string, RemoteSessionRecord>();
  private consents = new Map<string, ConsentRecord>();
  private audits: AuditEvent[] = [];

  async getUser(userId: string): Promise<UserProfile | null> {
    return this.users.get(userId) ?? null;
  }

  async saveUser(user: UserProfile): Promise<void> {
    this.users.set(user.userId, structuredClone(user));
  }

  async searchDiscoverableUsers(query: string, excludeUserId: string): Promise<UserProfile[]> {
    const q = query.trim().replace(/^@+/, '').toLowerCase();
    if (!q) return [];
    const results: UserProfile[] = [];
    for (const u of this.users.values()) {
      if (
        u.userId === excludeUserId ||
        !u.discoverable ||
        u.status === 'DELETED' ||
        u.status === 'SUSPENDED'
      ) {
        continue;
      }
      if (
        u.publicHandle.toLowerCase() === q ||
        u.publicHandle.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q)
      ) {
        results.push(structuredClone(u));
      }
      if (results.length >= 20) break;
    }
    return results;
  }

  private deviceKey(userId: string, deviceId: string): string {
    return `${userId}::${deviceId}`;
  }

  async getDevice(userId: string, deviceId: string): Promise<DeviceRecord | null> {
    return this.devices.get(this.deviceKey(userId, deviceId)) ?? null;
  }

  async listUserDevices(userId: string): Promise<DeviceRecord[]> {
    const out: DeviceRecord[] = [];
    for (const d of this.devices.values()) {
      if (d.userId === userId) out.push(structuredClone(d));
    }
    return out;
  }

  async saveDevice(device: DeviceRecord): Promise<void> {
    this.devices.set(this.deviceKey(device.userId, device.deviceId), structuredClone(device));
  }

  async deleteDevice(userId: string, deviceId: string): Promise<void> {
    this.devices.delete(this.deviceKey(userId, deviceId));
  }

  async savePairingInvitation(inv: StoredPairingInvitation): Promise<void> {
    this.invitations.set(inv.invitationId, structuredClone(inv));
  }

  async getPairingInvitation(invitationId: string): Promise<StoredPairingInvitation | null> {
    return this.invitations.get(invitationId) ?? null;
  }

  async findPairingByCodeHash(codeHash: string): Promise<StoredPairingInvitation | null> {
    for (const inv of this.invitations.values()) {
      if (inv.codeHash === codeHash) return structuredClone(inv);
    }
    return null;
  }

  async listPendingInvitationsForUser(userId: string): Promise<StoredPairingInvitation[]> {
    const out: StoredPairingInvitation[] = [];
    for (const inv of this.invitations.values()) {
      if (inv.targetUserId === userId && inv.status === 'PENDING') {
        out.push(structuredClone(inv));
      }
    }
    return out;
  }

  async saveRelationship(rel: TrustedRelationship): Promise<void> {
    this.relationships.set(rel.relationshipId, structuredClone(rel));
  }

  async getRelationship(relationshipId: string): Promise<TrustedRelationship | null> {
    return this.relationships.get(relationshipId) ?? null;
  }

  async findActiveRelationship(userA: string, userB: string): Promise<TrustedRelationship | null> {
    for (const rel of this.relationships.values()) {
      if (rel.status !== 'ACTIVE') continue;
      if (
        (rel.requesterId === userA && rel.recipientId === userB) ||
        (rel.requesterId === userB && rel.recipientId === userA)
      ) {
        return structuredClone(rel);
      }
    }
    return null;
  }

  async listActiveRelationshipsForUser(userId: string): Promise<TrustedRelationship[]> {
    const out: TrustedRelationship[] = [];
    for (const rel of this.relationships.values()) {
      if (rel.status === 'ACTIVE' && (rel.requesterId === userId || rel.recipientId === userId)) {
        out.push(structuredClone(rel));
      }
    }
    return out;
  }

  async saveBlock(block: UserBlockRecord): Promise<void> {
    this.blocks.set(`${block.blockerId}::${block.blockedUserId}`, structuredClone(block));
  }

  async isBlockedEitherWay(userA: string, userB: string): Promise<boolean> {
    return this.blocks.has(`${userA}::${userB}`) || this.blocks.has(`${userB}::${userA}`);
  }

  async removeBlock(blockerId: string, blockedUserId: string): Promise<void> {
    this.blocks.delete(`${blockerId}::${blockedUserId}`);
  }

  async listBlocksByUser(blockerId: string): Promise<UserBlockRecord[]> {
    const out: UserBlockRecord[] = [];
    for (const b of this.blocks.values()) {
      if (b.blockerId === blockerId) out.push(structuredClone(b));
    }
    return out;
  }

  async saveAbuseReport(report: AbuseReport): Promise<void> {
    this.reports.set(report.reportId, structuredClone(report));
  }

  async saveCall(call: CallRecord): Promise<void> {
    this.calls.set(call.callId, structuredClone(call));
  }

  async getCall(callId: string): Promise<CallRecord | null> {
    return this.calls.get(callId) ?? null;
  }

  async findCallByIdempotency(actorId: string, key: string): Promise<CallRecord | null> {
    const callId = this.callIdempotency.get(`${actorId}::${key}`);
    return callId ? this.getCall(callId) : null;
  }

  async saveCallIdempotency(actorId: string, key: string, callId: string): Promise<void> {
    this.callIdempotency.set(`${actorId}::${key}`, callId);
  }

  async listActiveCallsForUser(userId: string): Promise<CallRecord[]> {
    const nonTerminal = new Set([
      'INITIATING',
      'RINGING',
      'ACCEPTED',
      'CONNECTING',
      'CONNECTED',
      'RECONNECTING',
    ]);
    const out: CallRecord[] = [];
    for (const c of this.calls.values()) {
      if ((c.callerId === userId || c.calleeId === userId) && nonTerminal.has(c.state)) {
        out.push(structuredClone(c));
      }
    }
    return out;
  }

  async listCallHistoryForUser(userId: string, limit = 50): Promise<CallRecord[]> {
    const out: CallRecord[] = [];
    for (const c of this.calls.values()) {
      if (c.callerId === userId || c.calleeId === userId) {
        out.push(structuredClone(c));
      }
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  }

  async saveRemoteRequest(req: RemoteAccessRequest): Promise<void> {
    this.remoteRequests.set(req.requestId, structuredClone(req));
  }

  async getRemoteRequest(requestId: string): Promise<RemoteAccessRequest | null> {
    return this.remoteRequests.get(requestId) ?? null;
  }

  async listPendingRemoteRequestsForUser(userId: string): Promise<RemoteAccessRequest[]> {
    const out: RemoteAccessRequest[] = [];
    for (const r of this.remoteRequests.values()) {
      if (r.targetUserId === userId && r.status === 'PENDING') {
        out.push(structuredClone(r));
      }
    }
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveRemoteSession(session: RemoteSessionRecord): Promise<void> {
    this.remoteSessions.set(session.sessionId, structuredClone(session));
  }

  async getRemoteSession(sessionId: string): Promise<RemoteSessionRecord | null> {
    return this.remoteSessions.get(sessionId) ?? null;
  }

  async listActiveSessionsForUser(userId: string): Promise<RemoteSessionRecord[]> {
    const out: RemoteSessionRecord[] = [];
    for (const s of this.remoteSessions.values()) {
      if (s.status === 'ACTIVE' && (s.requesterId === userId || s.targetUserId === userId)) {
        out.push(structuredClone(s));
      }
    }
    return out;
  }

  async listSessionHistoryForUser(userId: string, limit = 50): Promise<RemoteSessionRecord[]> {
    const out: RemoteSessionRecord[] = [];
    for (const s of this.remoteSessions.values()) {
      if (s.requesterId === userId || s.targetUserId === userId) {
        out.push(structuredClone(s));
      }
    }
    return out.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, limit);
  }

  async saveConsentRecord(consent: ConsentRecord): Promise<void> {
    this.consents.set(consent.consentId, structuredClone(consent));
  }

  async listConsentsForSession(sessionId: string): Promise<ConsentRecord[]> {
    const out: ConsentRecord[] = [];
    for (const c of this.consents.values()) {
      if (c.sessionId === sessionId) out.push(structuredClone(c));
    }
    return out;
  }

  async saveAuditEvent(event: AuditEvent): Promise<void> {
    this.audits.push(structuredClone(event));
  }

  async listAuditEventsForUser(userId: string, limit = 100): Promise<AuditEvent[]> {
    return this.audits
      .filter((a) => a.actorId === userId)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, limit)
      .map((a) => structuredClone(a));
  }

  async deleteUserAccountData(userId: string): Promise<void> {
    this.users.delete(userId);
    for (const [k, d] of this.devices.entries()) {
      if (d.userId === userId) this.devices.delete(k);
    }
    for (const [k, r] of this.relationships.entries()) {
      if (r.requesterId === userId || r.recipientId === userId) this.relationships.delete(k);
    }
    for (const [k, inv] of this.invitations.entries()) {
      if (inv.issuerId === userId || inv.targetUserId === userId) this.invitations.delete(k);
    }
    for (const [k, b] of this.blocks.entries()) {
      if (b.blockerId === userId || b.blockedUserId === userId) this.blocks.delete(k);
    }
    for (const [k, req] of this.remoteRequests.entries()) {
      if (req.requesterId === userId || req.targetUserId === userId) this.remoteRequests.delete(k);
    }
    for (const [k, s] of this.remoteSessions.entries()) {
      if (s.requesterId === userId || s.targetUserId === userId) {
        this.remoteSessions.delete(k);
        for (const [ck, c] of this.consents.entries()) {
          if (c.sessionId === s.sessionId) this.consents.delete(ck);
        }
      }
    }
    for (const [k, c] of this.calls.entries()) {
      if (c.callerId === userId || c.calleeId === userId) this.calls.delete(k);
    }
    this.audits = this.audits.filter((a) => a.actorId !== userId);
  }
}

export class FirestoreDataStore implements DataStore {
  constructor(private readonly db: Firestore) {}

  async getUser(userId: string): Promise<UserProfile | null> {
    const snap = await this.db.collection('users').doc(userId).get();
    return snap.exists ? (snap.data() as UserProfile) : null;
  }

  async saveUser(user: UserProfile): Promise<void> {
    await this.db.collection('users').doc(user.userId).set(user, { merge: true });
  }

  async searchDiscoverableUsers(query: string, excludeUserId: string): Promise<UserProfile[]> {
    const q = query.trim().replace(/^@+/, '').toLowerCase();
    if (!q) return [];
    // Single-field query on discoverable == true avoids requiring composite indexes and supports handle/name matching
    const snap = await this.db
      .collection('users')
      .where('discoverable', '==', true)
      .limit(100)
      .get();
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .filter(
        (u) =>
          u.userId !== excludeUserId &&
          u.status !== 'DELETED' &&
          u.status !== 'SUSPENDED' &&
          (u.publicHandle.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q)),
      )
      .slice(0, 20);
  }

  async getDevice(userId: string, deviceId: string): Promise<DeviceRecord | null> {
    const snap = await this.db
      .collection('users')
      .doc(userId)
      .collection('devices')
      .doc(deviceId)
      .get();
    return snap.exists ? (snap.data() as DeviceRecord) : null;
  }

  async listUserDevices(userId: string): Promise<DeviceRecord[]> {
    const snap = await this.db.collection('users').doc(userId).collection('devices').get();
    return snap.docs.map((d) => d.data() as DeviceRecord);
  }

  async saveDevice(device: DeviceRecord): Promise<void> {
    await this.db
      .collection('users')
      .doc(device.userId)
      .collection('devices')
      .doc(device.deviceId)
      .set(device, { merge: true });
  }

  async deleteDevice(userId: string, deviceId: string): Promise<void> {
    await this.db.collection('users').doc(userId).collection('devices').doc(deviceId).delete();
  }

  async savePairingInvitation(inv: StoredPairingInvitation): Promise<void> {
    await this.db.collection('pairingInvitations').doc(inv.invitationId).set(inv, { merge: true });
  }

  async getPairingInvitation(invitationId: string): Promise<StoredPairingInvitation | null> {
    const snap = await this.db.collection('pairingInvitations').doc(invitationId).get();
    return snap.exists ? (snap.data() as StoredPairingInvitation) : null;
  }

  async findPairingByCodeHash(codeHash: string): Promise<StoredPairingInvitation | null> {
    const snap = await this.db
      .collection('pairingInvitations')
      .where('codeHash', '==', codeHash)
      .limit(1)
      .get();
    const first = snap.docs[0];
    return first ? (first.data() as StoredPairingInvitation) : null;
  }

  async listPendingInvitationsForUser(userId: string): Promise<StoredPairingInvitation[]> {
    const snap = await this.db
      .collection('pairingInvitations')
      .where('targetUserId', '==', userId)
      .limit(50)
      .get();
    return snap.docs
      .map((d) => d.data() as StoredPairingInvitation)
      .filter((inv) => inv.status === 'PENDING')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveRelationship(rel: TrustedRelationship): Promise<void> {
    await this.db.collection('relationships').doc(rel.relationshipId).set(rel, { merge: true });
  }

  async getRelationship(relationshipId: string): Promise<TrustedRelationship | null> {
    const snap = await this.db.collection('relationships').doc(relationshipId).get();
    return snap.exists ? (snap.data() as TrustedRelationship) : null;
  }

  async findActiveRelationship(userA: string, userB: string): Promise<TrustedRelationship | null> {
    const [s1, s2] = await Promise.all([
      this.db
        .collection('relationships')
        .where('requesterId', '==', userA)
        .where('recipientId', '==', userB)
        .where('status', '==', 'ACTIVE')
        .limit(1)
        .get(),
      this.db
        .collection('relationships')
        .where('requesterId', '==', userB)
        .where('recipientId', '==', userA)
        .where('status', '==', 'ACTIVE')
        .limit(1)
        .get(),
    ]);
    const doc = s1.docs[0] ?? s2.docs[0];
    return doc ? (doc.data() as TrustedRelationship) : null;
  }

  async listActiveRelationshipsForUser(userId: string): Promise<TrustedRelationship[]> {
    const [s1, s2] = await Promise.all([
      this.db
        .collection('relationships')
        .where('requesterId', '==', userId)
        .where('status', '==', 'ACTIVE')
        .get(),
      this.db
        .collection('relationships')
        .where('recipientId', '==', userId)
        .where('status', '==', 'ACTIVE')
        .get(),
    ]);
    return [...s1.docs, ...s2.docs].map((d) => d.data() as TrustedRelationship);
  }

  async saveBlock(block: UserBlockRecord): Promise<void> {
    await this.db.collection('blocks').doc(block.blockId).set(block);
  }

  async isBlockedEitherWay(userA: string, userB: string): Promise<boolean> {
    const [s1, s2] = await Promise.all([
      this.db
        .collection('blocks')
        .where('blockerId', '==', userA)
        .where('blockedUserId', '==', userB)
        .limit(1)
        .get(),
      this.db
        .collection('blocks')
        .where('blockerId', '==', userB)
        .where('blockedUserId', '==', userA)
        .limit(1)
        .get(),
    ]);
    return !s1.empty || !s2.empty;
  }

  async removeBlock(blockerId: string, blockedUserId: string): Promise<void> {
    const snap = await this.db
      .collection('blocks')
      .where('blockerId', '==', blockerId)
      .where('blockedUserId', '==', blockedUserId)
      .get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
  }

  async listBlocksByUser(blockerId: string): Promise<UserBlockRecord[]> {
    const snap = await this.db.collection('blocks').where('blockerId', '==', blockerId).get();
    return snap.docs.map((d) => d.data() as UserBlockRecord);
  }

  async saveAbuseReport(report: AbuseReport): Promise<void> {
    await this.db.collection('abuseReports').doc(report.reportId).set(report);
  }

  async saveCall(call: CallRecord): Promise<void> {
    await this.db.collection('calls').doc(call.callId).set(call, { merge: true });
  }

  async getCall(callId: string): Promise<CallRecord | null> {
    const snap = await this.db.collection('calls').doc(callId).get();
    return snap.exists ? (snap.data() as CallRecord) : null;
  }

  async findCallByIdempotency(actorId: string, key: string): Promise<CallRecord | null> {
    const snap = await this.db.collection('callIdempotency').doc(`${actorId}_${key}`).get();
    if (!snap.exists) return null;
    const data = snap.data() as { callId: string };
    return this.getCall(data.callId);
  }

  async saveCallIdempotency(actorId: string, key: string, callId: string): Promise<void> {
    await this.db.collection('callIdempotency').doc(`${actorId}_${key}`).set({ callId });
  }

  async listActiveCallsForUser(userId: string): Promise<CallRecord[]> {
    const activeStates = [
      'INITIATING',
      'RINGING',
      'ACCEPTED',
      'CONNECTING',
      'CONNECTED',
      'RECONNECTING',
    ];
    const [s1, s2] = await Promise.all([
      this.db
        .collection('calls')
        .where('callerId', '==', userId)
        .where('state', 'in', activeStates)
        .get(),
      this.db
        .collection('calls')
        .where('calleeId', '==', userId)
        .where('state', 'in', activeStates)
        .get(),
    ]);
    return [...s1.docs, ...s2.docs].map((d) => d.data() as CallRecord);
  }

  async listCallHistoryForUser(userId: string, limit = 50): Promise<CallRecord[]> {
    // Query without orderBy so Firestore works reliably even before composite indexes finish building.
    const [s1, s2] = await Promise.all([
      this.db.collection('calls').where('callerId', '==', userId).limit(200).get(),
      this.db.collection('calls').where('calleeId', '==', userId).limit(200).get(),
    ]);
    const byId = new Map<string, CallRecord>();
    for (const doc of [...s1.docs, ...s2.docs]) {
      const rec = doc.data() as CallRecord;
      byId.set(rec.callId, rec);
    }
    return Array.from(byId.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  async saveRemoteRequest(req: RemoteAccessRequest): Promise<void> {
    await this.db.collection('remoteRequests').doc(req.requestId).set(req, { merge: true });
  }

  async getRemoteRequest(requestId: string): Promise<RemoteAccessRequest | null> {
    const snap = await this.db.collection('remoteRequests').doc(requestId).get();
    return snap.exists ? (snap.data() as RemoteAccessRequest) : null;
  }

  async listPendingRemoteRequestsForUser(userId: string): Promise<RemoteAccessRequest[]> {
    const snap = await this.db
      .collection('remoteRequests')
      .where('targetUserId', '==', userId)
      .limit(50)
      .get();
    return snap.docs
      .map((d) => d.data() as RemoteAccessRequest)
      .filter((r) => r.status === 'PENDING')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async saveRemoteSession(session: RemoteSessionRecord): Promise<void> {
    await this.db.collection('remoteSessions').doc(session.sessionId).set(session, { merge: true });
  }

  async getRemoteSession(sessionId: string): Promise<RemoteSessionRecord | null> {
    const snap = await this.db.collection('remoteSessions').doc(sessionId).get();
    return snap.exists ? (snap.data() as RemoteSessionRecord) : null;
  }

  async listActiveSessionsForUser(userId: string): Promise<RemoteSessionRecord[]> {
    const [s1, s2] = await Promise.all([
      this.db
        .collection('remoteSessions')
        .where('requesterId', '==', userId)
        .where('status', '==', 'ACTIVE')
        .get(),
      this.db
        .collection('remoteSessions')
        .where('targetUserId', '==', userId)
        .where('status', '==', 'ACTIVE')
        .get(),
    ]);
    return [...s1.docs, ...s2.docs].map((d) => d.data() as RemoteSessionRecord);
  }

  async listSessionHistoryForUser(userId: string, limit = 50): Promise<RemoteSessionRecord[]> {
    const [s1, s2] = await Promise.all([
      this.db.collection('remoteSessions').where('requesterId', '==', userId).limit(200).get(),
      this.db.collection('remoteSessions').where('targetUserId', '==', userId).limit(200).get(),
    ]);
    const byId = new Map<string, RemoteSessionRecord>();
    for (const doc of [...s1.docs, ...s2.docs]) {
      const rec = doc.data() as RemoteSessionRecord;
      byId.set(rec.sessionId, rec);
    }
    return Array.from(byId.values())
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, limit);
  }

  async saveConsentRecord(consent: ConsentRecord): Promise<void> {
    await this.db
      .collection('remoteSessions')
      .doc(consent.sessionId)
      .collection('consents')
      .doc(consent.consentId)
      .set(consent);
  }

  async listConsentsForSession(sessionId: string): Promise<ConsentRecord[]> {
    const snap = await this.db
      .collection('remoteSessions')
      .doc(sessionId)
      .collection('consents')
      .get();
    return snap.docs.map((d) => d.data() as ConsentRecord);
  }

  async saveAuditEvent(event: AuditEvent): Promise<void> {
    await this.db.collection('auditEvents').doc(event.eventId).set(event);
  }

  async listAuditEventsForUser(userId: string, limit = 100): Promise<AuditEvent[]> {
    const snap = await this.db
      .collection('auditEvents')
      .where('actorId', '==', userId)
      .limit(200)
      .get();
    return snap.docs
      .map((d) => d.data() as AuditEvent)
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, limit);
  }

  async deleteUserAccountData(userId: string): Promise<void> {
    const deleteQueryDocs = async (snapPromise: Promise<FirebaseFirestore.QuerySnapshot>) => {
      const snap = await snapPromise;
      await Promise.all(snap.docs.map((d) => d.ref.delete()));
    };

    const devicesSnap = await this.db.collection('users').doc(userId).collection('devices').get();
    await Promise.all(devicesSnap.docs.map((d) => d.ref.delete()));
    await this.db.collection('users').doc(userId).delete();

    await Promise.all([
      deleteQueryDocs(this.db.collection('relationships').where('requesterId', '==', userId).get()),
      deleteQueryDocs(this.db.collection('relationships').where('recipientId', '==', userId).get()),
      deleteQueryDocs(
        this.db.collection('pairingInvitations').where('issuerId', '==', userId).get(),
      ),
      deleteQueryDocs(
        this.db.collection('pairingInvitations').where('targetUserId', '==', userId).get(),
      ),
      deleteQueryDocs(this.db.collection('blocks').where('blockerId', '==', userId).get()),
      deleteQueryDocs(this.db.collection('blocks').where('blockedUserId', '==', userId).get()),
      deleteQueryDocs(
        this.db.collection('remoteRequests').where('requesterId', '==', userId).get(),
      ),
      deleteQueryDocs(
        this.db.collection('remoteRequests').where('targetUserId', '==', userId).get(),
      ),
      deleteQueryDocs(this.db.collection('calls').where('callerId', '==', userId).get()),
      deleteQueryDocs(this.db.collection('calls').where('calleeId', '==', userId).get()),
      deleteQueryDocs(this.db.collection('abuseReports').where('reporterId', '==', userId).get()),
      deleteQueryDocs(this.db.collection('auditEvents').where('actorId', '==', userId).get()),
    ]);

    const [sess1, sess2] = await Promise.all([
      this.db.collection('remoteSessions').where('requesterId', '==', userId).get(),
      this.db.collection('remoteSessions').where('targetUserId', '==', userId).get(),
    ]);
    for (const sDoc of [...sess1.docs, ...sess2.docs]) {
      const consentsSnap = await sDoc.ref.collection('consents').get();
      await Promise.all(consentsSnap.docs.map((c) => c.ref.delete()));
      await sDoc.ref.delete();
    }
  }
}
