import { detectSourceTypeFromUrl, type SourceType } from '@cuedeck/types';
import type { ParsedSharePayload, RawSharePayload } from '../types/mobile.js';
import { extractDomain, extractYouTubeId } from './format.js';

const URL_REGEX = /https?:\/\/[^\s<>"')\]}]+/gi;

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'igshid',
  'si',
  'rcm',
  'trk',
  'trackingid',
  'ref_src',
  'ref_url',
]);

function stripTrailingPunctuation(raw: string): string {
  return raw.replace(/[.,!?;:]+$/g, '');
}

/**
 * Extracts the first HTTP(S) URL from either `webUrl` or freeform share text
 * (e.g. LinkedIn / X / YouTube mobile share sheets often send "Title https://...").
 */
export function extractUrlFromShareText(text?: string | null): string | null {
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  const match = trimmed.match(URL_REGEX);
  if (match && match[0]) {
    return stripTrailingPunctuation(match[0]);
  }
  // Support bare domain paste like "engineering.cuedeck.dev/sync"
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

/**
 * Parses YouTube `t` / `start` query parameters (`90`, `1m30s`, `1h2m3s`).
 */
export function parseYouTubeStartSeconds(url: URL): number | undefined {
  const raw = url.searchParams.get('t') ?? url.searchParams.get('start');
  if (!raw) return undefined;
  if (/^\d+$/.test(raw)) {
    const val = Number.parseInt(raw, 10);
    return val > 0 ? val : undefined;
  }
  const match = raw.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!match) return undefined;
  const hours = match[1] ? Number.parseInt(match[1], 10) : 0;
  const mins = match[2] ? Number.parseInt(match[2], 10) : 0;
  const secs = match[3] ? Number.parseInt(match[3], 10) : 0;
  const total = hours * 3600 + mins * 60 + secs;
  return total > 0 ? total : undefined;
}

/**
 * Normalizes a shared URL by stripping mobile tracking parameters while preserving
 * meaningful query params (`v`, `list`, `t` on YouTube).
 */
export function canonicalizeSharedUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const isX = host === 'x.com' || host === 'twitter.com' || host === 'mobile.twitter.com';

    const keys = [...parsed.searchParams.keys()];
    for (const key of keys) {
      const lower = key.toLowerCase();
      if (TRACKING_PARAMS.has(lower)) {
        parsed.searchParams.delete(key);
      } else if (isX && (lower === 's' || lower === 't')) {
        // X mobile share appends ?s=20&t=... tracking tokens
        parsed.searchParams.delete(key);
      }
    }

    if (host === 'mobile.twitter.com') {
      parsed.hostname = 'x.com';
    }
    if (host === 'm.youtube.com') {
      parsed.hostname = 'www.youtube.com';
    }

    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

function extractAuthorHandle(url: URL, sourceType: SourceType): string | undefined {
  const segments = url.pathname.split('/').filter(Boolean);
  if (sourceType === 'x' && segments[0] && segments[0] !== 'i' && segments[0] !== 'intent') {
    return `@${segments[0].replace(/^@/, '')}`;
  }
  if (sourceType === 'linkedin') {
    // /posts/arjunmehta_slug or /in/arjunmehta
    if (segments[0] === 'posts' && segments[1]) {
      const handle = segments[1].split('_')[0];
      return handle ? `@${handle}` : undefined;
    }
    if (segments[0] === 'in' && segments[1]) {
      return `@${segments[1]}`;
    }
  }
  return undefined;
}

function deriveTitleFromUrl(url: URL, sourceType: SourceType, authorHandle?: string): string {
  const segments = url.pathname.split('/').filter(Boolean);
  const last = segments[segments.length - 1];

  if (sourceType === 'youtube_short') {
    return 'Saved YouTube Short';
  }
  if (sourceType === 'youtube') {
    return 'Saved YouTube Video';
  }
  if (sourceType === 'x') {
    return authorHandle ? `Thread by ${authorHandle}` : 'Saved X Post';
  }
  if (sourceType === 'linkedin') {
    if (last && last.includes('_')) {
      const readable = last
        .split('_')
        .slice(1)
        .join(' ')
        .replace(/-activity-\d+.*$/i, '')
        .replace(/[-_]+/g, ' ')
        .trim();
      if (readable.length >= 6) {
        return readable.charAt(0).toUpperCase() + readable.slice(1);
      }
    }
    return authorHandle ? `LinkedIn post by ${authorHandle}` : 'Saved LinkedIn Post';
  }

  if (last) {
    const cleaned = decodeURIComponent(last)
      .replace(/\.(html|htm|md|php)$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    if (cleaned.length >= 4) {
      return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }
  }
  return extractDomain(url.toString());
}

/**
 * Parses an incoming iOS Share Extension or Android ACTION_SEND payload into a
 * normalized CueDeck capture payload ready for instant `<150ms` persistence.
 */
export function parseShareIntentPayload(raw: RawSharePayload): ParsedSharePayload {
  const mediaUris = (raw.files ?? [])
    .filter((f) => Boolean(f?.path))
    .map((f) => f.path);

  const rawUrl =
    (raw.webUrl && extractUrlFromShareText(raw.webUrl)) ??
    extractUrlFromShareText(raw.text);

  if (!rawUrl) {
    return {
      valid: false,
      url: null,
      canonicalUrl: null,
      sourceType: 'blog',
      domain: '',
      title: raw.title?.trim() || 'Shared Note',
      rawText: raw.text?.trim() || undefined,
      mediaUris,
      reason: 'No URL detected in shared payload',
    };
  }

  const canonicalUrl = canonicalizeSharedUrl(rawUrl);
  const sourceType = detectSourceTypeFromUrl(canonicalUrl);
  const domain = extractDomain(canonicalUrl);

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(canonicalUrl);
  } catch {
    return {
      valid: false,
      url: rawUrl,
      canonicalUrl: null,
      sourceType: 'blog',
      domain,
      title: raw.title?.trim() || 'Invalid URL',
      mediaUris,
      reason: 'Malformed URL',
    };
  }

  const authorHandle = extractAuthorHandle(parsedUrl, sourceType);
  const youtubeVideoId =
    sourceType === 'youtube' || sourceType === 'youtube_short'
      ? extractYouTubeId(canonicalUrl)
      : undefined;
  const startSeconds =
    sourceType === 'youtube' || sourceType === 'youtube_short'
      ? parseYouTubeStartSeconds(parsedUrl)
      : undefined;

  // Strip the URL itself out of surrounding share text to obtain clean title/excerpt copy
  const surroundingText = (raw.text ?? '')
    .replace(URL_REGEX, '')
    .replace(/\s+/g, ' ')
    .trim();

  const metaTitle = raw.title?.trim();
  const titleFromCopy =
    surroundingText.length >= 6 && surroundingText.length <= 160
      ? surroundingText.replace(/[:\-–—|]+$/, '').trim()
      : surroundingText.length > 160
        ? `${surroundingText.slice(0, 118).trim()}…`
        : undefined;

  const title =
    metaTitle ||
    titleFromCopy ||
    deriveTitleFromUrl(parsedUrl, sourceType, authorHandle);

  const previewExcerpt =
    raw.description?.trim() ||
    (surroundingText.length > 0 && surroundingText !== title
      ? surroundingText.slice(0, 400)
      : undefined);

  const authorName = authorHandle
    ? authorHandle.replace(/^@/, '')
    : domain;

  return {
    valid: true,
    url: rawUrl,
    canonicalUrl,
    sourceType,
    domain,
    title,
    authorHandle,
    authorName,
    previewExcerpt,
    rawText: surroundingText || undefined,
    youtubeVideoId,
    startSeconds,
    mediaUris,
  };
}
