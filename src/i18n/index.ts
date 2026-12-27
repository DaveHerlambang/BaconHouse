import * as Localization from 'expo-localization';
import { useMemo } from 'react';
import { useHouseStore } from '@/store/useHouseStore';
import type { LanguageMode, ResolvedLanguage } from '@/types/models';
import { en } from './en';
import { id, type Dictionary } from './id';

export function detectSystemLanguage(): ResolvedLanguage {
  try {
    const locales = Localization.getLocales();
    const first = locales?.[0]?.languageCode?.toLowerCase();
    if (first === 'en') return 'en';
    if (first === 'id' || first === 'in' || first === 'ms') return 'id';
  } catch {
    // Fallback to navigator language on web if needed
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('en') ? 'en' : 'id';
  }
  return 'id';
}

export function resolveLanguage(mode: LanguageMode): ResolvedLanguage {
  if (mode === 'id' || mode === 'en') return mode;
  return detectSystemLanguage();
}

export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
}

export function useT(): { t: Dictionary; lang: ResolvedLanguage } {
  const languageMode = useHouseStore((s) => s.languageMode);
  return useMemo(() => {
    const lang = resolveLanguage(languageMode);
    return { lang, t: lang === 'en' ? en : id };
  }, [languageMode]);
}
