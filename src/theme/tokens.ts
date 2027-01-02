/**
 * BaconHouse Design System Tokens (4pt Spatial Grid, Concentric Radii, Modular Type Scale)
 * Standardized against WCAG 2.1 AA/AAA, Apple HIG (44pt), Material 3 (48dp),
 * ui-ux-pro-max-skill, taste-skill, and impeccable.
 */

export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
} as const;

export const typeScale = {
  caption: 12,
  meta: 13,
  body: 15,
  subhead: 17,
  title: 22,
  display: 26,
  clock: 34,
} as const;

export const touch = {
  min: 44,
  compactVisual: 36,
  gap: 8,
  dangerGap: 12,
} as const;
