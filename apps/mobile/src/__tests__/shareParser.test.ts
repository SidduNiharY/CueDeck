import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalizeSharedUrl,
  extractUrlFromShareText,
  parseShareIntentPayload,
} from '../utils/shareParser.js';

describe('shareParser v2 — iOS Share Extension & Android ACTION_SEND routing', () => {
  it('routes YouTube watch URLs to videos section & strips tracking params', () => {
    const parsed = parseShareIntentPayload({
      webUrl:
        'https://m.youtube.com/watch?v=aqz-KE-bpKQ&si=track123&utm_source=ios',
      title: 'Designing Durable Execution Engines',
    });

    assert.equal(parsed.valid, true);
    assert.equal(parsed.sourceType, 'youtube');
    assert.equal(parsed.section, 'videos');
    assert.equal(parsed.title, 'Designing Durable Execution Engines');
    assert.ok(parsed.canonicalUrl?.includes('www.youtube.com'));
    assert.equal(parsed.canonicalUrl?.includes('si='), false);
    assert.equal(parsed.canonicalUrl?.includes('utm_source'), false);
  });

  it('routes YouTube Shorts to videos section with youtube_short sourceType', () => {
    const parsed = parseShareIntentPayload({
      text: 'Why BlurHash makes visual decks feel 3x faster https://youtube.com/shorts/abc123XYZ?feature=share',
    });

    assert.equal(parsed.valid, true);
    assert.equal(parsed.sourceType, 'youtube_short');
    assert.equal(parsed.section, 'videos');
    assert.equal(parsed.title, 'Why BlurHash makes visual decks feel 3x faster');
    assert.ok(parsed.savedExcerpt?.includes('BlurHash'));
  });

  it('routes Android LinkedIn share text to linkedin section & saves plain-text excerpt backup', () => {
    const parsed = parseShareIntentPayload({
      text: 'Sub-20ms personal knowledge search architecture https://www.linkedin.com/posts/arjunmehta_meilisearch-hybrid-latency?utm_source=share&rcm=ACoAA',
    });

    assert.equal(parsed.valid, true);
    assert.equal(parsed.sourceType, 'linkedin');
    assert.equal(parsed.section, 'linkedin');
    assert.equal(parsed.authorHandle, '@arjunmehta');
    assert.equal(parsed.canonicalUrl?.includes('utm_source'), false);
    assert.equal(parsed.canonicalUrl?.includes('rcm='), false);
    assert.ok(parsed.savedExcerpt?.includes('Sub-20ms'));
  });

  it('routes X / mobile.twitter.com links to x section & cleans s/t query params', () => {
    const parsed = parseShareIntentPayload({
      text: '8 unseen interaction details: https://mobile.twitter.com/priyanair_ui/status/1892041182904?s=20&t=abc999.',
    });

    assert.equal(parsed.valid, true);
    assert.equal(parsed.sourceType, 'x');
    assert.equal(parsed.section, 'x');
    assert.equal(parsed.authorHandle, '@priyanair_ui');
    assert.equal(
      parsed.canonicalUrl,
      'https://x.com/priyanair_ui/status/1892041182904',
    );
  });

  it('routes engineering blogs to blogs section and GitHub/Figma to other section', () => {
    const cleanBlog = canonicalizeSharedUrl(
      'https://engineering.cuedeck.dev/blog/delta-cursors-local-first?utm_medium=social&fbclid=xyz',
    );
    assert.equal(
      cleanBlog,
      'https://engineering.cuedeck.dev/blog/delta-cursors-local-first',
    );

    const parsedBlog = parseShareIntentPayload({ webUrl: cleanBlog });
    assert.equal(parsedBlog.valid, true);
    assert.equal(parsedBlog.sourceType, 'blog');
    assert.equal(parsedBlog.section, 'blogs');
    assert.equal(parsedBlog.domain, 'engineering.cuedeck.dev');

    const parsedOther = parseShareIntentPayload({
      webUrl: 'https://github.com/tauri-apps/tauri?utm_source=mobile',
    });
    assert.equal(parsedOther.valid, true);
    assert.equal(parsedOther.sourceType, 'other');
    assert.equal(parsedOther.section, 'other');
    assert.equal(parsedOther.domain, 'github.com');
  });

  it('handles bare domain strings and rejects payloads without URLs cleanly', () => {
    assert.equal(
      extractUrlFromShareText('emilkowal.ski/ui/why-no-transition-all'),
      'https://emilkowal.ski/ui/why-no-transition-all',
    );

    const invalid = parseShareIntentPayload({
      text: 'Just a random note without any link',
    });
    assert.equal(invalid.valid, false);
    assert.equal(invalid.url, null);
    assert.ok(invalid.reason);
  });
});
