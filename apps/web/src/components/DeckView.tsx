"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Download,
  Inbox as InboxIcon,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  Search,
} from "lucide-react";
import { useCueDeck } from "@/lib/store";
import type {
  IdeaPriority,
  IdeaStatus,
  MediaItem,
  SourceType,
  TimeBudgetFilter,
} from "@/lib/types";
import {
  cn,
  IDEA_PRIORITY_LIST,
  IDEA_PRIORITY_META,
  IDEA_STATUS_LIST,
  IDEA_STATUS_META,
  matchesSection,
  matchesTimeBudget,
  safeExternalUrl,
} from "@/lib/utils";
import { MediaCard } from "./MediaCard";
import { ExportIdeasModal } from "./ExportIdeasModal";

const TIME_BUDGETS: { id: TimeBudgetFilter; label: string; hint: string }[] = [
  { id: "all", label: "All", hint: "" },
  { id: "quick", label: "Quick", hint: "<3m" },
  { id: "break", label: "Break", hint: "5–10m" },
  { id: "deep", label: "Deep Dive", hint: "20m+" },
];

export function DeckView() {
  const {
    items,
    collections,
    activeSection,
    activeCollectionId,
    activeTag,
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
    openIdeaPanel,
    toggleIdea,
    deleteItemWithUndo,
    setCaptureOpen,
    setCommandOpen,
    resetDemoData,
    setActiveCollectionId,
    setActiveTag,
    activePanelItemId,
    isCommandOpen,
    isCaptureOpen,
    isShortcutsOpen,
    isAuthOpen,
  } = useCueDeck();

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [keyboardNavActive, setKeyboardNavActive] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const isIdeasView =
    activeSection === "ideas" && !activeCollectionId && !activeTag;
  const showTimeBudgets =
    !activeCollectionId &&
    !activeTag &&
    (activeSection === "videos" || activeSection === "blogs");

  const baseItems = useMemo(() => {
    if (activeCollectionId) {
      return items.filter((i) => i.collectionIds.includes(activeCollectionId));
    }
    if (activeTag) {
      return items.filter((i) => i.tags.includes(activeTag));
    }
    return items.filter((i) => matchesSection(i, activeSection));
  }, [items, activeSection, activeCollectionId, activeTag]);

  const budgetCounts = useMemo(
    () => ({
      all: baseItems.length,
      quick: baseItems.filter((i) => matchesTimeBudget(i, "quick")).length,
      break: baseItems.filter((i) => matchesTimeBudget(i, "break")).length,
      deep: baseItems.filter((i) => matchesTimeBudget(i, "deep")).length,
    }),
    [baseItems]
  );

  const statusCounts = useMemo(
    () => ({
      all: baseItems.length,
      saved: baseItems.filter((i) => i.ideaStatus === "saved").length,
      planned: baseItems.filter((i) => i.ideaStatus === "planned").length,
      building: baseItems.filter((i) => i.ideaStatus === "building").length,
      implemented: baseItems.filter((i) => i.ideaStatus === "implemented")
        .length,
    }),
    [baseItems]
  );

  const visibleItems = useMemo<MediaItem[]>(() => {
    if (isIdeasView) {
      return baseItems.filter((item) => {
        if (ideaStatusFilter !== "all" && item.ideaStatus !== ideaStatusFilter) {
          return false;
        }
        if (
          ideaPriorityFilter !== "all" &&
          item.ideaPriority !== ideaPriorityFilter
        ) {
          return false;
        }
        if (ideaSourceFilter !== "all") {
          if (ideaSourceFilter === "youtube") {
            if (
              item.sourceType !== "youtube" &&
              item.sourceType !== "youtube_short"
            ) {
              return false;
            }
          } else if (item.sourceType !== ideaSourceFilter) {
            return false;
          }
        }
        return true;
      });
    }
    if (showTimeBudgets) {
      return baseItems.filter((i) => matchesTimeBudget(i, timeBudget));
    }
    return baseItems;
  }, [
    baseItems,
    isIdeasView,
    showTimeBudgets,
    timeBudget,
    ideaStatusFilter,
    ideaPriorityFilter,
    ideaSourceFilter,
  ]);

  useEffect(() => {
    setSelectedIdx(0);
    setKeyboardNavActive(false);
  }, [
    activeSection,
    activeCollectionId,
    activeTag,
    timeBudget,
    ideaStatusFilter,
    ideaPriorityFilter,
    ideaSourceFilter,
  ]);

  // Zero-animation keyboard navigation (J/K/Enter/O/I/D)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        activePanelItemId ||
        isCommandOpen ||
        isCaptureOpen ||
        isShortcutsOpen ||
        isAuthOpen ||
        exportOpen
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (inInput || e.metaKey || e.ctrlKey || e.altKey) return;
      if (visibleItems.length === 0) return;

      if (e.key === "j" || e.key === "J") {
        e.preventDefault();
        setKeyboardNavActive(true);
        setSelectedIdx((i) => Math.min(visibleItems.length - 1, i + 1));
      } else if (e.key === "k" || e.key === "K") {
        e.preventDefault();
        setKeyboardNavActive(true);
        setSelectedIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter" && keyboardNavActive) {
        const item = visibleItems[selectedIdx];
        if (item) openIdeaPanel(item.id);
      } else if ((e.key === "o" || e.key === "O") && keyboardNavActive) {
        const item = visibleItems[selectedIdx];
        if (item) {
          window.open(
            safeExternalUrl(item.canonicalUrl),
            "_blank",
            "noopener,noreferrer"
          );
        }
      } else if (e.key === "i" || e.key === "I") {
        const item = visibleItems[selectedIdx];
        if (item) toggleIdea(item.id);
      } else if (e.key === "d" || e.key === "D" || e.key === "Backspace") {
        const item = visibleItems[selectedIdx];
        if (item && keyboardNavActive) {
          e.preventDefault();
          deleteItemWithUndo(item.id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    visibleItems,
    selectedIdx,
    keyboardNavActive,
    openIdeaPanel,
    toggleIdea,
    deleteItemWithUndo,
    activePanelItemId,
    isCommandOpen,
    isCaptureOpen,
    isShortcutsOpen,
    isAuthOpen,
    exportOpen,
  ]);

  const activeProject = activeCollectionId
    ? collections.find((c) => c.id === activeCollectionId)
    : undefined;

  const headerMeta = activeProject
    ? {
        title: activeProject.name,
        subtitle: "Project folder combining saved links and build ideas.",
      }
    : activeTag
    ? {
        title: `#${activeTag}`,
        subtitle: "Everything tagged with this topic across all sections.",
      }
    : {
        videos: {
          title: "Videos",
          subtitle:
            "YouTube talks & Shorts — click any cover to watch directly on YouTube.",
        },
        blogs: {
          title: "Blogs",
          subtitle:
            "Engineering essays & guides — click any cover to open the original article.",
        },
        linkedin: {
          title: "LinkedIn",
          subtitle:
            "Visual bookmarks & idea snapshots — opens directly in LinkedIn.",
        },
        x: {
          title: "X",
          subtitle:
            "Clean saved cards with zero platform mimicking — click to open in X.",
        },
        other: {
          title: "Other Links",
          subtitle: "GitHub repos, interactive tools, docs, and web finds.",
        },
        ideas: {
          title: "Ideas to Build",
          subtitle:
            "Links promoted for action — track status, notes, checklists & your repo URL.",
        },
      }[activeSection];

  const hasFilters =
    (showTimeBudgets && timeBudget !== "all") ||
    (isIdeasView &&
      (ideaStatusFilter !== "all" ||
        ideaPriorityFilter !== "all" ||
        ideaSourceFilter !== "all"));

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-7 lg:px-10 py-6 sm:py-8">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-serif text-[30px] sm:text-[34px] font-medium leading-[1.1] tracking-[-0.028em] text-ink-primary">
              {headerMeta.title}
            </h1>
            <span className="mt-1 inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 font-mono text-[11.5px] font-medium text-ink-secondary tabular">
              {visibleItems.length}
            </span>
          </div>
          <p className="mt-1.5 text-[13.5px] text-ink-secondary max-w-xl">
            {headerMeta.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isIdeasView && (
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="pressable inline-flex items-center gap-1.5 rounded-[10px] border border-hairline bg-surface px-3.5 py-2 text-[12.5px] font-medium text-ink-primary hover:border-border-strong"
            >
              <Download className="h-3.5 w-3.5 text-accent" />
              Export Ideas
            </button>
          )}
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="pressable hidden md:inline-flex items-center gap-2.5 rounded-[10px] border border-hairline bg-surface px-3 py-2 text-[12.5px] text-ink-secondary hover:border-border-strong hover:text-ink-primary"
          >
            <Search className="h-3.5 w-3.5 text-ink-tertiary" />
            <span>Search links, notes &amp; steps…</span>
            <kbd className="rounded-[5px] bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-ink-tertiary tabular">
              ⌘K
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => setCaptureOpen(true)}
            className="pressable hidden md:inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3.5 py-2 text-[13px] font-semibold text-white shadow-sm hover:bg-accent-hover"
          >
            <Plus className="h-4 w-4" />
            Save Link
          </button>
        </div>
      </header>

      {/* Toolbar: Time Budgets (Videos/Blogs) OR Idea Filters (Ideas to Build) + View Switcher */}
      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {showTimeBudgets ? (
          <div
            role="tablist"
            aria-label="Filter by available time"
            className="inline-flex w-full sm:w-auto overflow-x-auto no-scrollbar items-center gap-0.5 rounded-[11px] bg-muted p-1 border border-hairline"
          >
            {TIME_BUDGETS.map((tab) => {
              const active = timeBudget === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTimeBudget(tab.id)}
                  className={cn(
                    "pressable relative flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-[8px] px-2.5 sm:px-3 py-1.5 text-[12px] sm:text-[12.5px] font-medium transition-colors",
                    active
                      ? "text-ink-primary"
                      : "text-ink-secondary hover:text-ink-primary"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="time-budget-pill"
                      transition={{
                        type: "spring",
                        duration: 0.28,
                        bounce: 0.08,
                      }}
                      className="absolute inset-0 rounded-[8px] bg-surface shadow-[0_1px_2px_rgba(28,25,23,0.08),0_0_0_1px_var(--border-hairline)]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                  {tab.hint && (
                    <span
                      className={cn(
                        "relative z-10 hidden sm:inline font-mono text-[10.5px]",
                        active ? "text-ink-tertiary" : "text-ink-secondary/85"
                      )}
                    >
                      {tab.hint}
                    </span>
                  )}
                  <span
                    className={cn(
                      "relative z-10 ml-0.5 rounded-full px-1.5 py-px font-mono text-[10px] tabular",
                      active
                        ? "bg-accent-soft text-accent"
                        : "bg-surface/75 text-ink-secondary"
                    )}
                  >
                    {budgetCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>
        ) : isIdeasView ? (
          <div className="flex flex-wrap items-center gap-2">
            {/* Idea Status Segmented Pills */}
            <div className="flex overflow-x-auto no-scrollbar max-w-full max-sm:[mask-image:linear-gradient(to_right,black_90%,transparent)] pr-4 sm:pr-0 items-center gap-0.5 rounded-[11px] bg-muted p-1 border border-hairline">
              {(["all", ...IDEA_STATUS_LIST] as const).map((st) => {
                const active = ideaStatusFilter === st;
                const label =
                  st === "all"
                    ? "All"
                    : st === "implemented"
                    ? "Implemented"
                    : IDEA_STATUS_META[st as IdeaStatus].label;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setIdeaStatusFilter(st)}
                    className={cn(
                      "pressable relative flex shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium",
                      active
                        ? "bg-surface text-ink-primary shadow-sm"
                        : "text-ink-secondary hover:text-ink-primary"
                    )}
                  >
                    <span>{label}</span>
                    <span
                      className={cn(
                        "font-mono text-[10px] tabular",
                        active ? "text-accent" : "text-ink-secondary/80"
                      )}
                    >
                      {statusCounts[st]}
                    </span>
                  </button>
                );
              })}
            </div>

            <select
              value={ideaPriorityFilter}
              onChange={(e) =>
                setIdeaPriorityFilter(e.target.value as "all" | IdeaPriority)
              }
              aria-label="Filter by priority"
              className="rounded-[9px] border border-hairline bg-surface pl-3 pr-2 py-1.5 text-[12px] font-medium text-ink-primary focus:border-accent focus:outline-none cursor-pointer"
            >
              <option value="all">All priorities</option>
              {IDEA_PRIORITY_LIST.map((p) => (
                <option key={p} value={p}>
                  {IDEA_PRIORITY_META[p].label} priority
                </option>
              ))}
            </select>

            <select
              value={ideaSourceFilter}
              onChange={(e) =>
                setIdeaSourceFilter(e.target.value as "all" | SourceType)
              }
              aria-label="Filter by source"
              className="rounded-[9px] border border-hairline bg-surface pl-3 pr-2 py-1.5 text-[12px] font-medium text-ink-primary focus:border-accent focus:outline-none cursor-pointer"
            >
              <option value="all">All sources</option>
              <option value="youtube">Videos</option>
              <option value="blog">Blogs</option>
              <option value="linkedin">LinkedIn</option>
              <option value="x">X</option>
              <option value="other">Other Links</option>
            </select>
          </div>
        ) : (
          <div className="text-[12.5px] text-ink-tertiary">
            Click cover to open directly · Click footer for notes &amp; Idea Panel
          </div>
        )}

        {/* Right: Grid/List View Switcher */}
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setTimeBudget("all");
                setIdeaStatusFilter("all");
                setIdeaPriorityFilter("all");
                setIdeaSourceFilter("all");
              }}
              className="text-[12px] font-medium text-accent hover:underline"
            >
              Clear filters
            </button>
          )}
          <div
            className="hidden sm:inline-flex shrink-0 items-center rounded-[9px] bg-muted p-0.5 border border-hairline"
            role="group"
            aria-label="View layout"
          >
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Visual card grid"
              aria-pressed={viewMode === "grid"}
              className={cn(
                "pressable rounded-[7px] p-1.5",
                viewMode === "grid"
                  ? "bg-surface text-ink-primary shadow-sm"
                  : "text-ink-tertiary hover:text-ink-primary"
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-label="Compact list view"
              aria-pressed={viewMode === "list"}
              className={cn(
                "pressable rounded-[7px] p-1.5",
                viewMode === "list"
                  ? "bg-surface text-ink-primary shadow-sm"
                  : "text-ink-tertiary hover:text-ink-primary"
              )}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Cards Grid or Compact List */}
      {visibleItems.length > 0 ? (
        <div
          className={cn(
            "mt-6",
            viewMode === "grid"
              ? "grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
              : "flex flex-col gap-2.5"
          )}
        >
          {visibleItems.map((item, idx) => (
            <MediaCard
              key={item.id}
              item={item}
              variant={viewMode}
              selected={keyboardNavActive && idx === selectedIdx}
              onOpenPanel={() => {
                setSelectedIdx(idx);
                openIdeaPanel(item.id);
              }}
              onToggleIdea={() => toggleIdea(item.id)}
              onDelete={() => deleteItemWithUndo(item.id)}
            />
          ))}
        </div>
      ) : (
        <div className="mt-12 flex flex-col items-center justify-center rounded-[16px] border border-dashed border-border-strong bg-surface/50 px-6 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-ink-tertiary">
            <InboxIcon className="h-5 w-5" />
          </div>
          <h2 className="mt-4 font-serif text-[22px] font-medium text-ink-primary">
            All clear here
          </h2>
          <p className="mt-1.5 max-w-sm text-[13.5px] text-ink-secondary">
            No saved links match this view yet. Paste any URL to add one, clear active filters, or restore the demo library.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setTimeBudget("all");
                  setIdeaStatusFilter("all");
                  setIdeaPriorityFilter("all");
                  setIdeaSourceFilter("all");
                }}
                className="pressable rounded-[9px] border border-hairline bg-surface px-3.5 py-2 text-[12.5px] font-medium text-ink-primary hover:bg-surface-hover"
              >
                Clear filters
              </button>
            )}
            <button
              type="button"
              onClick={() => setCaptureOpen(true)}
              className="pressable inline-flex items-center gap-1.5 rounded-[9px] bg-accent px-3.5 py-2 text-[12.5px] font-semibold text-white hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Link
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveCollectionId(null);
                setActiveTag(null);
                resetDemoData();
              }}
              className="pressable inline-flex items-center gap-1.5 rounded-[9px] px-3 py-2 text-[12.5px] text-ink-tertiary hover:text-ink-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo
            </button>
          </div>
        </div>
      )}

      {/* Subtle Bottom Keyboard Hints */}
      <div className="mt-10 hidden lg:flex items-center justify-center gap-5 text-[11.5px] text-ink-tertiary">
        {[
          { k: "J / K", l: "Move" },
          { k: "Enter", l: "Idea Panel" },
          { k: "O", l: "Open Link" },
          { k: "I", l: "Toggle Idea" },
          { k: "D", l: "Done & Delete" },
          { k: "N", l: "Save Link" },
          { k: "?", l: "Shortcuts" },
        ].map((hint) => (
          <span key={hint.k} className="inline-flex items-center gap-1.5">
            <kbd className="rounded-[5px] border border-hairline bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary tabular">
              {hint.k}
            </kbd>
            <span>{hint.l}</span>
          </span>
        ))}
      </div>

      {exportOpen && (
        <ExportIdeasModal
          ideas={visibleItems}
          onClose={() => setExportOpen(false)}
        />
      )}
    </div>
  );
}
