import type { CapturedPageData } from '@/src/types';
import {
  buildSnapshot,
  cleanInlineText,
  cleanText,
  dedupeUrls,
  estimateReadTimeSeconds,
  getMetaContent,
  isLikelyAvatarOrTinyIcon,
  pickBestImgSrc,
  safeIsoDate,
  stripTrackingParams,
  toAbsoluteUrl,
} from '@/src/lib/dom-utils';

const POST_CONTAINER_SELECTORS = [
  '.feed-shared-update-v2',
  'div[data-urn^="urn:li:activity:"]',
  'div[data-id^="urn:li:activity:"]',
  'article.feed-shared-update-v2',
  'article[data-urn]',
  'main article',
];

const POST_TEXT_SELECTORS = [
  '.feed-shared-update-v2__description',
  '.update-components-text',
  '.feed-shared-inline-show-more-text',
  '[data-test-id="main-feed-activity-card__commentary"]',
  '.attributed-text-segment-list__content',
];

const AUTHOR_NAME_SELECTORS = [
  '.update-components-actor__title span[aria-hidden="true"]',
  '.update-components-actor__name span[aria-hidden="true"]',
  '.update-components-actor__title',
  '.feed-shared-actor__name',
  '[data-test-id="main-feed-activity-card__entity-lockup"] a',
];

const AUTHOR_AVATAR_SELECTORS = [
  '.update-components-actor__avatar-image',
  '.update-components-actor__image img',
  '.feed-shared-actor__avatar-image',
  '.ivm-view-attr__img--centered',
];

const MEDIA_IMAGE_SELECTORS = [
  '.update-components-image__image',
  '.feed-shared-image__image',
  '.feed-shared-carousel img',
  '.update-components-linkedin-video__poster',
  '.feed-shared-document__container img',
  '.document-s-carousel__slide img',
  '.ssplayer-carousel-slide img',
  '.update-components-article__image img',
  '[data-test-id="feed-images-content"] img',
  'img.ivm-view-attr__img--centered',
];

function extractHandleFromProfileUrl(profileUrl: string | undefined): string | undefined {
  if (!profileUrl) return undefined;
  try {
    const parsed = new URL(profileUrl);
    const match = /\/(?:in|company|school)\/([^/?#]+)/i.exec(parsed.pathname);
    if (match?.[1]) {
      return `@${decodeURIComponent(match[1])}`;
    }
  } catch {
    // ignore malformed URL
  }
  return undefined;
}

function resolveCanonicalLinkedInUrl(
  doc: Document,
  pageUrl: string,
  container: Element | null,
): string {
  // Check URN attribute on post container
  const urn =
    container?.getAttribute('data-urn') ?? container?.getAttribute('data-id');
  if (urn && /^urn:li:(?:activity|ugcPost|share):\d+$/i.test(urn)) {
    return `https://www.linkedin.com/feed/update/${urn}/`;
  }

  // Check permalink inside container
  const permalink = container
    ?.querySelector<HTMLAnchorElement>('a[href*="/feed/update/"], a[href*="/posts/"]')
    ?.getAttribute('href');
  const resolvedPermalink = toAbsoluteUrl(permalink, pageUrl);
  if (resolvedPermalink) {
    return stripTrackingParams(resolvedPermalink);
  }

  // Check canonical link tag
  const canonical = doc
    .querySelector<HTMLLinkElement>('link[rel="canonical"]')
    ?.getAttribute('href');
  const resolvedCanonical = toAbsoluteUrl(canonical, pageUrl);
  if (resolvedCanonical && resolvedCanonical.includes('linkedin.com')) {
    return stripTrackingParams(resolvedCanonical);
  }

  return stripTrackingParams(pageUrl);
}

function findPrimaryPostContainer(doc: Document): Element | null {
  for (const selector of POST_CONTAINER_SELECTORS) {
    const el = doc.querySelector(selector);
    if (el) return el;
  }
  return doc.querySelector('main') ?? null;
}

function extractPostText(scope: ParentNode): string {
  for (const selector of POST_TEXT_SELECTORS) {
    const el = scope.querySelector(selector);
    if (el) {
      const text = cleanText(el.textContent);
      if (text.length > 0) {
        return text.replace(/\s*(?:…|\.\.\.)?\s*see more$/i, '').trim();
      }
    }
  }
  return '';
}

function extractCarouselAndImages(
  container: Element | null,
  doc: Document,
  pageUrl: string,
  authorAvatarUrl?: string,
): { mediaUrls: string[]; slideCount: number } {
  const scope = container ?? doc;
  const rawUrls: Array<string | undefined> = [];

  for (const selector of MEDIA_IMAGE_SELECTORS) {
    const imgs = scope.querySelectorAll<HTMLImageElement>(selector);
    imgs.forEach((img) => {
      // Skip explicit author avatar images
      if (img.closest('.update-components-actor__container, .feed-shared-actor__container')) {
        return;
      }
      const src = pickBestImgSrc(img, pageUrl);
      if (!src) return;
      if (authorAvatarUrl && src === authorAvatarUrl) return;
      if (isLikelyAvatarOrTinyIcon(img, src)) return;
      rawUrls.push(src);
    });
  }

  // Also grab background-image posters on carousel slides
  const bgNodes = scope.querySelectorAll<HTMLElement>(
    '.ssplayer-carousel-slide[style*="background-image"], .carousel-slide[style*="background-image"]',
  );
  bgNodes.forEach((node) => {
    const match = /background-image\s*:\s*url\((['"]?)([^'")]+)\1\)/i.exec(
      node.getAttribute('style') ?? '',
    );
    if (match?.[2]) {
      rawUrls.push(toAbsoluteUrl(match[2], pageUrl));
    }
  });

  // Fallback to og:image when feed DOM has no images
  if (rawUrls.length === 0) {
    const ogImg = getMetaContent(doc, [
      'meta[property="og:image"]',
      'meta[name="twitter:image"]',
    ]);
    if (ogImg) rawUrls.push(toAbsoluteUrl(ogImg, pageUrl));
  }

  const mediaUrls = dedupeUrls(rawUrls, 20);

  // Detect carousel slide count from indicator text (e.g. "1 / 7" or "12 pages")
  const indicatorText =
    scope.querySelector(
      '.ssplayer-pagination-count, .document-s-carousel__page-count, .feed-shared-carousel__pagination',
    )?.textContent ?? '';
  const fractionMatch = /(\d+)\s*(?:\/|of)\s*(\d+)/i.exec(indicatorText);
  const detectedTotal = fractionMatch?.[2] ? Number(fractionMatch[2]) : undefined;
  const slideCount = Math.max(mediaUrls.length, detectedTotal ?? 0);

  return { mediaUrls, slideCount };
}

export function extractLinkedInPost(
  doc: Document,
  pageUrl: string,
  selectedText?: string,
): CapturedPageData {
  const container = findPrimaryPostContainer(doc);
  const scope: ParentNode = container ?? doc;

  const rawText =
    extractPostText(scope) ||
    cleanText(
      getMetaContent(doc, [
        'meta[property="og:description"]',
        'meta[name="description"]',
      ]),
    );

  // Author name
  let authorName = '';
  for (const selector of AUTHOR_NAME_SELECTORS) {
    const el = scope.querySelector(selector);
    const cleaned = cleanInlineText(el?.textContent);
    if (cleaned) {
      authorName = cleaned.replace(/\s*•\s*(?:1st|2nd|3rd\+|Following).*$/i, '').trim();
      break;
    }
  }
  if (!authorName) {
    const ogTitle = getMetaContent(doc, ['meta[property="og:title"]']);
    if (ogTitle) {
      const m = /^(.+?)\s+on\s+LinkedIn/i.exec(ogTitle);
      if (m?.[1]) authorName = cleanInlineText(m[1]);
    }
  }

  // Author handle via profile link
  const profileLink = scope
    .querySelector<HTMLAnchorElement>(
      '.update-components-actor__meta-link, .update-components-actor__container-link, a[href*="/in/"], a[href*="/company/"]',
    )
    ?.getAttribute('href');
  const authorHandle = extractHandleFromProfileUrl(
    toAbsoluteUrl(profileLink, pageUrl),
  );

  // Author avatar
  let authorAvatarUrl: string | undefined;
  for (const selector of AUTHOR_AVATAR_SELECTORS) {
    const img = scope.querySelector<HTMLImageElement>(selector);
    if (img) {
      const src = pickBestImgSrc(img, pageUrl);
      if (src) {
        authorAvatarUrl = src;
        break;
      }
    }
  }

  // Post & carousel images
  const { mediaUrls, slideCount } = extractCarouselAndImages(
    container,
    doc,
    pageUrl,
    authorAvatarUrl,
  );
  const coverUrl = mediaUrls[0];

  const canonicalUrl = resolveCanonicalLinkedInUrl(doc, pageUrl, container);

  // Title: first concise line of post text, falling back to author + LinkedIn post
  const firstLine = cleanInlineText(rawText.split('\n')[0], 110);
  const title =
    firstLine ||
    cleanInlineText(getMetaContent(doc, ['meta[property="og:title"]']), 140) ||
    (authorName ? `${authorName} on LinkedIn` : 'LinkedIn Post');

  const previewExcerpt = cleanInlineText(selectedText || rawText, 280) || undefined;

  const timeEl = scope.querySelector('time[datetime]');
  const publishedAt = safeIsoDate(timeEl?.getAttribute('datetime'));

  const rawHtml = container ? container.innerHTML : undefined;

  const snapshot = buildSnapshot({
    title,
    authorName: authorName || undefined,
    authorHandle,
    authorAvatarUrl,
    coverUrl,
    mediaUrls,
    previewExcerpt,
    rawText: rawText || undefined,
    rawHtml,
    publishedAt,
  });

  return {
    url: pageUrl,
    canonicalUrl,
    sourceType: 'linkedin',
    title,
    authorName: authorName || undefined,
    authorHandle,
    authorAvatarUrl,
    coverUrl,
    previewExcerpt,
    rawText: rawText || undefined,
    rawHtml,
    mediaUrls,
    readTimeSeconds: rawText ? estimateReadTimeSeconds(rawText) : 60,
    slideCount: slideCount > 1 ? slideCount : undefined,
    domSnapshotCaptured: Boolean(rawText || mediaUrls.length > 0),
    publishedAt,
    selectedText: selectedText ? cleanText(selectedText, 2000) : undefined,
    snapshot,
  };
}
