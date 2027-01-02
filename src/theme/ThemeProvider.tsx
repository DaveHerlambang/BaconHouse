import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { useHouseStore } from '@/store/useHouseStore';
import { DARK_THEMES, THEMES, type AppTheme } from './themes';

interface ThemeContextValue {
  theme: AppTheme;
  isDark: boolean;
  largeText: boolean;
  textScalePct: number;
  /** Scales font size smoothly by +0% to +25% based on user slider preference. */
  fs: (base: number) => number;
  /** Scales line-height proportionally with fs() so +25% text never crushes line spacing. */
  lh: (base: number) => number;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: THEMES.pandan,
  isDark: false,
  largeText: false,
  textScalePct: 0,
  fs: (n) => n,
  lh: (n) => n,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const activeTheme = useHouseStore((s) => s.activeTheme);
  const appearanceMode = useHouseStore((s) => s.appearanceMode);
  const textScalePct = useHouseStore((s) => s.textScalePct);
  const largeText = textScalePct >= 15;

  const isDark =
    appearanceMode === 'dark' ||
    (appearanceMode === 'system' && systemScheme === 'dark');

  const value = useMemo<ThemeContextValue>(() => {
    const paletteMap = isDark ? DARK_THEMES : THEMES;
    const theme = paletteMap[activeTheme] ?? paletteMap.pandan;
    const factor = 1 + Math.max(0, Math.min(25, textScalePct)) / 100;
    return {
      theme,
      isDark,
      largeText,
      textScalePct,
      fs: (base: number) => Math.round(base * factor),
      lh: (base: number) => Math.round(base * factor + (isDark ? 1 : 0)),
    };
  }, [activeTheme, isDark, largeText, textScalePct]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const bg = value.theme.colors.ground;
    const dark = value.isDark;
    const root = document.documentElement;
    document.body.style.backgroundColor = bg;
    root.style.colorScheme = dark ? 'dark' : 'light';
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    root.style.setProperty(
      '--bh-scroll-thumb',
      dark ? 'rgba(215, 238, 230, 0.22)' : 'rgba(17, 34, 30, 0.2)',
    );
    root.style.setProperty(
      '--bh-scroll-thumb-hover',
      dark ? 'rgba(215, 238, 230, 0.38)' : 'rgba(17, 34, 30, 0.36)',
    );
    root.style.setProperty('--bh-focus-ring', value.theme.colors.wordmarkAccent);
    root.style.setProperty('--bh-selection-bg', value.theme.colors.tabActiveBg);
    root.style.setProperty('--bh-selection-fg', value.theme.colors.ink);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', bg);
    }
  }, [
    value.theme.colors.ground,
    value.theme.colors.wordmarkAccent,
    value.theme.colors.tabActiveBg,
    value.theme.colors.ink,
    value.isDark,
  ]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
