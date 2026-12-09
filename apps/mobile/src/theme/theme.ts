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
    background: '#F3F6FB',
    surface: '#FFFFFF',
    surfaceVariant: '#E8EEF7',
    primary: '#2563EB',
    primarySoft: '#DBEAFE',
    onPrimary: '#FFFFFF',
    secondary: '#0D9488',
    secondarySoft: '#CCFBF1',
    error: '#DC2626',
    errorSoft: '#FEE2E2',
    onError: '#FFFFFF',
    warning: '#D97706',
    warningSoft: '#FEF3C7',
    success: '#16A34A',
    successSoft: '#DCFCE7',
    text: '#0F172A',
    textSecondary: '#475569',
    border: '#E2E8F0',
    shadow: '#0F172A',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 10, md: 16, lg: 22, full: 999 },
};

export const DarkTheme: AppTheme = {
  isDark: true,
  colors: {
    background: '#0B1120',
    surface: '#151F32',
    surfaceVariant: '#1E293B',
    primary: '#60A5FA',
    primarySoft: '#1E3A5F',
    onPrimary: '#0B1120',
    secondary: '#2DD4BF',
    secondarySoft: '#134E4A',
    error: '#F87171',
    errorSoft: '#450A0A',
    onError: '#0B1120',
    warning: '#FBBF24',
    warningSoft: '#451A03',
    success: '#4ADE80',
    successSoft: '#052E16',
    text: '#F8FAFC',
    textSecondary: '#94A3B8',
    border: '#273549',
    shadow: '#000000',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 10, md: 16, lg: 22, full: 999 },
};
