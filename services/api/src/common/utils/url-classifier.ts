import { SourceType } from '../../database/schema';

export interface ClassifiedUrl {
  sourceType: SourceType;
  canonicalUrl: string;
  originalUrl: string;
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ref',
  'ref_src',
  'ref_url',
  'si',
  'feature',
  'pp',
  's',
  't',
]);

export function classifyAndCanonicalizeUrl(
  rawUrl: string,
  explicitSourceType?: SourceType,
): ClassifiedUrl {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  let detectedType: SourceType = 'blog';

  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtu.be' ||
    host === 'music.youtube.com'
  ) {
    if (parsed.pathname.startsWith('/shorts/')) {
      detectedType = 'youtube_short';
    } else {
      detectedType = 'youtube';
    }
  } else if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) {
    detectedType = 'linkedin';
  } else if (
    host === 'x.com' ||
    host === 'twitter.com' ||
    host === 'mobile.twitter.com' ||
    host === 'mobile.x.com'
  ) {
    detectedType = 'x';
  }

  const sourceType = explicitSourceType || detectedType;
  const canonicalUrl = canonicalizeUrl(parsed, sourceType);

  return {
    sourceType,
    canonicalUrl,
    originalUrl: trimmed,
  };
}

function canonicalizeUrl(parsed: URL, sourceType: SourceType): string {
  const copy = new URL(parsed.toString());
  const host = copy.hostname.toLowerCase().replace(/^www\./, '');

  if (sourceType === 'youtube' || sourceType === 'youtube_short') {
    if (host === 'youtu.be') {
      const id = copy.pathname.replace(/^\/+/, '').split('/')[0];
      if (id) {
        return `https://www.youtube.com/watch?v=${id}`;
      }
    }
    if (copy.pathname.startsWith('/shorts/')) {
      const id = copy.pathname.split('/')[2];
      if (id) {
        return `https://www.youtube.com/shorts/${id}`;
      }
    }
    const videoId = copy.searchParams.get('v');
    if (videoId) {
      return `https://www.youtube.com/watch?v=${videoId}`;
    }
  }

  if (sourceType === 'x') {
    copy.hostname = 'x.com';
  }

  for (const key of Array.from(copy.searchParams.keys())) {
    if (TRACKING_PARAMS.has(key.toLowerCase())) {
      copy.searchParams.delete(key);
    }
  }
  copy.hash = '';

  const result = copy.toString();
  return result.endsWith('/') && copy.pathname !== '/'
    ? result.slice(0, -1)
    : result;
}

export type TimeBudgetFilter = 'quick' | 'break' | 'deep';

export interface TimeBudgetBounds {
  minSeconds: number;
  maxSeconds: number | null;
}

/**
 * Matches CueDeck Time-Budget Smart Queues:
 * - quick: <= 180s (Quick < 3m)
 * - break: 181s .. 900s (Break 3–15m, covering 5–10m & short articles)
 * - deep:  > 900s (Deep Dive 15m+)
 */
export function getTimeBudgetBounds(budget: TimeBudgetFilter): TimeBudgetBounds {
  switch (budget) {
    case 'quick':
      return { minSeconds: 1, maxSeconds: 180 };
    case 'break':
      return { minSeconds: 181, maxSeconds: 900 };
    case 'deep':
      return { minSeconds: 901, maxSeconds: null };
  }
}

export function formatSecondsToTimestamp(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}
