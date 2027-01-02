import { extractDomainFromUrl } from '@cuedeck/types';
import type { CapturedPageData } from '@/src/types';
import {
  buildSnapshot,
  cleanInlineText,
  cleanText,
  getMetaContent,
  pickBestImgSrc,
  safeIsoDate,
  stripTrackingParams,
  toAbsoluteUrl,
} from '@/src/lib/dom-utils';

function parseAuthorFromTweet(article: Element, pageUrl: string): {
  authorName?: string;
  authorHandle?: string;
  authorAvatarUrl?: string;
} {
  let authorName: string | undefined;
  let authorHandle: string | undefined;

  const userNameEl = article.querySelector('[data-testid="User-Name"]');
  if (userNameEl) {
    const spans = Array.from(userNameEl.querySelectorAll('span'));
    for (const span of spans) {
      const txt = cleanInlineText(span.textContent);
      if (!txt) continue;
      if (txt.startsWith('@') && txt.length > 1) {
        authorHandle = txt;
        break;
      }
      if (!authorName && !txt.includes('·') && txt.toLowerCase() !== 'verified') {
        authorName = txt;
      }
    }
  }

  if (!authorHandle) {
    try {
      const parsed = new URL(pageUrl);
      const match = /^\/([A-Za-z0-9_]{1,30})\/status\/\d+/.exec(parsed.pathname);
      if (match?.[1]) authorHandle = `@${match[1]}`;
    } catch {
      // ignore
    }
  }

  const avatarImg = article.querySelector<HTMLImageElement>(
    '[data-testid="Tweet-User-Avatar"] img, img[src*="pbs.twimg.com/profile_images/"]',
  );
  const authorAvatarUrl = avatarImg ? pickBestImgSrc(avatarImg, pageUrl) : undefined;

  return { authorName, authorHandle, authorAvatarUrl };
}

function extractFirstTweetCover(article: Element | null, doc: Document, pageUrl: string): string | undefined {
  if (article) {
    const photo = article.querySelector<HTMLImageElement>(
      '[data-testid="tweetPhoto"] img, img[src*="pbs.twimg.com/media/"], [data-testid="card.wrapper"] img',
    );
    if (photo) {
      let src = pickBestImgSrc(photo, pageUrl);
      if (src) {
        if (src.includes('pbs.twimg.com/media/') && !src.includes('name=')) {
          try {
            const u = new URL(src);
            u.searchParams.set('name', 'large');
            src = u.toString();
          } catch {
            // keep original
          }
        }
        return src;
      }
    }

    const poster = article
      .querySelector<HTMLVideoElement>('video[poster]')
      ?.getAttribute('poster');
    const resolvedPoster = toAbsoluteUrl(poster, pageUrl);
    if (resolvedPoster) return resolvedPoster;
  }

  const ogImg = getMetaContent(doc, [
    'meta[property="og:image"]',
    'meta[name="twitter:image"]',
  ]);
  return ogImg ? toAbsoluteUrl(ogImg, pageUrl) : undefined;
}

function getTweetCanonicalUrl(article: Element | null, pageUrl: string): string {
  if (article) {
    const statusLink = article
      .querySelector<HTMLAnchorElement>('a[href*="/status/"]:has(time), a[href*="/status/"]')
      ?.getAttribute('href');
    const resolved = toAbsoluteUrl(statusLink, pageUrl);
    if (resolved && /\/status\/\d+/.test(resolved)) {
      return stripTrackingParams(
        resolved.replace(/^https?:\/\/(?:mobile\.)?twitter\.com/i, 'https://x.com'),
      );
    }
  }
  return stripTrackingParams(
    pageUrl.replace(/^https?:\/\/(?:mobile\.)?twitter\.com/i, 'https://x.com'),
  );
}

export function extractXPost(
  doc: Document,
  pageUrl: string,
  selectedText?: string,
): CapturedPageData {
  const articles = Array.from(
    doc.querySelectorAll('article[data-testid="tweet"], article[role="article"]'),
  );

  const urlStatusId = /\/status\/(\d+)/.exec(pageUrl)?.[1];
  let primaryArticle = articles[0] ?? null;
  if (urlStatusId) {
    const match = articles.find((art) =>
      Boolean(art.querySelector(`a[href*="/status/${urlStatusId}"]`)),
    );
    if (match) primaryArticle = match;
  }

  const author = primaryArticle
    ? parseAuthorFromTweet(primaryArticle, pageUrl)
    : parseAuthorFromTweet(doc.body, pageUrl);

  const primaryText = primaryArticle
    ? cleanText(primaryArticle.querySelector('[data-testid="tweetText"]')?.textContent, 800)
    : '';

  const fallbackMetaText = cleanText(
    getMetaContent(doc, [
      'meta[property="og:description"]',
      'meta[name="twitter:description"]',
    ]),
    800,
  );

  const savedExcerpt =
    cleanText(selectedText || primaryText || fallbackMetaText, 800) || undefined;

  const coverUrl = extractFirstTweetCover(primaryArticle, doc, pageUrl);
  const canonicalUrl = getTweetCanonicalUrl(primaryArticle, pageUrl);
  const domain = extractDomainFromUrl(canonicalUrl) || 'x.com';

  const hook = cleanInlineText((primaryText || fallbackMetaText).split('\n')[0], 110);
  const title =
    hook ||
    (author.authorHandle ? `Post by ${author.authorHandle} on X` : 'X Post');

  const publishedAt = safeIsoDate(
    primaryArticle?.querySelector('time[datetime]')?.getAttribute('datetime'),
  );

  const snapshot = buildSnapshot({
    title,
    authorName: author.authorName,
    authorHandle: author.authorHandle,
    authorAvatarUrl: author.authorAvatarUrl,
    coverUrl,
    savedExcerpt,
    rawText: primaryText || fallbackMetaText || undefined,
    publishedAt,
  });

  return {
    url: pageUrl,
    canonicalUrl,
    domain,
    sourceType: 'x',
    section: 'x',
    title,
    authorName: author.authorName,
    authorHandle: author.authorHandle,
    authorAvatarUrl: author.authorAvatarUrl,
    coverUrl,
    savedExcerpt,
    rawText: primaryText || fallbackMetaText || undefined,
    excerptBackupCaptured: Boolean(savedExcerpt),
    publishedAt,
    selectedText: selectedText ? cleanText(selectedText, 2000) : undefined,
    snapshot,
  };
}
