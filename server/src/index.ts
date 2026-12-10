import {
  initializeApp,
  applicationDefault,
  cert,
  getApps,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { loadEnv } from './config/env.js';
import { FirestoreDataStore } from './store/data-store.js';
import { FirebaseAuthVerifier } from './plugins/auth.js';
import { FcmNotificationSender } from './modules/notifications/fcm.service.js';
import { buildApp } from './app.js';

async function main(): Promise<void> {
  const env = loadEnv();

  if (getApps().length === 0) {
    let credential;
    if (!env.USE_FIREBASE_EMULATOR) {
      if (env.FIREBASE_SERVICE_ACCOUNT_JSON.trim()) {
        const parsed = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON) as ServiceAccount;
        credential = cert(parsed);
      } else {
        credential = applicationDefault();
      }
    }
    initializeApp({
      projectId: env.FIREBASE_PROJECT_ID,
      ...(credential ? { credential } : {}),
    });
  }

  const db = getFirestore();
  const auth = getAuth();
  const messaging = getMessaging();

  const store = new FirestoreDataStore(db);
  const verifier = new FirebaseAuthVerifier(auth);
  const notifications = new FcmNotificationSender(messaging);

  const { app } = await buildApp({ env, store, verifier, notifications });

  await app.listen({ port: env.PORT, host: env.HOST });
}

main().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
