export interface AppTheme {
  isDark: boolean;
  colors: {
    background: string;
    surface: string;
    surfaceVariant: string;
    primary: string;
    onPrimary: string;
    secondary: string;
    error: string;
    onError: string;
    warning: string;
    success: string;
    text: string;
    textSecondary: string;
    border: string;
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
    background: '#F7F9FC',
    surface: '#FFFFFF',
    surfaceVariant: '#E9EEF6',
    primary: '#1A56DB',
    onPrimary: '#FFFFFF',
    secondary: '#0F766E',
    error: '#DC2626',
    onError: '#FFFFFF',
    warning: '#D97706',
    success: '#15803D',
    text: '#111827',
    textSecondary: '#4B5563',
    border: '#D1D5DB',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 8, md: 12, lg: 16, full: 999 },
};

export const DarkTheme: AppTheme = {
  isDark: true,
  colors: {
    background: '#0F172A',
    surface: '#1E293B',
    surfaceVariant: '#334155',
    primary: '#60A5FA',
    onPrimary: '#0F172A',
    secondary: '#2DD4BF',
    error: '#F87171',
    onError: '#111827',
    warning: '#FBBF24',
    success: '#4ADE80',
    text: '#F8FAFC',
    textSecondary: '#CBD5E1',
    border: '#475569',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 8, md: 12, lg: 16, full: 999 },
};
