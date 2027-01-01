/**
 * Shared DOM extraction helpers — pure and safe for both browser content scripts
 * and happy-dom / jsdom unit tests.
 */

export function cleanText(value: string | null | undefined, maxLen = 0): string {
  if (!value) return '';
  const normalized = value
    .replace(/\u200b|\u200c|\u200d|\ufeff/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (maxLen > 0 && normalized.length > maxLen) {
    return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
  }
  return normalized;
}

export function cleanInlineText(value: string | null | undefined, maxLen = 0): string {
  if (!value) return '';
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (maxLen > 0 && normalized.length > maxLen) {
    return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
  }
  return normalized;
}

export function getMetaContent(
  doc: Document,
  selectors: string[],
): string | undefined {
  for (const selector of selectors) {
    const el = doc.querySelector(selector);
    const content = el?.getAttribute('content') ?? el?.getAttribute('value');
    const cleaned = cleanInlineText(content);
    if (cleaned) return cleaned;
  }
  return undefined;
}

export function toAbsoluteUrl(
  raw: string | null | undefined,
  baseUrl: string,
): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return undefined;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return undefined;
    }
    return resolved.toString();
  } catch {
    return undefined;
  }
}

export function dedupeUrls(urls: Array<string | undefined | null>, max = 20): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const url of urls) {
    if (!url) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= max) break;
  }
  return out;
}

export function stripTrackingParams(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    const trackingPrefixes = ['utm_', 'mc_', 'ga_'];
    const trackingExact = new Set([
      'fbclid',
      'gclid',
      'ref',
      'ref_src',
      'ref_url',
      'si',
      's',
      't',
      'rcm',
      'trackingId',
      'lipi',
      'licu',
      'midToken',
      'midSig',
      'trk',
      'trkEmail',
    ]);
    for (const key of Array.from(url.searchParams.keys())) {
      const lower = key.toLowerCase();
      if (
        trackingExact.has(key) ||
        trackingExact.has(lower) ||
        trackingPrefixes.some((prefix) => lower.startsWith(prefix))
      ) {
        url.searchParams.delete(key);
      }
    }
    url.hash = '';
    return url.toString();
  } catch {
    return rawUrl;
  }
}

export function getCanonicalLink(doc: Document, fallbackUrl: string): string {
  const canonical = doc
    .querySelector<HTMLLinkElement>('link[rel="canonical"]')
    ?.getAttribute('href');
  const resolved = toAbsoluteUrl(canonical, fallbackUrl);
  return stripTrackingParams(resolved ?? fallbackUrl);
}

/**
 * Parses duration strings like "42:18", "1:04:33", or ISO-8601 "PT1H4M33S".
 */
export function parseDurationToSeconds(raw: string | null | undefined): number | undefined {
  if (!raw) return undefined;
  const str = raw.trim();

  // ISO-8601 duration (e.g. PT1H12M30S)
  const isoMatch = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(str);
  if (isoMatch) {
    const h = Number(isoMatch[1] ?? 0);
    const m = Number(isoMatch[2] ?? 0);
    const s = Number(isoMatch[3] ?? 0);
    const total = h * 3600 + m * 60 + s;
    return total > 0 ? total : undefined;
  }

  // Colon clock format (e.g. 14:32 or 1:02:15)
  const clockMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(str);
  if (clockMatch) {
    if (clockMatch[3] !== undefined) {
      return (
        Number(clockMatch[1]) * 3600 +
        Number(clockMatch[2]) * 60 +
        Number(clockMatch[3])
      );
    }
    return Number(clockMatch[1]) * 60 + Number(clockMatch[2]);
  }

  // Numeric seconds query param (e.g. "872" or "872s")
  const secMatch = /^(\d+)(?:\.\d+)?s?$/i.exec(str);
  if (secMatch) {
    const val = Number(secMatch[1]);
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : undefined;
  }

  // Compound YouTube time param (e.g. "1m30s", "2h3m4s")
  const compoundMatch = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(str);
  if (compoundMatch && (compoundMatch[1] || compoundMatch[2] || compoundMatch[3])) {
    const total =
      Number(compoundMatch[1] ?? 0) * 3600 +
      Number(compoundMatch[2] ?? 0) * 60 +
      Number(compoundMatch[3] ?? 0);
    return total > 0 ? total : undefined;
  }

  return undefined;
}

export function estimateReadTimeSeconds(text: string, wordsPerMinute = 220): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 60;
  return Math.max(30, Math.round((words / wordsPerMinute) * 60));
}

export function safeIsoDate(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

export function pickBestImgSrc(img: HTMLImageElement, baseUrl: string): string | undefined {
  const srcset = img.getAttribute('srcset') || img.getAttribute('data-srcset');
  if (srcset) {
    const candidates = srcset
      .split(',')
      .map((entry) => entry.trim())
      .map((entry) => {
        const [urlPart, sizePart] = entry.split(/\s+/);
        const weight = sizePart?.endsWith('w')
          ? parseInt(sizePart, 10)
          : sizePart?.endsWith('x')
            ? parseFloat(sizePart) * 1000
            : 0;
        return { url: urlPart, weight: Number.isFinite(weight) ? weight : 0 };
      })
      .filter((c) => Boolean(c.url))
      .sort((a, b) => b.weight - a.weight);

    const best = candidates[0]?.url;
    const resolved = toAbsoluteUrl(best, baseUrl);
    if (resolved) return resolved;
  }

  return (
    toAbsoluteUrl(img.getAttribute('data-delayed-url'), baseUrl) ??
    toAbsoluteUrl(img.getAttribute('data-src'), baseUrl) ??
    toAbsoluteUrl(img.getAttribute('src'), baseUrl) ??
    toAbsoluteUrl(img.currentSrc, baseUrl)
  );
}

export function isLikelyAvatarOrTinyIcon(img: HTMLImageElement, src: string): boolean {
  const lower = src.toLowerCase();
  if (
    lower.includes('emoji') ||
    lower.includes('profile-displayphoto-shrink_100') ||
    lower.includes('entity-ghost') ||
    lower.includes('/icon') ||
    lower.endsWith('.svg')
  ) {
    return true;
  }
  const widthAttr = Number(img.getAttribute('width') || 0);
  const heightAttr = Number(img.getAttribute('height') || 0);
  if ((widthAttr > 0 && widthAttr < 80) || (heightAttr > 0 && heightAttr < 80)) {
    return true;
  }
  return false;
}

export function buildSnapshot(params: {
  title?: string;
  authorName?: string;
  authorHandle?: string;
  authorAvatarUrl?: string;
  coverUrl?: string;
  mediaUrls?: string[];
  previewExcerpt?: string;
  rawText?: string;
  rawHtml?: string;
  publishedAt?: string;
}) {
  return {
    ...(params.title ? { title: params.title.slice(0, 500) } : {}),
    ...(params.authorName ? { authorName: params.authorName.slice(0, 200) } : {}),
    ...(params.authorHandle ? { authorHandle: params.authorHandle.slice(0, 120) } : {}),
    ...(params.authorAvatarUrl ? { authorAvatarUrl: params.authorAvatarUrl } : {}),
    ...(params.coverUrl ? { coverUrl: params.coverUrl } : {}),
    ...(params.mediaUrls && params.mediaUrls.length > 0
      ? { mediaUrls: params.mediaUrls.slice(0, 20) }
      : {}),
    ...(params.previewExcerpt
      ? { previewExcerpt: params.previewExcerpt.slice(0, 1000) }
      : {}),
    ...(params.rawText ? { rawText: params.rawText.slice(0, 500_000) } : {}),
    ...(params.rawHtml ? { rawHtml: params.rawHtml.slice(0, 2_000_000) } : {}),
    ...(params.publishedAt ? { publishedAt: params.publishedAt } : {}),
  };
}
