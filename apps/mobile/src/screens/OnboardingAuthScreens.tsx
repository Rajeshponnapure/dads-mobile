import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import auth from '@react-native-firebase/auth';
import { AppButton, Card, ScreenContainer, StatusBadge, useTheme } from '../components/UI';

export function SplashScreen() {
  const theme = useTheme();
  return (
    <ScreenContainer scroll={false} style={{ justifyContent: 'center', alignItems: 'center', padding: 24 }}>
      <Text style={[styles.title, { color: theme.colors.primary }]}>Dad's Mobile</Text>
      <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
        Consent-based Android Voice & Remote Assistance
      </Text>
    </ScreenContainer>
  );
}

export function OnboardingScreen({ onContinue }: { onContinue: () => void }) {
  const theme = useTheme();
  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.title, { color: theme.colors.text }]}>Welcome to Dad's Mobile</Text>
        <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
          Connect with trusted family or contacts for real-time voice calls and consent-based screen assistance.
        </Text>
        <StatusBadge label="Voice, Screen Share & Control are independent" tone="success" />
        <Text style={[styles.body, { color: theme.colors.text }]}>
          • Accepting a voice call NEVER shares your screen or enables remote control.{'\n'}
          • Screen sharing requires your explicit approval and Android system consent every session.{'\n'}
          • Remote gestures require you to manually enable Accessibility in Settings plus per-session approval.{'\n'}
          • Protected apps (banking/DRM/FLAG_SECURE) are never bypassed.
        </Text>
        <AppButton title="Review Privacy & Continue" onPress={onContinue} />
      </Card>
    </ScreenContainer>
  );
}

export function PrivacyDisclosuresScreen({ onAccept }: { onAccept: () => void }) {
  const theme = useTheme();
  return (
    <ScreenContainer>
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>Privacy & Permission Disclosures</Text>
        <Text style={[styles.body, { color: theme.colors.textSecondary }]}>
          We only request permissions when you use a feature:{'\n\n'}
          • Microphone: Only during active voice calls.{'\n'}
          • Notifications: For incoming call alerts and active-session indicators.{'\n'}
          • Screen Capture (MediaProjection): Live transport only; frames are never recorded or stored.{'\n'}
          • AccessibilityService: Optional; executes only allowlisted gestures when you approve session control. Never reads passwords, keystrokes, or clipboard.
        </Text>
        <AppButton title="I Understand — Continue to Sign In" onPress={onAccept} />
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
        setInfo('If an account exists for that email, a password reset link has been sent.');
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
      <Card>
        <Text style={[styles.heading, { color: theme.colors.text }]}>
          {mode === 'register' ? 'Create Account' : mode === 'recovery' ? 'Recover Account' : 'Sign In'}
        </Text>
        <TextInput
          placeholder="Email address"
          placeholderTextColor={theme.colors.textSecondary}
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
        />
        {mode !== 'recovery' && (
          <TextInput
            placeholder="Password (min 8 characters)"
            placeholderTextColor={theme.colors.textSecondary}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            style={[styles.input, { color: theme.colors.text, borderColor: theme.colors.border }]}
          />
        )}
        {error && <Text style={{ color: theme.colors.error }}>{error}</Text>}
        {info && <Text style={{ color: theme.colors.success }}>{info}</Text>}
        <AppButton
          title={mode === 'register' ? 'Register' : mode === 'recovery' ? 'Send Reset Email' : 'Sign In'}
          onPress={handleSubmit}
          loading={loading}
        />
        <View style={{ gap: 8, marginTop: 8 }}>
          {mode !== 'login' && (
            <AppButton title="Back to Sign In" variant="outline" onPress={() => onSwitchMode('login')} />
          )}
          {mode !== 'register' && (
            <AppButton title="Create New Account" variant="outline" onPress={() => onSwitchMode('register')} />
          )}
          {mode !== 'recovery' && (
            <AppButton title="Forgot Password?" variant="outline" onPress={() => onSwitchMode('recovery')} />
          )}
        </View>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 26, fontWeight: '800' },
  subtitle: { fontSize: 15, marginTop: 8, textAlign: 'center' },
  heading: { fontSize: 20, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 20 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
});
