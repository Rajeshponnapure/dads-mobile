export interface AppTheme {
  isDark: boolean;
  colors: {
    background: string;
    surface: string;
    surfaceVariant: string;
    primary: string;
    primarySoft: string;
    onPrimary: string;
    secondary: string;
    secondarySoft: string;
    error: string;
    errorSoft: string;
    onError: string;
    warning: string;
    warningSoft: string;
    success: string;
    successSoft: string;
    text: string;
    textSecondary: string;
    textMuted: string;
    border: string;
    shadow: string;
  };
  spacing: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
  };
  radius: {
    sm: number;
    md: number;
    lg: number;
    full: number;
  };
}

export const LightTheme: AppTheme = {
  isDark: false,
  colors: {
    background: '#F6F8FC',
    surface: '#FFFFFF',
    surfaceVariant: '#EEF2F8',
    primary: '#2563EB',
    primarySoft: '#EFF6FF',
    onPrimary: '#FFFFFF',
    secondary: '#0F766E',
    secondarySoft: '#F0FDFA',
    error: '#DC2626',
    errorSoft: '#FEF2F2',
    onError: '#FFFFFF',
    warning: '#D97706',
    warningSoft: '#FFFBEB',
    success: '#15803D',
    successSoft: '#F0FDF4',
    text: '#0F172A',
    textSecondary: '#475569',
    textMuted: '#64748B',
    border: '#E2E8F0',
    shadow: '#0F172A',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 12, md: 18, lg: 24, full: 999 },
};

export const DarkTheme: AppTheme = {
  isDark: true,
  colors: {
    background: '#080D18',
    surface: '#111827',
    surfaceVariant: '#1B2538',
    primary: '#60A5FA',
    primarySoft: '#172554',
    onPrimary: '#080D18',
    secondary: '#2DD4BF',
    secondarySoft: '#113836',
    error: '#F87171',
    errorSoft: '#3B1115',
    onError: '#080D18',
    warning: '#FBBF24',
    warningSoft: '#3A2307',
    success: '#4ADE80',
    successSoft: '#0B301B',
    text: '#F8FAFC',
    textSecondary: '#94A3B8',
    textMuted: '#64748B',
    border: '#1F2937',
    shadow: '#000000',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 12, md: 18, lg: 24, full: 999 },
};
