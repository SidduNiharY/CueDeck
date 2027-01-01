export const typography = {
  fontFamily: {
    editorial:
      "'Instrument Serif', 'Newsreader', 'Iowan Old Style', Georgia, serif",
    sans: "'Geist', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    mono: "'JetBrains Mono', 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  },
  scale: {
    display: { size: '2rem', lineHeight: '1.15', letterSpacing: '-0.025em', weight: 500 },
    h1: { size: '1.625rem', lineHeight: '1.22', letterSpacing: '-0.02em', weight: 600 },
    h2: { size: '1.25rem', lineHeight: '1.3', letterSpacing: '-0.015em', weight: 600 },
    h3: { size: '1.0625rem', lineHeight: '1.38', letterSpacing: '-0.01em', weight: 600 },
    body: { size: '0.9375rem', lineHeight: '1.55', letterSpacing: '0em', weight: 400 },
    bodySm: { size: '0.84375rem', lineHeight: '1.5', letterSpacing: '0em', weight: 400 },
    caption: { size: '0.75rem', lineHeight: '1.4', letterSpacing: '0.01em', weight: 500 },
    micro: { size: '0.6875rem', lineHeight: '1.3', letterSpacing: '0.03em', weight: 600 },
    mono: { size: '0.75rem', lineHeight: '1.35', letterSpacing: '-0.01em', weight: 500 },
    readerBody: { size: '1.125rem', lineHeight: '1.78', letterSpacing: '-0.004em', weight: 400 },
  },
  readerMeasure: {
    narrow: '58ch',
    comfortable: '66ch',
    wide: '76ch',
  },
} as const;

export const spacing = {
  0: '0px',
  0.5: '2px',
  1: '4px',
  1.5: '6px',
  2: '8px',
  2.5: '10px',
  3: '12px',
  4: '16px',
  5: '20px',
  6: '24px',
  8: '32px',
  10: '40px',
  12: '48px',
  16: '64px',
} as const;

export const radii = {
  none: '0px',
  xs: '4px',
  sm: '6px',
  md: '10px',
  lg: '14px',
  xl: '18px',
  '2xl': '24px',
  pill: '9999px',
} as const;

export const layout = {
  sidebarWidth: 244,
  sidebarCollapsedWidth: 64,
  topbarHeight: 56,
  cardMaxWidth: 380,
  commandPaletteMaxWidth: 620,
} as const;

export const zIndex = {
  base: 0,
  sticky: 20,
  sidebar: 30,
  popover: 40,
  modal: 50,
  commandPalette: 60,
  toast: 70,
} as const;

/**
 * Tactile motion curves inspired by Emil Kowalski's interface craft.
 * Always honor `prefers-reduced-motion: reduce`.
 */
export const motion = {
  duration: {
    instant: 100,
    fast: 160,
    normal: 220,
    slow: 320,
    drawer: 380,
  },
  easing: {
    /** Crisp, decelerating ease-out for enter & hover interactions */
    outExpo: [0.19, 1, 0.22, 1] as const,
    /** Smooth UI state transitions (tabs, pills, accordions) */
    outQuint: [0.23, 1, 0.32, 1] as const,
    /** Subtle drawer/sheet curve */
    inOutCubic: [0.65, 0, 0.35, 1] as const,
    cssOutExpo: 'cubic-bezier(0.19, 1, 0.22, 1)',
    cssOutQuint: 'cubic-bezier(0.23, 1, 0.32, 1)',
  },
  spring: {
    snappy: { type: 'spring' as const, stiffness: 520, damping: 36, mass: 0.8 },
    gentle: { type: 'spring' as const, stiffness: 320, damping: 30, mass: 0.9 },
    tactile: { type: 'spring' as const, stiffness: 440, damping: 32, mass: 0.85 },
  },
} as const;
