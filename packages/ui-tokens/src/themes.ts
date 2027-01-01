export type ThemeMode = 'light' | 'dark';

export type PlatformTokenKey =
  | 'youtube'
  | 'youtube_short'
  | 'linkedin'
  | 'x'
  | 'blog';

export type HighlightSwatchKey = 'amber' | 'emerald' | 'sky' | 'rose' | 'violet';

export interface SurfaceTokens {
  canvas: string;
  elevated: string;
  subtle: string;
  sunken: string;
  glass: string;
  overlay: string;
  borderHairline: string;
  borderStrong: string;
  focusRing: string;
}

export interface InkTokens {
  primary: string;
  secondary: string;
  muted: string;
  subtle: string;
  inverse: string;
  accent: string;
  accentHover: string;
}

export interface PlatformAccentToken {
  label: string;
  shortLabel: string;
  solid: string;
  softBg: string;
  border: string;
  text: string;
}

export interface HighlightSwatchToken {
  label: string;
  bg: string;
  bgHover: string;
  border: string;
  text: string;
  dot: string;
  solid: string;
}

export interface StatusTokens {
  success: { bg: string; text: string; border: string; dot: string };
  warning: { bg: string; text: string; border: string; dot: string };
  danger: { bg: string; text: string; border: string; dot: string };
  info: { bg: string; text: string; border: string; dot: string };
}

export interface ThemePalette {
  mode: ThemeMode;
  name: string;
  surface: SurfaceTokens;
  ink: InkTokens;
  platforms: Record<PlatformTokenKey, PlatformAccentToken>;
  highlights: Record<HighlightSwatchKey, HighlightSwatchToken>;
  status: StatusTokens;
  shadow: {
    sm: string;
    md: string;
    lg: string;
    floating: string;
  };
}

/**
 * Light theme — "Warm Paper"
 * Editorial warm off-white surfaces with high-contrast charcoal ink.
 */
export const lightTheme: ThemePalette = {
  mode: 'light',
  name: 'Warm Paper',
  surface: {
    canvas: '#FAF8F5',
    elevated: '#FFFFFF',
    subtle: '#F3EFE9',
    sunken: '#EAE4DC',
    glass: 'rgba(250, 248, 245, 0.84)',
    overlay: 'rgba(23, 22, 20, 0.44)',
    borderHairline: '#E6E0D6',
    borderStrong: '#D3CBBF',
    focusRing: 'rgba(29, 95, 214, 0.32)',
  },
  ink: {
    primary: '#171614',
    secondary: '#4B4740',
    muted: '#7A746A',
    subtle: '#A39C91',
    inverse: '#FAF8F5',
    accent: '#1D5FD6',
    accentHover: '#164DB3',
  },
  platforms: {
    youtube: {
      label: 'YouTube',
      shortLabel: 'YT',
      solid: '#DC2626',
      softBg: 'rgba(220, 38, 38, 0.08)',
      border: 'rgba(220, 38, 38, 0.22)',
      text: '#B91C1C',
    },
    youtube_short: {
      label: 'YouTube Shorts',
      shortLabel: 'Short',
      solid: '#E11D48',
      softBg: 'rgba(225, 29, 72, 0.08)',
      border: 'rgba(225, 29, 72, 0.22)',
      text: '#BE123C',
    },
    linkedin: {
      label: 'LinkedIn',
      shortLabel: 'IN',
      solid: '#0A66C2',
      softBg: 'rgba(10, 102, 194, 0.08)',
      border: 'rgba(10, 102, 194, 0.22)',
      text: '#084E96',
    },
    x: {
      label: 'X',
      shortLabel: 'X',
      solid: '#171614',
      softBg: 'rgba(23, 22, 20, 0.07)',
      border: 'rgba(23, 22, 20, 0.18)',
      text: '#171614',
    },
    blog: {
      label: 'Article',
      shortLabel: 'Blog',
      solid: '#0F766E',
      softBg: 'rgba(15, 118, 110, 0.08)',
      border: 'rgba(15, 118, 110, 0.22)',
      text: '#0F635D',
    },
  },
  highlights: {
    amber: {
      label: 'Amber',
      bg: 'rgba(245, 158, 11, 0.18)',
      bgHover: 'rgba(245, 158, 11, 0.28)',
      border: 'rgba(217, 119, 6, 0.42)',
      text: '#92400E',
      dot: '#D97706',
      solid: '#F59E0B',
    },
    emerald: {
      label: 'Emerald',
      bg: 'rgba(16, 185, 129, 0.16)',
      bgHover: 'rgba(16, 185, 129, 0.26)',
      border: 'rgba(5, 150, 105, 0.40)',
      text: '#065F46',
      dot: '#059669',
      solid: '#10B981',
    },
    sky: {
      label: 'Sky',
      bg: 'rgba(14, 165, 233, 0.16)',
      bgHover: 'rgba(14, 165, 233, 0.26)',
      border: 'rgba(2, 132, 199, 0.40)',
      text: '#075985',
      dot: '#0284C7',
      solid: '#0EA5E9',
    },
    rose: {
      label: 'Rose',
      bg: 'rgba(244, 63, 94, 0.15)',
      bgHover: 'rgba(244, 63, 94, 0.24)',
      border: 'rgba(225, 29, 72, 0.38)',
      text: '#9F1239',
      dot: '#E11D48',
      solid: '#F43F5E',
    },
    violet: {
      label: 'Violet',
      bg: 'rgba(139, 92, 246, 0.16)',
      bgHover: 'rgba(139, 92, 246, 0.25)',
      border: 'rgba(124, 58, 237, 0.38)',
      text: '#5B21B6',
      dot: '#7C3AED',
      solid: '#8B5CF6',
    },
  },
  status: {
    success: {
      bg: 'rgba(16, 185, 129, 0.10)',
      text: '#065F46',
      border: 'rgba(16, 185, 129, 0.26)',
      dot: '#10B981',
    },
    warning: {
      bg: 'rgba(245, 158, 11, 0.12)',
      text: '#92400E',
      border: 'rgba(245, 158, 11, 0.28)',
      dot: '#F59E0B',
    },
    danger: {
      bg: 'rgba(239, 68, 68, 0.10)',
      text: '#991B1B',
      border: 'rgba(239, 68, 68, 0.26)',
      dot: '#EF4444',
    },
    info: {
      bg: 'rgba(29, 95, 214, 0.09)',
      text: '#1E40AF',
      border: 'rgba(29, 95, 214, 0.24)',
      dot: '#1D5FD6',
    },
  },
  shadow: {
    sm: '0 1px 2px rgba(23, 22, 20, 0.05)',
    md: '0 4px 12px rgba(23, 22, 20, 0.06), 0 1px 2px rgba(23, 22, 20, 0.04)',
    lg: '0 12px 32px rgba(23, 22, 20, 0.09), 0 2px 6px rgba(23, 22, 20, 0.04)',
    floating: '0 18px 48px rgba(23, 22, 20, 0.14), 0 0 0 1px rgba(23, 22, 20, 0.06)',
  },
};

/**
 * Dark theme — "Obsidian Ink"
 * Calm, low-glare studio charcoal surfaces with warm parchment ink.
 */
export const darkTheme: ThemePalette = {
  mode: 'dark',
  name: 'Obsidian Ink',
  surface: {
    canvas: '#0D0E10',
    elevated: '#141619',
    subtle: '#1B1E23',
    sunken: '#08090B',
    glass: 'rgba(13, 14, 16, 0.82)',
    overlay: 'rgba(0, 0, 0, 0.68)',
    borderHairline: '#242830',
    borderStrong: '#343A46',
    focusRing: 'rgba(91, 141, 239, 0.42)',
  },
  ink: {
    primary: '#F3F2EE',
    secondary: '#B6B2AA',
    muted: '#827E77',
    subtle: '#595650',
    inverse: '#0D0E10',
    accent: '#5B8DEF',
    accentHover: '#74A0F5',
  },
  platforms: {
    youtube: {
      label: 'YouTube',
      shortLabel: 'YT',
      solid: '#EF4444',
      softBg: 'rgba(239, 68, 68, 0.14)',
      border: 'rgba(239, 68, 68, 0.30)',
      text: '#FCA5A5',
    },
    youtube_short: {
      label: 'YouTube Shorts',
      shortLabel: 'Short',
      solid: '#FB7185',
      softBg: 'rgba(244, 63, 94, 0.14)',
      border: 'rgba(244, 63, 94, 0.30)',
      text: '#FDA4AF',
    },
    linkedin: {
      label: 'LinkedIn',
      shortLabel: 'IN',
      solid: '#3898F3',
      softBg: 'rgba(56, 152, 243, 0.14)',
      border: 'rgba(56, 152, 243, 0.30)',
      text: '#93C5FD',
    },
    x: {
      label: 'X',
      shortLabel: 'X',
      solid: '#F3F2EE',
      softBg: 'rgba(243, 242, 238, 0.10)',
      border: 'rgba(243, 242, 238, 0.22)',
      text: '#F3F2EE',
    },
    blog: {
      label: 'Article',
      shortLabel: 'Blog',
      solid: '#2DD4BF',
      softBg: 'rgba(45, 212, 191, 0.13)',
      border: 'rgba(45, 212, 191, 0.28)',
      text: '#5EEAD4',
    },
  },
  highlights: {
    amber: {
      label: 'Amber',
      bg: 'rgba(245, 158, 11, 0.20)',
      bgHover: 'rgba(245, 158, 11, 0.30)',
      border: 'rgba(251, 191, 36, 0.42)',
      text: '#FDE68A',
      dot: '#FBBF24',
      solid: '#F59E0B',
    },
    emerald: {
      label: 'Emerald',
      bg: 'rgba(16, 185, 129, 0.18)',
      bgHover: 'rgba(16, 185, 129, 0.28)',
      border: 'rgba(52, 211, 153, 0.40)',
      text: '#A7F3D0',
      dot: '#34D399',
      solid: '#10B981',
    },
    sky: {
      label: 'Sky',
      bg: 'rgba(14, 165, 233, 0.18)',
      bgHover: 'rgba(14, 165, 233, 0.28)',
      border: 'rgba(56, 189, 248, 0.40)',
      text: '#BAE6FD',
      dot: '#38BDF8',
      solid: '#0EA5E9',
    },
    rose: {
      label: 'Rose',
      bg: 'rgba(244, 63, 94, 0.18)',
      bgHover: 'rgba(244, 63, 94, 0.28)',
      border: 'rgba(251, 113, 133, 0.40)',
      text: '#FECDD3',
      dot: '#FB7185',
      solid: '#F43F5E',
    },
    violet: {
      label: 'Violet',
      bg: 'rgba(139, 92, 246, 0.20)',
      bgHover: 'rgba(139, 92, 246, 0.30)',
      border: 'rgba(167, 139, 250, 0.40)',
      text: '#DDD6FE',
      dot: '#A78BFA',
      solid: '#8B5CF6',
    },
  },
  status: {
    success: {
      bg: 'rgba(16, 185, 129, 0.14)',
      text: '#6EE7B7',
      border: 'rgba(16, 185, 129, 0.30)',
      dot: '#34D399',
    },
    warning: {
      bg: 'rgba(245, 158, 11, 0.14)',
      text: '#FCD34D',
      border: 'rgba(245, 158, 11, 0.30)',
      dot: '#FBBF24',
    },
    danger: {
      bg: 'rgba(239, 68, 68, 0.14)',
      text: '#FCA5A5',
      border: 'rgba(239, 68, 68, 0.30)',
      dot: '#F87171',
    },
    info: {
      bg: 'rgba(91, 141, 239, 0.14)',
      text: '#93C5FD',
      border: 'rgba(91, 141, 239, 0.30)',
      dot: '#5B8DEF',
    },
  },
  shadow: {
    sm: '0 1px 2px rgba(0, 0, 0, 0.35)',
    md: '0 6px 18px rgba(0, 0, 0, 0.42), 0 1px 2px rgba(0, 0, 0, 0.30)',
    lg: '0 16px 40px rgba(0, 0, 0, 0.56), 0 2px 8px rgba(0, 0, 0, 0.35)',
    floating: '0 24px 64px rgba(0, 0, 0, 0.68), 0 0 0 1px rgba(255, 255, 255, 0.06)',
  },
};

export const themes: Record<ThemeMode, ThemePalette> = {
  light: lightTheme,
  dark: darkTheme,
};
