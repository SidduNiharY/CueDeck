import {
  TIME_BUDGET_FILTERS,
  TIME_BUDGET_RANGES,
  type SourceType,
  type TimeBudgetFilter,
} from '@cuedeck/types';

export type QueueTimeBudgetOption = 'all' | TimeBudgetFilter;

export interface TimeBudgetItemLike {
  sourceType: SourceType;
  durationSeconds?: number | null;
  readTimeSeconds?: number | null;
  status?: string;
}

export interface TimeBudgetCounts {
  all: number;
  quick: number;
  break: number;
  deep: number;
}

export const TIME_BUDGET_SEGMENTS: ReadonlyArray<{
  key: QueueTimeBudgetOption;
  label: string;
  shortLabel: string;
}> = [
  { key: 'all', label: 'All', shortLabel: 'All' },
  {
    key: 'quick',
    label: TIME_BUDGET_RANGES.quick.label,
    shortLabel: 'Quick <3m',
  },
  {
    key: 'break',
    label: TIME_BUDGET_RANGES.break.label,
    shortLabel: 'Break 5–10m',
  },
  {
    key: 'deep',
    label: TIME_BUDGET_RANGES.deep.label,
    shortLabel: 'Deep Dive 20m+',
  },
];

/**
 * Resolves effective duration in seconds matching docs/CONTRACT.md §2:
 * COALESCE(duration_seconds, read_time_seconds, 0) for video/text media.
 */
export function getEffectiveDurationSeconds(item: TimeBudgetItemLike): number {
  if (item.sourceType === 'youtube' || item.sourceType === 'youtube_short') {
    if (typeof item.durationSeconds === 'number' && item.durationSeconds >= 0) {
      return item.durationSeconds;
    }
    if (typeof item.readTimeSeconds === 'number' && item.readTimeSeconds >= 0) {
      return item.readTimeSeconds;
    }
    return 0;
  }

  if (typeof item.readTimeSeconds === 'number' && item.readTimeSeconds >= 0) {
    return item.readTimeSeconds;
  }
  if (typeof item.durationSeconds === 'number' && item.durationSeconds >= 0) {
    return item.durationSeconds;
  }
  return 0;
}

export function classifyTimeBudget(item: TimeBudgetItemLike): TimeBudgetFilter {
  const sec = getEffectiveDurationSeconds(item);
  if (sec <= TIME_BUDGET_RANGES.quick.maxSeconds) {
    return 'quick';
  }
  if (sec <= TIME_BUDGET_RANGES.break.maxSeconds) {
    return 'break';
  }
  return 'deep';
}

export function matchesTimeBudget(
  item: TimeBudgetItemLike,
  budget: QueueTimeBudgetOption,
): boolean {
  if (budget === 'all') return true;
  return classifyTimeBudget(item) === budget;
}

export function filterByTimeBudget<T extends TimeBudgetItemLike>(
  items: readonly T[],
  budget: QueueTimeBudgetOption,
): T[] {
  if (budget === 'all') return [...items];
  return items.filter((item) => matchesTimeBudget(item, budget));
}

export function computeTimeBudgetCounts(
  items: readonly TimeBudgetItemLike[],
): TimeBudgetCounts {
  const counts: TimeBudgetCounts = {
    all: items.length,
    quick: 0,
    break: 0,
    deep: 0,
  };
  for (const item of items) {
    const bucket = classifyTimeBudget(item);
    counts[bucket] += 1;
  }
  return counts;
}

export { TIME_BUDGET_FILTERS, TIME_BUDGET_RANGES };
