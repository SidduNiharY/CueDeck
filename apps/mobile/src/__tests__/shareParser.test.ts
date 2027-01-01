import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalizeSharedUrl,
  extractUrlFromShareText,
  parseShareIntentPayload,
} from '../utils/shareParser.js';

describe('shareParser — iOS Share Extension & Android ACTION_SEND parsing', () => {
  it('parses a YouTube watch share URL with timestamp & strips tracking params', () => {
    const parsed = parseShareIntentPayload({
      webUrl: 'https://m.youtube.com/watch?v=aqz-KE-bpKQ&t=14m32s&si=track123&utm_source=ios',
      title: 'Designing Durable Execution Engines',
    });

    assert.equal(parsed.valid, true);
    assert.equal(parsed.sourceType, 'youtube');
    assert.equal(parsed.youtubeVideoId, 'aqz-KE-bpKQ');
    assert.equal(parsed.startSeconds, 872);
    assert.equal(parsed.title, 'Designing Durable Execution Engines');
    assert.ok(parsed.canonicalUrl?.includes('www.youtube.com'));
    assert.equal(parsed.canonicalUrl?.includes('si='), false);
    assert.equal(parsed.canonicalUrl?.includes('utm_source'), false);
  });

  it('detects YouTube Shorts from /shorts/ path', () => {
    const parsed = parseShareIntentPayload({
      text: 'Why BlurHash makes feeds feel 3x faster https://youtube.com/shorts/abc123XYZ?feature=share',
    });

    assert.equal(parsed.valid, true);
    assert.equal(parsed.sourceType, 'youtube_short');
    assert.equal(parsed.youtubeVideoId, 'abc123XYZ');
    assert.equal(parsed.title, 'Why BlurHash makes feeds feel 3x faster');
  });

  it('parses Android LinkedIn share intent text + embedded URL + attached images', () => {
    const parsed = parseShareIntentPayload({
      text: 'Sub-50ms hybrid search across 1.2M transcript windows https://www.linkedin.com/posts/arjunmehta_search-meilisearch-architecture?utm_source=share&rcm=ACoAA',
      files: [
        { path: 'file:///tmp/slide1.jpg', mimeType: 'image/jpeg', fileName: 'slide1.jpg' },
        { path: 'file:///tmp/slide2.jpg', mimeType: 'image/jpeg', fileName: 'slide2.jpg' },
      ],
    });

    assert.equal(parsed.valid, true);
    assert.equal(parsed.sourceType, 'linkedin');
    assert.equal(parsed.authorHandle, '@arjunmehta');
    assert.equal(parsed.mediaUris.length, 2);
    assert.equal(parsed.canonicalUrl?.includes('utm_source'), false);
    assert.equal(parsed.canonicalUrl?.includes('rcm='), false);
  });

  it('parses X / mobile.twitter.com share payloads & strips s/t tracking query params', () => {
    const parsed = parseShareIntentPayload({
      text: '8 unseen interaction details: https://mobile.twitter.com/priyanair_ui/status/1892041182904?s=20&t=abc999.',
    });

    assert.equal(parsed.valid, true);
    assert.equal(parsed.sourceType, 'x');
    assert.equal(parsed.authorHandle, '@priyanair_ui');
    assert.equal(
      parsed.canonicalUrl,
      'https://x.com/priyanair_ui/status/1892041182904',
    );
  });

  it('parses engineering blog URLs and strips fbclid / utm noise', () => {
    const clean = canonicalizeSharedUrl(
      'https://engineering.cuedeck.dev/delta-cursors-local-first?utm_medium=social&fbclid=xyz',
    );
    assert.equal(
      clean,
      'https://engineering.cuedeck.dev/delta-cursors-local-first',
    );

    const parsed = parseShareIntentPayload({ webUrl: clean });
    assert.equal(parsed.valid, true);
    assert.equal(parsed.sourceType, 'blog');
    assert.equal(parsed.domain, 'engineering.cuedeck.dev');
    assert.equal(parsed.title, 'Delta cursors local first');
  });

  it('handles bare domain strings and rejects payloads without URLs cleanly', () => {
    assert.equal(
      extractUrlFromShareText('rauno.craft.dev/no-transition-all'),
      'https://rauno.craft.dev/no-transition-all',
    );

    const invalid = parseShareIntentPayload({
      text: 'Just a random note without any link',
    });
    assert.equal(invalid.valid, false);
    assert.equal(invalid.url, null);
    assert.ok(invalid.reason);
  });
});
