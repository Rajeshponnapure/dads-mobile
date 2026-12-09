/**
 * @format
 */

import { AppRegistry } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import App from './App';
import { name as appName } from './app.json';

// CALL-08: Background/killed-app FCM handler; state reconciliation runs when app mounts.
messaging().setBackgroundMessageHandler(async () => {
  return Promise.resolve();
});

AppRegistry.registerComponent(appName, () => App);
