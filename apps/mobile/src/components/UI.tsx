import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type KeyboardTypeOptions,
  type ReturnKeyTypeOptions,
  type ViewStyle,
} from 'react-native';
import { useAppStore } from '../state/useAppStore';
import { DarkTheme, LightTheme, type AppTheme } from '../theme/theme';

export const APP_BRAND = {
  name: "Dad's Mobile",
  domain: 'dads-mobile.onrender.com',
  supportEmail: 'support@dadsmobile.app',
  tagline: 'Private voice, live screen help & consent-first touch guidance',
  version: '1.0.0',
};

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

export type MinimalIconName =
  | 'home'
  | 'pair'
  | 'history'
  | 'settings'
  | 'search'
  | 'eye'
  | 'eyeOff'
  | 'phone'
  | 'video'
  | 'shield'
  | 'check'
  | 'close'
  | 'back';

/**
 * Pure-RN geometric icons that render crisply across all Android OEM fonts.
 */
export function MinimalIcon({
  name,
  color,
  size = 18,
}: {
  name: MinimalIconName;
  color: string;
  size?: number;
}) {
  if (name === 'eye' || name === 'eyeOff') {
    return (
      <View style={[styles.iconBox, { width: size + 4, height: size }]}>
        <View
          style={[
            styles.eyeOuter,
            {
              width: size,
              height: Math.round(size * 0.62),
              borderColor: color,
            },
          ]}
        >
          <View
            style={[
              styles.eyePupil,
              {
                width: Math.max(5, Math.round(size * 0.28)),
                height: Math.max(5, Math.round(size * 0.28)),
                backgroundColor: color,
              },
            ]}
          />
        </View>
        {name === 'eyeOff' && (
          <View
            style={[
              styles.eyeSlash,
              { width: size + 2, backgroundColor: color },
            ]}
          />
        )}
      </View>
    );
  }

  if (name === 'search') {
    const circleSize = Math.round(size * 0.66);
    return (
      <View style={[styles.iconBox, { width: size, height: size }]}>
        <View
          style={[
            styles.searchCircle,
            {
              width: circleSize,
              height: circleSize,
              borderRadius: circleSize / 2,
              borderColor: color,
            },
          ]}
        />
        <View style={[styles.searchHandle, { backgroundColor: color }]} />
      </View>
    );
  }

  if (name === 'home') {
    return (
      <View style={[styles.iconBox, { width: size, height: size }]}>
        <View
          style={[
            styles.homeRoof,
            {
              borderLeftWidth: size * 0.42,
              borderRightWidth: size * 0.42,
              borderBottomWidth: size * 0.36,
              borderBottomColor: color,
            },
          ]}
        />
        <View
          style={[
            styles.homeBody,
            {
              width: Math.round(size * 0.62),
              height: Math.round(size * 0.44),
              borderColor: color,
            },
          ]}
        />
      </View>
    );
  }

  if (name === 'pair') {
    const dotSize = Math.round(size * 0.36);
    return (
      <View style={[styles.pairBox, { width: size, height: size }]}>
        <View
          style={[
            styles.pairCircle,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              borderColor: color,
            },
          ]}
        />
        <View style={[styles.pairLink, { backgroundColor: color }]} />
        <View
          style={[
            styles.pairCircle,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              borderColor: color,
            },
          ]}
        />
      </View>
    );
  }

  if (name === 'history') {
    return (
      <View
        style={[
          styles.clockOuter,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: color,
          },
        ]}
      >
        <View style={[styles.clockHandV, { backgroundColor: color }]} />
        <View style={[styles.clockHandH, { backgroundColor: color }]} />
      </View>
    );
  }

  if (name === 'settings') {
    const inner = Math.round(size * 0.36);
    return (
      <View
        style={[
          styles.gearOuter,
          {
            width: size,
            height: size,
            borderRadius: Math.round(size * 0.34),
            borderColor: color,
          },
        ]}
      >
        <View
          style={[
            styles.gearInner,
            {
              width: inner,
              height: inner,
              borderRadius: inner / 2,
              borderColor: color,
            },
          ]}
        />
      </View>
    );
  }

  if (name === 'back') {
    return (
      <View style={[styles.iconBox, { width: size, height: size }]}>
        <View style={[styles.chevronLeft, { borderColor: color }]} />
      </View>
    );
  }

  if (name === 'check') {
    return (
      <View style={[styles.iconBox, { width: size, height: size }]}>
        <View style={[styles.checkMark, { borderColor: color }]} />
      </View>
    );
  }

  if (name === 'close') {
    return (
      <View style={[styles.iconBox, { width: size, height: size }]}>
        <View style={[styles.closeA, { backgroundColor: color }]} />
        <View style={[styles.closeB, { backgroundColor: color }]} />
      </View>
    );
  }

  if (name === 'shield') {
    return (
      <View
        style={[
          styles.shieldBox,
          {
            width: Math.round(size * 0.78),
            height: Math.round(size * 0.9),
            borderColor: color,
          },
        ]}
      />
    );
  }

  if (name === 'video') {
    return (
      <View style={[styles.pairBox, { width: size + 2, height: size }]}>
        <View
          style={[
            styles.camBody,
            {
              width: Math.round(size * 0.62),
              height: Math.round(size * 0.56),
              borderColor: color,
            },
          ]}
        />
        <View
          style={[
            styles.camLens,
            {
              borderRightWidth: Math.round(size * 0.32),
              borderTopWidth: Math.round(size * 0.22),
              borderBottomWidth: Math.round(size * 0.22),
              borderRightColor: color,
            },
          ]}
        />
      </View>
    );
  }

  // phone
  return (
    <View style={[styles.iconBox, { width: size, height: size }]}>
      <View
        style={[
          styles.phoneHandset,
          {
            width: Math.round(size * 0.68),
            height: Math.round(size * 0.68),
            borderColor: color,
          },
        ]}
      />
    </View>
  );
}

/**
 * Smooth entrance motion for screens and cards.
 */
export function FadeSlideIn({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  style?: ViewStyle;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 210,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 220,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [delay, opacity, translateY]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Breathing halo motion for ringing calls and active streams.
 */
export function PulseHalo({
  active,
  color,
  size = 96,
  children,
}: {
  active: boolean;
  color: string;
  size?: number;
  children: React.ReactNode;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const ringOpacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    if (!active) {
      scale.setValue(1);
      ringOpacity.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(scale, {
            toValue: 1.28,
            duration: 1100,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(scale, {
            toValue: 1,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(ringOpacity, {
            toValue: 0.08,
            duration: 1100,
            useNativeDriver: true,
          }),
          Animated.timing(ringOpacity, {
            toValue: 0.45,
            duration: 900,
            useNativeDriver: true,
          }),
        ]),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, ringOpacity, scale]);

  return (
    <View style={[styles.pulseWrap, { width: size + 24, height: size + 24 }]}>
      {active && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulseRing,
            {
              width: size + 16,
              height: size + 16,
              borderRadius: (size + 16) / 2,
              backgroundColor: color,
              opacity: ringOpacity,
              transform: [{ scale }],
            },
          ]}
        />
      )}
      {children}
    </View>
  );
}

export function ScreenContainer({
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  keyboardAvoiding = false,
  style,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  keyboardAvoiding?: boolean;
  style?: ViewStyle;
}) {
  const theme = useTheme();
  const body = scroll ? (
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
  );

  return (
    <View
      style={[styles.root, { backgroundColor: theme.colors.background }, style]}
    >
      {keyboardAvoiding ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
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

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
        {title}
      </Text>
      {actionLabel && onAction ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={onAction}
          hitSlop={8}
        >
          <Text style={[styles.sectionAction, { color: theme.colors.primary }]}>
            {actionLabel}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const theme = useTheme();
  const initial = (name.trim()[0] ?? 'D').toUpperCase();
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
  flex = false,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'outline' | 'ghost' | 'tonal';
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  flex?: boolean;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const bg =
    variant === 'danger'
      ? theme.colors.error
      : variant === 'secondary'
        ? theme.colors.secondary
        : variant === 'tonal'
          ? theme.colors.primarySoft
          : variant === 'outline' || variant === 'ghost'
            ? 'transparent'
            : theme.colors.primary;
  const fg =
    variant === 'outline' || variant === 'ghost' || variant === 'tonal'
      ? theme.colors.primary
      : variant === 'danger'
        ? theme.colors.onError
        : theme.colors.onPrimary;

  const animateTo = (val: number) => {
    Animated.spring(scale, {
      toValue: val,
      speed: 28,
      bounciness: 4,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View
      style={[flex ? styles.flex : undefined, { transform: [{ scale }] }]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        disabled={disabled || loading}
        onPressIn={() => animateTo(0.97)}
        onPressOut={() => animateTo(1)}
        onPress={onPress}
        style={({ pressed }) => [
          styles.button,
          compact ? styles.buttonCompact : undefined,
          variant === 'outline'
            ? { borderColor: theme.colors.border, borderWidth: 1 }
            : undefined,
          disabled ? styles.buttonDisabled : undefined,
          pressed ? styles.buttonPressed : undefined,
          {
            backgroundColor: bg,
            borderRadius: theme.radius.sm,
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator color={fg} size="small" />
        ) : (
          <Text
            style={[
              styles.buttonText,
              compact ? styles.buttonTextCompact : undefined,
              { color: fg },
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

/**
 * Minimalist text input with focus ring, validation feedback, optional prefix,
 * and optional built-in password visibility toggle ("Show / Hide").
 */
export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  prefix,
  secureTextEntry = false,
  showPasswordToggle = false,
  helperText,
  errorText,
  autoCapitalize = 'none',
  autoCorrect = false,
  keyboardType,
  maxLength,
  returnKeyType,
  onSubmitEditing,
}: {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  prefix?: string;
  secureTextEntry?: boolean;
  showPasswordToggle?: boolean;
  helperText?: string;
  errorText?: string | null;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  keyboardType?: KeyboardTypeOptions;
  maxLength?: number;
  returnKeyType?: ReturnKeyTypeOptions;
  onSubmitEditing?: () => void;
}) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);

  const isSecure = secureTextEntry && !passwordVisible;
  const borderColor = errorText
    ? theme.colors.error
    : focused
      ? theme.colors.primary
      : theme.colors.border;

  return (
    <View style={styles.fieldGroup}>
      {label ? (
        <Text
          style={[styles.fieldLabel, { color: theme.colors.textSecondary }]}
        >
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputShell,
          {
            borderColor,
            backgroundColor: theme.colors.background,
            borderRadius: theme.radius.sm,
          },
        ]}
      >
        {prefix ? (
          <Text style={[styles.inputPrefix, { color: theme.colors.textMuted }]}>
            {prefix}
          </Text>
        ) : null}
        <TextInput
          placeholder={placeholder}
          placeholderTextColor={theme.colors.textMuted}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          keyboardType={keyboardType}
          maxLength={maxLength}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          secureTextEntry={isSecure}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.inputInner, { color: theme.colors.text }]}
        />
        {showPasswordToggle ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={
              passwordVisible ? 'Hide password' : 'Show password'
            }
            onPress={() => setPasswordVisible(prev => !prev)}
            style={styles.visibilityBtn}
            hitSlop={6}
          >
            <MinimalIcon
              name={passwordVisible ? 'eyeOff' : 'eye'}
              color={
                passwordVisible ? theme.colors.primary : theme.colors.textMuted
              }
              size={18}
            />
            <Text
              style={[
                styles.visibilityText,
                {
                  color: passwordVisible
                    ? theme.colors.primary
                    : theme.colors.textMuted,
                },
              ]}
            >
              {passwordVisible ? 'Hide' : 'Show'}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {errorText ? (
        <Text style={[styles.fieldError, { color: theme.colors.error }]}>
          {errorText}
        </Text>
      ) : helperText ? (
        <Text style={[styles.fieldHelper, { color: theme.colors.textMuted }]}>
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Clean minimalist search bar with instant clear button.
 */
export function SearchBar({
  value,
  onChangeText,
  placeholder = 'Search...',
  onSubmit,
  onClear,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  onSubmit?: () => void;
  onClear?: () => void;
}) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View
      style={[
        styles.searchShell,
        {
          backgroundColor: theme.colors.background,
          borderColor: focused ? theme.colors.primary : theme.colors.border,
          borderRadius: theme.radius.full,
        },
      ]}
    >
      <MinimalIcon name="search" color={theme.colors.textMuted} size={16} />
      <TextInput
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.searchInput, { color: theme.colors.text }]}
      />
      {value.length > 0 ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => {
            onChangeText('');
            onClear?.();
          }}
          style={[
            styles.searchClear,
            { backgroundColor: theme.colors.surfaceVariant },
          ]}
          hitSlop={6}
        >
          <MinimalIcon
            name="close"
            color={theme.colors.textSecondary}
            size={10}
          />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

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

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: bg, borderRadius: theme.radius.full },
      ]}
    >
      <View style={[styles.badgeDot, { backgroundColor: fg }]} />
      <Text style={[styles.badgeText, { color: fg }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

/**
 * Persistent top safety bar whenever voice, screen sharing, or remote control is active.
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
    .join(' · ');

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
          LIVE · {activeList}
        </Text>
        <TouchableOpacity onPress={onOpenCall} hitSlop={8}>
          <Text style={[styles.safetyLink, { color: theme.colors.primary }]}>
            Return to View →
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
  scrollContent: { padding: 16, paddingBottom: 32, gap: 14 },
  card: {
    borderWidth: 1,
    gap: 12,
    elevation: 1,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  sectionAction: { fontSize: 13, fontWeight: '600' },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontWeight: '700' },
  button: {
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonCompact: {
    minHeight: 38,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  buttonDisabled: { opacity: 0.48 },
  buttonPressed: { opacity: 0.9 },
  buttonText: { fontSize: 15, fontWeight: '600', letterSpacing: -0.1 },
  buttonTextCompact: { fontSize: 13, fontWeight: '600' },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  inputPrefix: { fontSize: 15, fontWeight: '600', marginRight: 4 },
  inputInner: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 11,
  },
  visibilityBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingLeft: 10,
    minHeight: 40,
    justifyContent: 'flex-end',
  },
  visibilityText: { fontSize: 12, fontWeight: '600' },
  fieldError: { fontSize: 12, fontWeight: '500' },
  fieldHelper: { fontSize: 12 },
  searchShell: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    minHeight: 44,
    paddingHorizontal: 14,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 8,
  },
  searchClear: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 6,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  safetyBanner: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  safetyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  safetyTitle: { fontSize: 13, fontWeight: '700' },
  safetyLink: { fontSize: 13, fontWeight: '600' },
  safetyActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  safetyChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  safetyChipText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  pulseWrap: { alignItems: 'center', justifyContent: 'center' },
  pulseRing: { position: 'absolute' },

  // Pure-RN minimalist geometric icons
  iconBox: { alignItems: 'center', justifyContent: 'center' },
  eyeOuter: {
    borderWidth: 1.75,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyePupil: { borderRadius: 99 },
  eyeSlash: {
    position: 'absolute',
    height: 1.75,
    borderRadius: 1,
    transform: [{ rotate: '-28deg' }],
  },
  searchCircle: {
    borderWidth: 1.75,
    position: 'absolute',
    top: 1,
    left: 1,
  },
  searchHandle: {
    width: 6,
    height: 2,
    borderRadius: 1,
    position: 'absolute',
    bottom: 2,
    right: 1,
    transform: [{ rotate: '45deg' }],
  },
  homeRoof: {
    width: 0,
    height: 0,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginBottom: -1,
  },
  homeBody: {
    borderWidth: 1.75,
    borderTopWidth: 0,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  pairBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pairCircle: { borderWidth: 1.75 },
  pairLink: { width: 4, height: 1.75, marginHorizontal: -1 },
  clockOuter: {
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockHandV: { width: 1.75, height: 5, marginBottom: 1 },
  clockHandH: {
    width: 4,
    height: 1.75,
    position: 'absolute',
    right: 4,
    bottom: 7,
  },
  gearOuter: {
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gearInner: { borderWidth: 1.75 },
  chevronLeft: {
    width: 9,
    height: 9,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    transform: [{ rotate: '45deg' }],
    marginLeft: 3,
  },
  checkMark: {
    width: 10,
    height: 5,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    transform: [{ rotate: '-45deg' }],
    marginTop: -2,
  },
  closeA: {
    position: 'absolute',
    width: 11,
    height: 1.75,
    borderRadius: 1,
    transform: [{ rotate: '45deg' }],
  },
  closeB: {
    position: 'absolute',
    width: 11,
    height: 1.75,
    borderRadius: 1,
    transform: [{ rotate: '-45deg' }],
  },
  shieldBox: {
    borderWidth: 1.75,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
  },
  camBody: { borderWidth: 1.75, borderRadius: 3 },
  camLens: {
    width: 0,
    height: 0,
    marginLeft: 1,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  phoneHandset: {
    borderLeftWidth: 2.2,
    borderBottomWidth: 2.2,
    borderRadius: 6,
    transform: [{ rotate: '12deg' }],
  },
});
