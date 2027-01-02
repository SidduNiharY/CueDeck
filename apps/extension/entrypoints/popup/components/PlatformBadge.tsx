import React from 'react';
import type { SourceType } from '@cuedeck/types';
import { getPlatformAccent, type ThemeMode } from '@cuedeck/ui-tokens';

interface PlatformBadgeProps {
  sourceType: SourceType;
  theme: ThemeMode;
}

const DESIGN_PLATFORM_DOT: Record<SourceType, Record<ThemeMode, string>> = {
  youtube: { light: '#D9382E', dark: '#F26457' },
  youtube_short: { light: '#D9382E', dark: '#F26457' },
  blog: { light: '#2D7A5E', dark: '#58B894' },
  linkedin: { light: '#1D67A8', dark: '#5CA1E3' },
  x: { light: '#1C1917', dark: '#E7E5E4' },
  other: { light: '#57534E', dark: '#A8A49C' },
};

export function PlatformBadge({ sourceType, theme }: PlatformBadgeProps) {
  const token = getPlatformAccent(sourceType, theme);
  const dot = DESIGN_PLATFORM_DOT[sourceType][theme];

  return (
    <span
      className="platform-badge"
      style={{
        background:
          theme === 'dark'
            ? 'rgba(22, 23, 27, 0.88)'
            : 'rgba(255, 255, 255, 0.92)',
        color: theme === 'dark' ? '#F3F1EC' : '#1C1917',
        border: `1px solid ${token.border}`,
      }}
    >
      <span className="platform-dot" style={{ background: dot }} />
      {token.label}
    </span>
  );
}

export function getPlatformDotColor(sourceType: SourceType, theme: ThemeMode): string {
  return DESIGN_PLATFORM_DOT[sourceType][theme];
}
