import type {
  CapturedPageData,
  ExtensionCollectionOption,
  RecentSaveEntry,
} from '@/src/types';

export const DEMO_COLLECTIONS: ExtensionCollectionOption[] = [
  { id: 'col-systems', name: 'Systems Design', color: '#C2410C' },
  { id: 'col-frontend', name: 'UI Craft', color: '#1D67A8' },
  { id: 'col-ai', name: 'Applied AI', color: '#2D7A5E' },
  { id: 'col-weekend', name: 'Weekend Reads', color: '#7C3AED' },
];

export const DEMO_RECENT_SAVES: RecentSaveEntry[] = [
  {
    id: 'demo-yt-1',
    url: 'https://www.youtube.com/watch?v=9e3pM6K_demo&t=872',
    title: 'Designing Durable Distributed Queues with Zero Data Loss',
    sourceType: 'youtube',
    authorName: 'Systems at Scale',
    authorHandle: '@systemsatscale',
    savedAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
    status: 'demo',
    domSnapshotCaptured: true,
    currentTimestampSeconds: 872,
  },
  {
    id: 'demo-li-1',
    url: 'https://www.linkedin.com/feed/update/urn:li:activity:728941234567890/',
    title: '5 latency bottlenecks we eliminated by batching Postgres writes',
    sourceType: 'linkedin',
    authorName: 'Maya Chen',
    authorHandle: '@mayachen-eng',
    savedAt: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    status: 'demo',
    domSnapshotCaptured: true,
  },
  {
    id: 'demo-x-1',
    url: 'https://x.com/dan_abramov_demo/status/18723491823',
    title: 'A mental model for local-first sync engines and optimistic queues',
    sourceType: 'x',
    authorName: 'Alex Rivera',
    authorHandle: '@arivera_dev',
    savedAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    status: 'demo',
    domSnapshotCaptured: true,
  },
];

export const DEMO_CAPTURE_FALLBACK: CapturedPageData = {
  url: 'https://www.linkedin.com/feed/update/urn:li:activity:729000111222333/',
  canonicalUrl: 'https://www.linkedin.com/feed/update/urn:li:activity:729000111222333/',
  sourceType: 'linkedin',
  title: 'How we cut RabbitMQ consumer tail latency by 64% using Go workers',
  authorName: 'Elena Vance',
  authorHandle: '@elenavance',
  previewExcerpt:
    'Most queues fail quietly under backpressure. Here are the 6 carousel slides walking through our prefetch tuning, DLQ replay pipeline, and WebP cover optimizer.',
  mediaUrls: [],
  readTimeSeconds: 180,
  slideCount: 6,
  domSnapshotCaptured: true,
  snapshot: {
    title: 'How we cut RabbitMQ consumer tail latency by 64% using Go workers',
    authorName: 'Elena Vance',
    authorHandle: '@elenavance',
    previewExcerpt:
      'Most queues fail quietly under backpressure. Here are the 6 carousel slides walking through our prefetch tuning, DLQ replay pipeline, and WebP cover optimizer.',
  },
};
