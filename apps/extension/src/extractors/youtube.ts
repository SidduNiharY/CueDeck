import { extractDomainFromUrl } from '@cuedeck/types';
import type { CapturedPageData } from '@/src/types';
import {
  buildSnapshot,
  cleanInlineText,
  cleanText,
  getMetaContent,
  parseDurationToSeconds,
  safeIsoDate,
} from '@/src/lib/dom-utils';

export function extractYouTubeVideoId(rawUrl: string): {
  videoId?: string;
  isShort: boolean;
} {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const path = parsed.pathname;

    if (host === 'youtu.be') {
      const id = path.split('/').filter(Boolean)[0];
      return { videoId: id || undefined, isShort: false };
    }

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const shortMatch = /^\/shorts\/([A-Za-z0-9_-]{6,20})/.exec(path);
      if (shortMatch?.[1]) return { videoId: shortMatch[1], isShort: true };
      const embedMatch = /^\/(?:embed|live|v)\/([A-Za-z0-9_-]{6,20})/.exec(path);
      if (embedMatch?.[1]) return { videoId: embedMatch[1], isShort: false };
      const v = parsed.searchParams.get('v');
      if (v) return { videoId: v, isShort: false };
    }
  } catch {
    // ignore invalid URL
  }
  return { videoId: undefined, isShort: false };
}

function getDurationSeconds(doc: Document): number | undefined {
  const video = doc.querySelector<HTMLVideoElement>(
    'video.html5-main-video, #movie_player video, video',
  );
  if (video && Number.isFinite(video.duration) && video.duration > 0) {
    return Math.round(video.duration);
  }

  const metaDur = getMetaContent(doc, [
    'meta[itemprop="duration"]',
    'meta[property="video:duration"]',
  ]);
  const fromMeta = parseDurationToSeconds(metaDur);
  if (fromMeta) return fromMeta;

  const uiDur = doc.querySelector('.ytp-time-duration')?.textContent;
  const fromUi = parseDurationToSeconds(uiDur);
  if (fromUi) return fromUi;

  const ldScripts = doc.querySelectorAll('script[type="application/ld+json"]');
  for (const script of Array.from(ldScripts)) {
    try {
      const data = JSON.parse(script.textContent ?? '{}') as Record<string, unknown>;
      if (typeof data.duration === 'string') {
        const parsed = parseDurationToSeconds(data.duration);
        if (parsed) return parsed;
      }
    } catch {
      // ignore malformed JSON-LD
    }
  }

  return undefined;
}

export function extractYouTubeVideo(
  doc: Document,
  pageUrl: string,
  selectedText?: string,
): CapturedPageData {
  const { videoId, isShort } = extractYouTubeVideoId(pageUrl);
  const sourceType = isShort ? 'youtube_short' : 'youtube';
  const durationSeconds = getDurationSeconds(doc);

  const canonicalUrl = videoId
    ? isShort
      ? `https://www.youtube.com/shorts/${videoId}`
      : `https://www.youtube.com/watch?v=${videoId}`
    : pageUrl;

  const domain = extractDomainFromUrl(canonicalUrl) || 'youtube.com';

  const domTitle =
    cleanInlineText(
      doc.querySelector(
        'ytd-watch-metadata h1 yt-formatted-string, h1.ytd-watch-metadata, h1.title yt-formatted-string, ytd-reel-video-renderer[is-active] h2.title',
      )?.textContent,
    ) ||
    getMetaContent(doc, ['meta[property="og:title"]', 'meta[name="title"]']) ||
    cleanInlineText(doc.title).replace(/\s*-\s*YouTube$/i, '');

  const title = domTitle || (isShort ? 'YouTube Short' : 'YouTube Video');

  const authorName =
    cleanInlineText(
      doc.querySelector(
        'ytd-watch-metadata #channel-name a, #owner ytd-channel-name a, #upload-info #channel-name a, ytd-reel-player-header-renderer #channel-name a',
      )?.textContent ||
        doc.querySelector('link[itemprop="name"]')?.getAttribute('content'),
    ) ||
    getMetaContent(doc, ['meta[name="author"]']) ||
    undefined;

  const channelHandleHref = doc
    .querySelector<HTMLAnchorElement>(
      'ytd-watch-metadata #channel-name a[href*="/@"], #owner a[href*="/@"]',
    )
    ?.getAttribute('href');
  let authorHandle: string | undefined;
  if (channelHandleHref) {
    const m = /\/(@[A-Za-z0-9_.-]+)/.exec(channelHandleHref);
    if (m?.[1]) authorHandle = m[1];
  }

  const rawAvatar =
    doc
      .querySelector<HTMLImageElement>(
        '#owner #avatar img, ytd-video-owner-renderer #img',
      )
      ?.getAttribute('src') ?? undefined;
  const authorAvatarUrl = rawAvatar?.startsWith('http') ? rawAvatar : undefined;

  const coverUrl =
    (videoId
      ? `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`
      : undefined) ??
    getMetaContent(doc, [
      'meta[property="og:image"]',
      'meta[name="twitter:image"]',
    ]);

  const description =
    cleanText(
      doc.querySelector('#description-inline-expander, #description')?.textContent,
      360,
    ) ||
    getMetaContent(doc, [
      'meta[property="og:description"]',
      'meta[name="description"]',
    ]);

  const savedExcerpt =
    cleanText(selectedText || description, 360) || undefined;

  const publishedAt = safeIsoDate(
    getMetaContent(doc, [
      'meta[itemprop="datePublished"]',
      'meta[itemprop="uploadDate"]',
    ]),
  );

  const snapshot = buildSnapshot({
    title,
    authorName,
    authorHandle,
    authorAvatarUrl,
    coverUrl,
    savedExcerpt,
    publishedAt,
  });

  return {
    url: pageUrl,
    canonicalUrl,
    domain,
    sourceType,
    section: 'videos',
    title,
    authorName,
    authorHandle,
    authorAvatarUrl,
    coverUrl,
    savedExcerpt,
    durationSeconds,
    excerptBackupCaptured: Boolean(savedExcerpt),
    publishedAt,
    selectedText: selectedText ? cleanText(selectedText, 2000) : undefined,
    snapshot,
  };
}
