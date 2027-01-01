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
      if (shortMatch?.[1]) {
        return { videoId: shortMatch[1], isShort: true };
      }
      const embedMatch = /^\/(?:embed|live|v)\/([A-Za-z0-9_-]{6,20})/.exec(path);
      if (embedMatch?.[1]) {
        return { videoId: embedMatch[1], isShort: false };
      }
      const v = parsed.searchParams.get('v');
      if (v) return { videoId: v, isShort: false };
    }
  } catch {
    // ignore invalid URL
  }
  return { videoId: undefined, isShort: false };
}

function getCurrentPlaybackTimestamp(doc: Document, pageUrl: string): number | undefined {
  // 1. Live <video> element currentTime (most accurate for active watch tabs)
  const video = doc.querySelector<HTMLVideoElement>(
    'video.html5-main-video, #movie_player video, video',
  );
  if (video && Number.isFinite(video.currentTime) && video.currentTime >= 1) {
    return Math.floor(video.currentTime);
  }

  // 2. Player time display span (fallback when video element isn't readable)
  const timeDisplay = doc.querySelector('.ytp-time-current')?.textContent;
  const fromDisplay = parseDurationToSeconds(timeDisplay);
  if (fromDisplay && fromDisplay > 0) return fromDisplay;

  // 3. URL query param (?t= or ?start=)
  try {
    const parsed = new URL(pageUrl);
    const tParam = parsed.searchParams.get('t') ?? parsed.searchParams.get('start');
    const fromParam = parseDurationToSeconds(tParam);
    if (fromParam && fromParam > 0) return fromParam;
  } catch {
    // ignore
  }

  return undefined;
}

function getDurationSeconds(doc: Document): number | undefined {
  // 1. <video> duration
  const video = doc.querySelector<HTMLVideoElement>(
    'video.html5-main-video, #movie_player video, video',
  );
  if (video && Number.isFinite(video.duration) && video.duration > 0) {
    return Math.round(video.duration);
  }

  // 2. Schema.org meta tag
  const metaDur = getMetaContent(doc, [
    'meta[itemprop="duration"]',
    'meta[property="video:duration"]',
  ]);
  const fromMeta = parseDurationToSeconds(metaDur);
  if (fromMeta) return fromMeta;

  // 3. Player UI total duration badge
  const uiDur = doc.querySelector('.ytp-time-duration')?.textContent;
  const fromUi = parseDurationToSeconds(uiDur);
  if (fromUi) return fromUi;

  // 4. JSON-LD VideoObject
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

  const currentTimestampSeconds = getCurrentPlaybackTimestamp(doc, pageUrl);
  const durationSeconds = getDurationSeconds(doc);

  // Canonical URL (preserves ?t= resume timestamp when > 0)
  let canonicalUrl = pageUrl;
  if (videoId) {
    canonicalUrl = isShort
      ? `https://www.youtube.com/shorts/${videoId}`
      : `https://www.youtube.com/watch?v=${videoId}`;
    if (!isShort && currentTimestampSeconds && currentTimestampSeconds > 0) {
      canonicalUrl = `${canonicalUrl}&t=${currentTimestampSeconds}`;
    }
  }

  // Title
  const domTitle =
    cleanInlineText(
      doc.querySelector(
        'ytd-watch-metadata h1 yt-formatted-string, h1.ytd-watch-metadata, h1.title yt-formatted-string, ytd-reel-video-renderer[is-active] h2.title',
      )?.textContent,
    ) ||
    getMetaContent(doc, ['meta[property="og:title"]', 'meta[name="title"]']) ||
    cleanInlineText(doc.title).replace(/\s*-\s*YouTube$/i, '');

  const title = domTitle || (isShort ? 'YouTube Short' : 'YouTube Video');

  // Channel name
  const authorName =
    cleanInlineText(
      doc.querySelector(
        'ytd-watch-metadata #channel-name a, #owner ytd-channel-name a, #upload-info #channel-name a, ytd-reel-player-header-renderer #channel-name a, link[itemprop="name"]',
      )?.textContent ||
        doc.querySelector('link[itemprop="name"]')?.getAttribute('content'),
    ) ||
    getMetaContent(doc, ['meta[name="author"]']) ||
    undefined;

  const channelHandleEl = doc.querySelector<HTMLAnchorElement>(
    'ytd-watch-metadata #channel-name a[href*="/@"], #owner a[href*="/@"]',
  );
  let authorHandle: string | undefined;
  const channelHandleHref = channelHandleEl?.getAttribute('href');
  if (channelHandleHref) {
    const m = /\/(@[A-Za-z0-9_.-]+)/.exec(channelHandleHref);
    if (m?.[1]) authorHandle = m[1];
  }

  const authorAvatarUrl =
    doc
      .querySelector<HTMLImageElement>(
        '#owner #avatar img, ytd-video-owner-renderer #img',
      )
      ?.getAttribute('src') ?? undefined;

  // HD thumbnail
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
      1000,
    ) ||
    getMetaContent(doc, [
      'meta[property="og:description"]',
      'meta[name="description"]',
    ]);

  const previewExcerpt =
    cleanInlineText(selectedText || description, 260) || undefined;

  const publishedAt = safeIsoDate(
    getMetaContent(doc, [
      'meta[itemprop="datePublished"]',
      'meta[itemprop="uploadDate"]',
    ]),
  );

  const mediaUrls = coverUrl ? [coverUrl] : [];

  const snapshot = buildSnapshot({
    title,
    authorName,
    authorHandle,
    authorAvatarUrl: authorAvatarUrl?.startsWith('http')
      ? authorAvatarUrl
      : undefined,
    coverUrl,
    mediaUrls,
    previewExcerpt,
    rawText: description || undefined,
    publishedAt,
  });

  return {
    url: pageUrl,
    canonicalUrl,
    sourceType,
    title,
    authorName,
    authorHandle,
    authorAvatarUrl: authorAvatarUrl?.startsWith('http')
      ? authorAvatarUrl
      : undefined,
    coverUrl,
    previewExcerpt,
    rawText: description || undefined,
    mediaUrls,
    durationSeconds,
    currentTimestampSeconds,
    domSnapshotCaptured: Boolean(domTitle || durationSeconds || currentTimestampSeconds),
    publishedAt,
    selectedText: selectedText ? cleanText(selectedText, 2000) : undefined,
    snapshot,
  };
}
