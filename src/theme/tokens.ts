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
    indigo: string;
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
    primary: '#070B14',
    elevated: '#0F172A',
    surface: '#1E293B',
  },
  accent: {
    primary: '#2979FF',
    secondary: '#00D2FF',
    indigo: '#6366F1',
  },
  status: {
    warning: '#FECA57',
    danger: '#FF4757',
  },
  text: {
    primary: '#F8FAFC',
    secondary: '#94A3B8',
    muted: '#64748B',
  },
  border: {
    subtle: 'rgba(148,163,184,0.16)',
  },
};

export const LIGHT_COLORS: BluchartColors = {
  bg: {
    primary: '#F5F7FF',
    elevated: '#FFFFFF',
    surface: '#E2E8F0',
  },
  accent: {
    primary: '#1D63FF',
    secondary: '#0099E5',
    indigo: '#6C5CE7',
  },
  status: {
    warning: '#D97706',
    danger: '#FF4757',
  },
  text: {
    primary: '#1E293B',
    secondary: '#475569',
    muted: '#64748B',
  },
  border: {
    subtle: 'rgba(30,41,59,0.10)',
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
