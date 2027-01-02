import {
  detectSourceTypeFromUrl,
  extractDomainFromUrl,
  getSectionForSourceType,
} from '@cuedeck/types';
import type { CapturedPageData } from '@/src/types';
import {
  buildSnapshot,
  cleanInlineText,
  cleanText,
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
  'nav',
  'footer',
  'aside',
  'header',
  '.advertisement',
  '.ad-container',
  '.cookie-banner',
];

function extractPlainExcerpt(doc: Document): {
  fullBodyLengthText: string;
  excerpt: string;
} {
  const root =
    doc.querySelector('article') ??
    doc.querySelector('main [role="main"]') ??
    doc.querySelector('[itemprop="articleBody"]') ??
    doc.querySelector('main') ??
    doc.body;

  if (!root) return { fullBodyLengthText: '', excerpt: '' };

  const clone = root.cloneNode(true) as Element;
  for (const selector of NOISE_SELECTORS) {
    clone.querySelectorAll(selector).forEach((el) => el.remove());
  }

  const fullBodyLengthText = cleanText(clone.textContent, 40_000);
  const firstParagraphs = Array.from(clone.querySelectorAll('p'))
    .map((p) => cleanInlineText(p.textContent))
    .filter((t) => t.length > 40)
    .slice(0, 2)
    .join(' ');

  const excerpt = cleanText(firstParagraphs || fullBodyLengthText, 420);
  return { fullBodyLengthText, excerpt };
}

function extractArticleAuthor(doc: Document): string | undefined {
  const fromMeta = getMetaContent(doc, [
    'meta[name="author"]',
    'meta[property="article:author"]',
    'meta[name="twitter:creator"]',
    'meta[property="og:article:author"]',
  ]);
  if (fromMeta && !fromMeta.startsWith('http')) return fromMeta;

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

  const byline = doc.querySelector(
    '[rel="author"], .author-name, .byline-name, [itemprop="author"]',
  );
  const text = cleanInlineText(byline?.textContent, 120);
  return text || undefined;
}

/**
 * Lightweight preview extractor for Blogs (`sourceType: 'blog'`)
 * and generic web links (`sourceType: 'other'`).
 */
export function extractBlogOrWebLink(
  doc: Document,
  pageUrl: string,
  selectedText?: string,
): CapturedPageData {
  const canonicalUrl = getCanonicalLink(doc, pageUrl);
  const detected = detectSourceTypeFromUrl(canonicalUrl);
  const sourceType = detected === 'blog' ? 'blog' : 'other';
  const section = getSectionForSourceType(sourceType);
  const domain = extractDomainFromUrl(canonicalUrl);

  const title =
    getMetaContent(doc, [
      'meta[property="og:title"]',
      'meta[name="twitter:title"]',
    ]) ||
    cleanInlineText(doc.querySelector('h1')?.textContent, 200) ||
    cleanInlineText(doc.title, 200) ||
    domain ||
    'Saved Link';

  const authorName = extractArticleAuthor(doc);

  const ogImageRaw = getMetaContent(doc, [
    'meta[property="og:image:secure_url"]',
    'meta[property="og:image"]',
    'meta[name="twitter:image:src"]',
    'meta[name="twitter:image"]',
  ]);
  let coverUrl = toAbsoluteUrl(ogImageRaw, pageUrl);

  if (!coverUrl) {
    const firstImg = doc.querySelector<HTMLImageElement>('article img, main img');
    if (firstImg) {
      coverUrl = pickBestImgSrc(firstImg, pageUrl);
    }
  }

  const { fullBodyLengthText, excerpt } = extractPlainExcerpt(doc);
  const metaDescription = getMetaContent(doc, [
    'meta[property="og:description"]',
    'meta[name="description"]',
    'meta[name="twitter:description"]',
  ]);

  const savedExcerpt =
    cleanText(selectedText || metaDescription || excerpt, 480) || undefined;

  const publishedAt = safeIsoDate(
    getMetaContent(doc, [
      'meta[property="article:published_time"]',
      'meta[name="publish_date"]',
      'meta[itemprop="datePublished"]',
    ]) ?? doc.querySelector('time[datetime]')?.getAttribute('datetime'),
  );

  const readTimeSeconds =
    sourceType === 'blog'
      ? estimateReadTimeSeconds(fullBodyLengthText || metaDescription || '')
      : undefined;

  const snapshot = buildSnapshot({
    title,
    authorName,
    coverUrl,
    savedExcerpt,
    publishedAt,
  });

  return {
    url: pageUrl,
    canonicalUrl,
    domain,
    sourceType,
    section,
    title,
    authorName,
    coverUrl,
    savedExcerpt,
    readTimeSeconds,
    excerptBackupCaptured: Boolean(savedExcerpt),
    publishedAt,
    selectedText: selectedText ? cleanText(selectedText, 2000) : undefined,
    snapshot,
  };
}

export const extractBlogArticle = extractBlogOrWebLink;
