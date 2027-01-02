import type { SearchMatchedField } from '@cuedeck/types';
import type { MobileMediaItem } from '../types/mobile.js';

export interface MobileSearchHit {
  item: MobileMediaItem;
  snippet: string;
  matchedField: SearchMatchedField;
  score: number;
}

export interface MobileSearchResults {
  query: string;
  items: MobileSearchHit[];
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
 * Typo-tolerant token matcher aligned with CueDeck v2 `media_items` index.
 */
export function scoreFuzzyText(haystack: string, rawQuery: string): number {
  const normHaystack = haystack.toLowerCase();
  const tokens = rawQuery
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) return 0;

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
    if (bestTokenScore === 0) return 0;
    totalScore += bestTokenScore;
  }

  return totalScore;
}

function buildSnippet(text: string, query: string, maxLen = 135): string {
  const clean = text.replace(/[#`*>\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  const idx = clean.toLowerCase().indexOf(query.trim().toLowerCase());
  if (idx === -1 || clean.length <= maxLen) {
    return clean.length > maxLen ? `${clean.slice(0, maxLen).trim()}…` : clean;
  }
  const start = Math.max(0, idx - 34);
  const end = Math.min(clean.length, start + maxLen);
  return `${start > 0 ? '…' : ''}${clean.slice(start, end).trim()}${end < clean.length ? '…' : ''}`;
}

/**
 * Searches CueDeck v2 items across `title`, `domain`, `author_name`, `tags`,
 * `idea_notes`, `idea_checklist_text`, and `saved_excerpt` (single unified index).
 */
export function searchLibrary(
  rawQuery: string,
  items: readonly MobileMediaItem[],
): MobileSearchResults {
  const query = rawQuery.trim();
  if (!query) {
    return { query: '', items: [], totalHits: 0 };
  }

  const hits: MobileSearchHit[] = [];

  for (const item of items) {
    const checklistText = item.ideaChecklist.map((c) => c.text).join(' · ');

    const candidates: Array<{
      field: SearchMatchedField;
      score: number;
      sourceText: string;
    }> = [
      {
        field: 'title',
        score: scoreFuzzyText(item.title, query) * 2.4,
        sourceText: item.title,
      },
      {
        field: 'idea_notes',
        score: scoreFuzzyText(item.ideaNotes, query) * 1.8,
        sourceText: item.ideaNotes,
      },
      {
        field: 'idea_checklist_text',
        score: scoreFuzzyText(checklistText, query) * 1.7,
        sourceText: checklistText,
      },
      {
        field: 'tags',
        score: scoreFuzzyText(item.tags.join(' '), query) * 1.6,
        sourceText: item.tags.map((t) => `#${t}`).join(' '),
      },
      {
        field: 'domain',
        score: scoreFuzzyText(item.domain, query) * 1.4,
        sourceText: item.domain,
      },
      {
        field: 'author_name',
        score:
          scoreFuzzyText(
            `${item.authorName} ${item.authorHandle ?? ''}`,
            query,
          ) * 1.3,
        sourceText: item.authorName,
      },
      {
        field: 'saved_excerpt',
        score: scoreFuzzyText(item.savedExcerpt ?? '', query) * 1.1,
        sourceText: item.savedExcerpt ?? '',
      },
    ];

    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0]!;
    if (best.score > 0) {
      const snippet =
        best.field === 'title'
          ? item.ideaNotes || item.savedExcerpt || item.domain
          : buildSnippet(best.sourceText, query);
      hits.push({
        item,
        snippet,
        matchedField: best.field,
        score: best.score,
      });
    }
  }

  hits.sort((a, b) => b.score - a.score);

  return {
    query,
    items: hits.slice(0, 30),
    totalHits: hits.length,
  };
}
