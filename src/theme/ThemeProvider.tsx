import React, { createContext, useContext, useMemo } from 'react';
import { useSettingsStore } from '@/stores/useSettingsStore';
import {
  DARK_COLORS,
  LIGHT_COLORS,
  RADII,
  SPACING,
  type BluchartColors,
  type ThemeMode,
} from './tokens';
import { TYPOGRAPHY } from './typography';

export interface ThemeContextValue {
  mode: ThemeMode;
  colors: BluchartColors;
  spacing: typeof SPACING;
  radii: typeof RADII;
  typography: typeof TYPOGRAPHY;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const themeMode = useSettingsStore((s) => s.themeMode);
  const setThemeMode = useSettingsStore((s) => s.setThemeMode);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode: themeMode,
      colors: themeMode === 'dark' ? DARK_COLORS : LIGHT_COLORS,
      spacing: SPACING,
      radii: RADII,
      typography: TYPOGRAPHY,
      toggleTheme: () => setThemeMode(themeMode === 'dark' ? 'light' : 'dark'),
    }),
    [themeMode, setThemeMode]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
};
