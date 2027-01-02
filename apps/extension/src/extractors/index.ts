import {
  detectSourceTypeFromUrl,
  extractDomainFromUrl,
  getSectionForSourceType,
} from '@cuedeck/types';
import type { CapturedPageData } from '@/src/types';
import { extractLinkedInPost } from './linkedin';
import { extractXPost } from './x';
import { extractYouTubeVideo } from './youtube';
import { extractBlogOrWebLink } from './blog';

export { extractLinkedInPost } from './linkedin';
export { extractXPost } from './x';
export { extractYouTubeVideo, extractYouTubeVideoId } from './youtube';
export { extractBlogArticle, extractBlogOrWebLink } from './blog';

export function extractCurrentPage(
  doc: Document,
  pageUrl: string,
  selectedText?: string,
): CapturedPageData {
  const sourceType = detectSourceTypeFromUrl(pageUrl);
  switch (sourceType) {
    case 'linkedin':
      return extractLinkedInPost(doc, pageUrl, selectedText);
    case 'x':
      return extractXPost(doc, pageUrl, selectedText);
    case 'youtube':
    case 'youtube_short':
      return extractYouTubeVideo(doc, pageUrl, selectedText);
    case 'blog':
    case 'other':
    default:
      return extractBlogOrWebLink(doc, pageUrl, selectedText);
  }
}

/**
 * Lightweight fallback capture constructed from tab metadata alone
 * (used when content script cannot run, e.g., PDF viewer or restricted tabs).
 */
export function buildFallbackCapture(
  url: string,
  title?: string,
  selectedText?: string,
): CapturedPageData {
  const sourceType = detectSourceTypeFromUrl(url);
  const section = getSectionForSourceType(sourceType);
  const domain = extractDomainFromUrl(url);
  const safeTitle = title?.trim() || domain || url;
  const excerpt = selectedText?.trim() || undefined;

  return {
    url,
    canonicalUrl: url,
    domain,
    sourceType,
    section,
    title: safeTitle,
    savedExcerpt: excerpt,
    excerptBackupCaptured: Boolean(excerpt),
    selectedText: excerpt,
    snapshot: {
      title: safeTitle.slice(0, 500),
      ...(excerpt ? { savedExcerpt: excerpt.slice(0, 10_000) } : {}),
    },
  };
}
