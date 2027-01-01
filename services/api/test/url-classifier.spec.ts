import {
  classifyAndCanonicalizeUrl,
  formatSecondsToTimestamp,
  getTimeBudgetBounds,
} from '../src/common/utils/url-classifier';

describe('url-classifier & time-budget helpers', () => {
  it('classifies YouTube standard watch and youtu.be URLs and canonicalizes them', () => {
    const res = classifyAndCanonicalizeUrl(
      'https://youtu.be/dQw4w9WgXcQ?t=42&si=abc123',
    );
    expect(res.sourceType).toBe('youtube');
    expect(res.canonicalUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });

  it('classifies YouTube Shorts distinctly from standard YouTube videos', () => {
    const res = classifyAndCanonicalizeUrl(
      'https://www.youtube.com/shorts/9bZkp7q19f0?feature=share',
    );
    expect(res.sourceType).toBe('youtube_short');
    expect(res.canonicalUrl).toBe('https://www.youtube.com/shorts/9bZkp7q19f0');
  });

  it('normalizes twitter.com to x.com and strips tracking params', () => {
    const res = classifyAndCanonicalizeUrl(
      'https://twitter.com/ui_craft/status/1884201948102?s=20&utm_source=ios',
    );
    expect(res.sourceType).toBe('x');
    expect(res.canonicalUrl).toBe(
      'https://x.com/ui_craft/status/1884201948102',
    );
  });

  it('classifies LinkedIn posts and engineering blogs properly', () => {
    const li = classifyAndCanonicalizeUrl(
      'https://www.linkedin.com/posts/devon-brooks_observability-activity-123?utm_medium=member_desktop',
    );
    expect(li.sourceType).toBe('linkedin');
    expect(li.canonicalUrl).toBe(
      'https://www.linkedin.com/posts/devon-brooks_observability-activity-123',
    );

    const blog = classifyAndCanonicalizeUrl(
      'https://engineering.example.dev/delta-sync/?utm_source=hn#section-2',
    );
    expect(blog.sourceType).toBe('blog');
    expect(blog.canonicalUrl).toBe(
      'https://engineering.example.dev/delta-sync',
    );
  });

  it('returns accurate time-budget bounds for quick, break, and deep queues', () => {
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

  it('formats seconds into MM:SS and HH:MM:SS timestamps', () => {
    expect(formatSecondsToTimestamp(65)).toBe('01:05');
    expect(formatSecondsToTimestamp(872)).toBe('14:32');
    expect(formatSecondsToTimestamp(3661)).toBe('01:01:01');
  });
});
