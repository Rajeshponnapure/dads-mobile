import React from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from 'react-native';
import { useAppStore } from '../state/useAppStore';
import { DarkTheme, LightTheme, type AppTheme } from '../theme/theme';

export function useTheme(): AppTheme {
  const isDark = useAppStore(s => s.isDarkTheme);
  return isDark ? DarkTheme : LightTheme;
}

export function formatReadableDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function ScreenContainer({
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  style,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  style?: ViewStyle;
}) {
  const theme = useTheme();
  return (
    <View
      style={[styles.root, { backgroundColor: theme.colors.background }, style]}
    >
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={theme.colors.primary}
              />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      ) : (
        <View style={styles.flex}>{children}</View>
      )}
    </View>
  );
}

export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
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
          shadowColor: theme.colors.shadow,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const theme = useTheme();
  const initial = (name.trim()[0] ?? '?').toUpperCase();
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: theme.colors.primarySoft,
        },
      ]}
    >
      <Text
        style={[
          styles.avatarText,
          { color: theme.colors.primary, fontSize: Math.round(size * 0.42) },
        ]}
      >
        {initial}
      </Text>
    </View>
  );
}

export function AppButton({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  compact = false,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'outline' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const bg =
    variant === 'danger'
      ? theme.colors.error
      : variant === 'secondary'
        ? theme.colors.secondary
        : variant === 'outline' || variant === 'ghost'
          ? 'transparent'
          : theme.colors.primary;
  const fg =
    variant === 'outline' || variant === 'ghost'
      ? theme.colors.primary
      : variant === 'danger'
        ? theme.colors.onError
        : theme.colors.onPrimary;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      disabled={disabled || loading}
      activeOpacity={0.78}
      onPress={onPress}
      style={[
        styles.button,
        compact ? styles.buttonCompact : undefined,
        variant === 'outline'
          ? { borderColor: theme.colors.border, borderWidth: 1.5 }
          : undefined,
        disabled ? styles.buttonDisabled : undefined,
        {
          backgroundColor: bg,
          borderRadius: theme.radius.sm,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            compact ? styles.buttonTextCompact : undefined,
            { color: fg },
          ]}
        >
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
}

/**
 * Section 13.1: Non-color-only status indicator badge (symbol + label + soft tinted background).
 */
export function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone: 'success' | 'warning' | 'error' | 'neutral';
}) {
  const theme = useTheme();
  const fg =
    tone === 'success'
      ? theme.colors.success
      : tone === 'warning'
        ? theme.colors.warning
        : tone === 'error'
          ? theme.colors.error
          : theme.colors.textSecondary;
  const bg =
    tone === 'success'
      ? theme.colors.successSoft
      : tone === 'warning'
        ? theme.colors.warningSoft
        : tone === 'error'
          ? theme.colors.errorSoft
          : theme.colors.surfaceVariant;
  const symbol =
    tone === 'success'
      ? '● '
      : tone === 'warning'
        ? '▲ '
        : tone === 'error'
          ? '✕ '
          : '○ ';

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: bg, borderRadius: theme.radius.full },
      ]}
    >
      <Text style={[styles.badgeText, { color: fg }]} numberOfLines={2}>
        {symbol}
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
  onOpenCall,
}: {
  onStopSharing: () => void;
  onDisableControl: () => void;
  onEndCall: () => void;
  onOpenCall: () => void;
}) {
  const theme = useTheme();
  const activeCall = useAppStore(s => s.activeCall);
  const activeSession = useAppStore(s => s.activeSession);

  const voiceActive = Boolean(activeCall && activeCall.endedAt === null);
  const screenActive = Boolean(
    activeSession?.activeCapabilities.includes('screen_share'),
  );
  const controlActive = Boolean(
    activeSession?.activeCapabilities.includes('remote_control'),
  );

  if (!voiceActive && !screenActive && !controlActive) {
    return null;
  }

  const activeList = [
    voiceActive ? 'Voice' : null,
    screenActive ? 'Screen Share' : null,
    controlActive ? 'Remote Control' : null,
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <View
      style={[
        styles.safetyBanner,
        {
          backgroundColor: theme.colors.errorSoft,
          borderColor: theme.colors.error,
        },
      ]}
    >
      <View style={styles.safetyTopRow}>
        <Text style={[styles.safetyTitle, { color: theme.colors.error }]}>
          LIVE: {activeList}
        </Text>
        <TouchableOpacity onPress={onOpenCall}>
          <Text style={[styles.safetyLink, { color: theme.colors.primary }]}>
            Open View →
          </Text>
        </TouchableOpacity>
      </View>
      <View style={styles.safetyActions}>
        {controlActive && (
          <TouchableOpacity
            onPress={onDisableControl}
            style={[styles.safetyChip, { backgroundColor: theme.colors.error }]}
          >
            <Text style={styles.safetyChipText}>Disable Control</Text>
          </TouchableOpacity>
        )}
        {screenActive && (
          <TouchableOpacity
            onPress={onStopSharing}
            style={[
              styles.safetyChip,
              { backgroundColor: theme.colors.warning },
            ]}
          >
            <Text style={styles.safetyChipText}>Stop Sharing</Text>
          </TouchableOpacity>
        )}
        {voiceActive && (
          <TouchableOpacity
            onPress={onEndCall}
            style={[styles.safetyChip, { backgroundColor: theme.colors.error }]}
          >
            <Text style={styles.safetyChipText}>End Call</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 28, gap: 14 },
  card: {
    borderWidth: 1,
    gap: 10,
    elevation: 2,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontWeight: '800' },
  button: {
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonCompact: {
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  buttonTextCompact: { fontSize: 13 },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  badgeText: { fontSize: 12, fontWeight: '700' },
  safetyBanner: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
    gap: 8,
  },
  safetyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  safetyTitle: { fontSize: 13, fontWeight: '800' },
  safetyLink: { fontSize: 13, fontWeight: '700' },
  safetyActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  safetyChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  safetyChipText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
