import { describe, expect, it } from 'vitest';
import {
  buildFallbackCapture,
  extractBlogOrWebLink,
  extractCurrentPage,
  extractLinkedInPost,
  extractXPost,
  extractYouTubeVideo,
  extractYouTubeVideoId,
} from '@/src/extractors';
import { buildCreateItemDto } from '@/src/lib/api';
import { parseDurationToSeconds, stripTrackingParams } from '@/src/lib/dom-utils';

function makeDoc(html: string): Document {
  const parser = new DOMParser();
  return parser.parseFromString(html, 'text/html');
}

describe('DOM utility helpers', () => {
  it('parses clock and ISO-8601 durations', () => {
    expect(parseDurationToSeconds('14:32')).toBe(872);
    expect(parseDurationToSeconds('1:04:10')).toBe(3850);
    expect(parseDurationToSeconds('PT42M18S')).toBe(2538);
    expect(parseDurationToSeconds('PT1H2M3S')).toBe(3723);
    expect(parseDurationToSeconds('305')).toBe(305);
    expect(parseDurationToSeconds('')).toBeUndefined();
  });

  it('strips tracking query parameters while keeping meaningful ones', () => {
    const cleaned = stripTrackingParams(
      'https://eng.example.com/post?id=42&utm_source=twitter&utm_campaign=launch&fbclid=abc123',
    );
    expect(cleaned).toBe('https://eng.example.com/post?id=42');
  });
});

describe('LinkedIn extractor (v2 lightweight preview + excerpt backup)', () => {
  it('extracts title, author, canonical URN URL, first cover image, and plain-text excerpt backup', () => {
    const doc = makeDoc(`
      <html>
        <body>
          <main>
            <div class="feed-shared-update-v2" data-urn="urn:li:activity:729000111222333">
              <div class="update-components-actor__container">
                <a class="update-components-actor__meta-link" href="https://www.linkedin.com/in/elena-vance/">
                  <img class="update-components-actor__avatar-image" src="https://media.licdn.com/avatar/elena.jpg" width="48" height="48" />
                  <span class="update-components-actor__title">
                    <span aria-hidden="true">Elena Vance • 1st</span>
                  </span>
                </a>
              </div>
              <div class="feed-shared-update-v2__description">
                We cut RabbitMQ consumer tail latency by 64% using Go workers.

                Here are the 3 changes that mattered most… see more
              </div>
              <div class="feed-shared-image">
                <img class="update-components-image__image" src="https://media.licdn.com/avatar/elena.jpg" width="48" height="48" />
                <img class="update-components-image__image" src="https://media.licdn.com/dms/image/cover1.jpg" width="1080" height="1080" />
              </div>
              <time datetime="2026-12-20T14:30:00Z">2w</time>
            </div>
          </main>
        </body>
      </html>
    `);

    const result = extractLinkedInPost(
      doc,
      'https://www.linkedin.com/feed/?trk=home',
    );

    expect(result.sourceType).toBe('linkedin');
    expect(result.section).toBe('linkedin');
    expect(result.domain).toBe('linkedin.com');
    expect(result.canonicalUrl).toBe(
      'https://www.linkedin.com/feed/update/urn:li:activity:729000111222333/',
    );
    expect(result.authorName).toBe('Elena Vance');
    expect(result.authorHandle).toBe('@elena-vance');
    expect(result.coverUrl).toBe('https://media.licdn.com/dms/image/cover1.jpg');
    expect(result.savedExcerpt).toContain('We cut RabbitMQ consumer tail latency by 64%');
    expect(result.savedExcerpt).not.toMatch(/see more$/i);
    expect(result.excerptBackupCaptured).toBe(true);
    expect(result.publishedAt).toBe('2026-12-20T14:30:00.000Z');
  });
});

describe('X extractor (v2 lightweight preview + excerpt backup)', () => {
  it('extracts focal tweet preview, handle, avatar, upgraded cover URL, and plain-text excerpt', () => {
    const doc = makeDoc(`
      <html>
        <body>
          <article data-testid="tweet">
            <div data-testid="User-Name">
              <span>Alex Rivera</span>
              <span>@arivera_dev</span>
            </div>
            <div data-testid="Tweet-User-Avatar">
              <img src="https://pbs.twimg.com/profile_images/123/avatar.jpg" />
            </div>
            <a href="/arivera_dev/status/18723491823"><time datetime="2026-12-28T10:00:00Z">Dec 28</time></a>
            <div data-testid="tweetText">Coalesce high-frequency updates by entity key so offline retries stay cheap.</div>
            <div data-testid="tweetPhoto">
              <img src="https://pbs.twimg.com/media/AbCdEf123.jpg" />
            </div>
          </article>
        </body>
      </html>
    `);

    const result = extractXPost(
      doc,
      'https://twitter.com/arivera_dev/status/18723491823?s=20',
    );

    expect(result.sourceType).toBe('x');
    expect(result.section).toBe('x');
    expect(result.domain).toBe('x.com');
    expect(result.canonicalUrl).toBe('https://x.com/arivera_dev/status/18723491823');
    expect(result.authorName).toBe('Alex Rivera');
    expect(result.authorHandle).toBe('@arivera_dev');
    expect(result.coverUrl).toBe('https://pbs.twimg.com/media/AbCdEf123.jpg?name=large');
    expect(result.savedExcerpt).toContain('Coalesce high-frequency updates');
    expect(result.excerptBackupCaptured).toBe(true);
  });
});

describe('YouTube & Shorts extractor (v2 — no resume timestamp or transcripts)', () => {
  it('parses standard watch URLs, shorts URLs, and youtu.be links', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      isShort: false,
    });
    expect(extractYouTubeVideoId('https://youtu.be/abcDEF12345?t=90')).toEqual({
      videoId: 'abcDEF12345',
      isShort: false,
    });
    expect(extractYouTubeVideoId('https://www.youtube.com/shorts/shortId9988')).toEqual({
      videoId: 'shortId9988',
      isShort: true,
    });
  });

  it('extracts title, channel, HD thumbnail, duration, and canonical URL without ?t=', () => {
    const doc = makeDoc(`
      <html>
        <head>
          <meta itemprop="duration" content="PT42M18S" />
          <meta property="og:description" content="Deep dive into durable queues and compaction." />
        </head>
        <body>
          <ytd-watch-metadata>
            <h1><yt-formatted-string>Designing Distributed Streaming Systems</yt-formatted-string></h1>
            <div id="channel-name">
              <a href="https://www.youtube.com/@systemsatscale">Systems at Scale</a>
            </div>
          </ytd-watch-metadata>
        </body>
      </html>
    `);

    const result = extractYouTubeVideo(
      doc,
      'https://www.youtube.com/watch?v=abc123XYZ89&t=872&feature=share',
    );

    expect(result.sourceType).toBe('youtube');
    expect(result.section).toBe('videos');
    expect(result.canonicalUrl).toBe('https://www.youtube.com/watch?v=abc123XYZ89');
    expect(result.title).toBe('Designing Distributed Streaming Systems');
    expect(result.authorName).toBe('Systems at Scale');
    expect(result.authorHandle).toBe('@systemsatscale');
    expect(result.coverUrl).toBe('https://i.ytimg.com/vi/abc123XYZ89/maxresdefault.jpg');
    expect(result.durationSeconds).toBe(2538);
    expect(result.savedExcerpt).toContain('Deep dive into durable queues');
  });

  it('detects YouTube Shorts cleanly into videos section', () => {
    const doc = makeDoc(`
      <html>
        <head><meta property="og:title" content="60-second B-Tree visualization" /></head>
        <body><span class="ytp-time-duration">0:58</span></body>
      </html>
    `);
    const result = extractYouTubeVideo(
      doc,
      'https://www.youtube.com/shorts/short999XYZ',
    );
    expect(result.sourceType).toBe('youtube_short');
    expect(result.section).toBe('videos');
    expect(result.canonicalUrl).toBe('https://www.youtube.com/shorts/short999XYZ');
    expect(result.durationSeconds).toBe(58);
  });
});

describe('Blog & Other Links extractor (v2)', () => {
  it('classifies engineering blogs into blogs section with read time and excerpt backup', () => {
    const doc = makeDoc(`
      <html>
        <head>
          <link rel="canonical" href="https://blog.example.com/postgres-mvcc?utm_source=hn" />
          <meta property="og:title" content="Understanding Postgres MVCC Internals" />
          <meta property="og:image" content="/images/mvcc-cover.webp" />
          <meta property="og:description" content="A visual guide to tuple visibility and VACUUM." />
          <script type="application/ld+json">
            {"@type":"Article","author":{"name":"Jordan Blake"}}
          </script>
        </head>
        <body>
          <article>
            <p>Multi-version concurrency control allows readers to never block writers.</p>
          </article>
        </body>
      </html>
    `);

    const result = extractBlogOrWebLink(
      doc,
      'https://blog.example.com/postgres-mvcc',
    );

    expect(result.sourceType).toBe('blog');
    expect(result.section).toBe('blogs');
    expect(result.domain).toBe('blog.example.com');
    expect(result.canonicalUrl).toBe('https://blog.example.com/postgres-mvcc');
    expect(result.authorName).toBe('Jordan Blake');
    expect(result.coverUrl).toBe('https://blog.example.com/images/mvcc-cover.webp');
    expect(result.savedExcerpt).toBe('A visual guide to tuple visibility and VACUUM.');
    expect(result.readTimeSeconds).toBeGreaterThanOrEqual(30);
    expect(result.excerptBackupCaptured).toBe(true);
  });

  it('classifies generic tools/repos into other section without fake read time', () => {
    const doc = makeDoc(`
      <html>
        <head>
          <meta property="og:title" content="vercel/turbo — Incremental bundler" />
          <meta property="og:description" content="Build system optimized for JS/TS monorepos." />
        </head>
        <body><h1>Turborepo</h1></body>
      </html>
    `);

    const result = extractBlogOrWebLink(doc, 'https://github.com/vercel/turbo');
    expect(result.sourceType).toBe('other');
    expect(result.section).toBe('other');
    expect(result.domain).toBe('github.com');
    expect(result.readTimeSeconds).toBeUndefined();
    expect(result.savedExcerpt).toContain('Build system optimized');
  });
});

describe('Router, DTO builder & fallback (v2)', () => {
  it('routes all 6 CueDeck v2 source types cleanly', () => {
    expect(
      extractCurrentPage(makeDoc('<title>Talk</title>'), 'https://www.youtube.com/watch?v=12345678901').sourceType,
    ).toBe('youtube');
    expect(
      extractCurrentPage(makeDoc('<title>Short</title>'), 'https://www.youtube.com/shorts/12345678901').sourceType,
    ).toBe('youtube_short');
    expect(
      extractCurrentPage(makeDoc('<title>Post</title>'), 'https://x.com/user/status/999').sourceType,
    ).toBe('x');
    expect(
      extractCurrentPage(makeDoc('<title>LI</title>'), 'https://www.linkedin.com/posts/demo-123').sourceType,
    ).toBe('linkedin');
    expect(
      extractCurrentPage(makeDoc('<title>Essay</title>'), 'https://martinfowler.com/articles/demo.html').sourceType,
    ).toBe('blog');
    expect(
      extractCurrentPage(makeDoc('<title>Tool</title>'), 'https://linear.app/features').sourceType,
    ).toBe('other');
  });

  it('builds valid v2 CreateItemDto payloads for Idea saves', () => {
    const capture = buildFallbackCapture(
      'https://github.com/vercel/turbo',
      'Turborepo',
      'Fast task runner for monorepos',
    );
    const dto = buildCreateItemDto(capture, {
      isIdea: true,
      ideaPriority: 'high',
      ideaNotes: 'Build a visual cache inspector',
      tagNames: ['dx', 'ci'],
    });

    expect(dto.sourceType).toBe('other');
    expect(dto.isIdea).toBe(true);
    expect(dto.ideaStatus).toBe('saved');
    expect(dto.ideaPriority).toBe('high');
    expect(dto.ideaNotes).toBe('Build a visual cache inspector');
    expect(dto.savedExcerpt).toBe('Fast task runner for monorepos');
    expect(dto.tagNames).toEqual(['dx', 'ci']);
  });
});
