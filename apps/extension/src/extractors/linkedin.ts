import { extractDomainFromUrl } from '@cuedeck/types';
import type { CapturedPageData } from '@/src/types';
import {
  buildSnapshot,
  cleanInlineText,
  cleanText,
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
];

const COVER_IMAGE_SELECTORS = [
  '.update-components-image__image',
  '.feed-shared-image__image',
  '.update-components-linkedin-video__poster',
  '.feed-shared-document__container img',
  '.document-s-carousel__slide img',
  '.update-components-article__image img',
  '[data-test-id="feed-images-content"] img',
  'img.ivm-view-attr__img--centered',
];

function extractHandleFromProfileUrl(profileUrl: string | undefined): string | undefined {
  if (!profileUrl) return undefined;
  try {
    const parsed = new URL(profileUrl);
    const match = /\/(?:in|company|school)\/([^/?#]+)/i.exec(parsed.pathname);
    if (match?.[1]) return `@${decodeURIComponent(match[1])}`;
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
  const urn =
    container?.getAttribute('data-urn') ?? container?.getAttribute('data-id');
  if (urn && /^urn:li:(?:activity|ugcPost|share):\d+$/i.test(urn)) {
    return `https://www.linkedin.com/feed/update/${urn}/`;
  }

  const permalink = container
    ?.querySelector<HTMLAnchorElement>('a[href*="/feed/update/"], a[href*="/posts/"]')
    ?.getAttribute('href');
  const resolvedPermalink = toAbsoluteUrl(permalink, pageUrl);
  if (resolvedPermalink) return stripTrackingParams(resolvedPermalink);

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
      const text = cleanText(el.textContent, 1200);
      if (text.length > 0) {
        return text.replace(/\s*(?:…|\.\.\.)?\s*see more$/i, '').trim();
      }
    }
  }
  return '';
}

function extractFirstCoverImage(
  container: Element | null,
  doc: Document,
  pageUrl: string,
  authorAvatarUrl?: string,
): string | undefined {
  const scope = container ?? doc;

  for (const selector of COVER_IMAGE_SELECTORS) {
    const imgs = scope.querySelectorAll<HTMLImageElement>(selector);
    for (const img of Array.from(imgs)) {
      if (img.closest('.update-components-actor__container, .feed-shared-actor__container')) {
        continue;
      }
      const src = pickBestImgSrc(img, pageUrl);
      if (!src) continue;
      if (authorAvatarUrl && src === authorAvatarUrl) continue;
      if (isLikelyAvatarOrTinyIcon(img, src)) continue;
      return src;
    }
  }

  const ogImg = getMetaContent(doc, [
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
  ]);
  return ogImg ? toAbsoluteUrl(ogImg, pageUrl) : undefined;
}

export function extractLinkedInPost(
  doc: Document,
  pageUrl: string,
  selectedText?: string,
): CapturedPageData {
  const container = findPrimaryPostContainer(doc);
  const scope: ParentNode = container ?? doc;

  const postText =
    extractPostText(scope) ||
    cleanText(
      getMetaContent(doc, [
        'meta[property="og:description"]',
        'meta[name="description"]',
      ]),
      800,
    );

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

  const profileLink = scope
    .querySelector<HTMLAnchorElement>(
      '.update-components-actor__meta-link, .update-components-actor__container-link, a[href*="/in/"], a[href*="/company/"]',
    )
    ?.getAttribute('href');
  const authorHandle = extractHandleFromProfileUrl(
    toAbsoluteUrl(profileLink, pageUrl),
  );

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

  const coverUrl = extractFirstCoverImage(container, doc, pageUrl, authorAvatarUrl);
  const canonicalUrl = resolveCanonicalLinkedInUrl(doc, pageUrl, container);
  const domain = extractDomainFromUrl(canonicalUrl) || 'linkedin.com';

  const firstLine = cleanInlineText(postText.split('\n')[0], 110);
  const title =
    firstLine ||
    cleanInlineText(getMetaContent(doc, ['meta[property="og:title"]']), 140) ||
    (authorName ? `${authorName} on LinkedIn` : 'LinkedIn Post');

  const savedExcerpt =
    cleanText(selectedText || postText, 800) || undefined;

  const timeEl = scope.querySelector('time[datetime]');
  const publishedAt = safeIsoDate(timeEl?.getAttribute('datetime'));

  const snapshot = buildSnapshot({
    title,
    authorName: authorName || undefined,
    authorHandle,
    authorAvatarUrl,
    coverUrl,
    savedExcerpt,
    rawText: postText || undefined,
    publishedAt,
  });

  return {
    url: pageUrl,
    canonicalUrl,
    domain,
    sourceType: 'linkedin',
    section: 'linkedin',
    title,
    authorName: authorName || undefined,
    authorHandle,
    authorAvatarUrl,
    coverUrl,
    savedExcerpt,
    rawText: postText || undefined,
    excerptBackupCaptured: Boolean(savedExcerpt),
    publishedAt,
    selectedText: selectedText ? cleanText(selectedText, 2000) : undefined,
    snapshot,
  };
}
