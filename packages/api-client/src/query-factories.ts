import type {
  CreateCollectionDto,
  CreateItemDto,
  CreateTagDto,
  IdeaExportQuery,
  ItemFilterQuery,
  OAuthExchangeDto,
  RestoreItemDto,
  SearchQuery,
  UpdateItemDto,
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
    oauthProviders: () => ['cuedeck', 'auth', 'oauth', 'providers'] as const,
  },

  items: {
    all: ['cuedeck', 'items'] as const,
    lists: () => ['cuedeck', 'items', 'list'] as const,
    list: (filters?: Partial<ItemFilterQuery>) =>
      ['cuedeck', 'items', 'list', filters ?? {}] as const,
    details: () => ['cuedeck', 'items', 'detail'] as const,
    detail: (id: string) => ['cuedeck', 'items', 'detail', id] as const,
  },

  ideas: {
    all: ['cuedeck', 'ideas'] as const,
    export: (query?: Partial<IdeaExportQuery>) =>
      ['cuedeck', 'ideas', 'export', query ?? {}] as const,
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
      oauthProviders: () => ({
        queryKey: cuedeckQueryKeys.auth.oauthProviders(),
        queryFn: ({ signal }: QueryFunctionContextLike) =>
          client.auth.getOAuthProviders({ signal }),
        staleTime: 5 * 60_000,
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
      ideasExport: (query?: Partial<IdeaExportQuery>) => ({
        queryKey: cuedeckQueryKeys.ideas.export(query),
        queryFn: ({ signal }: QueryFunctionContextLike) =>
          client.ideas.export(query, { signal }),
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
      exchangeOAuthCode: () => ({
        mutationFn: (dto: OAuthExchangeDto) =>
          client.auth.exchangeOAuthCode(dto),
      }),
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
      restoreItem: () => ({
        mutationFn: (dto: RestoreItemDto) => client.items.restore(dto),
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
