import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import {
  createCueDeckClient,
  createCueDeckRealtimeClient,
  type CueDeckApiClient,
  type CueDeckRealtimeClient,
} from '@cuedeck/api-client';
import {
  createAsyncStorageAdapter,
  OfflineMutationQueue,
  type QueuedMutation,
} from '@cuedeck/sync';
import {
  detectSourceTypeFromUrl,
  UNDO_DELETE_WINDOW_MS,
  type CreateItemDto,
  type IdeaChecklistItem,
  type IdeaPriority,
  type IdeaStatus,
  type LiveEvent,
  type MediaItem as ApiMediaItem,
  type RestoreItemDto,
  type SourceType,
  type UpdateItemDto,
} from '@cuedeck/types';
import type { ThemeMode } from '@cuedeck/ui-tokens';
import { DEMO_ITEMS, DEMO_PROJECTS } from '../data/demoData';
import { getPalette, type QuietStudioPalette } from '../theme/palette';
import type {
  DeletedItemToast,
  MobileMediaItem,
  MobileProject,
  SyncConnectionStatus,
} from '../types/mobile';
import { extractDomain } from '../utils/format';

const STORAGE_KEYS = {
  ACCESS_TOKEN: 'cuedeck:mobile:v2:access_token',
  REFRESH_TOKEN: 'cuedeck:mobile:v2:refresh_token',
  THEME: 'cuedeck:mobile:v2:theme',
  ITEMS_CACHE: 'cuedeck:mobile:v2:items',
  PROJECTS_CACHE: 'cuedeck:mobile:v2:projects',
} as const;

export interface CaptureItemInput {
  url: string;
  sourceType?: SourceType;
  title?: string;
  authorName?: string;
  authorHandle?: string;
  savedExcerpt?: string;
  isIdea?: boolean;
  ideaPriority?: IdeaPriority;
  ideaNotes?: string;
  collectionIds?: string[];
  tags?: string[];
}

export interface CaptureItemResult {
  item: MobileMediaItem;
  persistedMode: 'live' | 'queued_offline' | 'demo';
  elapsedMs: number;
}

export interface MobileItemUpdatePatch {
  title?: string;
  savedExcerpt?: string | null;
  isIdea?: boolean;
  ideaStatus?: IdeaStatus;
  ideaPriority?: IdeaPriority;
  ideaNotes?: string;
  ideaChecklist?: IdeaChecklistItem[];
  repoUrl?: string | null;
  collectionIds?: string[];
  tags?: string[];
}

export interface CueDeckStoreContextValue {
  items: MobileMediaItem[];
  projects: MobileProject[];
  themeMode: ThemeMode;
  palette: QuietStudioPalette;
  syncStatus: SyncConnectionStatus;
  pendingMutationCount: number;
  deletedToast: DeletedItemToast | null;
  isHydrated: boolean;
  isRefreshing: boolean;
  toggleTheme: () => void;
  getItemById: (id: string) => MobileMediaItem | undefined;
  captureItem: (input: CaptureItemInput) => Promise<CaptureItemResult>;
  updateItem: (itemId: string, patch: MobileItemUpdatePatch) => Promise<void>;
  toggleIdea: (itemId: string) => Promise<void>;
  doneAndDeleteItem: (itemId: string) => Promise<void>;
  undoLastDelete: () => Promise<void>;
  dismissDeleteToast: () => void;
  createProject: (name: string, color?: string) => Promise<MobileProject>;
  resetDemoData: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  flushOfflineQueue: () => Promise<number>;
}

const CueDeckStoreContext = createContext<CueDeckStoreContextValue | null>(null);

function resolveRuntimeConfig(): { apiUrl: string | null; wsUrl: string | null } {
  const extra = Constants.expoConfig?.extra ?? {};
  const apiUrl =
    (typeof extra.apiUrl === 'string' && extra.apiUrl) ||
    (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL) ||
    null;
  const wsUrl =
    (typeof extra.wsUrl === 'string' && extra.wsUrl) ||
    (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_WS_URL) ||
    null;
  return { apiUrl, wsUrl };
}

function mapApiMediaItem(item: ApiMediaItem): MobileMediaItem {
  return {
    id: item.id,
    sourceType: item.sourceType,
    canonicalUrl: item.canonicalUrl,
    originalUrl: item.originalUrl,
    domain: item.domain || extractDomain(item.canonicalUrl),
    title: item.title,
    authorName: item.authorName ?? extractDomain(item.canonicalUrl),
    authorHandle: item.authorHandle ?? null,
    coverUrl: item.coverUrl ?? null,
    coverBlurhash: item.coverBlurhash ?? null,
    durationSeconds: item.durationSeconds,
    readTimeSeconds: item.readTimeSeconds,
    savedExcerpt: item.savedExcerpt ?? null,
    isIdea: Boolean(item.isIdea),
    ideaStatus: item.ideaStatus ?? 'saved',
    ideaPriority: item.ideaPriority ?? 'medium',
    ideaNotes: item.ideaNotes ?? '',
    ideaChecklist: item.ideaChecklist ?? [],
    repoUrl: item.repoUrl ?? null,
    ingestStatus: item.ingestStatus,
    collectionIds: (item.collections ?? []).map((c) => c.id),
    tags: (item.tags ?? []).map((t) => t.name),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

function makeLocalId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function CueDeckProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<ThemeMode>(
    systemScheme === 'dark' ? 'dark' : 'light',
  );
  const [items, setItems] = useState<MobileMediaItem[]>(DEMO_ITEMS);
  const [projects, setProjects] = useState<MobileProject[]>(DEMO_PROJECTS);
  const [syncStatus, setSyncStatus] = useState<SyncConnectionStatus>('demo');
  const [pendingMutationCount, setPendingMutationCount] = useState(0);
  const [deletedToast, setDeletedToast] = useState<DeletedItemToast | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const tokenRef = useRef<string | null>(null);
  const refreshTokenRef = useRef<string | null>(null);
  const apiClientRef = useRef<CueDeckApiClient | null>(null);
  const realtimeRef = useRef<CueDeckRealtimeClient | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mutationQueueRef = useRef<OfflineMutationQueue | null>(null);
  if (!mutationQueueRef.current) {
    mutationQueueRef.current = new OfflineMutationQueue({
      storage: createAsyncStorageAdapter(AsyncStorage, 'cuedeck:mobile:v2:'),
      storageKey: 'offline_mutations_v2',
    });
  }

  const persistItemsCache = useCallback((next: MobileMediaItem[]) => {
    void AsyncStorage.setItem(STORAGE_KEYS.ITEMS_CACHE, JSON.stringify(next));
  }, []);

  const persistProjectsCache = useCallback((next: MobileProject[]) => {
    void AsyncStorage.setItem(STORAGE_KEYS.PROJECTS_CACHE, JSON.stringify(next));
  }, []);

  const executeQueuedMutation = useCallback(async (mutation: QueuedMutation) => {
    const client = apiClientRef.current;
    if (!client || !tokenRef.current) {
      throw new Error('Offline or unauthenticated');
    }
    switch (mutation.kind) {
      case 'item.create': {
        await client.items.create(mutation.payload as CreateItemDto);
        break;
      }
      case 'item.update': {
        if (mutation.entityId) {
          const { itemId: _ignored, ...dto } = mutation.payload as Record<
            string,
            unknown
          >;
          await client.items.update(mutation.entityId, dto as UpdateItemDto);
        }
        break;
      }
      case 'item.delete': {
        if (mutation.entityId) {
          await client.items.delete(mutation.entityId);
        }
        break;
      }
      case 'item.restore': {
        await client.items.restore(mutation.payload as RestoreItemDto);
        break;
      }
      case 'collection.create': {
        const p = mutation.payload as { name: string; color?: string; icon?: string };
        await client.collections.create({
          name: p.name,
          color: p.color,
          icon: p.icon,
        });
        break;
      }
      default:
        break;
    }
  }, []);

  const flushOfflineQueue = useCallback(async (): Promise<number> => {
    const queue = mutationQueueRef.current;
    if (!queue || !apiClientRef.current || !tokenRef.current) {
      return 0;
    }
    setSyncStatus('syncing');
    const result = await queue.flush(executeQueuedMutation, {
      ignoreBackoff: true,
    });
    setPendingMutationCount(result.remaining);
    setSyncStatus(result.remaining > 0 ? 'offline' : 'live');
    return result.succeeded;
  }, [executeQueuedMutation]);

  const handleLiveEvent = useCallback((event: LiveEvent) => {
    if (event.type === 'item.enriched' && event.itemId) {
      const payload = event.payload as {
        title?: string;
        domain?: string;
        coverUrl?: string;
        durationSeconds?: number | null;
        readTimeSeconds?: number | null;
        savedExcerpt?: string | null;
      };
      setItems((prev) =>
        prev.map((item) =>
          item.id === event.itemId
            ? {
                ...item,
                ingestStatus: 'ready',
                title: payload.title ?? item.title,
                domain: payload.domain ?? item.domain,
                coverUrl: payload.coverUrl ?? item.coverUrl,
                durationSeconds: payload.durationSeconds ?? item.durationSeconds,
                readTimeSeconds: payload.readTimeSeconds ?? item.readTimeSeconds,
                savedExcerpt: payload.savedExcerpt ?? item.savedExcerpt,
                updatedAt: event.timestamp,
              }
            : item,
        ),
      );
      return;
    }

    if (event.type === 'item.deleted' && event.itemId) {
      setItems((prev) => prev.filter((item) => item.id !== event.itemId));
    }
  }, []);

  const refreshLibrary = useCallback(async () => {
    const client = apiClientRef.current;
    if (!client || !tokenRef.current) {
      return;
    }
    setIsRefreshing(true);
    setSyncStatus('syncing');
    try {
      await flushOfflineQueue();
      const [itemsRes, colsRes] = await Promise.all([
        client.items.list({ limit: 80 }),
        client.collections.list(),
      ]);
      if (itemsRes.items.length > 0) {
        const mapped = itemsRes.items.map(mapApiMediaItem);
        setItems(mapped);
        persistItemsCache(mapped);
      }
      if (colsRes.length > 0) {
        const mappedCols: MobileProject[] = colsRes.map((c) => ({
          id: c.id,
          name: c.name,
          icon: c.icon ?? 'folder-outline',
          color: c.color ?? '#C2410C',
        }));
        setProjects(mappedCols);
        persistProjectsCache(mappedCols);
      }
      setSyncStatus('live');
    } catch {
      setSyncStatus(pendingMutationCount > 0 ? 'offline' : 'demo');
    } finally {
      setIsRefreshing(false);
    }
  }, [
    flushOfflineQueue,
    pendingMutationCount,
    persistItemsCache,
    persistProjectsCache,
  ]);

  useEffect(() => {
    let active = true;
    const queue = mutationQueueRef.current!;
    const unsubscribeQueue = queue.subscribe((snapshot) => {
      if (active) {
        setPendingMutationCount(snapshot.pending.length);
      }
    });

    async function bootstrap() {
      try {
        const [
          savedTheme,
          savedAccess,
          savedRefresh,
          cachedItems,
          cachedProjects,
          queueSnap,
        ] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.THEME),
          AsyncStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN),
          AsyncStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN),
          AsyncStorage.getItem(STORAGE_KEYS.ITEMS_CACHE),
          AsyncStorage.getItem(STORAGE_KEYS.PROJECTS_CACHE),
          queue.hydrate(),
        ]);

        if (!active) return;

        if (savedTheme === 'light' || savedTheme === 'dark') {
          setThemeMode(savedTheme);
        }
        if (cachedItems) {
          try {
            const parsed = JSON.parse(cachedItems) as MobileMediaItem[];
            if (Array.isArray(parsed)) {
              setItems(parsed);
            }
          } catch {
            // Keep curated demo items
          }
        }
        if (cachedProjects) {
          try {
            const parsed = JSON.parse(cachedProjects) as MobileProject[];
            if (Array.isArray(parsed) && parsed.length > 0) {
              setProjects(parsed);
            }
          } catch {
            // Keep curated demo projects
          }
        }

        setPendingMutationCount(queueSnap.pending.length);
        tokenRef.current = savedAccess;
        refreshTokenRef.current = savedRefresh;

        const { apiUrl, wsUrl } = resolveRuntimeConfig();
        if (apiUrl) {
          const client = createCueDeckClient({
            baseUrl: apiUrl,
            getAccessToken: () => tokenRef.current,
            getRefreshToken: () => refreshTokenRef.current,
            onTokensRefreshed: async (tokens) => {
              tokenRef.current = tokens.accessToken;
              refreshTokenRef.current = tokens.refreshToken;
              await Promise.all([
                AsyncStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, tokens.accessToken),
                AsyncStorage.setItem(
                  STORAGE_KEYS.REFRESH_TOKEN,
                  tokens.refreshToken,
                ),
              ]);
            },
          });
          apiClientRef.current = client;

          if (savedAccess) {
            if (wsUrl) {
              const rt = createCueDeckRealtimeClient({
                wsUrl,
                getAccessToken: () => tokenRef.current,
              });
              rt.onEvent(handleLiveEvent);
              rt.onStateChange((state) => {
                if (!active) return;
                if (state === 'connected') {
                  setSyncStatus('live');
                  void flushOfflineQueue();
                } else if (state === 'connecting' || state === 'reconnecting') {
                  setSyncStatus('syncing');
                }
              });
              realtimeRef.current = rt;
              void rt.connect().catch(() => {
                if (active) setSyncStatus('demo');
              });
            }
            await refreshLibrary();
          } else {
            setSyncStatus(queueSnap.pending.length > 0 ? 'offline' : 'demo');
          }
        }
      } finally {
        if (active) {
          setIsHydrated(true);
        }
      }
    }

    void bootstrap();

    return () => {
      active = false;
      unsubscribeQueue();
      realtimeRef.current?.disconnect();
      if (undoTimerRef.current) {
        clearTimeout(undoTimerRef.current);
      }
    };
  }, [flushOfflineQueue, handleLiveEvent, refreshLibrary]);

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      void AsyncStorage.setItem(STORAGE_KEYS.THEME, next);
      return next;
    });
  }, []);

  const getItemById = useCallback(
    (id: string) => items.find((item) => item.id === id),
    [items],
  );

  const captureItem = useCallback(
    async (input: CaptureItemInput): Promise<CaptureItemResult> => {
      const startedAt = Date.now();
      const nowIso = new Date().toISOString();
      const sourceType = input.sourceType ?? detectSourceTypeFromUrl(input.url);
      const domain = extractDomain(input.url);
      const isVideo = sourceType === 'youtube' || sourceType === 'youtube_short';
      const isBlog = sourceType === 'blog';

      const optimisticItem: MobileMediaItem = {
        id: makeLocalId('item'),
        sourceType,
        canonicalUrl: input.url,
        originalUrl: input.url,
        domain,
        title: input.title?.trim() || `Saved from ${domain}`,
        authorName: input.authorName?.trim() || domain,
        authorHandle: input.authorHandle ?? null,
        durationSeconds: isVideo ? (sourceType === 'youtube_short' ? 60 : 600) : null,
        readTimeSeconds: isBlog ? 300 : null,
        savedExcerpt: input.savedExcerpt?.trim() || null,
        isIdea: Boolean(input.isIdea),
        ideaStatus: 'saved',
        ideaPriority: input.ideaPriority ?? 'medium',
        ideaNotes: input.ideaNotes?.trim() ?? '',
        ideaChecklist: [],
        repoUrl: null,
        ingestStatus: apiClientRef.current && tokenRef.current ? 'pending' : 'ready',
        collectionIds: input.collectionIds ?? [],
        tags: input.tags ?? [],
        savedFrom: Platform.OS === 'android' ? 'android' : 'ios',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setItems((prev) => {
        const next = [optimisticItem, ...prev];
        persistItemsCache(next);
        return next;
      });

      const dto: CreateItemDto = {
        url: input.url,
        sourceType,
        title: optimisticItem.title,
        authorName: optimisticItem.authorName,
        authorHandle: optimisticItem.authorHandle ?? undefined,
        savedExcerpt: optimisticItem.savedExcerpt ?? undefined,
        isIdea: optimisticItem.isIdea,
        ideaStatus: optimisticItem.ideaStatus,
        ideaPriority: optimisticItem.ideaPriority,
        ideaNotes: optimisticItem.ideaNotes,
        collectionIds: optimisticItem.collectionIds,
        tags: optimisticItem.tags,
      };

      const client = apiClientRef.current;
      if (client && tokenRef.current) {
        try {
          const created = await client.items.create(dto);
          const mapped = mapApiMediaItem(created);
          setItems((prev) => {
            const next = prev.map((it) =>
              it.id === optimisticItem.id ? mapped : it,
            );
            persistItemsCache(next);
            return next;
          });
          setSyncStatus('live');
          return {
            item: mapped,
            persistedMode: 'live',
            elapsedMs: Date.now() - startedAt,
          };
        } catch {
          await mutationQueueRef.current!.enqueue({
            kind: 'item.create',
            entityId: optimisticItem.id,
            payload: dto as unknown as Record<string, unknown>,
          });
          setSyncStatus('offline');
          return {
            item: optimisticItem,
            persistedMode: 'queued_offline',
            elapsedMs: Date.now() - startedAt,
          };
        }
      }

      await mutationQueueRef.current!.enqueue({
        kind: 'item.create',
        entityId: optimisticItem.id,
        payload: dto as unknown as Record<string, unknown>,
      });

      return {
        item: optimisticItem,
        persistedMode: 'demo',
        elapsedMs: Date.now() - startedAt,
      };
    },
    [persistItemsCache],
  );

  const updateItem = useCallback(
    async (itemId: string, patch: MobileItemUpdatePatch) => {
      const nowIso = new Date().toISOString();
      setItems((prev) => {
        const next = prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                ...patch,
                updatedAt: nowIso,
              }
            : item,
        );
        persistItemsCache(next);
        return next;
      });

      const dto: UpdateItemDto = {
        title: patch.title,
        savedExcerpt: patch.savedExcerpt,
        isIdea: patch.isIdea,
        ideaStatus: patch.ideaStatus,
        ideaPriority: patch.ideaPriority,
        ideaNotes: patch.ideaNotes,
        ideaChecklist: patch.ideaChecklist,
        repoUrl: patch.repoUrl,
        collectionIds: patch.collectionIds,
        tags: patch.tags,
      };

      const client = apiClientRef.current;
      if (client && tokenRef.current) {
        try {
          await client.items.update(itemId, dto);
          return;
        } catch {
          setSyncStatus('offline');
        }
      }
      await mutationQueueRef.current!.enqueueItemUpdate(
        itemId,
        dto as Record<string, unknown>,
      );
    },
    [persistItemsCache],
  );

  const toggleIdea = useCallback(
    async (itemId: string) => {
      const target = items.find((i) => i.id === itemId);
      if (!target) return;
      await updateItem(itemId, { isIdea: !target.isIdea });
    },
    [items, updateItem],
  );

  const dismissDeleteToast = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setDeletedToast(null);
  }, []);

  const doneAndDeleteItem = useCallback(
    async (itemId: string) => {
      const target = items.find((i) => i.id === itemId);
      if (!target) return;

      setItems((prev) => {
        const next = prev.filter((item) => item.id !== itemId);
        persistItemsCache(next);
        return next;
      });

      if (undoTimerRef.current) {
        clearTimeout(undoTimerRef.current);
      }
      setDeletedToast({ item: target, deletedAt: Date.now() });
      undoTimerRef.current = setTimeout(() => {
        setDeletedToast(null);
        undoTimerRef.current = null;
      }, UNDO_DELETE_WINDOW_MS);

      const client = apiClientRef.current;
      if (client && tokenRef.current) {
        try {
          await client.items.delete(itemId);
          return;
        } catch {
          setSyncStatus('offline');
        }
      }
      await mutationQueueRef.current!.enqueue({
        kind: 'item.delete',
        entityId: itemId,
        payload: { itemId },
      });
    },
    [items, persistItemsCache],
  );

  const undoLastDelete = useCallback(async () => {
    if (!deletedToast) return;
    const restored = deletedToast.item;
    dismissDeleteToast();

    setItems((prev) => {
      if (prev.some((i) => i.id === restored.id)) return prev;
      const next = [restored, ...prev];
      persistItemsCache(next);
      return next;
    });

    const client = apiClientRef.current;
    if (client && tokenRef.current) {
      try {
        await client.items.restore({ id: restored.id });
        return;
      } catch {
        setSyncStatus('offline');
      }
    }
    await mutationQueueRef.current!.enqueue({
      kind: 'item.restore',
      entityId: restored.id,
      payload: { id: restored.id },
    });
  }, [deletedToast, dismissDeleteToast, persistItemsCache]);

  const createProject = useCallback(
    async (name: string, color = '#C2410C'): Promise<MobileProject> => {
      const created: MobileProject = {
        id: makeLocalId('proj'),
        name: name.trim(),
        icon: 'folder-outline',
        color,
      };
      setProjects((prev) => {
        const next = [...prev, created];
        persistProjectsCache(next);
        return next;
      });

      const client = apiClientRef.current;
      if (client && tokenRef.current) {
        try {
          const remote = await client.collections.create({
            name: created.name,
            color: created.color,
            icon: created.icon,
          });
          const mapped: MobileProject = {
            id: remote.id,
            name: remote.name,
            icon: remote.icon ?? created.icon,
            color: remote.color ?? created.color,
          };
          setProjects((prev) => {
            const next = prev.map((p) => (p.id === created.id ? mapped : p));
            persistProjectsCache(next);
            return next;
          });
          return mapped;
        } catch {
          setSyncStatus('offline');
        }
      }

      await mutationQueueRef.current!.enqueue({
        kind: 'collection.create',
        entityId: created.id,
        payload: { name: created.name, color: created.color, icon: created.icon },
      });
      return created;
    },
    [persistProjectsCache],
  );

  const resetDemoData = useCallback(async () => {
    setItems(DEMO_ITEMS);
    setProjects(DEMO_PROJECTS);
    dismissDeleteToast();
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEYS.ITEMS_CACHE, JSON.stringify(DEMO_ITEMS)),
      AsyncStorage.setItem(
        STORAGE_KEYS.PROJECTS_CACHE,
        JSON.stringify(DEMO_PROJECTS),
      ),
      mutationQueueRef.current!.clear(),
    ]);
  }, [dismissDeleteToast]);

  const palette = useMemo(() => getPalette(themeMode), [themeMode]);

  const value = useMemo<CueDeckStoreContextValue>(
    () => ({
      items,
      projects,
      themeMode,
      palette,
      syncStatus,
      pendingMutationCount,
      deletedToast,
      isHydrated,
      isRefreshing,
      toggleTheme,
      getItemById,
      captureItem,
      updateItem,
      toggleIdea,
      doneAndDeleteItem,
      undoLastDelete,
      dismissDeleteToast,
      createProject,
      resetDemoData,
      refreshLibrary,
      flushOfflineQueue,
    }),
    [
      items,
      projects,
      themeMode,
      palette,
      syncStatus,
      pendingMutationCount,
      deletedToast,
      isHydrated,
      isRefreshing,
      toggleTheme,
      getItemById,
      captureItem,
      updateItem,
      toggleIdea,
      doneAndDeleteItem,
      undoLastDelete,
      dismissDeleteToast,
      createProject,
      resetDemoData,
      refreshLibrary,
      flushOfflineQueue,
    ],
  );

  return (
    <CueDeckStoreContext.Provider value={value}>
      {children}
    </CueDeckStoreContext.Provider>
  );
}

export function useCueDeckStore(): CueDeckStoreContextValue {
  const ctx = useContext(CueDeckStoreContext);
  if (!ctx) {
    throw new Error('useCueDeckStore must be used inside <CueDeckProvider>');
  }
  return ctx;
}
