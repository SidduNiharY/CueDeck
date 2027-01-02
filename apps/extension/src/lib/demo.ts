import type {
  CapturedPageData,
  ExtensionCollectionOption,
  RecentSaveEntry,
} from '@/src/types';

export const DEMO_COLLECTIONS: ExtensionCollectionOption[] = [
  { id: 'col-portfolio', name: 'Portfolio', color: '#C2410C' },
  { id: 'col-startup', name: 'Startup', color: '#1D67A8' },
  { id: 'col-backend', name: 'Backend Tricks', color: '#2D7A5E' },
  { id: 'col-ui', name: 'UI Craft', color: '#7C3AED' },
];

export const DEMO_RECENT_SAVES: RecentSaveEntry[] = [
  {
    id: 'demo-idea-1',
    url: 'https://github.com/vercel/turbo',
    domain: 'github.com',
    title: 'Build a lightweight monorepo task cache inspector for CI runs',
    sourceType: 'other',
    section: 'ideas',
    authorName: 'Turborepo',
    savedAt: new Date(Date.now() - 1000 * 60 * 14).toISOString(),
    status: 'demo',
    isIdea: true,
    ideaPriority: 'high',
    excerptBackupCaptured: true,
  },
  {
    id: 'demo-yt-1',
    url: 'https://www.youtube.com/watch?v=9e3pM6K_demo',
    domain: 'youtube.com',
    title: 'Designing Durable Distributed Queues with Zero Data Loss',
    sourceType: 'youtube',
    section: 'videos',
    authorName: 'Systems at Scale',
    authorHandle: '@systemsatscale',
    savedAt: new Date(Date.now() - 1000 * 60 * 48).toISOString(),
    status: 'demo',
    isIdea: false,
    excerptBackupCaptured: true,
  },
  {
    id: 'demo-li-1',
    url: 'https://www.linkedin.com/feed/update/urn:li:activity:728941234567890/',
    domain: 'linkedin.com',
    title: 'How we cut RabbitMQ tail latency by 64% using Go workers',
    sourceType: 'linkedin',
    section: 'linkedin',
    authorName: 'Elena Vance',
    authorHandle: '@elenavance',
    savedAt: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    status: 'demo',
    isIdea: true,
    ideaPriority: 'medium',
    excerptBackupCaptured: true,
  },
];

export const DEMO_CAPTURE_FALLBACK: CapturedPageData = {
  url: 'https://blog.cloudflare.com/durable-objects-design/',
  canonicalUrl: 'https://blog.cloudflare.com/durable-objects-design/',
  domain: 'blog.cloudflare.com',
  sourceType: 'blog',
  section: 'blogs',
  title: 'Designing stateful edge coordination with lightweight queues',
  authorName: 'Cloudflare Engineering',
  savedExcerpt:
    'A practical overview of single-threaded actors, optimistic batching, and safe retry semantics when synchronizing state across global devices.',
  readTimeSeconds: 420,
  excerptBackupCaptured: true,
  snapshot: {
    title: 'Designing stateful edge coordination with lightweight queues',
    authorName: 'Cloudflare Engineering',
    savedExcerpt:
      'A practical overview of single-threaded actors, optimistic batching, and safe retry semantics when synchronizing state across global devices.',
  },
};
