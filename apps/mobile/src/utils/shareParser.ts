import {
  detectSourceTypeFromUrl,
  extractDomainFromUrl,
  getSectionForSourceType,
  type SourceType,
} from '@cuedeck/types';
import type { ParsedSharePayload, RawSharePayload } from '../types/mobile.js';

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
 * Extracts the first HTTP(S) URL from `webUrl` or freeform share text
 * (e.g., LinkedIn / X / YouTube mobile share sheets often send "Title https://...").
 */
export function extractUrlFromShareText(text?: string | null): string | null {
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  const match = trimmed.match(URL_REGEX);
  if (match && match[0]) {
    return stripTrailingPunctuation(match[0]);
  }
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

/**
 * Normalizes a shared URL by stripping mobile tracking parameters while preserving
 * meaningful params (`v`, `list` on YouTube).
 */
export function canonicalizeSharedUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const isX =
      host === 'x.com' || host === 'twitter.com' || host === 'mobile.twitter.com';

    for (const key of [...parsed.searchParams.keys()]) {
      const lower = key.toLowerCase();
      if (TRACKING_PARAMS.has(lower)) {
        parsed.searchParams.delete(key);
      } else if (isX && (lower === 's' || lower === 't')) {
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
  if (
    sourceType === 'x' &&
    segments[0] &&
    segments[0] !== 'i' &&
    segments[0] !== 'intent'
  ) {
    return `@${segments[0].replace(/^@/, '')}`;
  }
  if (sourceType === 'linkedin') {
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

function deriveTitleFromUrl(
  url: URL,
  sourceType: SourceType,
  domain: string,
  authorHandle?: string,
): string {
  const segments = url.pathname.split('/').filter(Boolean);
  const last = segments[segments.length - 1];

  if (sourceType === 'youtube_short') return 'Saved YouTube Short';
  if (sourceType === 'youtube') return 'Saved YouTube Video';
  if (sourceType === 'x') {
    return authorHandle ? `Post by ${authorHandle}` : 'Saved X Link';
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
    return authorHandle ? `LinkedIn post by ${authorHandle}` : 'Saved LinkedIn Link';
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
  return domain || 'Saved Link';
}

/**
 * Parses an incoming iOS Share Extension or Android ACTION_SEND payload into a
 * normalized CueDeck v2 link payload with dedicated section routing (`videos`,
 * `blogs`, `linkedin`, `x`, `other`) and a lightweight plain-text `savedExcerpt` backup.
 */
export function parseShareIntentPayload(raw: RawSharePayload): ParsedSharePayload {
  const rawUrl =
    (raw.webUrl && extractUrlFromShareText(raw.webUrl)) ??
    extractUrlFromShareText(raw.text);

  if (!rawUrl) {
    return {
      valid: false,
      url: null,
      canonicalUrl: null,
      sourceType: 'other',
      section: 'other',
      domain: '',
      title: raw.title?.trim() || 'Shared Note',
      savedExcerpt: raw.text?.trim()?.slice(0, 600) || undefined,
      reason: 'No URL detected in shared payload',
    };
  }

  const canonicalUrl = canonicalizeSharedUrl(rawUrl);
  const sourceType = detectSourceTypeFromUrl(canonicalUrl);
  const section = getSectionForSourceType(sourceType);
  const domain = extractDomainFromUrl(canonicalUrl);

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(canonicalUrl);
  } catch {
    return {
      valid: false,
      url: rawUrl,
      canonicalUrl: null,
      sourceType: 'other',
      section: 'other',
      domain,
      title: raw.title?.trim() || 'Invalid URL',
      reason: 'Malformed URL',
    };
  }

  const authorHandle = extractAuthorHandle(parsedUrl, sourceType);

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
    deriveTitleFromUrl(parsedUrl, sourceType, domain, authorHandle);

  const savedExcerpt =
    raw.description?.trim().slice(0, 600) ||
    (surroundingText.length > 0 ? surroundingText.slice(0, 600) : undefined);

  const authorName = authorHandle ? authorHandle.replace(/^@/, '') : domain;

  return {
    valid: true,
    url: rawUrl,
    canonicalUrl,
    sourceType,
    section,
    domain,
    title,
    authorHandle,
    authorName,
    savedExcerpt,
  };
}
