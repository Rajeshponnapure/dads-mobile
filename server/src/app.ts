import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { LOG_REDACT_PATHS, type AppEnv } from './config/env.js';
import type { DataStore } from './store/data-store.js';
import { createAuthMiddleware, type AuthVerifier } from './plugins/auth.js';
import { AuditService } from './modules/audit/audit.service.js';
import { SignalingGateway } from './modules/signaling/signaling.gateway.js';
import type { NotificationSender } from './modules/notifications/fcm.service.js';
import { registerUserDeviceRoutes } from './modules/users/users-devices.routes.js';
import { registerPairingRoutes } from './modules/pairing/pairing.routes.js';
import { registerAbuseRoutes } from './modules/abuse/abuse.routes.js';
import { registerCallRoutes } from './modules/calls/calls.routes.js';
import { registerRemoteSessionRoutes } from './modules/remote-sessions/remote-sessions.routes.js';

export interface AppDependencies {
  env: AppEnv;
  store: DataStore;
  verifier: AuthVerifier;
  notifications: NotificationSender;
}

export async function buildApp(deps: AppDependencies): Promise<{
  app: FastifyInstance;
  signaling: SignalingGateway;
}> {
  const app = Fastify({
    logger:
      deps.env.NODE_ENV === 'test'
        ? false
        : {
            level: deps.env.LOG_LEVEL,
            redact: LOG_REDACT_PATHS,
          },
    bodyLimit: 256 * 1024,
  });

  // Allow empty-body POST/DELETE requests even if clients set Content-Type: application/json
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const raw = typeof body === 'string' ? body : '';
    if (raw.trim().length === 0) {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(raw));
    } catch (err) {
      done(err as Error, undefined);
    }
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: deps.env.CORS_ORIGIN === '*' ? true : deps.env.CORS_ORIGIN,
  });
  await app.register(rateLimit, {
    max: 120,
    timeWindow: '1 minute',
  });

  const audit = new AuditService(deps.store);
  const signaling = new SignalingGateway(deps.verifier, deps.store, deps.env.CORS_ORIGIN);
  signaling.attach(app.server);

  const authenticate = createAuthMiddleware(deps.verifier, deps.store);

  app.get('/', async () => ({
    status: 'ok',
    service: 'remote-assist-server',
  }));

  app.get('/health', async () => ({
    status: 'ok',
    service: 'remote-assist-server',
    timestamp: new Date().toISOString(),
  }));

  const routeDeps = {
    store: deps.store,
    audit,
    verifier: deps.verifier,
    env: deps.env,
    signaling,
    authenticate: authenticate as never,
  };

  await registerUserDeviceRoutes(app, routeDeps);
  await registerPairingRoutes(app, { ...routeDeps, notifications: deps.notifications });
  await registerAbuseRoutes(app, routeDeps);
  await registerCallRoutes(app, { ...routeDeps, notifications: deps.notifications });
  await registerRemoteSessionRoutes(app, { ...routeDeps, notifications: deps.notifications });

  return { app, signaling };
}
