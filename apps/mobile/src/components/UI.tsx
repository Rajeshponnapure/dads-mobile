import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppStore } from '../state/useAppStore';
import { DarkTheme, LightTheme, type AppTheme } from '../theme/theme';

export function useTheme(): AppTheme {
  const isDark = useAppStore((s) => s.isDarkTheme);
  return isDark ? DarkTheme : LightTheme;
}

export function ScreenContainer({
  children,
  scroll = true,
  style,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  style?: ViewStyle;
}) {
  const theme = useTheme();
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.colors.background }, style]}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={styles.flex}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.md,
          padding: theme.spacing.md,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'outline';
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const bg =
    variant === 'danger'
      ? theme.colors.error
      : variant === 'secondary'
        ? theme.colors.secondary
        : variant === 'outline'
          ? 'transparent'
          : theme.colors.primary;
  const fg =
    variant === 'outline'
      ? theme.colors.primary
      : variant === 'danger'
        ? theme.colors.onError
        : theme.colors.onPrimary;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.button,
        {
          backgroundColor: bg,
          borderColor: variant === 'outline' ? theme.colors.primary : 'transparent',
          borderWidth: variant === 'outline' ? 1.5 : 0,
          borderRadius: theme.radius.sm,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
      )}
    </TouchableOpacity>
  );
}

/**
 * Section 13.1: Non-color-only status indicator badge (label + icon/prefix + color).
 */
export function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone: 'success' | 'warning' | 'error' | 'neutral';
}) {
  const theme = useTheme();
  const color =
    tone === 'success'
      ? theme.colors.success
      : tone === 'warning'
        ? theme.colors.warning
        : tone === 'error'
          ? theme.colors.error
          : theme.colors.textSecondary;
  const prefix =
    tone === 'success' ? '[OK] ' : tone === 'warning' ? '[WARN] ' : tone === 'error' ? '[OFF] ' : '[INFO] ';

  return (
    <View style={[styles.badge, { borderColor: color, borderRadius: theme.radius.full }]}>
      <Text style={[styles.badgeText, { color }]}>
        {prefix}
        {label}
      </Text>
    </View>
  );
}

/**
 * Section 13.1: Persistent safety banner showing active capabilities & one-tap Stop/Disable/End controls.
 */
export function SafetyBanner({
  onStopSharing,
  onDisableControl,
  onEndCall,
}: {
  onStopSharing: () => void;
  onDisableControl: () => void;
  onEndCall: () => void;
}) {
  const theme = useTheme();
  const activeCall = useAppStore((s) => s.activeCall);
  const activeSession = useAppStore((s) => s.activeSession);

  const voiceActive = Boolean(activeCall && activeCall.endedAt === null);
  const screenActive = Boolean(activeSession?.activeCapabilities.includes('screen_share'));
  const controlActive = Boolean(activeSession?.activeCapabilities.includes('remote_control'));

  if (!voiceActive && !screenActive && !controlActive) {
    return null;
  }

  return (
    <View style={[styles.safetyBanner, { backgroundColor: theme.colors.surfaceVariant, borderColor: theme.colors.error }]}>
      <Text style={[styles.safetyTitle, { color: theme.colors.text }]}>
        Active: {[voiceActive ? 'Voice' : null, screenActive ? 'Screen Share' : null, controlActive ? 'Remote Control' : null].filter(Boolean).join(' • ')}
      </Text>
      <View style={styles.safetyActions}>
        {controlActive && (
          <TouchableOpacity onPress={onDisableControl} style={[styles.safetyChip, { backgroundColor: theme.colors.error }]}>
            <Text style={styles.safetyChipText}>Disable Control</Text>
          </TouchableOpacity>
        )}
        {screenActive && (
          <TouchableOpacity onPress={onStopSharing} style={[styles.safetyChip, { backgroundColor: theme.colors.warning }]}>
            <Text style={styles.safetyChipText}>Stop Sharing</Text>
          </TouchableOpacity>
        )}
        {voiceActive && (
          <TouchableOpacity onPress={onEndCall} style={[styles.safetyChip, { backgroundColor: theme.colors.error }]}>
            <Text style={styles.safetyChipText}>End Call</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: { padding: 16, gap: 12 },
  card: { borderWidth: 1, gap: 8 },
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 15, fontWeight: '600' },
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 12, fontWeight: '700' },
  safetyBanner: {
    padding: 12,
    borderBottomWidth: 2,
    gap: 8,
  },
  safetyTitle: { fontSize: 13, fontWeight: '700' },
  safetyActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  safetyChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  safetyChipText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
