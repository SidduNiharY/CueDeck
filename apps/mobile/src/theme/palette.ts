import {
  darkTheme,
  lightTheme,
  radii,
  spacing,
  typography,
  type IdeaAccentToken,
  type IdeaPriorityTokenKey,
  type IdeaStatusTokenKey,
  type PlatformAccentToken,
  type PlatformTokenKey,
  type ThemeMode,
} from '@cuedeck/ui-tokens';

export interface QuietStudioPalette {
  mode: ThemeMode;
  name: string;
  bg: {
    canvas: string;
    chrome: string;
    surface: string;
    surfaceHover: string;
    elevated: string;
    muted: string;
    overlay: string;
  };
  border: {
    hairline: string;
    strong: string;
  };
  ink: {
    primary: string;
    secondary: string;
    tertiary: string;
    inverse: string;
    accent: string;
    accentSoft: string;
  };
  platforms: Record<PlatformTokenKey, PlatformAccentToken>;
  ideaStatus: Record<IdeaStatusTokenKey, IdeaAccentToken>;
  ideaPriority: Record<IdeaPriorityTokenKey, IdeaAccentToken>;
  status: {
    live: string;
    liveBg: string;
    syncing: string;
    syncingBg: string;
    demo: string;
    demoBg: string;
    error: string;
    errorBg: string;
  };
}

/**
 * Quiet Studio — Warm Paper Light (DESIGN.md + @cuedeck/ui-tokens v2)
 */
export const warmPaperPalette: QuietStudioPalette = {
  mode: 'light',
  name: lightTheme.name,
  bg: {
    canvas: '#FAF8F4',
    chrome: '#F3F0E9',
    surface: '#FFFFFF',
    surfaceHover: '#F5F2EB',
    elevated: '#FFFFFF',
    muted: '#ECE8DF',
    overlay: 'rgba(28, 25, 23, 0.45)',
  },
  border: {
    hairline: 'rgba(28, 25, 23, 0.085)',
    strong: 'rgba(28, 25, 23, 0.17)',
  },
  ink: {
    primary: '#1C1917',
    secondary: '#57534E',
    tertiary: '#78716C',
    inverse: '#FAF8F4',
    accent: lightTheme.ink.accent,
    accentSoft: 'rgba(194, 65, 12, 0.10)',
  },
  platforms: lightTheme.platforms,
  ideaStatus: lightTheme.ideaStatus,
  ideaPriority: lightTheme.ideaPriority,
  status: {
    live: '#16A34A',
    liveBg: 'rgba(22, 163, 74, 0.10)',
    syncing: '#D97706',
    syncingBg: 'rgba(217, 119, 6, 0.11)',
    demo: '#78716C',
    demoBg: 'rgba(120, 113, 108, 0.11)',
    error: '#DC2626',
    errorBg: 'rgba(220, 38, 38, 0.10)',
  },
};

/**
 * Quiet Studio — Obsidian Ink Dark (DESIGN.md + @cuedeck/ui-tokens v2)
 */
export const obsidianInkPalette: QuietStudioPalette = {
  mode: 'dark',
  name: darkTheme.name,
  bg: {
    canvas: '#101113',
    chrome: '#0C0D0F',
    surface: '#16171B',
    surfaceHover: '#1D1F24',
    elevated: '#1E2026',
    muted: '#23252C',
    overlay: 'rgba(0, 0, 0, 0.68)',
  },
  border: {
    hairline: 'rgba(255, 255, 255, 0.08)',
    strong: 'rgba(255, 255, 255, 0.16)',
  },
  ink: {
    primary: '#F3F1EC',
    secondary: '#A7A49E',
    tertiary: '#73706B',
    inverse: '#101113',
    accent: darkTheme.ink.accent,
    accentSoft: 'rgba(234, 122, 69, 0.14)',
  },
  platforms: darkTheme.platforms,
  ideaStatus: darkTheme.ideaStatus,
  ideaPriority: darkTheme.ideaPriority,
  status: {
    live: '#4ADE80',
    liveBg: 'rgba(74, 222, 128, 0.14)',
    syncing: '#FBBF24',
    syncingBg: 'rgba(251, 191, 36, 0.14)',
    demo: '#A8A29E',
    demoBg: 'rgba(168, 162, 158, 0.14)',
    error: '#F87171',
    errorBg: 'rgba(248, 113, 113, 0.14)',
  },
};

export function getPalette(mode: ThemeMode): QuietStudioPalette {
  return mode === 'dark' ? obsidianInkPalette : warmPaperPalette;
}

export const MOBILE_RADII = {
  control: parseInt(radii.md, 10) - 2,
  track: parseInt(radii.md, 10),
  card: parseInt(radii.lg, 10),
  sheet: 16,
  pill: parseInt(radii.pill, 10),
} as const;

export const MOBILE_SPACING = {
  xs: parseInt(spacing[1], 10),
  sm: parseInt(spacing[2], 10),
  md: parseInt(spacing[3], 10),
  lg: parseInt(spacing[4], 10),
  xl: parseInt(spacing[5], 10),
  xxl: parseInt(spacing[6], 10),
} as const;

export const MOBILE_TYPOGRAPHY = typography;
