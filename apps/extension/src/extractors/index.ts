import { detectSourceTypeFromUrl } from '@cuedeck/types';
import type { CapturedPageData } from '@/src/types';
import { extractLinkedInPost } from './linkedin';
import { extractXPost } from './x';
import { extractYouTubeVideo } from './youtube';
import { extractBlogArticle } from './blog';

export { extractLinkedInPost } from './linkedin';
export { extractXPost } from './x';
export { extractYouTubeVideo, extractYouTubeVideoId } from './youtube';
export { extractBlogArticle } from './blog';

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
    default:
      return extractBlogArticle(doc, pageUrl, selectedText);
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
  const safeTitle = title?.trim() || url;
  return {
    url,
    canonicalUrl: url,
    sourceType,
    title: safeTitle,
    previewExcerpt: selectedText?.trim() || undefined,
    mediaUrls: [],
    domSnapshotCaptured: false,
    selectedText: selectedText?.trim() || undefined,
    snapshot: {
      title: safeTitle.slice(0, 500),
      ...(selectedText?.trim() ? { previewExcerpt: selectedText.trim().slice(0, 1000) } : {}),
    },
  };
}
