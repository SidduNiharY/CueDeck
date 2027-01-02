import { SourceType } from '../../database/schema';

export interface ClassifiedUrl {
  sourceType: SourceType;
  canonicalUrl: string;
  originalUrl: string;
  domain: string;
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ref',
  'ref_src',
  'ref_url',
  'si',
  'feature',
  'pp',
  's',
  't',
]);

const KNOWN_BLOG_HOSTS = new Set([
  'medium.com',
  'dev.to',
  'substack.com',
  'hashnode.dev',
  'martinfowler.com',
  'overreacted.io',
  'jvns.ca',
  'kentcdodds.com',
  'joshwcomeau.com',
  'paulgraham.com',
  'netflixtechblog.com',
  'engineering.fb.com',
  'stripe.com',
  'blog.cloudflare.com',
  'vercel.com',
  'emilkowal.ski',
  'simonwillison.net',
]);

const KNOWN_OTHER_HOSTS = new Set([
  'github.com',
  'gitlab.com',
  'npmjs.com',
  'crates.io',
  'figma.com',
  'linear.app',
  'notion.so',
  'producthunt.com',
  'news.ycombinator.com',
  'reddit.com',
  'arxiv.org',
]);

export function classifyAndCanonicalizeUrl(
  rawUrl: string,
  explicitSourceType?: SourceType,
): ClassifiedUrl {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const pathLower = parsed.pathname.toLowerCase();
  let detectedType: SourceType = 'other';

  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtu.be' ||
    host === 'music.youtube.com'
  ) {
    if (pathLower.startsWith('/shorts/')) {
      detectedType = 'youtube_short';
    } else {
      detectedType = 'youtube';
    }
  } else if (host === 'linkedin.com' || host.endsWith('.linkedin.com')) {
    detectedType = 'linkedin';
  } else if (
    host === 'x.com' ||
    host === 'twitter.com' ||
    host === 'mobile.twitter.com' ||
    host === 'mobile.x.com'
  ) {
    detectedType = 'x';
  } else if (KNOWN_OTHER_HOSTS.has(host)) {
    detectedType = 'other';
  } else if (
    KNOWN_BLOG_HOSTS.has(host) ||
    host.startsWith('blog.') ||
    host.startsWith('engineering.') ||
    host.endsWith('.substack.com') ||
    host.endsWith('.medium.com') ||
    host.endsWith('.hashnode.dev') ||
    host.endsWith('.github.io') ||
    /\/(blog|blogs|post|posts|article|articles|engineering|essay|essays|writing|notes)\b/.test(
      pathLower,
    )
  ) {
    detectedType = 'blog';
  }

  const sourceType = explicitSourceType || detectedType;
  const canonicalUrl = canonicalizeUrl(parsed, sourceType);
  const canonicalHost = new URL(canonicalUrl).hostname
    .toLowerCase()
    .replace(/^www\./, '');

  return {
    sourceType,
    canonicalUrl,
    originalUrl: trimmed,
    domain: canonicalHost,
  };
}

function canonicalizeUrl(parsed: URL, sourceType: SourceType): string {
  const copy = new URL(parsed.toString());
  const host = copy.hostname.toLowerCase().replace(/^www\./, '');

  if (sourceType === 'youtube' || sourceType === 'youtube_short') {
    if (host === 'youtu.be') {
      const id = copy.pathname.replace(/^\/+/, '').split('/')[0];
      if (id) {
        return `https://www.youtube.com/watch?v=${id}`;
      }
    }
    if (copy.pathname.startsWith('/shorts/')) {
      const id = copy.pathname.split('/')[2];
      if (id) {
        return `https://www.youtube.com/shorts/${id}`;
      }
    }
    const videoId = copy.searchParams.get('v');
    if (videoId) {
      return `https://www.youtube.com/watch?v=${videoId}`;
    }
  }

  if (sourceType === 'x') {
    copy.hostname = 'x.com';
  }

  for (const key of Array.from(copy.searchParams.keys())) {
    if (TRACKING_PARAMS.has(key.toLowerCase())) {
      copy.searchParams.delete(key);
    }
  }
  copy.hash = '';

  const result = copy.toString();
  return result.endsWith('/') && copy.pathname !== '/'
    ? result.slice(0, -1)
    : result;
}

export type TimeBudgetFilter = 'quick' | 'break' | 'deep';

export interface TimeBudgetBounds {
  minSeconds: number;
  maxSeconds: number | null;
}

/**
 * Matches CueDeck v2 Time-Budget filters on Videos & Blogs sections:
 * - quick: <= 180s (Quick < 3m)
 * - break: 181s .. 900s (Break 5–10m)
 * - deep:  >= 901s (Deep Dive 20m+)
 */
export function getTimeBudgetBounds(budget: TimeBudgetFilter): TimeBudgetBounds {
  switch (budget) {
    case 'quick':
      return { minSeconds: 1, maxSeconds: 180 };
    case 'break':
      return { minSeconds: 181, maxSeconds: 900 };
    case 'deep':
      return { minSeconds: 901, maxSeconds: null };
  }
}
