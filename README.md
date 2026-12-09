# Android Remote Assistance & Real-Time Voice Calling

Cross-role Android application built with **React Native + TypeScript**, **Kotlin** native Android modules (`MediaProjection`, `AccessibilityService`, `AudioManager`, `ForegroundService`, device diagnostics), **WebRTC** (Opus voice, screen video, gesture Data Channel), **Node.js + Fastify + Socket.IO** backend, and **Firebase** (Auth, Cloud Firestore, FCM).

## Quick Start
1. Install dependencies: `npm install`
2. Build & test shared packages and backend: `npm run build:server && npm run test:packages && npm run test:server`
3. Typecheck & test mobile app: `npm run typecheck --workspace=apps/mobile && npm run test:mobile`
4. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for Firebase, `coturn` TURN server, and Android APK/AAB build instructions.
