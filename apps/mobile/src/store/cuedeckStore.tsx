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
import type {
  CreateHighlightDto,
  CreateItemDto,
  HighlightColor,
  HighlightKind,
  ItemStatus,
  LiveEvent,
  MediaItem as ApiMediaItem,
  SourceType,
} from '@cuedeck/types';
import type { ThemeMode } from '@cuedeck/ui-tokens';
import { DEMO_COLLECTIONS, DEMO_HIGHLIGHTS, DEMO_ITEMS } from '../data/demoData';
import { getPalette, type QuietStudioPalette } from '../theme/palette';
import type {
  MobileCollection,
  MobileHighlight,
  MobileMediaItem,
  ReaderPreferences,
  SyncConnectionStatus,
} from '../types/mobile';
import { extractDomain, extractYouTubeId } from '../utils/format';

const STORAGE_KEYS = {
  ACCESS_TOKEN: 'cuedeck:mobile:access_token',
  REFRESH_TOKEN: 'cuedeck:mobile:refresh_token',
  THEME: 'cuedeck:mobile:theme',
  READER_PREFS: 'cuedeck:mobile:reader_prefs',
  ITEMS_CACHE: 'cuedeck:mobile:items_cache_v1',
  HIGHLIGHTS_CACHE: 'cuedeck:mobile:highlights_cache_v1',
} as const;

const DEFAULT_READER_PREFS: ReaderPreferences = {
  fontFamily: 'serif',
  fontSize: 'md',
  surface: 'paper',
};

export interface CaptureItemInput {
  url: string;
  sourceType?: SourceType;
  title?: string;
  authorName?: string;
  authorHandle?: string;
  previewExcerpt?: string;
  rawText?: string;
  mediaUrls?: string[];
  status?: ItemStatus;
  tags?: string[];
  startSeconds?: number;
}

export interface CaptureItemResult {
  item: MobileMediaItem;
  persistedMode: 'live' | 'queued_offline' | 'demo';
  elapsedMs: number;
}

export interface CreateHighlightInput {
  itemId: string;
  kind: HighlightKind;
  quoteText: string;
  note?: string;
  color: HighlightColor;
  startOffsetOrSec: number;
  endOffsetOrSec: number;
}

export interface CueDeckStoreContextValue {
  items: MobileMediaItem[];
  highlights: MobileHighlight[];
  collections: MobileCollection[];
  themeMode: ThemeMode;
  palette: QuietStudioPalette;
  syncStatus: SyncConnectionStatus;
  pendingMutationCount: number;
  readerPrefs: ReaderPreferences;
  isHydrated: boolean;
  isRefreshing: boolean;
  toggleTheme: () => void;
  setReaderPrefs: (patch: Partial<ReaderPreferences>) => void;
  getItemById: (id: string) => MobileMediaItem | undefined;
  getHighlightsForItem: (itemId: string) => MobileHighlight[];
  captureItem: (input: CaptureItemInput) => Promise<CaptureItemResult>;
  updateItemStatus: (itemId: string, status: ItemStatus) => Promise<void>;
  snoozeItem: (itemId: string, snoozedUntilIso: string) => Promise<void>;
  deleteItem: (itemId: string) => Promise<void>;
  updatePlaybackProgress: (
    itemId: string,
    patch: { positionSeconds?: number; scrollPercent?: number; completed?: boolean },
  ) => Promise<void>;
  createHighlight: (input: CreateHighlightInput) => Promise<MobileHighlight>;
  deleteHighlight: (highlightId: string) => Promise<void>;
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
    domain: extractDomain(item.canonicalUrl),
    title: item.title,
    authorName: item.authorName ?? extractDomain(item.canonicalUrl),
    authorHandle: item.authorHandle ?? undefined,
    previewExcerpt: item.previewExcerpt ?? '',
    coverUrl: item.coverUrl ?? null,
    coverBlurhash: item.coverBlurhash ?? null,
    youtubeVideoId:
      item.sourceType === 'youtube' || item.sourceType === 'youtube_short'
        ? extractYouTubeId(item.canonicalUrl)
        : undefined,
    durationSeconds: item.durationSeconds,
    readTimeSeconds: item.readTimeSeconds,
    readerMarkdown: item.readerMarkdown,
    chapters: item.chapters ?? [],
    transcript: item.transcript ?? [],
    status: item.status,
    snoozedUntil: item.snoozedUntil,
    ingestStatus: item.ingestStatus,
    collectionIds: (item.collections ?? []).map((c) => c.id),
    tags: (item.tags ?? []).map((t) => t.name),
    playbackProgress: item.playbackProgress
      ? {
          itemId: item.playbackProgress.itemId,
          positionSeconds: item.playbackProgress.positionSeconds,
          scrollPercent: item.playbackProgress.scrollPercent,
          completed: item.playbackProgress.completed,
          updatedAt: item.playbackProgress.updatedAt,
        }
      : null,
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
  const [readerPrefs, setReaderPrefsState] =
    useState<ReaderPreferences>(DEFAULT_READER_PREFS);
  const [items, setItems] = useState<MobileMediaItem[]>(DEMO_ITEMS);
  const [highlights, setHighlights] = useState<MobileHighlight[]>(DEMO_HIGHLIGHTS);
  const [collections] = useState<MobileCollection[]>(DEMO_COLLECTIONS);
  const [syncStatus, setSyncStatus] = useState<SyncConnectionStatus>('demo');
  const [pendingMutationCount, setPendingMutationCount] = useState(0);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const tokenRef = useRef<string | null>(null);
  const refreshTokenRef = useRef<string | null>(null);
  const apiClientRef = useRef<CueDeckApiClient | null>(null);
  const realtimeRef = useRef<CueDeckRealtimeClient | null>(null);

  const mutationQueueRef = useRef<OfflineMutationQueue | null>(null);
  if (!mutationQueueRef.current) {
    mutationQueueRef.current = new OfflineMutationQueue({
      storage: createAsyncStorageAdapter(AsyncStorage, 'cuedeck:mobile:'),
      storageKey: 'offline_mutations_v1',
    });
  }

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
          await client.items.update(
            mutation.entityId,
            mutation.payload as { status?: ItemStatus },
          );
        }
        break;
      }
      case 'item.snooze': {
        if (mutation.entityId) {
          await client.items.snooze(
            mutation.entityId,
            mutation.payload as { snoozedUntil: string },
          );
        }
        break;
      }
      case 'item.delete': {
        if (mutation.entityId) {
          await client.items.delete(mutation.entityId);
        }
        break;
      }
      case 'playback.upsert': {
        if (mutation.entityId) {
          const payload = mutation.payload as {
            positionSeconds?: number;
            scrollPercent?: number;
            completed?: boolean;
          };
          await client.playback.upsert(mutation.entityId, {
            positionSeconds: payload.positionSeconds,
            scrollPercent: payload.scrollPercent,
            completed: payload.completed,
          });
        }
        break;
      }
      case 'highlight.create': {
        await client.highlights.create(mutation.payload as CreateHighlightDto);
        break;
      }
      case 'highlight.delete': {
        if (mutation.entityId) {
          await client.highlights.delete(mutation.entityId);
        }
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
    const result = await queue.flush(executeQueuedMutation, { ignoreBackoff: true });
    setPendingMutationCount(result.remaining);
    setSyncStatus(result.remaining > 0 ? 'offline' : 'live');
    return result.succeeded;
  }, [executeQueuedMutation]);

  const handleLiveEvent = useCallback((event: LiveEvent) => {
    if (event.type === 'playback.updated' && event.itemId) {
      const payload = event.payload as {
        positionSeconds?: number;
        scrollPercent?: number;
        completed?: boolean;
      };
      setItems((prev) =>
        prev.map((item) =>
          item.id === event.itemId
            ? {
                ...item,
                playbackProgress: {
                  itemId: item.id,
                  positionSeconds:
                    payload.positionSeconds ??
                    item.playbackProgress?.positionSeconds ??
                    0,
                  scrollPercent:
                    payload.scrollPercent ??
                    item.playbackProgress?.scrollPercent ??
                    0,
                  completed:
                    payload.completed ?? item.playbackProgress?.completed ?? false,
                  updatedAt: event.timestamp,
                },
              }
            : item,
        ),
      );
      return;
    }

    if (event.type === 'item.enriched' && event.itemId) {
      const payload = event.payload as {
        title?: string;
        coverUrl?: string;
        durationSeconds?: number | null;
        readTimeSeconds?: number | null;
      };
      setItems((prev) =>
        prev.map((item) =>
          item.id === event.itemId
            ? {
                ...item,
                ingestStatus: 'ready',
                title: payload.title ?? item.title,
                coverUrl: payload.coverUrl ?? item.coverUrl,
                durationSeconds: payload.durationSeconds ?? item.durationSeconds,
                readTimeSeconds: payload.readTimeSeconds ?? item.readTimeSeconds,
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
      const [itemsRes, hlRes] = await Promise.all([
        client.items.list({ limit: 50 }),
        client.highlights.list({ limit: 100 }),
      ]);
      if (itemsRes.items.length > 0) {
        const mapped = itemsRes.items.map(mapApiMediaItem);
        setItems(mapped);
        void AsyncStorage.setItem(STORAGE_KEYS.ITEMS_CACHE, JSON.stringify(mapped));
      }
      if (hlRes.highlights.length > 0) {
        const mappedHl: MobileHighlight[] = hlRes.highlights.map((h) => ({
          id: h.id,
          itemId: h.itemId,
          kind: h.kind,
          quoteText: h.quoteText,
          note: h.note,
          color: h.color,
          startOffsetOrSec: h.startOffsetOrSec,
          endOffsetOrSec: h.endOffsetOrSec,
          createdAt: h.createdAt,
          updatedAt: h.updatedAt,
        }));
        setHighlights(mappedHl);
        void AsyncStorage.setItem(
          STORAGE_KEYS.HIGHLIGHTS_CACHE,
          JSON.stringify(mappedHl),
        );
      }
      setSyncStatus('live');
    } catch {
      setSyncStatus(pendingMutationCount > 0 ? 'offline' : 'demo');
    } finally {
      setIsRefreshing(false);
    }
  }, [flushOfflineQueue, pendingMutationCount]);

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
          savedReader,
          savedAccess,
          savedRefresh,
          cachedItems,
          cachedHighlights,
          queueSnap,
        ] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.THEME),
          AsyncStorage.getItem(STORAGE_KEYS.READER_PREFS),
          AsyncStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN),
          AsyncStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN),
          AsyncStorage.getItem(STORAGE_KEYS.ITEMS_CACHE),
          AsyncStorage.getItem(STORAGE_KEYS.HIGHLIGHTS_CACHE),
          queue.hydrate(),
        ]);

        if (!active) return;

        if (savedTheme === 'light' || savedTheme === 'dark') {
          setThemeMode(savedTheme);
        }
        if (savedReader) {
          try {
            setReaderPrefsState({
              ...DEFAULT_READER_PREFS,
              ...(JSON.parse(savedReader) as Partial<ReaderPreferences>),
            });
          } catch {
            // Keep default prefs
          }
        }
        if (cachedItems) {
          try {
            const parsed = JSON.parse(cachedItems) as MobileMediaItem[];
            if (Array.isArray(parsed) && parsed.length > 0) {
              setItems(parsed);
            }
          } catch {
            // Keep curated demo items
          }
        }
        if (cachedHighlights) {
          try {
            const parsed = JSON.parse(cachedHighlights) as MobileHighlight[];
            if (Array.isArray(parsed) && parsed.length > 0) {
              setHighlights(parsed);
            }
          } catch {
            // Keep curated demo highlights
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
                AsyncStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, tokens.refreshToken),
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
    };
  }, [flushOfflineQueue, handleLiveEvent, refreshLibrary]);

  const persistItemsCache = useCallback((next: MobileMediaItem[]) => {
    void AsyncStorage.setItem(STORAGE_KEYS.ITEMS_CACHE, JSON.stringify(next));
  }, []);

  const persistHighlightsCache = useCallback((next: MobileHighlight[]) => {
    void AsyncStorage.setItem(STORAGE_KEYS.HIGHLIGHTS_CACHE, JSON.stringify(next));
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      void AsyncStorage.setItem(STORAGE_KEYS.THEME, next);
      return next;
    });
  }, []);

  const setReaderPrefs = useCallback((patch: Partial<ReaderPreferences>) => {
    setReaderPrefsState((prev) => {
      const next = { ...prev, ...patch };
      void AsyncStorage.setItem(STORAGE_KEYS.READER_PREFS, JSON.stringify(next));
      return next;
    });
  }, []);

  const getItemById = useCallback(
    (id: string) => items.find((item) => item.id === id),
    [items],
  );

  const getHighlightsForItem = useCallback(
    (itemId: string) => highlights.filter((h) => h.itemId === itemId),
    [highlights],
  );

  const captureItem = useCallback(
    async (input: CaptureItemInput): Promise<CaptureItemResult> => {
      const startedAt = Date.now();
      const nowIso = new Date().toISOString();
      const sourceType = input.sourceType ?? 'blog';
      const domain = extractDomain(input.url);
      const isVideo = sourceType === 'youtube' || sourceType === 'youtube_short';

      const optimisticItem: MobileMediaItem = {
        id: makeLocalId('item'),
        sourceType,
        canonicalUrl: input.url,
        originalUrl: input.url,
        domain,
        title: input.title?.trim() || `Saved from ${domain}`,
        authorName: input.authorName?.trim() || domain,
        authorHandle: input.authorHandle,
        previewExcerpt:
          input.previewExcerpt?.trim() ||
          input.rawText?.trim() ||
          'Captured via CueDeck Mobile Share Sheet — enriching cover, metadata, and searchable text.',
        youtubeVideoId: isVideo ? extractYouTubeId(input.url) : undefined,
        durationSeconds: isVideo ? (sourceType === 'youtube_short' ? 60 : 600) : null,
        readTimeSeconds: !isVideo ? 240 : null,
        readerMarkdown: input.rawText?.trim() || null,
        status: input.status ?? 'inbox',
        ingestStatus: apiClientRef.current && tokenRef.current ? 'pending' : 'ready',
        collectionIds: [],
        tags: input.tags ?? [],
        playbackProgress:
          input.startSeconds && input.startSeconds > 0
            ? {
                itemId: 'pending',
                positionSeconds: input.startSeconds,
                scrollPercent: 0,
                completed: false,
                updatedAt: nowIso,
              }
            : null,
        savedFrom: Platform.OS === 'android' ? 'android' : 'ios',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (optimisticItem.playbackProgress) {
        optimisticItem.playbackProgress.itemId = optimisticItem.id;
      }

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
        authorHandle: optimisticItem.authorHandle,
        previewExcerpt: optimisticItem.previewExcerpt,
        rawText: input.rawText,
        mediaUrls: input.mediaUrls,
        status: optimisticItem.status,
        tagNames: input.tags,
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

      // Offline-first fallback: enqueue in OfflineMutationQueue when unauthenticated/offline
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

  const updateItemStatus = useCallback(
    async (itemId: string, status: ItemStatus) => {
      const nowIso = new Date().toISOString();
      setItems((prev) => {
        const next = prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                status,
                snoozedUntil: status === 'snoozed' ? item.snoozedUntil : null,
                updatedAt: nowIso,
              }
            : item,
        );
        persistItemsCache(next);
        return next;
      });

      const client = apiClientRef.current;
      if (client && tokenRef.current) {
        try {
          await client.items.update(itemId, { status });
          return;
        } catch {
          setSyncStatus('offline');
        }
      }
      await mutationQueueRef.current!.enqueue({
        kind: 'item.update',
        entityId: itemId,
        coalesceKey: `item.update:${itemId}`,
        payload: { status },
      });
    },
    [persistItemsCache],
  );

  const snoozeItem = useCallback(
    async (itemId: string, snoozedUntilIso: string) => {
      const nowIso = new Date().toISOString();
      setItems((prev) => {
        const next = prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                status: 'snoozed' as const,
                snoozedUntil: snoozedUntilIso,
                updatedAt: nowIso,
              }
            : item,
        );
        persistItemsCache(next);
        return next;
      });

      const client = apiClientRef.current;
      if (client && tokenRef.current) {
        try {
          await client.items.snooze(itemId, { snoozedUntil: snoozedUntilIso });
          return;
        } catch {
          setSyncStatus('offline');
        }
      }
      await mutationQueueRef.current!.enqueue({
        kind: 'item.snooze',
        entityId: itemId,
        coalesceKey: `item.snooze:${itemId}`,
        payload: { snoozedUntil: snoozedUntilIso },
      });
    },
    [persistItemsCache],
  );

  const deleteItem = useCallback(
    async (itemId: string) => {
      setItems((prev) => {
        const next = prev.filter((item) => item.id !== itemId);
        persistItemsCache(next);
        return next;
      });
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
    [persistItemsCache],
  );

  const updatePlaybackProgress = useCallback(
    async (
      itemId: string,
      patch: { positionSeconds?: number; scrollPercent?: number; completed?: boolean },
    ) => {
      const nowIso = new Date().toISOString();
      setItems((prev) => {
        const next = prev.map((item) => {
          if (item.id !== itemId) return item;
          const current = item.playbackProgress;
          return {
            ...item,
            playbackProgress: {
              itemId,
              positionSeconds:
                patch.positionSeconds ?? current?.positionSeconds ?? 0,
              scrollPercent: patch.scrollPercent ?? current?.scrollPercent ?? 0,
              completed: patch.completed ?? current?.completed ?? false,
              updatedAt: nowIso,
            },
            updatedAt: nowIso,
          };
        });
        persistItemsCache(next);
        return next;
      });

      const client = apiClientRef.current;
      if (client && tokenRef.current) {
        try {
          await client.playback.upsert(itemId, patch);
          return;
        } catch {
          setSyncStatus('offline');
        }
      }
      await mutationQueueRef.current!.enqueuePlaybackProgress(itemId, patch);
    },
    [persistItemsCache],
  );

  const createHighlight = useCallback(
    async (input: CreateHighlightInput): Promise<MobileHighlight> => {
      const nowIso = new Date().toISOString();
      const created: MobileHighlight = {
        id: makeLocalId('hl'),
        itemId: input.itemId,
        kind: input.kind,
        quoteText: input.quoteText.trim(),
        note: input.note?.trim() || null,
        color: input.color,
        startOffsetOrSec: input.startOffsetOrSec,
        endOffsetOrSec: input.endOffsetOrSec,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setHighlights((prev) => {
        const next = [created, ...prev];
        persistHighlightsCache(next);
        return next;
      });

      const dto: CreateHighlightDto = {
        itemId: input.itemId,
        kind: input.kind,
        quoteText: created.quoteText,
        note: created.note,
        color: input.color,
        startOffsetOrSec: input.startOffsetOrSec,
        endOffsetOrSec: input.endOffsetOrSec,
      };

      const client = apiClientRef.current;
      if (client && tokenRef.current) {
        try {
          const remote = await client.highlights.create(dto);
          const mapped: MobileHighlight = {
            id: remote.id,
            itemId: remote.itemId,
            kind: remote.kind,
            quoteText: remote.quoteText,
            note: remote.note,
            color: remote.color,
            startOffsetOrSec: remote.startOffsetOrSec,
            endOffsetOrSec: remote.endOffsetOrSec,
            createdAt: remote.createdAt,
            updatedAt: remote.updatedAt,
          };
          setHighlights((prev) => {
            const next = prev.map((h) => (h.id === created.id ? mapped : h));
            persistHighlightsCache(next);
            return next;
          });
          return mapped;
        } catch {
          setSyncStatus('offline');
        }
      }

      await mutationQueueRef.current!.enqueue({
        kind: 'highlight.create',
        entityId: created.id,
        payload: dto as unknown as Record<string, unknown>,
      });

      return created;
    },
    [persistHighlightsCache],
  );

  const deleteHighlight = useCallback(
    async (highlightId: string) => {
      setHighlights((prev) => {
        const next = prev.filter((h) => h.id !== highlightId);
        persistHighlightsCache(next);
        return next;
      });

      const client = apiClientRef.current;
      if (client && tokenRef.current) {
        try {
          await client.highlights.delete(highlightId);
          return;
        } catch {
          setSyncStatus('offline');
        }
      }
      await mutationQueueRef.current!.enqueue({
        kind: 'highlight.delete',
        entityId: highlightId,
        payload: { highlightId },
      });
    },
    [persistHighlightsCache],
  );

  const palette = useMemo(() => getPalette(themeMode), [themeMode]);

  const value = useMemo<CueDeckStoreContextValue>(
    () => ({
      items,
      highlights,
      collections,
      themeMode,
      palette,
      syncStatus,
      pendingMutationCount,
      readerPrefs,
      isHydrated,
      isRefreshing,
      toggleTheme,
      setReaderPrefs,
      getItemById,
      getHighlightsForItem,
      captureItem,
      updateItemStatus,
      snoozeItem,
      deleteItem,
      updatePlaybackProgress,
      createHighlight,
      deleteHighlight,
      refreshLibrary,
      flushOfflineQueue,
    }),
    [
      items,
      highlights,
      collections,
      themeMode,
      palette,
      syncStatus,
      pendingMutationCount,
      readerPrefs,
      isHydrated,
      isRefreshing,
      toggleTheme,
      setReaderPrefs,
      getItemById,
      getHighlightsForItem,
      captureItem,
      updateItemStatus,
      snoozeItem,
      deleteItem,
      updatePlaybackProgress,
      createHighlight,
      deleteHighlight,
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
