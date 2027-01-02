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
import {
  apiFetch,
  connectLiveSocket,
  exchangeOAuthCode,
  probeApiHealth,
  setStoredToken,
} from "./api";
import { DEMO_ITEMS, DEMO_PROJECTS, DEMO_USER } from "./demo-data";
import type {
  Collection,
  ContentSection,
  CreateItemInput,
  IdeaPriority,
  IdeaStatus,
  MediaItem,
  OAuthProvider,
  SearchHit,
  SourceType,
  SyncConnectionState,
  TimeBudgetFilter,
  ToastItem,
  UpdateItemPatch,
  UserProfile,
  ViewMode,
} from "./types";
import { detectSourceType, extractDomain } from "./utils";

const STATE_KEY = "cuedeck_v2_state";
const THEME_KEY = "cuedeck.theme";

interface PersistedV2State {
  items: MediaItem[];
  collections: Collection[];
  viewMode: ViewMode;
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
  signInDemoOAuth: (provider: OAuthProvider) => void;
  completeOAuthLogin: (code: string) => Promise<void>;
  signInWithApi: (
    email: string,
    password: string,
    mode: "login" | "register",
    displayName?: string
  ) => Promise<void>;

  items: MediaItem[];
  collections: Collection[];
  allTags: string[];

  activeSection: ContentSection;
  setActiveSection: (s: ContentSection) => void;
  activeCollectionId: string | null;
  setActiveCollectionId: (id: string | null) => void;
  activeTag: string | null;
  setActiveTag: (tag: string | null) => void;
  timeBudget: TimeBudgetFilter;
  setTimeBudget: (b: TimeBudgetFilter) => void;
  ideaStatusFilter: "all" | IdeaStatus;
  setIdeaStatusFilter: (s: "all" | IdeaStatus) => void;
  ideaPriorityFilter: "all" | IdeaPriority;
  setIdeaPriorityFilter: (p: "all" | IdeaPriority) => void;
  ideaSourceFilter: "all" | SourceType;
  setIdeaSourceFilter: (s: "all" | SourceType) => void;
  viewMode: ViewMode;
  setViewMode: (m: ViewMode) => void;

  activePanelItemId: string | null;
  openIdeaPanel: (id: string) => void;
  closeIdeaPanel: () => void;

  isCommandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  isCaptureOpen: boolean;
  setCaptureOpen: (open: boolean) => void;
  isShortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;
  isAuthOpen: boolean;
  setAuthOpen: (open: boolean) => void;

  addItem: (input: CreateItemInput) => MediaItem;
  updateItem: (id: string, patch: UpdateItemPatch) => void;
  toggleIdea: (id: string) => void;
  deleteItemWithUndo: (id: string) => void;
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
  const [connectionState, setConnectionState] =
    useState<SyncConnectionState>("demo");
  const [preferDemoMode, setPreferDemoMode] = useState(false);

  const [items, setItems] = useState<MediaItem[]>(DEMO_ITEMS);
  const [collections, setCollections] = useState<Collection[]>(DEMO_PROJECTS);

  const [activeSection, setActiveSectionState] =
    useState<ContentSection>("videos");
  const [activeCollectionId, setActiveCollectionIdState] = useState<
    string | null
  >(null);
  const [activeTag, setActiveTagState] = useState<string | null>(null);
  const [timeBudget, setTimeBudget] = useState<TimeBudgetFilter>("all");
  const [ideaStatusFilter, setIdeaStatusFilter] = useState<"all" | IdeaStatus>(
    "all"
  );
  const [ideaPriorityFilter, setIdeaPriorityFilter] = useState<
    "all" | IdeaPriority
  >("all");
  const [ideaSourceFilter, setIdeaSourceFilter] = useState<"all" | SourceType>(
    "all"
  );
  const [viewMode, setViewModeState] = useState<ViewMode>("grid");

  const [activePanelItemId, setActivePanelItemId] = useState<string | null>(
    null
  );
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
      const durationMs = opts?.durationMs ?? 3600;
      setToasts((prev) => [...prev.slice(-3), { id, message, ...opts }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    []
  );

  // Hydrate persisted v2 state + theme
  useEffect(() => {
    try {
      const docTheme = document.documentElement.getAttribute("data-theme");
      if (docTheme === "dark" || docTheme === "light") {
        setThemeState(docTheme);
      }
      const raw = localStorage.getItem(STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedV2State>;
        if (Array.isArray(parsed.items)) setItems(parsed.items);
        if (Array.isArray(parsed.collections) && parsed.collections.length > 0) {
          setCollections(parsed.collections);
        }
        if (parsed.viewMode === "grid" || parsed.viewMode === "list") {
          setViewModeState(parsed.viewMode);
        }
      }
      const params = new URLSearchParams(window.location.search);
      const sec = params.get("section");
      if (
        sec === "videos" ||
        sec === "blogs" ||
        sec === "linkedin" ||
        sec === "x" ||
        sec === "other" ||
        sec === "ideas"
      ) {
        setActiveSectionState(sec);
      }
      const itemParam = params.get("item");
      if (itemParam) setActivePanelItemId(itemParam);
    } catch {
      // keep demo defaults
    }
    setHydrated(true);
  }, []);

  // Persist ALL mutations to localStorage (`cuedeck_v2_state`)
  useEffect(() => {
    if (!hydrated) return;
    try {
      const snapshot: PersistedV2State = { items, collections, viewMode };
      localStorage.setItem(STATE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore storage quota errors
    }
  }, [hydrated, items, collections, viewMode]);

  // Register minimal Service Worker quietly for PWA install & Web Share Target
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // ignore in restricted/sandbox environments
    });
  }, []);

  // Quietly probe live backend; fall back gracefully to local Demo Studio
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
          if (
            evt.type === "item.created" ||
            evt.type === "item.enriched" ||
            evt.type === "item.updated"
          ) {
            pushToast("Synced change from another device");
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

  const setTheme = useCallback((next: "light" | "dark") => {
    setThemeState(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "light" ? "dark" : "light");
  }, [theme, setTheme]);

  const setViewMode = useCallback((m: ViewMode) => {
    setViewModeState(m);
  }, []);

  const setActiveSection = useCallback((s: ContentSection) => {
    setActiveSectionState(s);
    setActiveCollectionIdState(null);
    setActiveTagState(null);
    setTimeBudget("all");
  }, []);

  const setActiveCollectionId = useCallback((id: string | null) => {
    setActiveCollectionIdState(id);
    setActiveTagState(null);
  }, []);

  const setActiveTag = useCallback((tag: string | null) => {
    setActiveTagState(tag);
    setActiveCollectionIdState(null);
  }, []);

  const openIdeaPanel = useCallback((id: string) => {
    setActivePanelItemId(id);
  }, []);

  const closeIdeaPanel = useCallback(() => {
    setActivePanelItemId(null);
  }, []);

  const toggleDemoMode = useCallback(() => {
    setPreferDemoMode((prev) => {
      const next = !prev;
      pushToast(
        next ? "Switched to local Demo Studio" : "Probing live NestJS API…"
      );
      return next;
    });
  }, [pushToast]);

  const signInDemo = useCallback(() => {
    setUser(DEMO_USER);
    setPreferDemoMode(true);
    setConnectionState("demo");
    setAuthOpen(false);
    pushToast("Signed in to Demo Studio");
  }, [pushToast]);

  const signInDemoOAuth = useCallback(
    (provider: OAuthProvider) => {
      const label = provider === "google" ? "Google" : "GitHub";
      setUser({
        id: `user_demo_${provider}`,
        email: provider === "google" ? "sid@gmail.com" : "sid@github.local",
        displayName: provider === "google" ? "Sid (Google)" : "Sid (GitHub)",
        linkedProviders: [provider],
        hasPassword: false,
        mode: "demo",
      });
      setPreferDemoMode(true);
      setConnectionState("demo");
      setAuthOpen(false);
      pushToast(`Signed in with ${label} (Demo Studio)`, { tone: "accent" });
    },
    [pushToast]
  );

  const completeOAuthLogin = useCallback(
    async (code: string) => {
      const data = await exchangeOAuthCode(code);
      const token = data.tokens?.accessToken ?? data.accessToken;
      if (token) setStoredToken(token);
      setUser({
        id: data.user.id,
        email: data.user.email,
        displayName: data.user.displayName,
        avatarUrl: data.user.avatarUrl,
        linkedProviders: data.user.linkedProviders,
        hasPassword: data.user.hasPassword,
        mode: "live",
      });
      setPreferDemoMode(false);
      setConnectionState("live");
      setAuthOpen(false);
      pushToast(`Signed in as ${data.user.displayName}`, { tone: "accent" });
    },
    [pushToast]
  );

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
          : {
              email,
              password,
              displayName: displayName || email.split("@")[0],
            };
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

      const fallbackTitle =
        sourceType === "youtube"
          ? "Saved YouTube Video"
          : sourceType === "youtube_short"
          ? "Saved YouTube Short"
          : sourceType === "linkedin"
          ? `LinkedIn Post · ${input.authorName || domain}`
          : sourceType === "x"
          ? `Post from ${input.authorHandle || domain}`
          : `Saved link from ${domain}`;

      const newItem: MediaItem = {
        id: makeId("item"),
        sourceType,
        canonicalUrl: normalizedUrl,
        originalUrl: normalizedUrl,
        domain,
        title: input.title?.trim() || fallbackTitle,
        authorName: input.authorName?.trim() || domain,
        authorHandle: input.authorHandle?.trim() || null,
        coverUrl: input.coverUrl?.trim() || null,
        durationSeconds:
          sourceType === "youtube"
            ? 600
            : sourceType === "youtube_short"
            ? 90
            : null,
        readTimeSeconds: sourceType === "blog" ? 300 : null,
        savedExcerpt: input.savedExcerpt?.trim() || null,
        isIdea: Boolean(input.isIdea),
        ideaStatus: "saved",
        ideaPriority: input.ideaPriority ?? "medium",
        ideaNotes: input.ideaNotes?.trim() || "",
        ideaChecklist: [],
        repoUrl: input.repoUrl?.trim() || null,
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
            savedExcerpt: newItem.savedExcerpt,
            isIdea: newItem.isIdea,
            ideaNotes: newItem.ideaNotes,
            ideaPriority: newItem.ideaPriority,
            repoUrl: newItem.repoUrl,
          }),
        }).catch(() => {});
      }

      pushToast(
        newItem.isIdea
          ? "Saved straight to Ideas to Build"
          : `Saved to ${
              sourceType === "youtube" || sourceType === "youtube_short"
                ? "Videos"
                : sourceType === "blog"
                ? "Blogs"
                : sourceType === "linkedin"
                ? "LinkedIn"
                : sourceType === "x"
                ? "X"
                : "Other Links"
            }`,
        { tone: "accent" }
      );
      return newItem;
    },
    [connectionState, pushToast]
  );

  const updateItem = useCallback(
    (id: string, patch: UpdateItemPatch) => {
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, ...patch, updatedAt: new Date().toISOString() }
            : item
        )
      );
      if (connectionState === "live") {
        void apiFetch(`/items/${id}`, {
          method: "PATCH",
          body: JSON.stringify(patch),
        }).catch(() => {});
      }
    },
    [connectionState]
  );

  const toggleIdea = useCallback(
    (id: string) => {
      let nextVal = false;
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          nextVal = !item.isIdea;
          return {
            ...item,
            isIdea: nextVal,
            updatedAt: new Date().toISOString(),
          };
        })
      );
      if (connectionState === "live") {
        void apiFetch(`/items/${id}`, {
          method: "PATCH",
          body: JSON.stringify({ isIdea: nextVal }),
        }).catch(() => {});
      }
      pushToast(nextVal ? "Saved to Ideas to Build" : "Removed from Ideas", {
        tone: nextVal ? "accent" : "default",
      });
    },
    [connectionState, pushToast]
  );

  const deleteItemWithUndo = useCallback(
    (id: string) => {
      const targetIndex = items.findIndex((i) => i.id === id);
      if (targetIndex === -1) return;
      const removedItem = items[targetIndex];

      setItems((prev) => prev.filter((item) => item.id !== id));
      if (activePanelItemId === id) setActivePanelItemId(null);

      if (connectionState === "live") {
        void apiFetch(`/items/${id}`, { method: "DELETE" }).catch(() => {});
      }

      pushToast("Done & deleted", {
        durationMs: 5000,
        actionLabel: "Undo",
        onAction: () => {
          setItems((prev) => {
            if (prev.some((i) => i.id === removedItem.id)) return prev;
            const copy = [...prev];
            copy.splice(Math.min(targetIndex, copy.length), 0, removedItem);
            return copy;
          });
          if (connectionState === "live") {
            void apiFetch("/items/restore", {
              method: "POST",
              body: JSON.stringify(removedItem),
            }).catch(() => {});
          }
          pushToast("Restored to deck");
        },
      });
    },
    [items, activePanelItemId, connectionState, pushToast]
  );

  const addCollection = useCallback(
    (name: string): Collection => {
      const palette = ["#C2410C", "#1D67A8", "#2D7A5E", "#7C3AED", "#B45309"];
      const col: Collection = {
        id: makeId("proj"),
        name: name.trim(),
        color: palette[collections.length % palette.length],
      };
      setCollections((prev) => [...prev, col]);
      pushToast(`Created project "${col.name}"`);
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

  // Sub-5ms instant search across titles, domains, tags, idea notes, checklists & excerpts
  const searchLibrary = useCallback(
    (rawQuery: string): SearchHit[] => {
      const q = rawQuery.trim().toLowerCase();
      if (!q) {
        return items.slice(0, 7).map((item, idx) => ({
          id: `recent_${item.id}`,
          item,
          matchedField: "title",
          snippet: item.ideaNotes.trim() || item.savedExcerpt || item.domain,
          score: 100 - idx,
        }));
      }

      const hits: SearchHit[] = [];
      for (const item of items) {
        const titleMatch = item.title.toLowerCase().includes(q);
        const notesMatch = item.ideaNotes.toLowerCase().includes(q);
        const matchedStep = item.ideaChecklist.find((s) =>
          s.text.toLowerCase().includes(q)
        );
        const excerptMatch = (item.savedExcerpt ?? "")
          .toLowerCase()
          .includes(q);
        const tagMatch = item.tags.some((t) => t.toLowerCase().includes(q));
        const domainMatch =
          item.domain.toLowerCase().includes(q) ||
          item.authorName.toLowerCase().includes(q);

        if (titleMatch) {
          hits.push({
            id: `t_${item.id}`,
            item,
            matchedField: "title",
            snippet: item.ideaNotes.trim() || item.savedExcerpt || item.domain,
            score: 100,
          });
        } else if (notesMatch) {
          hits.push({
            id: `n_${item.id}`,
            item,
            matchedField: "idea_notes",
            snippet: item.ideaNotes.trim(),
            score: 90,
          });
        } else if (matchedStep) {
          hits.push({
            id: `c_${item.id}`,
            item,
            matchedField: "checklist",
            snippet: `${matchedStep.done ? "[x]" : "[ ]"} ${matchedStep.text}`,
            score: 86,
          });
        } else if (excerptMatch) {
          hits.push({
            id: `e_${item.id}`,
            item,
            matchedField: "excerpt",
            snippet: item.savedExcerpt ?? "",
            score: 76,
          });
        } else if (tagMatch) {
          hits.push({
            id: `g_${item.id}`,
            item,
            matchedField: "tag",
            snippet: item.tags.map((t) => `#${t}`).join("  "),
            score: 70,
          });
        } else if (domainMatch) {
          hits.push({
            id: `d_${item.id}`,
            item,
            matchedField: "domain",
            snippet: `${item.authorName} · ${item.domain}`,
            score: 65,
          });
        }
      }

      return hits.sort((a, b) => b.score - a.score).slice(0, 16);
    },
    [items]
  );

  const resetDemoData = useCallback(() => {
    setItems(DEMO_ITEMS);
    setCollections(DEMO_PROJECTS);
    setActivePanelItemId(null);
    setActiveCollectionIdState(null);
    setActiveTagState(null);
    setTimeBudget("all");
    setIdeaStatusFilter("all");
    setIdeaPriorityFilter("all");
    setIdeaSourceFilter("all");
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
      signInDemoOAuth,
      completeOAuthLogin,
      signInWithApi,
      items,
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
      ideaStatusFilter,
      setIdeaStatusFilter,
      ideaPriorityFilter,
      setIdeaPriorityFilter,
      ideaSourceFilter,
      setIdeaSourceFilter,
      viewMode,
      setViewMode,
      activePanelItemId,
      openIdeaPanel,
      closeIdeaPanel,
      isCommandOpen,
      setCommandOpen,
      isCaptureOpen,
      setCaptureOpen,
      isShortcutsOpen,
      setShortcutsOpen,
      isAuthOpen,
      setAuthOpen,
      addItem,
      updateItem,
      toggleIdea,
      deleteItemWithUndo,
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
      signInDemoOAuth,
      completeOAuthLogin,
      signInWithApi,
      items,
      collections,
      allTags,
      activeSection,
      setActiveSection,
      activeCollectionId,
      setActiveCollectionId,
      activeTag,
      setActiveTag,
      timeBudget,
      ideaStatusFilter,
      ideaPriorityFilter,
      ideaSourceFilter,
      viewMode,
      setViewMode,
      activePanelItemId,
      openIdeaPanel,
      closeIdeaPanel,
      isCommandOpen,
      isCaptureOpen,
      isShortcutsOpen,
      isAuthOpen,
      addItem,
      updateItem,
      toggleIdea,
      deleteItemWithUndo,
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
