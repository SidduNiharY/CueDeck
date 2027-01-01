import { describe, expect, it } from 'vitest';
import {
  buildFallbackCapture,
  extractBlogArticle,
  extractCurrentPage,
  extractLinkedInPost,
  extractXPost,
  extractYouTubeVideo,
  extractYouTubeVideoId,
} from '@/src/extractors';
import { parseDurationToSeconds, stripTrackingParams } from '@/src/lib/dom-utils';

function makeDoc(html: string): Document {
  const parser = new DOMParser();
  return parser.parseFromString(html, 'text/html');
}

describe('DOM utility helpers', () => {
  it('parses clock, ISO-8601, and YouTube compound durations', () => {
    expect(parseDurationToSeconds('14:32')).toBe(872);
    expect(parseDurationToSeconds('1:04:10')).toBe(3850);
    expect(parseDurationToSeconds('PT42M18S')).toBe(2538);
    expect(parseDurationToSeconds('PT1H2M3S')).toBe(3723);
    expect(parseDurationToSeconds('2m15s')).toBe(135);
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

describe('LinkedIn extractor', () => {
  it('extracts logged-in post text, author metadata, canonical URN URL, and all carousel images', () => {
    const doc = makeDoc(`
      <html>
        <head>
          <meta property="og:title" content="Elena Vance on LinkedIn" />
        </head>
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
              <div class="feed-shared-carousel">
                <img class="update-components-image__image" src="https://media.licdn.com/dms/image/slide1.jpg" width="1080" height="1080" />
                <img class="update-components-image__image" src="https://media.licdn.com/dms/image/slide2.jpg" width="1080" height="1080" />
                <img class="update-components-image__image" src="https://media.licdn.com/dms/image/slide3.jpg" width="1080" height="1080" />
                <img class="update-components-image__image" src="https://media.licdn.com/dms/image/slide2.jpg" width="1080" height="1080" />
                <img class="update-components-image__image" src="https://media.licdn.com/avatar/elena.jpg" width="48" height="48" />
              </div>
              <span class="document-s-carousel__page-count">1 / 6</span>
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
    expect(result.canonicalUrl).toBe(
      'https://www.linkedin.com/feed/update/urn:li:activity:729000111222333/',
    );
    expect(result.authorName).toBe('Elena Vance');
    expect(result.authorHandle).toBe('@elena-vance');
    expect(result.authorAvatarUrl).toBe('https://media.licdn.com/avatar/elena.jpg');
    expect(result.rawText).toContain('We cut RabbitMQ consumer tail latency by 64%');
    expect(result.rawText).not.toMatch(/see more$/i);
    expect(result.mediaUrls).toEqual([
      'https://media.licdn.com/dms/image/slide1.jpg',
      'https://media.licdn.com/dms/image/slide2.jpg',
      'https://media.licdn.com/dms/image/slide3.jpg',
    ]);
    expect(result.coverUrl).toBe('https://media.licdn.com/dms/image/slide1.jpg');
    expect(result.slideCount).toBe(6);
    expect(result.domSnapshotCaptured).toBe(true);
    expect(result.publishedAt).toBe('2026-12-20T14:30:00.000Z');
  });
});

describe('X (Twitter) extractor', () => {
  it('unrolls self-thread tweets, ignores third-party replies, and preserves upgraded media URLs', () => {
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
            <div data-testid="tweetText">A short thread on building offline-first sync queues.</div>
            <div data-testid="tweetPhoto">
              <img src="https://pbs.twimg.com/media/AbCdEf123.jpg" />
            </div>
          </article>

          <article data-testid="tweet">
            <div data-testid="User-Name">
              <span>Alex Rivera</span>
              <span>@arivera_dev</span>
            </div>
            <div data-testid="tweetText">Coalesce high-frequency playback updates by entity key so retries stay cheap.</div>
          </article>

          <article data-testid="tweet">
            <div data-testid="User-Name">
              <span>Random Reader</span>
              <span>@someone_else</span>
            </div>
            <div data-testid="tweetText">Great post! Thanks for sharing.</div>
          </article>
        </body>
      </html>
    `);

    const result = extractXPost(
      doc,
      'https://twitter.com/arivera_dev/status/18723491823?s=20',
    );

    expect(result.sourceType).toBe('x');
    expect(result.canonicalUrl).toBe('https://x.com/arivera_dev/status/18723491823');
    expect(result.authorName).toBe('Alex Rivera');
    expect(result.authorHandle).toBe('@arivera_dev');
    expect(result.authorAvatarUrl).toBe('https://pbs.twimg.com/profile_images/123/avatar.jpg');
    expect(result.threadCount).toBe(2);
    expect(result.rawText).toContain('1/2 A short thread on building offline-first sync queues.');
    expect(result.rawText).toContain('2/2 Coalesce high-frequency playback updates');
    expect(result.rawText).not.toContain('Great post!');
    expect(result.mediaUrls).toEqual(['https://pbs.twimg.com/media/AbCdEf123.jpg?name=large']);
    expect(result.coverUrl).toBe('https://pbs.twimg.com/media/AbCdEf123.jpg?name=large');
    expect(result.domSnapshotCaptured).toBe(true);
  });
});

describe('YouTube & Shorts extractor', () => {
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

  it('extracts title, channel, HD thumbnail, duration, and active playback timestamp', () => {
    const doc = makeDoc(`
      <html>
        <head>
          <meta itemprop="duration" content="PT42M18S" />
          <meta itemprop="datePublished" content="2026-11-05" />
          <meta property="og:description" content="Deep dive into durable queues and compaction." />
        </head>
        <body>
          <ytd-watch-metadata>
            <h1><yt-formatted-string>Designing Distributed Streaming Systems</yt-formatted-string></h1>
            <div id="channel-name">
              <a href="https://www.youtube.com/@systemsatscale">Systems at Scale</a>
            </div>
          </ytd-watch-metadata>
          <div class="ytp-time-current">14:32</div>
          <div class="ytp-time-duration">42:18</div>
          <div id="owner">
            <div id="avatar">
              <img src="https://yt3.ggpht.com/channel-avatar.jpg" />
            </div>
          </div>
        </body>
      </html>
    `);

    const result = extractYouTubeVideo(
      doc,
      'https://www.youtube.com/watch?v=abc123XYZ89&feature=share',
    );

    expect(result.sourceType).toBe('youtube');
    expect(result.title).toBe('Designing Distributed Streaming Systems');
    expect(result.authorName).toBe('Systems at Scale');
    expect(result.authorHandle).toBe('@systemsatscale');
    expect(result.coverUrl).toBe('https://i.ytimg.com/vi/abc123XYZ89/maxresdefault.jpg');
    expect(result.durationSeconds).toBe(2538);
    expect(result.currentTimestampSeconds).toBe(872);
    expect(result.canonicalUrl).toBe('https://www.youtube.com/watch?v=abc123XYZ89&t=872');
    expect(result.domSnapshotCaptured).toBe(true);
  });

  it('detects YouTube Shorts cleanly', () => {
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
    expect(result.canonicalUrl).toBe('https://www.youtube.com/shorts/short999XYZ');
    expect(result.durationSeconds).toBe(58);
  });
});

describe('Blog / Article extractor', () => {
  it('extracts og:image, author, excerpt, and clean DOM rawHtml without scripts/nav/ads', () => {
    const doc = makeDoc(`
      <html>
        <head>
          <link rel="canonical" href="https://blog.example.com/postgres-mvcc?utm_source=hn" />
          <meta property="og:title" content="Understanding Postgres MVCC Internals" />
          <meta property="og:image" content="/images/mvcc-cover.webp" />
          <meta property="og:description" content="A visual guide to tuple visibility and VACUUM." />
          <meta property="article:published_time" content="2026-10-12T08:00:00Z" />
          <script type="application/ld+json">
            {"@type":"Article","author":{"name":"Jordan Blake"}}
          </script>
        </head>
        <body>
          <nav>Home · Docs · Pricing</nav>
          <article>
            <h1>Understanding Postgres MVCC Internals</h1>
            <script>alert('xss')</script>
            <div class="advertisement">Buy now!</div>
            <p onclick="track()">Multi-version concurrency control allows readers to never block writers, and writers to never block readers. Every row version stores transaction IDs xmin and xmax so snapshots stay consistent under high load.</p>
            <p>Understanding vacuum freezes and wraparound prevention is critical for operating large production clusters reliably over years of traffic growth.</p>
            <img src="https://blog.example.com/images/tuple-diagram.png" alt="Tuple diagram" />
            <footer>Subscribe to newsletter</footer>
          </article>
        </body>
      </html>
    `);

    const result = extractBlogArticle(
      doc,
      'https://blog.example.com/postgres-mvcc',
    );

    expect(result.sourceType).toBe('blog');
    expect(result.canonicalUrl).toBe('https://blog.example.com/postgres-mvcc');
    expect(result.title).toBe('Understanding Postgres MVCC Internals');
    expect(result.authorName).toBe('Jordan Blake');
    expect(result.coverUrl).toBe('https://blog.example.com/images/mvcc-cover.webp');
    expect(result.previewExcerpt).toBe('A visual guide to tuple visibility and VACUUM.');
    expect(result.rawHtml).toContain('Multi-version concurrency control');
    expect(result.rawHtml).not.toContain('<script');
    expect(result.rawHtml).not.toContain('advertisement');
    expect(result.rawHtml).not.toContain('onclick=');
    expect(result.rawHtml).not.toContain('<footer');
    expect(result.publishedAt).toBe('2026-10-12T08:00:00.000Z');
    expect(result.readTimeSeconds).toBeGreaterThanOrEqual(30);
    expect(result.domSnapshotCaptured).toBe(true);
  });
});

describe('Extractor router & fallback', () => {
  it('routes URLs to the matching platform extractor', () => {
    const ytDoc = makeDoc('<title>Queue Talk - YouTube</title>');
    expect(
      extractCurrentPage(ytDoc, 'https://www.youtube.com/watch?v=12345678901').sourceType,
    ).toBe('youtube');

    const xDoc = makeDoc('<title>Thread on X</title>');
    expect(
      extractCurrentPage(xDoc, 'https://x.com/user/status/999').sourceType,
    ).toBe('x');

    const liDoc = makeDoc('<title>LinkedIn Post</title>');
    expect(
      extractCurrentPage(liDoc, 'https://www.linkedin.com/posts/demo-123').sourceType,
    ).toBe('linkedin');

    const blogDoc = makeDoc('<title>Systems Essay</title>');
    expect(
      extractCurrentPage(blogDoc, 'https://martinfowler.com/articles/demo.html').sourceType,
    ).toBe('blog');
  });

  it('builds safe fallback captures when content scripts cannot execute', () => {
    const fallback = buildFallbackCapture(
      'https://www.youtube.com/shorts/xyz12345',
      'Quick Short',
      'Selected snippet',
    );
    expect(fallback.sourceType).toBe('youtube_short');
    expect(fallback.title).toBe('Quick Short');
    expect(fallback.selectedText).toBe('Selected snippet');
    expect(fallback.domSnapshotCaptured).toBe(false);
  });
});
