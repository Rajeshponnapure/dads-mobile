import React, { useState } from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import auth from '@react-native-firebase/auth';
import {
  APP_BRAND,
  AppButton,
  Avatar,
  Card,
  FadeSlideIn,
  FormField,
  ScreenContainer,
  StatusBadge,
  useTheme,
} from '../components/UI';
import { useAppStore } from '../state/useAppStore';

function sanitizeHandle(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

function translateAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Authentication failed';
  const code = (err as { code?: string })?.code ?? '';
  if (
    code === 'auth/email-already-in-use' ||
    raw.includes('email-already-in-use')
  ) {
    return 'This email is already registered. Switch to Sign In or use Reset Password.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    raw.includes('invalid-credential') ||
    raw.includes('wrong-password')
  ) {
    return 'Incorrect email or password. Please check both and try again.';
  }
  if (code === 'auth/invalid-email' || raw.includes('invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/weak-password' || raw.includes('weak-password')) {
    return 'Please choose a stronger password (at least 8 characters).';
  }
  if (
    code === 'auth/network-request-failed' ||
    raw.includes('network-request-failed')
  ) {
    return 'Network error. Check your internet connection and retry.';
  }
  if (code === 'auth/too-many-requests' || raw.includes('too-many-requests')) {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  return raw;
}

export function SplashScreen() {
  const theme = useTheme();
  return (
    <ScreenContainer scroll={false} style={styles.splashRoot}>
      <FadeSlideIn style={styles.splashCenter}>
        <Avatar name="DM" size={76} />
        <Text style={[styles.splashTitle, { color: theme.colors.text }]}>
          {APP_BRAND.name}
        </Text>
        <Text
          style={[styles.splashSubtitle, { color: theme.colors.textSecondary }]}
        >
          {APP_BRAND.tagline}
        </Text>
        <Text style={[styles.domainChip, { color: theme.colors.primary }]}>
          {APP_BRAND.domain}
        </Text>
      </FadeSlideIn>
    </ScreenContainer>
  );
}

export function OnboardingScreen({
  onContinue,
  onSkipToSignIn,
}: {
  onContinue: () => void;
  onSkipToSignIn?: () => void;
}) {
  const theme = useTheme();
  return (
    <ScreenContainer>
      <FadeSlideIn>
        <View style={styles.heroHeader}>
          <Avatar name="DM" size={64} />
          <Text style={[styles.title, { color: theme.colors.text }]}>
            {APP_BRAND.name}
          </Text>
          <Text
            style={[styles.subtitle, { color: theme.colors.textSecondary }]}
          >
            Simple, safe phone help for family — powered by {APP_BRAND.domain}.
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
                1. Private Voice & Video Calls
              </Text>
              <Text
                style={[
                  styles.featureDesc,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Talk clearly with trusted family contacts. Answering a call
                never shares your screen.
              </Text>
            </View>
            <View
              style={[
                styles.featureItem,
                { backgroundColor: theme.colors.surfaceVariant },
              ]}
            >
              <Text style={[styles.featureTitle, { color: theme.colors.text }]}>
                2. Consent-First Screen View
              </Text>
              <Text
                style={[
                  styles.featureDesc,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Requires your in-app approval and Android's system screen-share
                confirmation every time.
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
                Active only if you enable Accessibility in Settings and approve
                control for that session.
              </Text>
            </View>
          </View>
          <AppButton title="Review Privacy & Continue" onPress={onContinue} />
          {onSkipToSignIn ? (
            <AppButton
              title="Already registered? Sign In"
              variant="ghost"
              onPress={onSkipToSignIn}
            />
          ) : null}
        </Card>
      </FadeSlideIn>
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
      <FadeSlideIn>
        <Card>
          <Text style={[styles.heading, { color: theme.colors.text }]}>
            Privacy & Permissions
          </Text>
          <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
            {APP_BRAND.name} asks for permissions only when you choose to use
            each feature:
          </Text>
          <View style={styles.featureList}>
            <View
              style={[
                styles.featureItem,
                { backgroundColor: theme.colors.surfaceVariant },
              ]}
            >
              <Text style={[styles.featureTitle, { color: theme.colors.text }]}>
                Microphone & Camera
              </Text>
              <Text
                style={[
                  styles.featureDesc,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Active only while you are in an ongoing voice or video call.
              </Text>
            </View>
            <View
              style={[
                styles.featureItem,
                { backgroundColor: theme.colors.surfaceVariant },
              ]}
            >
              <Text style={[styles.featureTitle, { color: theme.colors.text }]}>
                Notifications & Full-Screen Alerts
              </Text>
              <Text
                style={[
                  styles.featureDesc,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Delivers incoming calls immediately and keeps a visible control
                bar while sharing.
              </Text>
            </View>
            <View
              style={[
                styles.featureItem,
                { backgroundColor: theme.colors.surfaceVariant },
              ]}
            >
              <Text style={[styles.featureTitle, { color: theme.colors.text }]}>
                Live Screen View & Accessibility
              </Text>
              <Text
                style={[
                  styles.featureDesc,
                  { color: theme.colors.textSecondary },
                ]}
              >
                Screen frames are streamed live and never recorded. Protected
                banking and OTP screens remain blocked by Android.
              </Text>
            </View>
          </View>
          <AppButton title="I Understand — Continue" onPress={onAccept} />
        </Card>
      </FadeSlideIn>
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
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [handleEditedManually, setHandleEditedManually] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [discoverable, setDiscoverable] = useState(true);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const switchMode = (next: 'login' | 'register' | 'recovery') => {
    setError(null);
    setInfo(null);
    onSwitchMode(next);
  };

  const handleFullNameChange = (text: string) => {
    setFullName(text);
    if (!handleEditedManually) {
      setUsername(sanitizeHandle(text));
    }
  };

  const handleUsernameChange = (text: string) => {
    setHandleEditedManually(true);
    setUsername(
      text
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 32),
    );
  };

  const handleSubmit = async () => {
    setError(null);
    setInfo(null);

    const trimmedEmail = email.trim();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!trimmedEmail || !emailPattern.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'recovery') {
      setLoading(true);
      try {
        await auth().sendPasswordResetEmail(trimmedEmail);
        setInfo(
          'If an account exists for that email, a password reset link has been sent to your inbox.',
        );
      } catch (e) {
        setError(translateAuthError(e));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'register') {
      const cleanName = fullName.trim();
      const cleanHandle = username.trim().toLowerCase();

      if (cleanName.length < 2 || cleanName.length > 60) {
        setError('Full Name must be between 2 and 60 characters.');
        return;
      }
      if (!/^[a-z0-9_]{3,32}$/.test(cleanHandle)) {
        setError(
          'Username must be 3–32 characters using lowercase letters, numbers, or underscores.',
        );
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match. Please check Confirm Password.');
        return;
      }
      if (!acceptedTerms) {
        setError(
          "Please accept Dad's Mobile privacy and consent rules before creating your account.",
        );
        return;
      }

      setLoading(true);
      const store = useAppStore.getState();
      store.setPendingSignupProfile({
        displayName: cleanName,
        publicHandle: cleanHandle,
        discoverable,
      });

      try {
        const cred = await auth().createUserWithEmailAndPassword(
          trimmedEmail,
          password,
        );
        await cred.user
          .updateProfile({ displayName: cleanName })
          .catch(() => undefined);
        onAuthSuccess();
      } catch (e) {
        store.setPendingSignupProfile(null);
        setError(translateAuthError(e));
      } finally {
        setLoading(false);
      }
      return;
    }

    // Login mode
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setLoading(true);
    try {
      await auth().signInWithEmailAndPassword(trimmedEmail, password);
      onAuthSuccess();
    } catch (e) {
      setError(translateAuthError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenContainer keyboardAvoiding>
      <FadeSlideIn>
        <View style={styles.heroHeader}>
          <Avatar name="DM" size={56} />
          <Text style={[styles.title, { color: theme.colors.text }]}>
            {APP_BRAND.name}
          </Text>
          <Text style={[styles.domainSub, { color: theme.colors.textMuted }]}>
            {APP_BRAND.domain}
          </Text>
        </View>

        {mode !== 'recovery' && (
          <View
            style={[
              styles.segmentedBar,
              {
                backgroundColor: theme.colors.surfaceVariant,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <TouchableOpacity
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === 'login' }}
              onPress={() => switchMode('login')}
              style={[
                styles.segmentItem,
                mode === 'login'
                  ? { backgroundColor: theme.colors.surface }
                  : undefined,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  {
                    color:
                      mode === 'login'
                        ? theme.colors.primary
                        : theme.colors.textSecondary,
                  },
                ]}
              >
                Sign In
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === 'register' }}
              onPress={() => switchMode('register')}
              style={[
                styles.segmentItem,
                mode === 'register'
                  ? { backgroundColor: theme.colors.surface }
                  : undefined,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  {
                    color:
                      mode === 'register'
                        ? theme.colors.primary
                        : theme.colors.textSecondary,
                  },
                ]}
              >
                Create Account
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <Card>
          <Text style={[styles.heading, { color: theme.colors.text }]}>
            {mode === 'register'
              ? 'Create your account'
              : mode === 'recovery'
                ? 'Reset password'
                : 'Welcome back'}
          </Text>
          <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
            {mode === 'register'
              ? 'Fill in your details so family members can recognize and reach you.'
              : mode === 'recovery'
                ? 'Enter your email address to receive a password reset link.'
                : "Sign in to access your trusted contacts and Dad's Mobile assistance."}
          </Text>

          {mode === 'register' && (
            <>
              <FormField
                label="Full Name *"
                placeholder="e.g. Rajesh or Dad"
                autoCapitalize="words"
                maxLength={60}
                value={fullName}
                onChangeText={handleFullNameChange}
                helperText="Shown on incoming calls and contact cards"
              />
              <FormField
                label="Username *"
                prefix="@"
                placeholder="e.g. dad_phone"
                autoCapitalize="none"
                maxLength={32}
                value={username}
                onChangeText={handleUsernameChange}
                helperText="3–32 characters: lowercase letters, numbers, underscores"
              />
            </>
          )}

          <FormField
            label="Email Address *"
            placeholder="name@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />

          {mode !== 'recovery' && (
            <FormField
              label="Password *"
              placeholder={
                mode === 'register'
                  ? 'Minimum 8 characters'
                  : 'Enter your password'
              }
              secureTextEntry
              showPasswordToggle
              value={password}
              onChangeText={setPassword}
              helperText={
                mode === 'register'
                  ? `${password.length}/8 minimum characters`
                  : undefined
              }
            />
          )}

          {mode === 'register' && (
            <>
              <FormField
                label="Confirm Password *"
                placeholder="Re-enter your password"
                secureTextEntry
                showPasswordToggle
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                errorText={
                  confirmPassword.length > 0 && confirmPassword !== password
                    ? 'Passwords do not match'
                    : null
                }
              />

              <View
                style={[styles.toggleRow, { borderColor: theme.colors.border }]}
              >
                <View style={styles.flex}>
                  <Text
                    style={[styles.toggleTitle, { color: theme.colors.text }]}
                  >
                    Allow Search Discovery
                  </Text>
                  <Text
                    style={[
                      styles.toggleHint,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    Let family find your @username in Find Users search
                  </Text>
                </View>
                <Switch value={discoverable} onValueChange={setDiscoverable} />
              </View>

              <View
                style={[styles.toggleRow, { borderColor: theme.colors.border }]}
              >
                <View style={styles.flex}>
                  <Text
                    style={[styles.toggleTitle, { color: theme.colors.text }]}
                  >
                    Consent & Privacy Rules *
                  </Text>
                  <Text
                    style={[
                      styles.toggleHint,
                      { color: theme.colors.textSecondary },
                    ]}
                  >
                    I agree to explicit per-session approval for screen sharing
                    and touch help
                  </Text>
                </View>
                <Switch
                  value={acceptedTerms}
                  onValueChange={setAcceptedTerms}
                />
              </View>
            </>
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
                  ? 'Send Reset Link'
                  : 'Sign In'
            }
            onPress={handleSubmit}
            loading={loading}
          />

          <View style={styles.authLinks}>
            {mode === 'login' && (
              <AppButton
                title="Forgot Password?"
                variant="ghost"
                compact
                onPress={() => switchMode('recovery')}
              />
            )}
            {mode === 'recovery' && (
              <AppButton
                title="Back to Sign In"
                variant="outline"
                onPress={() => switchMode('login')}
              />
            )}
          </View>
        </Card>
      </FadeSlideIn>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  splashRoot: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  splashCenter: {
    alignItems: 'center',
    gap: 12,
  },
  splashTitle: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  splashSubtitle: { fontSize: 15, textAlign: 'center', lineHeight: 22 },
  domainChip: { fontSize: 13, fontWeight: '600', marginTop: 4 },
  heroHeader: { alignItems: 'center', paddingVertical: 8, gap: 6 },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  domainSub: { fontSize: 12, fontWeight: '500' },
  subtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  segmentedBar: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    marginBottom: 12,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentText: { fontSize: 14, fontWeight: '700' },
  heading: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  body: { fontSize: 14, lineHeight: 20 },
  featureList: { gap: 10 },
  featureItem: { padding: 14, borderRadius: 14, gap: 4 },
  featureTitle: { fontSize: 15, fontWeight: '700' },
  featureDesc: { fontSize: 13, lineHeight: 19 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  toggleTitle: { fontSize: 14, fontWeight: '600' },
  toggleHint: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  feedbackBox: { padding: 12, borderRadius: 12 },
  authLinks: { alignItems: 'center', marginTop: 2 },
});
