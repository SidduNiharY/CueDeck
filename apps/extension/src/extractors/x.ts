import type { CapturedPageData } from '@/src/types';
import {
  buildSnapshot,
  cleanInlineText,
  cleanText,
  dedupeUrls,
  estimateReadTimeSeconds,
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

  // Fallback handle from URL (/handle/status/...)
  if (!authorHandle) {
    try {
      const parsed = new URL(pageUrl);
      const match = /^\/([A-Za-z0-9_]{1,30})\/status\/\d+/.exec(parsed.pathname);
      if (match?.[1]) {
        authorHandle = `@${match[1]}`;
      }
    } catch {
      // ignore
    }
  }

  // Avatar
  const avatarImg = article.querySelector<HTMLImageElement>(
    '[data-testid="Tweet-User-Avatar"] img, img[src*="pbs.twimg.com/profile_images/"]',
  );
  const authorAvatarUrl = avatarImg ? pickBestImgSrc(avatarImg, pageUrl) : undefined;

  return { authorName, authorHandle, authorAvatarUrl };
}

function extractTweetMediaUrls(article: Element, pageUrl: string): string[] {
  const media: Array<string | undefined> = [];

  // Photos
  article
    .querySelectorAll<HTMLImageElement>(
      '[data-testid="tweetPhoto"] img, img[src*="pbs.twimg.com/media/"]',
    )
    .forEach((img) => {
      let src = pickBestImgSrc(img, pageUrl);
      if (!src) return;
      // Upgrade twimg media quality to large
      if (src.includes('pbs.twimg.com/media/') && !src.includes('name=')) {
        try {
          const u = new URL(src);
          u.searchParams.set('name', 'large');
          src = u.toString();
        } catch {
          // keep original
        }
      }
      media.push(src);
    });

  // Video posters
  article
    .querySelectorAll<HTMLVideoElement>('video[poster]')
    .forEach((video) => {
      media.push(toAbsoluteUrl(video.getAttribute('poster'), pageUrl));
    });

  // Link preview card images
  article
    .querySelectorAll<HTMLImageElement>('[data-testid="card.wrapper"] img')
    .forEach((img) => {
      media.push(pickBestImgSrc(img, pageUrl));
    });

  return dedupeUrls(media, 20);
}

function extractTweetText(article: Element): string {
  const textNode = article.querySelector('[data-testid="tweetText"]');
  if (textNode) return cleanText(textNode.textContent);
  return '';
}

function getTweetCanonicalUrl(
  article: Element | null,
  pageUrl: string,
): string {
  if (article) {
    const statusLink = article
      .querySelector<HTMLAnchorElement>('a[href*="/status/"]:has(time), a[href*="/status/"]')
      ?.getAttribute('href');
    const resolved = toAbsoluteUrl(statusLink, pageUrl);
    if (resolved && /\/status\/\d+/.test(resolved)) {
      return stripTrackingParams(resolved.replace(/^https?:\/\/(?:mobile\.)?twitter\.com/i, 'https://x.com'));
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

  // Locate focal tweet (prefer exact status ID match in URL, otherwise first article)
  const urlStatusId = /\/status\/(\d+)/.exec(pageUrl)?.[1];
  let primaryIndex = 0;
  if (urlStatusId) {
    const idx = articles.findIndex((art) =>
      Boolean(art.querySelector(`a[href*="/status/${urlStatusId}"]`)),
    );
    if (idx !== -1) primaryIndex = idx;
  }

  const primaryArticle = articles[primaryIndex] ?? articles[0] ?? null;
  const author = primaryArticle
    ? parseAuthorFromTweet(primaryArticle, pageUrl)
    : parseAuthorFromTweet(doc.body, pageUrl);

  // Unroll connected thread tweets authored by the same handle (in DOM order)
  const threadTweets: Array<{ text: string; media: string[] }> = [];
  if (articles.length > 0) {
    const targetHandle = author.authorHandle?.toLowerCase();
    for (let i = 0; i < articles.length; i++) {
      const art = articles[i]!;
      const artAuthor = parseAuthorFromTweet(art, pageUrl);
      const isPrimary = art === primaryArticle;
      const isSameAuthor =
        Boolean(targetHandle) &&
        artAuthor.authorHandle?.toLowerCase() === targetHandle;

      // Include the focal tweet plus self-replies (thread continuation)
      if (!isPrimary && !isSameAuthor) continue;
      // Only include earlier tweets if they're part of the same author's thread
      if (i < primaryIndex && !isSameAuthor) continue;

      const text = extractTweetText(art);
      const media = extractTweetMediaUrls(art, pageUrl);
      if (text || media.length > 0) {
        threadTweets.push({ text, media });
      }
    }
  }

  // Build clean unrolled thread text
  const rawText =
    threadTweets.length > 1
      ? threadTweets
          .map((t, idx) => `${idx + 1}/${threadTweets.length} ${t.text}`.trim())
          .filter(Boolean)
          .join('\n\n')
      : threadTweets[0]?.text ||
        cleanText(
          getMetaContent(doc, [
            'meta[property="og:description"]',
            'meta[name="twitter:description"]',
          ]),
        );

  // Preserve all media across the thread
  const allMedia = dedupeUrls(
    [
      ...threadTweets.flatMap((t) => t.media),
      getMetaContent(doc, ['meta[property="og:image"]', 'meta[name="twitter:image"]']),
    ],
    20,
  );
  const coverUrl = allMedia[0];

  const canonicalUrl = getTweetCanonicalUrl(primaryArticle, pageUrl);

  const firstTweetText = threadTweets[0]?.text || rawText;
  const hook = cleanInlineText(firstTweetText.split('\n')[0], 110);
  const title =
    hook ||
    (author.authorHandle ? `Post by ${author.authorHandle} on X` : 'X Post');

  const previewExcerpt =
    cleanInlineText(selectedText || firstTweetText, 280) || undefined;

  const publishedAt = safeIsoDate(
    primaryArticle?.querySelector('time[datetime]')?.getAttribute('datetime'),
  );

  // Clean HTML representation of the unrolled thread
  const rawHtml =
    threadTweets.length > 0
      ? threadTweets
          .map(
            (t, idx) =>
              `<section data-tweet-index="${idx}"><p>${t.text
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')}</p>${t.media
                .map((m) => `<img src="${m}" alt="" />`)
                .join('')}</section>`,
          )
          .join('\n')
      : undefined;

  const snapshot = buildSnapshot({
    title,
    authorName: author.authorName,
    authorHandle: author.authorHandle,
    authorAvatarUrl: author.authorAvatarUrl,
    coverUrl,
    mediaUrls: allMedia,
    previewExcerpt,
    rawText: rawText || undefined,
    rawHtml,
    publishedAt,
  });

  return {
    url: pageUrl,
    canonicalUrl,
    sourceType: 'x',
    title,
    authorName: author.authorName,
    authorHandle: author.authorHandle,
    authorAvatarUrl: author.authorAvatarUrl,
    coverUrl,
    previewExcerpt,
    rawText: rawText || undefined,
    rawHtml,
    mediaUrls: allMedia,
    readTimeSeconds: rawText ? estimateReadTimeSeconds(rawText) : 45,
    threadCount: threadTweets.length > 1 ? threadTweets.length : undefined,
    domSnapshotCaptured: Boolean(threadTweets.length > 0),
    publishedAt,
    selectedText: selectedText ? cleanText(selectedText, 2000) : undefined,
    snapshot,
  };
}
