import {
  extractDomainFromUrl,
  type ContentSection,
  type SourceType,
} from '@cuedeck/types';

export function formatDuration(totalSeconds?: number | null): string {
  if (!totalSeconds || totalSeconds <= 0) return '00:00';
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatReadTime(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '1 min read';
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${mins} min read`;
}

export function extractDomain(rawUrl: string): string {
  const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  return extractDomainFromUrl(normalized) || 'web.link';
}

export function getSourceLabel(sourceType: SourceType): string {
  switch (sourceType) {
    case 'youtube':
      return 'YouTube';
    case 'youtube_short':
      return 'Short';
    case 'blog':
      return 'Blog';
    case 'linkedin':
      return 'LinkedIn';
    case 'x':
      return 'X';
    case 'other':
      return 'Link';
  }
}

export function getOpenInLabel(sourceType: SourceType): string {
  switch (sourceType) {
    case 'youtube':
    case 'youtube_short':
      return 'Open in YouTube ↗';
    case 'linkedin':
      return 'Open in LinkedIn ↗';
    case 'x':
      return 'Open in X ↗';
    case 'blog':
    case 'other':
      return 'Open in Browser ↗';
  }
}

export function getSectionLabel(section: ContentSection): string {
  switch (section) {
    case 'videos':
      return 'Videos';
    case 'blogs':
      return 'Blogs';
    case 'linkedin':
      return 'LinkedIn';
    case 'x':
      return 'X';
    case 'other':
      return 'Other';
    case 'ideas':
      return 'Ideas';
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CD';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function relativeDate(iso: string): string {
  const diffMin = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (diffMin < 2) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay === 1) return 'yesterday';
  if (diffDay < 30) return `${diffDay}d ago`;
  return `${Math.round(diffDay / 30)}mo ago`;
}

export function deterministicSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}
