import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_HIGHLIGHTS, DEMO_ITEMS } from '../data/demoData.js';
import {
  classifyTimeBudget,
  computeTimeBudgetCounts,
  filterByTimeBudget,
  getEffectiveDurationSeconds,
  matchesTimeBudget,
} from '../utils/timeBudget.js';
import { searchLibrary } from '../utils/searchEngine.js';
import { formatHighlightsMarkdown } from '../utils/markdownExport.js';

describe('timeBudget — Canonical Time-Budget Smart Queue filtering', () => {
  it('enforces exact docs/CONTRACT.md boundary thresholds (180s / 900s)', () => {
    assert.equal(
      classifyTimeBudget({ sourceType: 'youtube_short', durationSeconds: 0 }),
      'quick',
    );
    assert.equal(
      classifyTimeBudget({ sourceType: 'blog', readTimeSeconds: 180 }),
      'quick',
    );
    assert.equal(
      classifyTimeBudget({ sourceType: 'blog', readTimeSeconds: 181 }),
      'break',
    );
    assert.equal(
      classifyTimeBudget({ sourceType: 'youtube', durationSeconds: 900 }),
      'break',
    );
    assert.equal(
      classifyTimeBudget({ sourceType: 'youtube', durationSeconds: 901 }),
      'deep',
    );
  });

  it('resolves durationSeconds for video and readTimeSeconds for articles', () => {
    assert.equal(
      getEffectiveDurationSeconds({
        sourceType: 'youtube',
        durationSeconds: 554,
        readTimeSeconds: 60,
      }),
      554,
    );
    assert.equal(
      getEffectiveDurationSeconds({
        sourceType: 'linkedin',
        durationSeconds: 999,
        readTimeSeconds: 300,
      }),
      300,
    );
  });

  it('computes accurate live bucket counts and filtered lists for DEMO_ITEMS', () => {
    const activeItems = DEMO_ITEMS.filter(
      (i) => i.status === 'inbox' || i.status === 'queued',
    );
    const counts = computeTimeBudgetCounts(activeItems);

    assert.equal(counts.all, activeItems.length);
    assert.equal(counts.quick + counts.break + counts.deep, counts.all);
    assert.ok(counts.quick >= 3, 'Expected >= 3 Quick <3m items');
    assert.ok(counts.break >= 3, 'Expected >= 3 Break 5–10m items');
    assert.ok(counts.deep >= 3, 'Expected >= 3 Deep Dive 20m+ items');

    const quickItems = filterByTimeBudget(activeItems, 'quick');
    assert.equal(quickItems.length, counts.quick);
    for (const item of quickItems) {
      assert.equal(matchesTimeBudget(item, 'quick'), true);
      assert.ok(getEffectiveDurationSeconds(item) <= 180);
    }

    const deepItems = filterByTimeBudget(activeItems, 'deep');
    assert.equal(deepItems.length, counts.deep);
    for (const item of deepItems) {
      assert.ok(getEffectiveDurationSeconds(item) >= 901);
    }
  });
});

describe('searchEngine & markdownExport — Transcript jump & Vault export', () => {
  it('finds YouTube transcript matches with exact 14:32 timestamp & handles typos', () => {
    const exact = searchLibrary('write-ahead log', DEMO_ITEMS, DEMO_HIGHLIGHTS);
    assert.ok(exact.transcripts.length >= 1);
    const has1432 = exact.transcripts.some((hit) => hit.startSec === 872 && hit.timestampLabel === '14:32');
    assert.equal(has1432, true);

    // 1-typo tolerance: "idempotncy" should still match "idempotency"
    const typo = searchLibrary('idempotncy', DEMO_ITEMS, DEMO_HIGHLIGHTS);
    assert.ok(typo.transcripts.length >= 1, 'Expected typo-tolerant transcript hit');
  });

  it('exports Obsidian & Markdown formats with video timestamp ranges', () => {
    const itemsById = new Map(DEMO_ITEMS.map((item) => [item.id, item]));
    const obsidian = formatHighlightsMarkdown(DEMO_HIGHLIGHTS, itemsById, 'obsidian');
    assert.ok(obsidian.includes('tags: [cuedeck, highlights, knowledge-vault]'));
    assert.ok(obsidian.includes('14:32 – 15:08'));

    const md = formatHighlightsMarkdown(DEMO_HIGHLIGHTS, itemsById, 'markdown');
    assert.ok(md.includes('# CueDeck Highlights Vault'));
    assert.ok(md.includes('**[14:32 – 15:08]**'));
  });
});
