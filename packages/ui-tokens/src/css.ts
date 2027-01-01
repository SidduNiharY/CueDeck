import {
  themes,
  type HighlightSwatchKey,
  type HighlightSwatchToken,
  type PlatformAccentToken,
  type PlatformTokenKey,
  type ThemeMode,
  type ThemePalette,
} from './themes.js';
import { typography, radii, motion } from './tokens.js';

export function getThemeTokens(mode: ThemeMode): ThemePalette {
  return themes[mode];
}

export function getPlatformAccent(
  platform: PlatformTokenKey,
  mode: ThemeMode = 'light',
): PlatformAccentToken {
  return themes[mode].platforms[platform];
}

export function getHighlightSwatch(
  color: HighlightSwatchKey,
  mode: ThemeMode = 'light',
): HighlightSwatchToken {
  return themes[mode].highlights[color];
}

/**
 * Generates CSS custom properties map for injecting into `:root` / `[data-theme="dark"]`.
 */
export function generateCssVariables(mode: ThemeMode): Record<string, string> {
  const t = themes[mode];
  const vars: Record<string, string> = {
    '--cd-surface-canvas': t.surface.canvas,
    '--cd-surface-elevated': t.surface.elevated,
    '--cd-surface-subtle': t.surface.subtle,
    '--cd-surface-sunken': t.surface.sunken,
    '--cd-surface-glass': t.surface.glass,
    '--cd-surface-overlay': t.surface.overlay,
    '--cd-border-hairline': t.surface.borderHairline,
    '--cd-border-strong': t.surface.borderStrong,
    '--cd-focus-ring': t.surface.focusRing,

    '--cd-ink-primary': t.ink.primary,
    '--cd-ink-secondary': t.ink.secondary,
    '--cd-ink-muted': t.ink.muted,
    '--cd-ink-subtle': t.ink.subtle,
    '--cd-ink-inverse': t.ink.inverse,
    '--cd-ink-accent': t.ink.accent,
    '--cd-ink-accent-hover': t.ink.accentHover,

    '--cd-shadow-sm': t.shadow.sm,
    '--cd-shadow-md': t.shadow.md,
    '--cd-shadow-lg': t.shadow.lg,
    '--cd-shadow-floating': t.shadow.floating,

    '--cd-font-editorial': typography.fontFamily.editorial,
    '--cd-font-sans': typography.fontFamily.sans,
    '--cd-font-mono': typography.fontFamily.mono,

    '--cd-radius-sm': radii.sm,
    '--cd-radius-md': radii.md,
    '--cd-radius-lg': radii.lg,
    '--cd-radius-xl': radii.xl,
    '--cd-ease-out': motion.easing.cssOutExpo,
    '--cd-ease-ui': motion.easing.cssOutQuint,
  };

  for (const [key, swatch] of Object.entries(t.highlights)) {
    vars[`--cd-hl-${key}-bg`] = swatch.bg;
    vars[`--cd-hl-${key}-bg-hover`] = swatch.bgHover;
    vars[`--cd-hl-${key}-border`] = swatch.border;
    vars[`--cd-hl-${key}-text`] = swatch.text;
    vars[`--cd-hl-${key}-dot`] = swatch.dot;
  }

  for (const [key, plat] of Object.entries(t.platforms)) {
    const cssKey = key.replace('_', '-');
    vars[`--cd-plat-${cssKey}-solid`] = plat.solid;
    vars[`--cd-plat-${cssKey}-bg`] = plat.softBg;
    vars[`--cd-plat-${cssKey}-border`] = plat.border;
    vars[`--cd-plat-${cssKey}-text`] = plat.text;
  }

  return vars;
}
