import {
  classifyAndCanonicalizeUrl,
  getTimeBudgetBounds,
} from '../src/common/utils/url-classifier';

describe('url-classifier & time-budget helpers (CueDeck v2)', () => {
  it('classifies YouTube watch and youtu.be URLs and extracts clean domain', () => {
    const res = classifyAndCanonicalizeUrl(
      'https://youtu.be/dQw4w9WgXcQ?t=42&si=abc123',
    );
    expect(res.sourceType).toBe('youtube');
    expect(res.canonicalUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(res.domain).toBe('youtube.com');
  });

  it('classifies YouTube Shorts distinctly from standard YouTube videos', () => {
    const res = classifyAndCanonicalizeUrl(
      'https://www.youtube.com/shorts/9bZkp7q19f0?feature=share',
    );
    expect(res.sourceType).toBe('youtube_short');
    expect(res.canonicalUrl).toBe('https://www.youtube.com/shorts/9bZkp7q19f0');
    expect(res.domain).toBe('youtube.com');
  });

  it('normalizes twitter.com to x.com and strips tracking params', () => {
    const res = classifyAndCanonicalizeUrl(
      'https://twitter.com/ui_craft/status/1884201948102?s=20&utm_source=ios',
    );
    expect(res.sourceType).toBe('x');
    expect(res.canonicalUrl).toBe(
      'https://x.com/ui_craft/status/1884201948102',
    );
    expect(res.domain).toBe('x.com');
  });

  it('classifies LinkedIn posts, engineering blogs, and other links cleanly', () => {
    const li = classifyAndCanonicalizeUrl(
      'https://www.linkedin.com/posts/devon-brooks_observability-activity-123?utm_medium=member_desktop',
    );
    expect(li.sourceType).toBe('linkedin');
    expect(li.domain).toBe('linkedin.com');

    const blog = classifyAndCanonicalizeUrl(
      'https://engineering.example.dev/delta-sync/?utm_source=hn#section-2',
    );
    expect(blog.sourceType).toBe('blog');
    expect(blog.canonicalUrl).toBe(
      'https://engineering.example.dev/delta-sync',
    );
    expect(blog.domain).toBe('engineering.example.dev');

    const other = classifyAndCanonicalizeUrl(
      'https://github.com/tauri-apps/tauri?utm_source=x',
    );
    expect(other.sourceType).toBe('other');
    expect(other.canonicalUrl).toBe('https://github.com/tauri-apps/tauri');
    expect(other.domain).toBe('github.com');
  });

  it('returns accurate time-budget bounds for quick, break, and deep filters', () => {
    expect(getTimeBudgetBounds('quick')).toEqual({
      minSeconds: 1,
      maxSeconds: 180,
    });
    expect(getTimeBudgetBounds('break')).toEqual({
      minSeconds: 181,
      maxSeconds: 900,
    });
    expect(getTimeBudgetBounds('deep')).toEqual({
      minSeconds: 901,
      maxSeconds: null,
    });
  });
});
