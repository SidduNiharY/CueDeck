import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getSectionForSourceType } from '@cuedeck/types';
import { DEMO_ITEMS } from '../data/demoData.js';
import {
  classifyTimeBudget,
  computeTimeBudgetCounts,
  filterByTimeBudget,
  getEffectiveDurationSeconds,
  matchesTimeBudget,
} from '../utils/timeBudget.js';
import { searchLibrary } from '../utils/searchEngine.js';
import { formatIdeasExport } from '../utils/markdownExport.js';

describe('timeBudget v2 — Videos & Blogs Time-Budget Filtering', () => {
  it('enforces canonical docs/CONTRACT.md boundary thresholds (180s / 900s)', () => {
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

  it('computes accurate bucket counts across dedicated Videos and Blogs sections', () => {
    const videos = DEMO_ITEMS.filter(
      (i) => getSectionForSourceType(i.sourceType) === 'videos',
    );
    const blogs = DEMO_ITEMS.filter(
      (i) => getSectionForSourceType(i.sourceType) === 'blogs',
    );

    const videoCounts = computeTimeBudgetCounts(videos);
    assert.equal(videoCounts.all, videos.length);
    assert.ok(videoCounts.quick >= 1);
    assert.ok(videoCounts.break >= 1);
    assert.ok(videoCounts.deep >= 1);

    const blogCounts = computeTimeBudgetCounts(blogs);
    assert.equal(blogCounts.all, blogs.length);
    assert.ok(blogCounts.quick >= 1);
    assert.ok(blogCounts.break >= 1);
    assert.ok(blogCounts.deep >= 1);

    const quickVideos = filterByTimeBudget(videos, 'quick');
    assert.equal(quickVideos.length, videoCounts.quick);
    for (const v of quickVideos) {
      assert.equal(matchesTimeBudget(v, 'quick'), true);
      assert.ok(getEffectiveDurationSeconds(v) <= 180);
    }
  });
});

describe('searchEngine & ideasExport v2 — Single-index search & Ideas Markdown export', () => {
  it('searches across Idea notes, checklist steps, tags, domains, and excerpt backups with typo tolerance', () => {
    const checklistHit = searchLibrary('DLQ replay', DEMO_ITEMS);
    assert.ok(checklistHit.items.length >= 1);
    assert.equal(checklistHit.items[0]?.item.id, 'item_yt_durable');

    // 1-typo tolerance: "idempotncy" -> matches "idempotency" in idea_notes/checklist
    const typoHit = searchLibrary('idempotncy', DEMO_ITEMS);
    assert.ok(typoHit.items.length >= 1, 'Expected typo-tolerant match in Idea notes');

    const otherDomainHit = searchLibrary('github.com', DEMO_ITEMS);
    assert.ok(
      otherDomainHit.items.some((h) => h.item.sourceType === 'other'),
      'Expected Other section GitHub item match',
    );
  });

  it('exports Ideas to Build as Markdown, Obsidian, Notion, and JSON with checklists & repo URL', () => {
    const ideas = DEMO_ITEMS.filter((i) => i.isIdea);
    assert.ok(ideas.length >= 5);

    const obsidian = formatIdeasExport(ideas, 'obsidian');
    assert.ok(obsidian.includes('tags: [cuedeck, ideas, build-backlog]'));
    assert.ok(obsidian.includes('- [x]'));
    assert.ok(obsidian.includes('- [ ]'));
    assert.ok(obsidian.includes('https://github.com/SidduNiharY/CueDeck'));

    const md = formatIdeasExport(ideas, 'markdown');
    assert.ok(md.includes('# CueDeck Ideas to Build'));

    const jsonStr = formatIdeasExport(ideas, 'json');
    const parsed = JSON.parse(jsonStr) as { itemCount: number; ideas: unknown[] };
    assert.equal(parsed.itemCount, ideas.length);
    assert.equal(parsed.ideas.length, ideas.length);
  });
});
