import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';

export type ThemeMode = 'light' | 'dark';

export interface ThemePalette {
  mode: ThemeMode;
  canvas: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  navy: string;
  navyText: string;
  accent: string;
  accentSoft: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
}

export const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  canvas: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  navy: '#0F172A',
  navyText: '#FFFFFF',
  accent: '#2563EB',
  accentSoft: '#EFF6FF',
  textPrimary: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  success: '#16A34A',
  successSoft: '#F0FDF4',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  warning: '#D97706',
  warningSoft: '#FFFBEB',
};

export const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  canvas: '#090D16',
  surface: '#111827',
  surfaceMuted: '#1E293B',
  border: '#1F2937',
  borderStrong: '#334155',
  navy: '#38BDF8',
  navyText: '#090D16',
  accent: '#38BDF8',
  accentSoft: 'rgba(56, 189, 248, 0.14)',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  success: '#22C55E',
  successSoft: 'rgba(34, 197, 94, 0.14)',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.14)',
};

export const TYPE_SCALE = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
};

interface ThemeContextValue {
  mode: ThemeMode;
  isDark: boolean;
  palette: ThemePalette;
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
}

const THEME_STORAGE_KEY = 'mh_theme_mode';

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'light',
  isDark: false,
  palette: LIGHT_PALETTE,
  toggleTheme: () => {},
  setThemeMode: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setMode] = useState<ThemeMode>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
        if (saved === 'dark' || saved === 'light') return saved;
      }
    } catch (e) {}
    return 'light';
  });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(THEME_STORAGE_KEY, mode);
      }
    } catch (e) {}

    // Inject crisp executive CSS tokens, tabular-nums & smooth dark mode on Web
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const styleId = 'mh-executive-theme-css';
      let el = document.getElementById(styleId) as HTMLStyleElement | null;
      if (!el) {
        el = document.createElement('style');
        el.id = styleId;
        document.head.appendChild(el);
      }
      const isDark = mode === 'dark';
      document.documentElement.setAttribute('data-mh-theme', mode);
      el.textContent = `
        *, *::before, *::after {
          box-sizing: border-box;
        }
        html, body, #root {
          background-color: ${isDark ? '#090D16' : '#F8FAFC'} !important;
          color: ${isDark ? '#F8FAFC' : '#0F172A'};
          font-variant-numeric: tabular-nums;
          -webkit-font-smoothing: antialiased;
          max-width: 100vw;
          overflow-x: hidden;
        }
        input, textarea, select {
          font-size: 16px !important;
          min-width: 0 !important;
          max-width: 100%;
          outline: none !important;
          box-shadow: none;
        }
        input:focus, textarea:focus, select:focus {
          outline: none !important;
        }
        [role="dialog"], [aria-modal="true"] {
          max-width: 100vw !important;
          left: 0 !important;
          right: 0 !important;
          overflow-x: hidden !important;
        }
        @media (max-width: 767px) {
          input, textarea, select {
            font-size: 16px !important;
          }
        }
        ${
          isDark
            ? `
          [data-mh-theme="dark"] #root {
            filter: invert(0.92) hue-rotate(180deg);
          }
          [data-mh-theme="dark"] img,
          [data-mh-theme="dark"] svg,
          [data-mh-theme="dark"] video,
          [data-mh-theme="dark"] canvas {
            filter: invert(1) hue-rotate(180deg);
          }
        `
            : ''
        }
      `;
    }
  }, [mode]);

  const toggleTheme = () => setMode((prev) => (prev === 'light' ? 'dark' : 'light'));

  return (
    <ThemeContext.Provider
      value={{
        mode,
        isDark: mode === 'dark',
        palette: mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE,
        toggleTheme,
        setThemeMode: setMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useAppTheme = () => useContext(ThemeContext);
