import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import auth from '@react-native-firebase/auth';
import {
  AppButton,
  Avatar,
  Card,
  ScreenContainer,
  StatusBadge,
  useTheme,
} from '../components/UI';

export function SplashScreen() {
  const theme = useTheme();
  return (
    <ScreenContainer scroll={false} style={styles.splashRoot}>
      <Avatar name="D" size={76} />
      <Text style={[styles.splashTitle, { color: theme.colors.primary }]}>
        Dad's Mobile
      </Text>
      <Text
        style={[styles.splashSubtitle, { color: theme.colors.textSecondary }]}
      >
        Safe voice calling & consent-based remote help
      </Text>
    </ScreenContainer>
  );
}

export function OnboardingScreen({ onContinue }: { onContinue: () => void }) {
  const theme = useTheme();
  return (
    <ScreenContainer>
      <View style={styles.heroHeader}>
        <Avatar name="D" size={64} />
        <Text style={[styles.title, { color: theme.colors.text }]}>
          Welcome to Dad's Mobile
        </Text>
        <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
          Help family members with their Android phone safely, step by step.
        </Text>
      </View>

      <Card>
        <StatusBadge label="Three Independent Safety Layers" tone="success" />
        <View style={styles.featureList}>
          <View
            style={[
              styles.featureItem,
              { backgroundColor: theme.colors.surfaceVariant },
            ]}
          >
            <Text style={[styles.featureTitle, { color: theme.colors.text }]}>
              1. Private Voice Calls
            </Text>
            <Text
              style={[
                styles.featureDesc,
                { color: theme.colors.textSecondary },
              ]}
            >
              Talk with trusted contacts. Answering a call never shares your
              screen.
            </Text>
          </View>
          <View
            style={[
              styles.featureItem,
              { backgroundColor: theme.colors.surfaceVariant },
            ]}
          >
            <Text style={[styles.featureTitle, { color: theme.colors.text }]}>
              2. Consent-Only Screen View
            </Text>
            <Text
              style={[
                styles.featureDesc,
                { color: theme.colors.textSecondary },
              ]}
            >
              Requires your in-app approval and Android's system screen-capture
              prompt every session.
            </Text>
          </View>
          <View
            style={[
              styles.featureItem,
              { backgroundColor: theme.colors.surfaceVariant },
            ]}
          >
            <Text style={[styles.featureTitle, { color: theme.colors.text }]}>
              3. Optional Touch Guidance
            </Text>
            <Text
              style={[
                styles.featureDesc,
                { color: theme.colors.textSecondary },
              ]}
            >
              Works only if you enable Accessibility in Settings and approve
              control for that session.
            </Text>
          </View>
        </View>
        <AppButton title="Review Privacy & Continue" onPress={onContinue} />
      </Card>
    </ScreenContainer>
  );
}

export function PrivacyDisclosuresScreen({
  onAccept,
}: {
  onAccept: () => void;
}) {
  const theme = useTheme();
  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          Privacy & Permissions
        </Text>
        <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
          We only ask for permissions when you actually use a feature:
        </Text>
        <View style={styles.featureList}>
          <Text style={[styles.disclosureItem, { color: theme.colors.text }]}>
            • Microphone: Used only while you are in an active voice call.
          </Text>
          <Text style={[styles.disclosureItem, { color: theme.colors.text }]}>
            • Notifications: Alerts you for incoming calls and shows an active
            session bar.
          </Text>
          <Text style={[styles.disclosureItem, { color: theme.colors.text }]}>
            • Screen Capture: Streams live only while sharing; frames are never
            recorded or saved.
          </Text>
          <Text style={[styles.disclosureItem, { color: theme.colors.text }]}>
            • AccessibilityService: Optional; performs only tap, swipe, scroll,
            and drag gestures you approve. Never reads passwords or keystrokes.
          </Text>
          <Text style={[styles.disclosureItem, { color: theme.colors.text }]}>
            • Protected Apps: Banking and DRM apps are blocked by Android and
            never bypassed.
          </Text>
        </View>
        <AppButton title="I Understand — Continue" onPress={onAccept} />
      </Card>
    </ScreenContainer>
  );
}

export function AuthScreen({
  mode,
  onSwitchMode,
  onAuthSuccess,
}: {
  mode: 'login' | 'register' | 'recovery';
  onSwitchMode: (m: 'login' | 'register' | 'recovery') => void;
  onAuthSuccess: () => void;
}) {
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'recovery') {
        await auth().sendPasswordResetEmail(email.trim());
        setInfo(
          'If an account exists for that email, a password reset link has been sent.',
        );
      } else if (mode === 'register') {
        if (password.length < 8) {
          setError('Password must be at least 8 characters.');
          setLoading(false);
          return;
        }
        await auth().createUserWithEmailAndPassword(email.trim(), password);
        onAuthSuccess();
      } else {
        await auth().signInWithEmailAndPassword(email.trim(), password);
        onAuthSuccess();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.heroHeader}>
        <Avatar name="D" size={56} />
        <Text style={[styles.title, { color: theme.colors.text }]}>
          Dad's Mobile
        </Text>
      </View>

      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          {mode === 'register'
            ? 'Create Account'
            : mode === 'recovery'
              ? 'Reset Password'
              : 'Sign In'}
        </Text>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
            Email
          </Text>
          <TextInput
            placeholder="name@example.com"
            placeholderTextColor={theme.colors.textSecondary}
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            style={[
              styles.input,
              {
                color: theme.colors.text,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.background,
              },
            ]}
          />
        </View>
        {mode !== 'recovery' && (
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
              Password
            </Text>
            <TextInput
              placeholder="Minimum 8 characters"
              placeholderTextColor={theme.colors.textSecondary}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              style={[
                styles.input,
                {
                  color: theme.colors.text,
                  borderColor: theme.colors.border,
                  backgroundColor: theme.colors.background,
                },
              ]}
            />
          </View>
        )}
        {error && (
          <View
            style={[
              styles.feedbackBox,
              { backgroundColor: theme.colors.errorSoft },
            ]}
          >
            <Text style={{ color: theme.colors.error }}>{error}</Text>
          </View>
        )}
        {info && (
          <View
            style={[
              styles.feedbackBox,
              { backgroundColor: theme.colors.successSoft },
            ]}
          >
            <Text style={{ color: theme.colors.success }}>{info}</Text>
          </View>
        )}
        <AppButton
          title={
            mode === 'register'
              ? 'Create Account'
              : mode === 'recovery'
                ? 'Send Reset Email'
                : 'Sign In'
          }
          onPress={handleSubmit}
          loading={loading}
        />
        <View style={styles.authLinks}>
          {mode !== 'login' && (
            <AppButton
              title="Back to Sign In"
              variant="outline"
              onPress={() => onSwitchMode('login')}
            />
          )}
          {mode !== 'register' && (
            <AppButton
              title="Create New Account"
              variant="outline"
              onPress={() => onSwitchMode('register')}
            />
          )}
          {mode !== 'recovery' && (
            <AppButton
              title="Forgot Password?"
              variant="ghost"
              onPress={() => onSwitchMode('recovery')}
            />
          )}
        </View>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  splashRoot: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  splashTitle: { fontSize: 28, fontWeight: '800' },
  splashSubtitle: { fontSize: 15, textAlign: 'center' },
  heroHeader: { alignItems: 'center', paddingVertical: 8, gap: 8 },
  title: { fontSize: 24, fontWeight: '800', textAlign: 'center' },
  subtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  heading: { fontSize: 20, fontWeight: '800' },
  body: { fontSize: 14, lineHeight: 20 },
  featureList: { gap: 10 },
  featureItem: { padding: 12, borderRadius: 12, gap: 4 },
  featureTitle: { fontSize: 15, fontWeight: '700' },
  featureDesc: { fontSize: 13, lineHeight: 18 },
  disclosureItem: { fontSize: 14, lineHeight: 20 },
  fieldGroup: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  feedbackBox: { padding: 12, borderRadius: 10 },
  authLinks: { gap: 8, marginTop: 4 },
});
