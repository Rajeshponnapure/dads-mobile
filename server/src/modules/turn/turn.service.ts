import { createHmac } from 'node:crypto';
import type { TurnIceServerConfig } from '@remote-assist/shared-types';
import type { AppEnv } from '../../config/env.js';

/**
 * SEC-TM-03: Generates short-lived HMAC-SHA1 TURN credentials compatible with coturn `use-auth-secret`.
 * Never embeds permanent TURN secrets in the mobile client.
 */
export function generateIceServers(userId: string, env: AppEnv): TurnIceServerConfig[] {
  const stunUrls = env.STUN_URLS.split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const turnUrls = env.TURN_URLS.split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const expiresAtEpoch = Math.floor(Date.now() / 1000) + env.TURN_CREDENTIAL_TTL_SECONDS;
  const expiresAt = new Date(expiresAtEpoch * 1000).toISOString();

  const configs: TurnIceServerConfig[] = [];
  if (stunUrls.length > 0) {
    configs.push({ urls: stunUrls, expiresAt });
  }

  if (turnUrls.length > 0 && env.TURN_STATIC_AUTH_SECRET) {
    const username = `${expiresAtEpoch}:${userId}`;
    const credential = createHmac('sha1', env.TURN_STATIC_AUTH_SECRET)
      .update(username)
      .digest('base64');
    configs.push({
      urls: turnUrls,
      username,
      credential,
      expiresAt,
    });
  } else if (turnUrls.length > 0 && env.TURN_USERNAME && env.TURN_CREDENTIAL) {
    configs.push({
      urls: turnUrls,
      username: env.TURN_USERNAME,
      credential: env.TURN_CREDENTIAL,
      expiresAt,
    });
  }

  return configs;
}
