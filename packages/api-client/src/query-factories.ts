import type {
  CreateCollectionDto,
  CreateHighlightDto,
  CreateItemDto,
  CreateTagDto,
  HighlightExportQuery,
  HighlightFilterQuery,
  ItemFilterQuery,
  SearchQuery,
  SnoozeItemDto,
  UpdateHighlightDto,
  UpdateItemDto,
  UpsertPlaybackProgressDto,
} from '@cuedeck/types';
import type { CueDeckApiClient } from './http-client.js';

/**
 * Canonical TanStack Query key factory shared across Web, Desktop, Mobile, and Extension.
 */
export const cuedeckQueryKeys = {
  all: ['cuedeck'] as const,

  auth: {
    all: ['cuedeck', 'auth'] as const,
    me: () => ['cuedeck', 'auth', 'me'] as const,
    devices: () => ['cuedeck', 'auth', 'devices'] as const,
  },

  items: {
    all: ['cuedeck', 'items'] as const,
    lists: () => ['cuedeck', 'items', 'list'] as const,
    list: (filters?: Partial<ItemFilterQuery>) =>
      ['cuedeck', 'items', 'list', filters ?? {}] as const,
    details: () => ['cuedeck', 'items', 'detail'] as const,
    detail: (id: string) => ['cuedeck', 'items', 'detail', id] as const,
    progress: (id: string) => ['cuedeck', 'items', 'progress', id] as const,
  },

  highlights: {
    all: ['cuedeck', 'highlights'] as const,
    lists: () => ['cuedeck', 'highlights', 'list'] as const,
    list: (filters?: Partial<HighlightFilterQuery>) =>
      ['cuedeck', 'highlights', 'list', filters ?? {}] as const,
    export: (query?: Partial<HighlightExportQuery>) =>
      ['cuedeck', 'highlights', 'export', query ?? {}] as const,
  },

  collections: {
    all: ['cuedeck', 'collections'] as const,
    list: () => ['cuedeck', 'collections', 'list'] as const,
  },

  tags: {
    all: ['cuedeck', 'tags'] as const,
    list: () => ['cuedeck', 'tags', 'list'] as const,
  },

  search: {
    all: ['cuedeck', 'search'] as const,
    query: (query: SearchQuery) => ['cuedeck', 'search', query] as const,
  },

  sync: {
    delta: (cursor: number) => ['cuedeck', 'sync', 'delta', cursor] as const,
  },
} as const;

export interface QueryFunctionContextLike {
  signal?: AbortSignal;
}

/**
 * Framework-agnostic TanStack Query v5 query & mutation option factories.
 * Works directly with `useQuery(queries.itemsList(filters))`, `useMutation(mutations.createItem())`,
 * or `queryClient.fetchQuery(...)` across Next.js, Expo, Tauri, and WXT Extension.
 */
export function createCueDeckQueryOptions(client: CueDeckApiClient) {
  return {
    queries: {
      me: () => ({
        queryKey: cuedeckQueryKeys.auth.me(),
        queryFn: ({ signal }: QueryFunctionContextLike) =>
          client.auth.me({ signal }),
        staleTime: 5 * 60_000,
      }),
      devices: () => ({
        queryKey: cuedeckQueryKeys.auth.devices(),
        queryFn: ({ signal }: QueryFunctionContextLike) =>
          client.auth.listDevices({ signal }),
        staleTime: 60_000,
      }),
      itemsList: (filters?: Partial<ItemFilterQuery>) => ({
        queryKey: cuedeckQueryKeys.items.list(filters),
        queryFn: ({ signal }: QueryFunctionContextLike) =>
          client.items.list(filters, { signal }),
        staleTime: 30_000,
      }),
      itemDetail: (id: string) => ({
        queryKey: cuedeckQueryKeys.items.detail(id),
        queryFn: ({ signal }: QueryFunctionContextLike) =>
          client.items.get(id, { signal }),
        staleTime: 30_000,
      }),
      itemProgress: (id: string) => ({
        queryKey: cuedeckQueryKeys.items.progress(id),
        queryFn: ({ signal }: QueryFunctionContextLike) =>
          client.playback.get(id, { signal }),
        staleTime: 10_000,
      }),
      highlightsList: (filters?: Partial<HighlightFilterQuery>) => ({
        queryKey: cuedeckQueryKeys.highlights.list(filters),
        queryFn: ({ signal }: QueryFunctionContextLike) =>
          client.highlights.list(filters, { signal }),
        staleTime: 30_000,
      }),
      highlightsExport: (query?: Partial<HighlightExportQuery>) => ({
        queryKey: cuedeckQueryKeys.highlights.export(query),
        queryFn: ({ signal }: QueryFunctionContextLike) =>
          client.highlights.export(query, { signal }),
        staleTime: 0,
      }),
      collectionsList: () => ({
        queryKey: cuedeckQueryKeys.collections.list(),
        queryFn: ({ signal }: QueryFunctionContextLike) =>
          client.collections.list({ signal }),
        staleTime: 60_000,
      }),
      tagsList: () => ({
        queryKey: cuedeckQueryKeys.tags.list(),
        queryFn: ({ signal }: QueryFunctionContextLike) =>
          client.tags.list({ signal }),
        staleTime: 60_000,
      }),
      search: (query: SearchQuery) => ({
        queryKey: cuedeckQueryKeys.search.query(query),
        queryFn: ({ signal }: QueryFunctionContextLike) =>
          client.search.query(query, { signal }),
        staleTime: 15_000,
        enabled: query.q.trim().length > 0,
      }),
    },

    mutations: {
      createItem: () => ({
        mutationFn: (dto: CreateItemDto) => client.items.create(dto),
      }),
      updateItem: () => ({
        mutationFn: ({ id, dto }: { id: string; dto: UpdateItemDto }) =>
          client.items.update(id, dto),
      }),
      deleteItem: () => ({
        mutationFn: (id: string) => client.items.delete(id),
      }),
      snoozeItem: () => ({
        mutationFn: ({ id, dto }: { id: string; dto: SnoozeItemDto }) =>
          client.items.snooze(id, dto),
      }),
      upsertPlaybackProgress: () => ({
        mutationFn: ({
          itemId,
          dto,
        }: {
          itemId: string;
          dto: UpsertPlaybackProgressDto;
        }) => client.playback.upsert(itemId, dto),
      }),
      createHighlight: () => ({
        mutationFn: (dto: CreateHighlightDto) => client.highlights.create(dto),
      }),
      updateHighlight: () => ({
        mutationFn: ({ id, dto }: { id: string; dto: UpdateHighlightDto }) =>
          client.highlights.update(id, dto),
      }),
      deleteHighlight: () => ({
        mutationFn: (id: string) => client.highlights.delete(id),
      }),
      createCollection: () => ({
        mutationFn: (dto: CreateCollectionDto) =>
          client.collections.create(dto),
      }),
      createTag: () => ({
        mutationFn: (dto: CreateTagDto) => client.tags.create(dto),
      }),
    },
  };
}
