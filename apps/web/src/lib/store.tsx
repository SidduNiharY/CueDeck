"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { apiFetch, connectLiveSocket, probeApiHealth, setStoredToken } from "./api";
import { DEMO_COLLECTIONS, DEMO_HIGHLIGHTS, DEMO_ITEMS, DEMO_USER } from "./demo-data";
import type {
  Collection,
  CreateItemInput,
  Highlight,
  HighlightColor,
  HighlightKind,
  ItemStatus,
  MediaItem,
  SearchHit,
  SidebarSection,
  SourceType,
  SyncConnectionState,
  TimeBudgetFilter,
  ToastItem,
  UserProfile,
  ViewMode,
} from "./types";
import { detectSourceType, extractDomain, extractYouTubeId } from "./utils";

const STORAGE_KEYS = {
  items: "cuedeck.v1.items",
  highlights: "cuedeck.v1.highlights",
  collections: "cuedeck.v1.collections",
  theme: "cuedeck.theme",
  viewMode: "cuedeck.v1.viewMode",
};

interface AddHighlightInput {
  itemId: string;
  kind: HighlightKind;
  quoteText: string;
  note?: string;
  color: HighlightColor;
  startOffsetOrSec: number;
  endOffsetOrSec: number;
}

interface CueDeckContextValue {
  hydrated: boolean;
  theme: "light" | "dark";
  toggleTheme: () => void;
  setTheme: (theme: "light" | "dark") => void;

  user: UserProfile;
  connectionState: SyncConnectionState;
  preferDemoMode: boolean;
  toggleDemoMode: () => void;
  signInDemo: () => void;
  signInWithApi: (email: string, password: string, mode: "login" | "register", displayName?: string) => Promise<void>;

  items: MediaItem[];
  highlights: Highlight[];
  collections: Collection[];
  allTags: string[];

  activeSection: SidebarSection;
  setActiveSection: (s: SidebarSection) => void;
  activeCollectionId: string | null;
  setActiveCollectionId: (id: string | null) => void;
  activeTag: string | null;
  setActiveTag: (tag: string | null) => void;
  timeBudget: TimeBudgetFilter;
  setTimeBudget: (b: TimeBudgetFilter) => void;
  platformFilter: SourceType | "all";
  setPlatformFilter: (p: SourceType | "all") => void;
  viewMode: ViewMode;
  setViewMode: (m: ViewMode) => void;

  activeItemId: string | null;
  activeItemSeekSec: number | null;
  openItem: (id: string, seekSec?: number) => void;
  closeItem: () => void;

  isCommandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  isCaptureOpen: boolean;
  setCaptureOpen: (open: boolean) => void;
  isShortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  isAuthOpen: boolean;
  setAuthOpen: (open: boolean) => void;

  addItem: (input: CreateItemInput) => MediaItem;
  setItemStatus: (id: string, status: ItemStatus, snoozedUntil?: string) => void;
  deleteItem: (id: string) => void;
  updatePlayback: (itemId: string, positionSeconds: number, scrollPercent?: number, completed?: boolean) => void;
  addHighlight: (input: AddHighlightInput) => Highlight;
  updateHighlight: (id: string, patch: { note?: string; color?: HighlightColor }) => void;
  deleteHighlight: (id: string) => void;
  addCollection: (name: string) => Collection;
  searchLibrary: (query: string) => SearchHit[];
  resetDemoData: () => void;

  toasts: ToastItem[];
  pushToast: (message: string, opts?: Omit<ToastItem, "id" | "message">) => void;
  dismissToast: (id: string) => void;
}

const CueDeckContext = createContext<CueDeckContextValue | null>(null);

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function CueDeckProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [theme, setThemeState] = useState<"light" | "dark">("light");
  const [user, setUser] = useState<UserProfile>(DEMO_USER);
  const [connectionState, setConnectionState] = useState<SyncConnectionState>("demo");
  const [preferDemoMode, setPreferDemoMode] = useState(false);

  const [items, setItems] = useState<MediaItem[]>(DEMO_ITEMS);
  const [highlights, setHighlights] = useState<Highlight[]>(DEMO_HIGHLIGHTS);
  const [collections, setCollections] = useState<Collection[]>(DEMO_COLLECTIONS);

  const [activeSection, setActiveSectionState] = useState<SidebarSection>("inbox");
  const [activeCollectionId, setActiveCollectionIdState] = useState<string | null>(null);
  const [activeTag, setActiveTagState] = useState<string | null>(null);
  const [timeBudget, setTimeBudget] = useState<TimeBudgetFilter>("all");
  const [platformFilter, setPlatformFilter] = useState<SourceType | "all">("all");
  const [viewMode, setViewModeState] = useState<ViewMode>("grid");

  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [activeItemSeekSec, setActiveItemSeekSec] = useState<number | null>(null);

  const [isCommandOpen, setCommandOpen] = useState(false);
  const [isCaptureOpen, setCaptureOpen] = useState(false);
  const [isShortcutsOpen, setShortcutsOpen] = useState(false);
  const [isAuthOpen, setAuthOpen] = useState(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastCounter = useRef(0);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, opts?: Omit<ToastItem, "id" | "message">) => {
      const id = `toast_${++toastCounter.current}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, ...opts }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  // Hydrate persisted state + theme
  useEffect(() => {
    try {
      const docTheme = document.documentElement.getAttribute("data-theme");
      if (docTheme === "dark" || docTheme === "light") {
        setThemeState(docTheme);
      }
      const savedItems = localStorage.getItem(STORAGE_KEYS.items);
      if (savedItems) {
        const parsed = JSON.parse(savedItems) as MediaItem[];
        if (Array.isArray(parsed) && parsed.length > 0) setItems(parsed);
      }
      const savedHighlights = localStorage.getItem(STORAGE_KEYS.highlights);
      if (savedHighlights) {
        const parsed = JSON.parse(savedHighlights) as Highlight[];
        if (Array.isArray(parsed)) setHighlights(parsed);
      }
      const savedCols = localStorage.getItem(STORAGE_KEYS.collections);
      if (savedCols) {
        const parsed = JSON.parse(savedCols) as Collection[];
        if (Array.isArray(parsed) && parsed.length > 0) setCollections(parsed);
      }
      const savedView = localStorage.getItem(STORAGE_KEYS.viewMode);
      if (savedView === "grid" || savedView === "list") {
        setViewModeState(savedView);
      }
      // Deep-link support (?item=...&t=...&section=vault)
      const params = new URLSearchParams(window.location.search);
      const sectionParam = params.get("section");
      if (sectionParam === "vault" || sectionParam === "queued" || sectionParam === "archived" || sectionParam === "snoozed" || sectionParam === "cold") {
        setActiveSectionState(sectionParam);
      }
      const itemParam = params.get("item");
      const seekParam = params.get("t");
      if (itemParam) {
        setActiveItemId(itemParam);
        if (seekParam && !Number.isNaN(Number(seekParam))) {
          setActiveItemSeekSec(Number(seekParam));
        }
      }
    } catch {
      // keep demo defaults
    }
    setHydrated(true);
  }, []);

  // Probe live backend quietly; fall back to calm Demo Mode
  useEffect(() => {
    if (!hydrated || preferDemoMode) {
      setConnectionState("demo");
      return;
    }
    let mounted = true;
    let disconnectWs: (() => void) | undefined;

    (async () => {
      const alive = await probeApiHealth(750);
      if (!mounted) return;
      if (!alive) {
        setConnectionState("demo");
        return;
      }
      disconnectWs = connectLiveSocket(
        (evt) => {
          if (evt.type === "item.created" || evt.type === "item.enriched") {
            pushToast("Synced update from another device");
          }
        },
        (connected) => {
          if (mounted) setConnectionState(connected ? "live" : "demo");
        }
      );
    })();

    return () => {
      mounted = false;
      disconnectWs?.();
    };
  }, [hydrated, preferDemoMode, pushToast]);

  // Persist to localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.items, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, [hydrated, items]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.highlights, JSON.stringify(highlights));
    } catch {
      // ignore
    }
  }, [hydrated, highlights]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEYS.collections, JSON.stringify(collections));
    } catch {
      // ignore
    }
  }, [hydrated, collections]);

  const setTheme = useCallback((next: "light" | "dark") => {
    setThemeState(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "light" ? "dark" : "light");
  }, [theme, setTheme]);

  const setViewMode = useCallback((m: ViewMode) => {
    setViewModeState(m);
    try {
      localStorage.setItem(STORAGE_KEYS.viewMode, m);
    } catch {
      // ignore
    }
  }, []);

  const setActiveSection = useCallback((s: SidebarSection) => {
    setActiveSectionState(s);
    setActiveCollectionIdState(null);
    setActiveTagState(null);
  }, []);

  const setActiveCollectionId = useCallback((id: string | null) => {
    setActiveCollectionIdState(id);
    setActiveTagState(null);
    if (id) setActiveSectionState("inbox");
  }, []);

  const setActiveTag = useCallback((tag: string | null) => {
    setActiveTagState(tag);
    setActiveCollectionIdState(null);
    if (tag) setActiveSectionState("inbox");
  }, []);

  const openItem = useCallback((id: string, seekSec?: number) => {
    setActiveItemId(id);
    setActiveItemSeekSec(seekSec ?? null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("item", id);
      if (seekSec !== undefined) url.searchParams.set("t", String(Math.floor(seekSec)));
      else url.searchParams.delete("t");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const closeItem = useCallback(() => {
    setActiveItemId(null);
    setActiveItemSeekSec(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("item");
      url.searchParams.delete("t");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const toggleDemoMode = useCallback(() => {
    setPreferDemoMode((prev) => {
      const next = !prev;
      pushToast(next ? "Switched to local Demo Studio" : "Probing live NestJS API…");
      return next;
    });
  }, [pushToast]);

  const signInDemo = useCallback(() => {
    setUser(DEMO_USER);
    setPreferDemoMode(true);
    setConnectionState("demo");
    setAuthOpen(false);
    pushToast("Welcome to CueDeck Demo Studio");
  }, [pushToast]);

  const signInWithApi = useCallback(
    async (
      email: string,
      password: string,
      mode: "login" | "register",
      displayName?: string
    ) => {
      const endpoint = mode === "login" ? "/auth/login" : "/auth/register";
      const body =
        mode === "login"
          ? { email, password }
          : { email, password, displayName: displayName || email.split("@")[0] };
      const data = await apiFetch<{
        accessToken?: string;
        tokens?: { accessToken: string; refreshToken?: string };
        user: { id: string; email: string; displayName: string };
      }>(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
      });
      const token = data.tokens?.accessToken ?? data.accessToken;
      if (token) setStoredToken(token);
      setUser({
        id: data.user.id,
        email: data.user.email,
        displayName: data.user.displayName,
        mode: "live",
      });
      setPreferDemoMode(false);
      setConnectionState("live");
      setAuthOpen(false);
      pushToast(`Signed in as ${data.user.displayName}`);
    },
    [pushToast]
  );

  const addItem = useCallback(
    (input: CreateItemInput): MediaItem => {
      const normalizedUrl = input.url.trim().startsWith("http")
        ? input.url.trim()
        : `https://${input.url.trim()}`;
      const sourceType = input.sourceType ?? detectSourceType(normalizedUrl);
      const domain = extractDomain(normalizedUrl);
      const nowIso = new Date().toISOString();
      const youtubeVideoId =
        sourceType === "youtube" || sourceType === "youtube_short"
          ? extractYouTubeId(normalizedUrl)
          : undefined;
      const estimatedWords = (input.rawText ?? "").split(/\s+/).filter(Boolean).length;
      const readTimeSeconds =
        sourceType === "youtube" || sourceType === "youtube_short"
          ? undefined
          : Math.max(120, Math.round((Math.max(estimatedWords, 260) / 220) * 60));

      const defaultTitle =
        input.title?.trim() ||
        (sourceType === "youtube"
          ? "Saved YouTube Talk (Enriching…)"
          : sourceType === "youtube_short"
          ? "Saved YouTube Short"
          : sourceType === "linkedin"
          ? `LinkedIn note from ${input.authorName || domain}`
          : sourceType === "x"
          ? `Thread saved from ${input.authorHandle || "@author"}`
          : `Saved article from ${domain}`);

      const newItem: MediaItem = {
        id: makeId("item"),
        sourceType,
        canonicalUrl: normalizedUrl,
        originalUrl: normalizedUrl,
        domain,
        title: defaultTitle,
        authorName: input.authorName?.trim() || domain,
        authorHandle: input.authorHandle?.trim() || undefined,
        previewExcerpt:
          input.rawText?.trim().slice(0, 220) ||
          "Captured into your quiet inbox. Asynchronous metadata, cover archiving, and Reader extraction are ready.",
        youtubeVideoId,
        durationSeconds:
          sourceType === "youtube"
            ? 740
            : sourceType === "youtube_short"
            ? 95
            : undefined,
        readTimeSeconds,
        readerMarkdown: input.rawText?.trim()
          ? `## Captured Snapshot\n\n${input.rawText.trim()}`
          : `## Saved from ${domain}\n\nThis link was captured into CueDeck.\n\nWhen connected to the live NestJS + Go worker pipeline, Readability extraction, WebP cover archiving in MinIO, and Meilisearch transcript indexing complete asynchronously in the background.`,
        chapters:
          sourceType === "youtube"
            ? [
                { title: "Introduction", startSec: 0 },
                { title: "Core Architecture", startSec: 210 },
                { title: "Takeaways", startSec: 520 },
              ]
            : undefined,
        transcript:
          sourceType === "youtube"
            ? [
                { startSec: 0, endSec: 45, text: "Saved directly to CueDeck. Connect the Go worker pipeline to pull full timedtext captions automatically." },
                { startSec: 210, endSec: 280, text: "Bookmark timestamp ranges anytime using the Highlight Moment button below the player." },
              ]
            : undefined,
        status: "inbox",
        ingestStatus: connectionState === "live" ? "pending" : "ready",
        collectionIds: input.collectionIds ?? [],
        tags: input.tags ?? [],
        savedFrom: "web",
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setItems((prev) => [newItem, ...prev]);

      if (connectionState === "live") {
        void apiFetch("/items", {
          method: "POST",
          body: JSON.stringify({
            url: normalizedUrl,
            sourceType,
            title: newItem.title,
            authorName: newItem.authorName,
            rawText: input.rawText,
          }),
        }).catch(() => {});
      }

      pushToast(`Saved to Inbox`, { tone: "accent" });
      return newItem;
    },
    [connectionState, pushToast]
  );

  const setItemStatus = useCallback(
    (id: string, status: ItemStatus, snoozedUntil?: string) => {
      let prevStatus: ItemStatus | undefined;
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          prevStatus = item.status;
          return {
            ...item,
            status,
            snoozedUntil: status === "snoozed" ? snoozedUntil : undefined,
            updatedAt: new Date().toISOString(),
          };
        })
      );

      if (connectionState === "live") {
        void apiFetch(`/items/${id}`, {
          method: "PATCH",
          body: JSON.stringify({ status, snoozedUntil }),
        }).catch(() => {});
      }

      const labelMap: Record<ItemStatus, string> = {
        inbox: "Moved back to Inbox",
        queued: "Added to Queue",
        archived: "Archived",
        snoozed: "Snoozed for later",
        cold: "Moved to Cold Storage",
      };

      pushToast(labelMap[status], {
        actionLabel: prevStatus && prevStatus !== status ? "Undo" : undefined,
        onAction: () => {
          if (!prevStatus) return;
          const restore = prevStatus;
          setItems((prev) =>
            prev.map((item) =>
              item.id === id ? { ...item, status: restore, snoozedUntil: undefined } : item
            )
          );
        },
      });
    },
    [connectionState, pushToast]
  );

  const deleteItem = useCallback(
    (id: string) => {
      setItems((prev) => prev.filter((item) => item.id !== id));
      setHighlights((prev) => prev.filter((h) => h.itemId !== id));
      if (activeItemId === id) closeItem();
      pushToast("Removed from library");
    },
    [activeItemId, closeItem, pushToast]
  );

  const updatePlayback = useCallback(
    (itemId: string, positionSeconds: number, scrollPercent = 0, completed = false) => {
      const updatedAt = new Date().toISOString();
      setItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                playbackProgress: {
                  itemId,
                  positionSeconds,
                  scrollPercent,
                  completed,
                  updatedAt,
                },
              }
            : item
        )
      );

      if (connectionState === "live") {
        void apiFetch(`/items/${itemId}/progress`, {
          method: "PUT",
          body: JSON.stringify({ positionSeconds, scrollPercent, completed }),
        }).catch(() => {});
      }
    },
    [connectionState]
  );

  const addHighlight = useCallback(
    (input: AddHighlightInput): Highlight => {
      const nowIso = new Date().toISOString();
      const hl: Highlight = {
        id: makeId("hl"),
        ...input,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setHighlights((prev) => [hl, ...prev]);

      if (connectionState === "live") {
        void apiFetch("/highlights", {
          method: "POST",
          body: JSON.stringify(input),
        }).catch(() => {});
      }

      pushToast(
        input.kind === "video_timestamp" ? "Timestamp moment saved" : "Highlight saved",
        { tone: "accent" }
      );
      return hl;
    },
    [connectionState, pushToast]
  );

  const updateHighlight = useCallback(
    (id: string, patch: { note?: string; color?: HighlightColor }) => {
      setHighlights((prev) =>
        prev.map((h) =>
          h.id === id ? { ...h, ...patch, updatedAt: new Date().toISOString() } : h
        )
      );
    },
    []
  );

  const deleteHighlight = useCallback(
    (id: string) => {
      setHighlights((prev) => prev.filter((h) => h.id !== id));
      pushToast("Highlight deleted");
    },
    [pushToast]
  );

  const addCollection = useCallback(
    (name: string): Collection => {
      const palette = ["#C2410C", "#2D7A5E", "#1D67A8", "#7C3AED", "#D97706"];
      const col: Collection = {
        id: makeId("col"),
        name: name.trim(),
        icon: "folder",
        color: palette[collections.length % palette.length],
      };
      setCollections((prev) => [...prev, col]);
      pushToast(`Created "${col.name}"`);
      return col;
    },
    [collections.length, pushToast]
  );

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const t of item.tags) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([tag]) => tag);
  }, [items]);

  // Sub-50ms in-memory instant search across titles, markdown, highlights, and transcripts
  const searchLibrary = useCallback(
    (rawQuery: string): SearchHit[] => {
      const q = rawQuery.trim().toLowerCase();
      const itemMap = new Map(items.map((i) => [i.id, i]));
      if (!q) {
        return items.slice(0, 6).map((item, idx) => ({
          id: `recent_${item.id}`,
          itemId: item.id,
          item,
          kind: "title",
          title: item.title,
          snippet: item.previewExcerpt,
          score: 100 - idx,
        }));
      }

      const hits: SearchHit[] = [];

      // 1. Exact Title & Author matches (highest weight)
      for (const item of items) {
        const hay = `${item.title} ${item.authorName} ${item.tags.join(" ")}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            id: `title_${item.id}`,
            itemId: item.id,
            item,
            kind: "title",
            title: item.title,
            snippet: item.previewExcerpt,
            score: item.title.toLowerCase().includes(q) ? 100 : 85,
          });
        }
      }

      // 2. Personal Highlights & Notes
      for (const hl of highlights) {
        const item = itemMap.get(hl.itemId);
        if (!item) continue;
        const hay = `${hl.quoteText} ${hl.note ?? ""}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            id: `hl_${hl.id}`,
            itemId: item.id,
            item,
            kind: "highlight",
            title: item.title,
            snippet: hl.quoteText,
            timestampSec: hl.kind === "video_timestamp" ? hl.startOffsetOrSec : undefined,
            highlightColor: hl.color,
            score: 90,
          });
        }
      }

      // 3. Spoken YouTube Transcript Segments (jump-to-timestamp!)
      for (const item of items) {
        if (!item.transcript) continue;
        for (const seg of item.transcript) {
          if (seg.text.toLowerCase().includes(q)) {
            hits.push({
              id: `tr_${item.id}_${seg.startSec}`,
              itemId: item.id,
              item,
              kind: "transcript",
              title: item.title,
              snippet: seg.text,
              timestampSec: seg.startSec,
              score: 78,
            });
          }
        }
      }

      // 4. Reader Markdown & Thread Posts
      for (const item of items) {
        const body = [
          item.readerMarkdown ?? "",
          ...(item.threadPosts?.map((t) => t.text) ?? []),
        ].join("\n");
        const lower = body.toLowerCase();
        const idx = lower.indexOf(q);
        if (idx !== -1 && !hits.some((h) => h.kind === "title" && h.itemId === item.id)) {
          const start = Math.max(0, idx - 50);
          const end = Math.min(body.length, idx + q.length + 90);
          const clean = body.slice(start, end).replace(/[#*`>]/g, "").trim();
          hits.push({
            id: `content_${item.id}`,
            itemId: item.id,
            item,
            kind: "content",
            title: item.title,
            snippet: `${start > 0 ? "…" : ""}${clean}${end < body.length ? "…" : ""}`,
            score: 65,
          });
        }
      }

      return hits.sort((a, b) => b.score - a.score).slice(0, 18);
    },
    [items, highlights]
  );

  const resetDemoData = useCallback(() => {
    setItems(DEMO_ITEMS);
    setHighlights(DEMO_HIGHLIGHTS);
    setCollections(DEMO_COLLECTIONS);
    pushToast("Demo library restored");
  }, [pushToast]);

  const value = useMemo<CueDeckContextValue>(
    () => ({
      hydrated,
      theme,
      toggleTheme,
      setTheme,
      user,
      connectionState,
      preferDemoMode,
      toggleDemoMode,
      signInDemo,
      signInWithApi,
      items,
      highlights,
      collections,
      allTags,
      activeSection,
      setActiveSection,
      activeCollectionId,
      setActiveCollectionId,
      activeTag,
      setActiveTag,
      timeBudget,
      setTimeBudget,
      platformFilter,
      setPlatformFilter,
      viewMode,
      setViewMode,
      activeItemId,
      activeItemSeekSec,
      openItem,
      closeItem,
      isCommandOpen,
      setCommandOpen,
      isCaptureOpen,
      setCaptureOpen,
      isShortcutsOpen,
      setShortcutsOpen,
      isAuthOpen,
      setAuthOpen,
      addItem,
      setItemStatus,
      deleteItem,
      updatePlayback,
      addHighlight,
      updateHighlight,
      deleteHighlight,
      addCollection,
      searchLibrary,
      resetDemoData,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      hydrated,
      theme,
      toggleTheme,
      setTheme,
      user,
      connectionState,
      preferDemoMode,
      toggleDemoMode,
      signInDemo,
      signInWithApi,
      items,
      highlights,
      collections,
      allTags,
      activeSection,
      setActiveSection,
      activeCollectionId,
      setActiveCollectionId,
      activeTag,
      setActiveTag,
      timeBudget,
      platformFilter,
      viewMode,
      setViewMode,
      activeItemId,
      activeItemSeekSec,
      openItem,
      closeItem,
      isCommandOpen,
      isCaptureOpen,
      isShortcutsOpen,
      isAuthOpen,
      addItem,
      setItemStatus,
      deleteItem,
      updatePlayback,
      addHighlight,
      updateHighlight,
      deleteHighlight,
      addCollection,
      searchLibrary,
      resetDemoData,
      toasts,
      pushToast,
      dismissToast,
    ]
  );

  return (
    <CueDeckContext.Provider value={value}>{children}</CueDeckContext.Provider>
  );
}

export function useCueDeck() {
  const ctx = useContext(CueDeckContext);
  if (!ctx) {
    throw new Error("useCueDeck must be used inside <CueDeckProvider>");
  }
  return ctx;
}
