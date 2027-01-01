import type { CapturedPageData } from '@/src/types';
import {
  buildSnapshot,
  cleanInlineText,
  cleanText,
  dedupeUrls,
  estimateReadTimeSeconds,
  getCanonicalLink,
  getMetaContent,
  pickBestImgSrc,
  safeIsoDate,
  toAbsoluteUrl,
} from '@/src/lib/dom-utils';

const NOISE_SELECTORS = [
  'script',
  'style',
  'noscript',
  'iframe',
  'svg',
  'nav',
  'footer',
  'aside',
  'header',
  'form',
  'button',
  '[role="navigation"]',
  '[role="banner"]',
  '[role="complementary"]',
  '[aria-hidden="true"]',
  '.advertisement',
  '.ad-container',
  '.newsletter-signup',
  '.cookie-banner',
  '.share-buttons',
  '.social-share',
  '.comments',
  '#comments',
];

const ARTICLE_ROOT_SELECTORS = [
  'article',
  'main [role="main"]',
  '[itemprop="articleBody"]',
  '.post-content',
  '.article-content',
  '.entry-content',
  '.markdown-body',
  'main',
];

function extractCleanArticleHtml(doc: Document): {
  rawHtml?: string;
  rawText: string;
} {
  let root: Element | null = null;
  for (const selector of ARTICLE_ROOT_SELECTORS) {
    const candidate = doc.querySelector(selector);
    if (candidate && (candidate.textContent ?? '').trim().length > 120) {
      root = candidate;
      break;
    }
  }
  if (!root) root = doc.querySelector('article') ?? doc.querySelector('main') ?? doc.body;
  if (!root) return { rawText: '' };

  const clone = root.cloneNode(true) as Element;
  for (const selector of NOISE_SELECTORS) {
    clone.querySelectorAll(selector).forEach((el) => el.remove());
  }

  // Strip inline event handlers and style bloat
  clone.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || name === 'style' || name.startsWith('data-track')) {
        el.removeAttribute(attr.name);
      }
    }
  });

  const rawText = cleanText(clone.textContent, 500_000);
  const rawHtml = clone.innerHTML.trim().slice(0, 2_000_000);
  return { rawHtml: rawHtml || undefined, rawText };
}

function extractArticleAuthor(doc: Document): string | undefined {
  const fromMeta = getMetaContent(doc, [
    'meta[name="author"]',
    'meta[property="article:author"]',
    'meta[name="twitter:creator"]',
    'meta[property="og:article:author"]',
  ]);
  if (fromMeta && !fromMeta.startsWith('http')) {
    return fromMeta;
  }

  // Check JSON-LD
  const ldScripts = doc.querySelectorAll('script[type="application/ld+json"]');
  for (const script of Array.from(ldScripts)) {
    try {
      const parsed = JSON.parse(script.textContent ?? '{}') as Record<string, unknown>;
      const author = parsed.author;
      if (typeof author === 'string' && author.trim()) return cleanInlineText(author);
      if (Array.isArray(author) && author[0] && typeof author[0] === 'object') {
        const name = (author[0] as Record<string, unknown>).name;
        if (typeof name === 'string' && name.trim()) return cleanInlineText(name);
      }
      if (author && typeof author === 'object' && 'name' in author) {
        const name = (author as Record<string, unknown>).name;
        if (typeof name === 'string' && name.trim()) return cleanInlineText(name);
      }
    } catch {
      // ignore invalid JSON-LD
    }
  }

  const byline = doc.querySelector('[rel="author"], .author-name, .byline-name, [itemprop="author"]');
  const text = cleanInlineText(byline?.textContent, 120);
  return text || undefined;
}

export function extractBlogArticle(
  doc: Document,
  pageUrl: string,
  selectedText?: string,
): CapturedPageData {
  const canonicalUrl = getCanonicalLink(doc, pageUrl);

  const title =
    getMetaContent(doc, [
      'meta[property="og:title"]',
      'meta[name="twitter:title"]',
    ]) ||
    cleanInlineText(doc.querySelector('h1')?.textContent, 200) ||
    cleanInlineText(doc.title, 200) ||
    'Saved Article';

  const authorName = extractArticleAuthor(doc);

  const ogImageRaw = getMetaContent(doc, [
    'meta[property="og:image:secure_url"]',
    'meta[property="og:image"]',
    'meta[name="twitter:image:src"]',
    'meta[name="twitter:image"]',
  ]);
  let coverUrl = toAbsoluteUrl(ogImageRaw, pageUrl);

  // Fallback cover: first large image inside article
  const articleImages: Array<string | undefined> = [coverUrl];
  doc.querySelectorAll<HTMLImageElement>('article img, main img').forEach((img) => {
    const src = pickBestImgSrc(img, pageUrl);
    if (src) articleImages.push(src);
  });
  const mediaUrls = dedupeUrls(articleImages, 12);
  if (!coverUrl && mediaUrls.length > 0) {
    coverUrl = mediaUrls[0];
  }

  const { rawHtml, rawText } = extractCleanArticleHtml(doc);

  const metaDescription = getMetaContent(doc, [
    'meta[property="og:description"]',
    'meta[name="description"]',
    'meta[name="twitter:description"]',
  ]);

  const previewExcerpt =
    cleanInlineText(selectedText || metaDescription || rawText, 280) || undefined;

  const publishedAt = safeIsoDate(
    getMetaContent(doc, [
      'meta[property="article:published_time"]',
      'meta[name="publish_date"]',
      'meta[itemprop="datePublished"]',
    ]) ?? doc.querySelector('time[datetime]')?.getAttribute('datetime'),
  );

  const readTimeSeconds = estimateReadTimeSeconds(rawText || metaDescription || '');

  const snapshot = buildSnapshot({
    title,
    authorName,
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
    sourceType: 'blog',
    title,
    authorName,
    coverUrl,
    previewExcerpt,
    rawText: rawText || undefined,
    rawHtml,
    mediaUrls,
    readTimeSeconds,
    domSnapshotCaptured: Boolean(rawHtml && rawText.length > 80),
    publishedAt,
    selectedText: selectedText ? cleanText(selectedText, 2000) : undefined,
    snapshot,
  };
}
