import type { HighlightColor, HighlightKind, SourceType } from '@cuedeck/types';
import type { MobileHighlight, MobileMediaItem } from '../types/mobile.js';
import { formatDuration } from './format.js';

export interface MobileItemSearchHit {
  item: MobileMediaItem;
  snippet: string;
  matchedIn: 'title' | 'author' | 'reader' | 'tag';
  score: number;
}

export interface MobileTranscriptSearchHit {
  id: string;
  item: MobileMediaItem;
  startSec: number;
  endSec: number;
  timestampLabel: string;
  text: string;
  score: number;
}

export interface MobileHighlightSearchHit {
  highlight: MobileHighlight;
  itemTitle: string;
  sourceType: SourceType;
  kind: HighlightKind;
  color: HighlightColor;
  score: number;
}

export interface MobileSearchResults {
  query: string;
  items: MobileItemSearchHit[];
  transcripts: MobileTranscriptSearchHit[];
  highlights: MobileHighlightSearchHit[];
  totalHits: number;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  if (Math.abs(a.length - b.length) > 2) return 3;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const val = Math.min(
        (prev[j] ?? 99) + 1,
        (curr[j - 1] ?? 99) + 1,
        (prev[j - 1] ?? 99) + cost,
      );
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > 2) return 3;
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j] ?? 99;
  }
  return prev[b.length] ?? 3;
}

/**
 * Typo-tolerant token matcher:
 * - Exact substring match: score 10
 * - Word-prefix match: score 8
 * - 1-typo Levenshtein match (for tokens >= 4 chars): score 6
 * - 2-typo Levenshtein match (for tokens >= 7 chars): score 4
 */
export function scoreFuzzyText(haystack: string, rawQuery: string): number {
  const normHaystack = haystack.toLowerCase();
  const tokens = rawQuery
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) return 0;

  // Fast phrase bonus
  const fullQuery = tokens.join(' ');
  const exactPhraseBonus = normHaystack.includes(fullQuery) ? 6 : 0;

  const words = normHaystack.split(/[^a-z0-9@._:-]+/).filter(Boolean);
  let totalScore = exactPhraseBonus;

  for (const token of tokens) {
    if (normHaystack.includes(token)) {
      totalScore += 10;
      continue;
    }
    let bestTokenScore = 0;
    const maxDist = token.length >= 7 ? 2 : token.length >= 4 ? 1 : 0;
    if (maxDist > 0) {
      for (const word of words) {
        if (word.startsWith(token)) {
          bestTokenScore = Math.max(bestTokenScore, 8);
          break;
        }
        const dist = levenshtein(token, word);
        if (dist === 1) {
          bestTokenScore = Math.max(bestTokenScore, 6);
        } else if (dist === 2 && maxDist === 2) {
          bestTokenScore = Math.max(bestTokenScore, 4);
        }
      }
    }
    if (bestTokenScore === 0) {
      return 0;
    }
    totalScore += bestTokenScore;
  }

  return totalScore;
}

function buildSnippet(text: string, query: string, maxLen = 140): string {
  const clean = text.replace(/[#`*>\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  const idx = clean.toLowerCase().indexOf(query.trim().toLowerCase());
  if (idx === -1 || clean.length <= maxLen) {
    return clean.length > maxLen ? `${clean.slice(0, maxLen).trim()}…` : clean;
  }
  const start = Math.max(0, idx - 36);
  const end = Math.min(clean.length, start + maxLen);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}

export function searchLibrary(
  rawQuery: string,
  items: readonly MobileMediaItem[],
  highlights: readonly MobileHighlight[],
): MobileSearchResults {
  const query = rawQuery.trim();
  if (!query) {
    return {
      query: '',
      items: [],
      transcripts: [],
      highlights: [],
      totalHits: 0,
    };
  }

  const itemsById = new Map<string, MobileMediaItem>();
  for (const item of items) {
    itemsById.set(item.id, item);
  }

  const itemHits: MobileItemSearchHit[] = [];
  const transcriptHits: MobileTranscriptSearchHit[] = [];

  for (const item of items) {
    const titleScore = scoreFuzzyText(item.title, query) * 2.2;
    const authorScore =
      scoreFuzzyText(`${item.authorName} ${item.authorHandle ?? ''}`, query) * 1.4;
    const tagScore = scoreFuzzyText(item.tags.join(' '), query) * 1.5;
    const readerText = [
      item.previewExcerpt,
      item.readerMarkdown ?? '',
      ...(item.threadPosts?.map((p) => p.text) ?? []),
      ...(item.carouselSlides?.map((s) => `${s.title} ${s.caption}`) ?? []),
    ].join(' ');
    const readerScore = scoreFuzzyText(readerText, query);

    const bestScore = Math.max(titleScore, authorScore, tagScore, readerScore);
    if (bestScore > 0) {
      let matchedIn: MobileItemSearchHit['matchedIn'] = 'reader';
      let snippet = item.previewExcerpt;
      if (titleScore >= bestScore) {
        matchedIn = 'title';
      } else if (tagScore >= bestScore) {
        matchedIn = 'tag';
      } else if (authorScore >= bestScore) {
        matchedIn = 'author';
      } else {
        snippet = buildSnippet(readerText, query);
      }
      itemHits.push({ item, snippet, matchedIn, score: bestScore });
    }

    if (item.transcript && item.transcript.length > 0) {
      item.transcript.forEach((seg, idx) => {
        const segScore = scoreFuzzyText(seg.text, query);
        if (segScore > 0) {
          transcriptHits.push({
            id: `${item.id}_seg_${idx}`,
            item,
            startSec: seg.startSec,
            endSec: seg.endSec,
            timestampLabel: formatDuration(seg.startSec),
            text: seg.text,
            score: segScore,
          });
        }
      });
    }
  }

  const highlightHits: MobileHighlightSearchHit[] = [];
  for (const hl of highlights) {
    const item = itemsById.get(hl.itemId);
    const score = scoreFuzzyText(
      `${hl.quoteText} ${hl.note ?? ''} ${item?.title ?? ''}`,
      query,
    );
    if (score > 0) {
      highlightHits.push({
        highlight: hl,
        itemTitle: item?.title ?? 'Saved Item',
        sourceType: item?.sourceType ?? 'blog',
        kind: hl.kind,
        color: hl.color,
        score,
      });
    }
  }

  itemHits.sort((a, b) => b.score - a.score);
  transcriptHits.sort((a, b) => b.score - a.score);
  highlightHits.sort((a, b) => b.score - a.score);

  return {
    query,
    items: itemHits.slice(0, 20),
    transcripts: transcriptHits.slice(0, 25),
    highlights: highlightHits.slice(0, 20),
    totalHits: itemHits.length + transcriptHits.length + highlightHits.length,
  };
}
