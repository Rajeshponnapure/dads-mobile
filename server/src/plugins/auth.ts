import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Auth } from 'firebase-admin/auth';
import type { DataStore } from '../store/data-store.js';

export interface VerifiedIdentity {
  uid: string;
  email?: string;
  authTime?: number;
}

export interface AuthVerifier {
  verifyIdToken(token: string): Promise<VerifiedIdentity>;
  revokeRefreshTokens(uid: string): Promise<void>;
  deleteUser(uid: string): Promise<void>;
}

export class FirebaseAuthVerifier implements AuthVerifier {
  constructor(private readonly auth: Auth) {}

  async verifyIdToken(token: string): Promise<VerifiedIdentity> {
    // checkRevoked = true enforces SEC-IA-01 / SEC-IA-02
    const decoded = await this.auth.verifyIdToken(token, true);
    return {
      uid: decoded.uid,
      ...(decoded.email ? { email: decoded.email } : {}),
      ...(decoded.auth_time ? { authTime: decoded.auth_time } : {}),
    };
  }

  async revokeRefreshTokens(uid: string): Promise<void> {
    await this.auth.revokeRefreshTokens(uid);
  }

  async deleteUser(uid: string): Promise<void> {
    await this.auth.deleteUser(uid);
  }
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: VerifiedIdentity;
  }
}

export function createAuthMiddleware(verifier: AuthVerifier, store: DataStore) {
  return async function authenticate(req: FastifyRequest, reply: FastifyReply): Promise<void> {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Missing bearer token' });
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      return reply.code(401).send({ error: 'UNAUTHORIZED', message: 'Empty bearer token' });
    }

    let identity: VerifiedIdentity;
    try {
      identity = await verifier.verifyIdToken(token);
    } catch {
      return reply
        .code(401)
        .send({ error: 'INVALID_TOKEN', message: 'Token invalid, expired, or revoked' });
    }

    const user = await store.getUser(identity.uid);
    if (user && (user.status === 'SUSPENDED' || user.status === 'DELETED')) {
      return reply.code(403).send({ error: 'ACCOUNT_DISABLED', message: 'Account is not active' });
    }

    // SEC-IA-06: If caller specifies x-device-id, verify it is not revoked
    // (Allow POST /v1/devices/register so freshly signed-in sessions can check authTime & re-activate.)
    const isDeviceRegister = req.method === 'POST' && req.url.startsWith('/v1/devices/register');
    const deviceIdHeader = req.headers['x-device-id'];
    if (!isDeviceRegister && typeof deviceIdHeader === 'string' && deviceIdHeader.length > 0) {
      const device = await store.getDevice(identity.uid, deviceIdHeader);
      if (device && device.revokedAt !== null) {
        return reply
          .code(403)
          .send({ error: 'DEVICE_REVOKED', message: 'This device has been revoked' });
      }
    }

    req.authUser = identity;
  };
}
