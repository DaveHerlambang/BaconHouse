import type { ThemeId } from '@/types/models';

export interface AppTheme {
  id: ThemeId;
  isDark: boolean;
  colors: {
    headerBg: string;
    headerText: string;
    headerSub: string;
    wordmarkAccent: string;
    ground: string;
    surface: string;
    surfaceMuted: string;
    border: string;
    borderControl: string;
    ink: string;
    inkMuted: string;
    primary: string;
    primaryText: string;
    ready: string;
    readySoft: string;
    successAction: string;
    warning: string;
    warningSoft: string;
    points: string;
    pointsSoft: string;
    pointsBorder: string;
    timerTrackActive: string;
    timerTrackDone: string;
    highlight: string;
    danger: string;
    dangerSoft: string;
    tabActiveBg: string;
    tabBarBg: string;
    stageBg: string;
    stageRug: string;
    stageTrack: string;
    stageTile: string;
  };
}

export const fonts = {
  regular: 'Nunito_400Regular',
  semibold: 'Nunito_600SemiBold',
  bold: 'Nunito_700Bold',
  extrabold: 'Nunito_800ExtraBold',
} as const;

export const THEMES: Record<ThemeId, AppTheme> = {
  pandan: {
    id: 'pandan',
    isDark: false,
    colors: {
      headerBg: '#14453D',
      headerText: '#FFFFFF',
      headerSub: '#C7E2DB',
      wordmarkAccent: '#14453D',
      ground: '#F3F6F4',
      surface: '#FFFFFF',
      surfaceMuted: '#EAF0EC',
      border: '#D3DFD9',
      borderControl: '#8FA69D',
      ink: '#11221E',
      inkMuted: '#425A54',
      primary: '#C2410C',
      primaryText: '#FFFFFF',
      ready: '#0F6A52',
      readySoft: '#DCF2EB',
      successAction: '#15803D',
      warning: '#A16207',
      warningSoft: '#FEF9C3',
      points: '#9A5708',
      pointsSoft: '#FEF6E4',
      pointsBorder: '#E9CE93',
      timerTrackActive: '#FDE68A',
      timerTrackDone: '#86EFAC',
      highlight: '#FEF08A',
      danger: '#B91C1C',
      dangerSoft: '#FEE2E2',
      tabActiveBg: '#E1EFEA',
      tabBarBg: '#FFFFFF',
      stageBg: '#F4EEE1',
      stageRug: '#E7DEC9',
      stageTrack: '#E5DEC9',
      stageTile: '#F7F3EA',
    },
  },
  biru: {
    id: 'biru',
    isDark: false,
    colors: {
      headerBg: '#1B3B5F',
      headerText: '#FFFFFF',
      headerSub: '#CBDCEB',
      wordmarkAccent: '#1B3B5F',
      ground: '#F3F6FA',
      surface: '#FFFFFF',
      surfaceMuted: '#E7EEF6',
      border: '#CFDCEB',
      borderControl: '#8CA1B8',
      ink: '#0F2238',
      inkMuted: '#475D75',
      primary: '#C2410C',
      primaryText: '#FFFFFF',
      ready: '#0F6A52',
      readySoft: '#DCF2EB',
      successAction: '#15803D',
      warning: '#A16207',
      warningSoft: '#FEF9C3',
      points: '#9A5708',
      pointsSoft: '#FEF6E4',
      pointsBorder: '#E9CE93',
      timerTrackActive: '#FDE68A',
      timerTrackDone: '#86EFAC',
      highlight: '#FEF08A',
      danger: '#B91C1C',
      dangerSoft: '#FEE2E2',
      tabActiveBg: '#E2ECF6',
      tabBarBg: '#FFFFFF',
      stageBg: '#EEF2F8',
      stageRug: '#DCE5F2',
      stageTrack: '#DFE7F2',
      stageTile: '#F2F5FA',
    },
  },
  jati: {
    id: 'jati',
    isDark: false,
    colors: {
      headerBg: '#5C3A21',
      headerText: '#FFFFFF',
      headerSub: '#E7D5C4',
      wordmarkAccent: '#5C3A21',
      ground: '#F8F5F1',
      surface: '#FFFFFF',
      surfaceMuted: '#F1EAE1',
      border: '#DFD2C3',
      borderControl: '#A69381',
      ink: '#291A0F',
      inkMuted: '#634E3D',
      primary: '#B45309',
      primaryText: '#FFFFFF',
      ready: '#0F6A52',
      readySoft: '#DCF2EB',
      successAction: '#15803D',
      warning: '#A16207',
      warningSoft: '#FEF9C3',
      points: '#9A5708',
      pointsSoft: '#FEF6E4',
      pointsBorder: '#E9CE93',
      timerTrackActive: '#FDE68A',
      timerTrackDone: '#86EFAC',
      highlight: '#FEF08A',
      danger: '#B91C1C',
      dangerSoft: '#FEE2E2',
      tabActiveBg: '#F1E6D8',
      tabBarBg: '#FFFFFF',
      stageBg: '#F4ECE1',
      stageRug: '#E5D8C6',
      stageTrack: '#E6DAC9',
      stageTile: '#F7F1E7',
    },
  },
};

export const DARK_THEMES: Record<ThemeId, AppTheme> = {
  pandan: {
    id: 'pandan',
    isDark: true,
    colors: {
      headerBg: '#1E5C51',
      headerText: '#F6FBF9',
      headerSub: '#B5DCD4',
      wordmarkAccent: '#4ADEB0',
      ground: '#0C1513',
      surface: '#14211E',
      surfaceMuted: '#1C2E2A',
      border: '#263D37',
      borderControl: '#3B5C54',
      ink: '#EEF5F2',
      inkMuted: '#9AB5AE',
      // Deepened terracotta so #FFFFFF passes WCAG AA (4.90:1) on normal button text
      primary: '#C44814',
      primaryText: '#FFFFFF',
      ready: '#4ADEB0',
      readySoft: '#13362C',
      successAction: '#16A34A',
      warning: '#FACC15',
      warningSoft: '#2D260F',
      points: '#F6C15B',
      pointsSoft: '#2B2313',
      pointsBorder: '#5C471F',
      timerTrackActive: '#FDE68A',
      timerTrackDone: '#86EFAC',
      highlight: '#4A3E14',
      danger: '#F87171',
      dangerSoft: '#35191B',
      tabActiveBg: '#1C3B34',
      tabBarBg: '#14211E',
      stageBg: '#1B2A26',
      stageRug: '#263934',
      stageTrack: '#0F1A17',
      stageTile: '#1B2B27',
    },
  },
  biru: {
    id: 'biru',
    isDark: true,
    colors: {
      headerBg: '#265387',
      headerText: '#F5F9FF',
      headerSub: '#BDD6F0',
      wordmarkAccent: '#7BB7F6',
      ground: '#0B121B',
      surface: '#131E2D',
      surfaceMuted: '#1C2B40',
      border: '#273B55',
      borderControl: '#3E5B80',
      ink: '#EDF3FA',
      inkMuted: '#96AFCB',
      primary: '#C44814',
      primaryText: '#FFFFFF',
      ready: '#4ADEB0',
      readySoft: '#12322D',
      successAction: '#16A34A',
      warning: '#FACC15',
      warningSoft: '#2D260F',
      points: '#F6C15B',
      pointsSoft: '#2A2213',
      pointsBorder: '#5A4620',
      timerTrackActive: '#FDE68A',
      timerTrackDone: '#86EFAC',
      highlight: '#493D16',
      danger: '#F87171',
      dangerSoft: '#36191D',
      tabActiveBg: '#1B3454',
      tabBarBg: '#131E2D',
      stageBg: '#182638',
      stageRug: '#22344D',
      stageTrack: '#0F1824',
      stageTile: '#1A293C',
    },
  },
  jati: {
    id: 'jati',
    isDark: true,
    colors: {
      headerBg: '#8A5630',
      headerText: '#FFF9F2',
      headerSub: '#EAD3BE',
      wordmarkAccent: '#E7A96D',
      ground: '#140F0B',
      surface: '#1F1712',
      surfaceMuted: '#2C211A',
      border: '#3D2F25',
      borderControl: '#5C4738',
      ink: '#F5EFE8',
      inkMuted: '#BDA896',
      // Deepened amber-terracotta so #FFFFFF passes WCAG AA (5.02:1)
      primary: '#B45309',
      primaryText: '#FFFFFF',
      ready: '#52D6A7',
      readySoft: '#193026',
      successAction: '#16A34A',
      warning: '#FACC15',
      warningSoft: '#2D260F',
      points: '#F6C15B',
      pointsSoft: '#302312',
      pointsBorder: '#63491E',
      timerTrackActive: '#FDE68A',
      timerTrackDone: '#86EFAC',
      highlight: '#4E3B15',
      danger: '#F87171',
      dangerSoft: '#3A1B1A',
      tabActiveBg: '#3D2818',
      tabBarBg: '#1F1712',
      stageBg: '#281E17',
      stageRug: '#372A20',
      stageTrack: '#18110C',
      stageTile: '#2A1F18',
    },
  },
};
