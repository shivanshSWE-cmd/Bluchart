export type ThemeMode = 'dark' | 'light';

export interface BluchartColors {
  bg: {
    primary: string;
    elevated: string;
    surface: string;
  };
  accent: {
    primary: string;
    secondary: string;
  };
  status: {
    warning: string;
    danger: string;
  };
  text: {
    primary: string;
    secondary: string;
    muted: string;
  };
  border: {
    subtle: string;
  };
}

export const DARK_COLORS: BluchartColors = {
  bg: {
    primary: '#000000',
    elevated: '#0D1117',
    surface: '#161B22',
  },
  accent: {
    primary: '#00E676',
    secondary: '#38BDF8',
  },
  status: {
    warning: '#F59E0B',
    danger: '#EF4444',
  },
  text: {
    primary: '#F8FAFC',
    secondary: '#94A3B8',
    muted: '#64748B',
  },
  border: {
    subtle: 'rgba(255,255,255,0.08)',
  },
};

export const LIGHT_COLORS: BluchartColors = {
  bg: {
    primary: '#F4F6FC',
    elevated: '#FFFFFF',
    surface: '#E2E8F0',
  },
  accent: {
    primary: '#00A854',
    secondary: '#0284C7',
  },
  status: {
    warning: '#D97706',
    danger: '#DC2626',
  },
  text: {
    primary: '#0F172A',
    secondary: '#475569',
    muted: '#64748B',
  },
  border: {
    subtle: 'rgba(15,23,42,0.08)',
  },
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
} as const;

export const RADII = {
  sm: 8,
  md: 12,
  card: 16,
  bubble: 18,
  pill: 999,
} as const;
