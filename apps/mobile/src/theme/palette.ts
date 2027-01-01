import {
  darkTheme,
  lightTheme,
  radii,
  spacing,
  typography,
  type HighlightSwatchKey,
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
    sepia: string;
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
    sepia: string;
    accent: string;
    accentSoft: string;
  };
  platforms: Record<
    PlatformTokenKey,
    { label: string; shortLabel: string; solid: string; softBg: string; border: string; text: string }
  >;
  highlights: Record<
    HighlightSwatchKey,
    { label: string; bg: string; dot: string; border: string; text: string }
  >;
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
 * Quiet Studio — Warm Paper Light (DESIGN.md §2A + @cuedeck/ui-tokens)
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
    sepia: '#F4ECD8',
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
    sepia: '#2C2218',
    accent: '#C2410C',
    accentSoft: 'rgba(194, 65, 12, 0.10)',
  },
  platforms: {
    youtube: {
      ...lightTheme.platforms.youtube,
      solid: '#D9382E',
      softBg: 'rgba(217, 56, 46, 0.10)',
      border: 'rgba(217, 56, 46, 0.22)',
      text: '#B82B22',
    },
    youtube_short: {
      ...lightTheme.platforms.youtube_short,
      solid: '#D9382E',
      softBg: 'rgba(217, 56, 46, 0.10)',
      border: 'rgba(217, 56, 46, 0.22)',
      text: '#B82B22',
    },
    linkedin: {
      ...lightTheme.platforms.linkedin,
      solid: '#1D67A8',
      softBg: 'rgba(29, 103, 168, 0.10)',
      border: 'rgba(29, 103, 168, 0.22)',
      text: '#165287',
    },
    x: {
      ...lightTheme.platforms.x,
      solid: '#1C1917',
      softBg: 'rgba(28, 25, 23, 0.07)',
      border: 'rgba(28, 25, 23, 0.16)',
      text: '#1C1917',
    },
    blog: {
      ...lightTheme.platforms.blog,
      solid: '#2D7A5E',
      softBg: 'rgba(45, 122, 94, 0.10)',
      border: 'rgba(45, 122, 94, 0.22)',
      text: '#22614A',
    },
  },
  highlights: {
    amber: {
      label: lightTheme.highlights.amber.label,
      bg: 'rgba(245, 158, 11, 0.22)',
      dot: '#D97706',
      border: lightTheme.highlights.amber.border,
      text: lightTheme.highlights.amber.text,
    },
    emerald: {
      label: lightTheme.highlights.emerald.label,
      bg: 'rgba(16, 185, 129, 0.20)',
      dot: '#059669',
      border: lightTheme.highlights.emerald.border,
      text: lightTheme.highlights.emerald.text,
    },
    sky: {
      label: lightTheme.highlights.sky.label,
      bg: 'rgba(14, 165, 233, 0.20)',
      dot: '#0284C7',
      border: lightTheme.highlights.sky.border,
      text: lightTheme.highlights.sky.text,
    },
    rose: {
      label: lightTheme.highlights.rose.label,
      bg: 'rgba(244, 63, 94, 0.18)',
      dot: '#E11D48',
      border: lightTheme.highlights.rose.border,
      text: lightTheme.highlights.rose.text,
    },
    violet: {
      label: lightTheme.highlights.violet.label,
      bg: 'rgba(139, 92, 246, 0.18)',
      dot: '#7C3AED',
      border: lightTheme.highlights.violet.border,
      text: lightTheme.highlights.violet.text,
    },
  },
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
 * Quiet Studio — Obsidian Ink Dark (DESIGN.md §2B + @cuedeck/ui-tokens)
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
    sepia: '#F4ECD8',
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
    sepia: '#2C2218',
    accent: '#EA7A45',
    accentSoft: 'rgba(234, 122, 69, 0.14)',
  },
  platforms: {
    youtube: {
      ...darkTheme.platforms.youtube,
      solid: '#F26457',
      softBg: 'rgba(242, 100, 87, 0.14)',
      border: 'rgba(242, 100, 87, 0.28)',
      text: '#FCA5A5',
    },
    youtube_short: {
      ...darkTheme.platforms.youtube_short,
      solid: '#F26457',
      softBg: 'rgba(242, 100, 87, 0.14)',
      border: 'rgba(242, 100, 87, 0.28)',
      text: '#FCA5A5',
    },
    linkedin: {
      ...darkTheme.platforms.linkedin,
      solid: '#5CA1E3',
      softBg: 'rgba(92, 161, 227, 0.14)',
      border: 'rgba(92, 161, 227, 0.28)',
      text: '#93C5FD',
    },
    x: {
      ...darkTheme.platforms.x,
      solid: '#E7E5E4',
      softBg: 'rgba(231, 229, 228, 0.10)',
      border: 'rgba(231, 229, 228, 0.20)',
      text: '#F3F1EC',
    },
    blog: {
      ...darkTheme.platforms.blog,
      solid: '#58B894',
      softBg: 'rgba(88, 184, 148, 0.14)',
      border: 'rgba(88, 184, 148, 0.28)',
      text: '#86EFAC',
    },
  },
  highlights: {
    amber: {
      label: darkTheme.highlights.amber.label,
      bg: 'rgba(251, 191, 36, 0.22)',
      dot: '#FBBF24',
      border: darkTheme.highlights.amber.border,
      text: darkTheme.highlights.amber.text,
    },
    emerald: {
      label: darkTheme.highlights.emerald.label,
      bg: 'rgba(52, 211, 153, 0.20)',
      dot: '#34D399',
      border: darkTheme.highlights.emerald.border,
      text: darkTheme.highlights.emerald.text,
    },
    sky: {
      label: darkTheme.highlights.sky.label,
      bg: 'rgba(56, 189, 248, 0.20)',
      dot: '#38BDF8',
      border: darkTheme.highlights.sky.border,
      text: darkTheme.highlights.sky.text,
    },
    rose: {
      label: darkTheme.highlights.rose.label,
      bg: 'rgba(251, 113, 133, 0.20)',
      dot: '#FB7185',
      border: darkTheme.highlights.rose.border,
      text: darkTheme.highlights.rose.text,
    },
    violet: {
      label: darkTheme.highlights.violet.label,
      bg: 'rgba(167, 139, 250, 0.22)',
      dot: '#A78BFA',
      border: darkTheme.highlights.violet.border,
      text: darkTheme.highlights.violet.text,
    },
  },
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
  control: parseInt(radii.md, 10) - 2, // 8
  track: parseInt(radii.md, 10), // 10
  card: parseInt(radii.lg, 10), // 14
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
