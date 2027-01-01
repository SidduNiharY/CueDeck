"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  LayoutGrid,
  List,
  Plus,
  Search,
  Sparkles,
  Snowflake,
  Inbox as InboxIcon,
  RotateCcw,
} from "lucide-react";
import { useCueDeck } from "@/lib/store";
import type { MediaItem, SourceType, TimeBudgetFilter } from "@/lib/types";
import { cn, matchesTimeBudget } from "@/lib/utils";
import { MediaCard } from "./MediaCard";
import { PlatformGlyph } from "./BrandMarks";

const TIME_BUDGETS: { id: TimeBudgetFilter; label: string; hint: string }[] = [
  { id: "all", label: "All", hint: "" },
  { id: "quick", label: "Quick", hint: "<3m" },
  { id: "break", label: "Break", hint: "5–10m" },
  { id: "deep", label: "Deep Dive", hint: "20m+" },
];

const PLATFORM_CHIPS: { id: SourceType | "all"; label: string }[] = [
  { id: "all", label: "All Sources" },
  { id: "youtube", label: "YouTube" },
  { id: "youtube_short", label: "Shorts" },
  { id: "blog", label: "Blogs" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "x", label: "X Threads" },
];

export function FeedView() {
  const {
    items,
    highlights,
    collections,
    activeSection,
    activeCollectionId,
    activeTag,
    timeBudget,
    setTimeBudget,
    platformFilter,
    setPlatformFilter,
    viewMode,
    setViewMode,
    openItem,
    setItemStatus,
    setCaptureOpen,
    setCommandOpen,
    resetDemoData,
    setActiveCollectionId,
    setActiveTag,
  } = useCueDeck();

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [keyboardNavActive, setKeyboardNavActive] = useState(false);

  // Scoped base items for active section / collection / tag
  const baseItems = useMemo(() => {
    if (activeCollectionId) {
      return items.filter((i) => i.collectionIds.includes(activeCollectionId));
    }
    if (activeTag) {
      return items.filter((i) => i.tags.includes(activeTag));
    }
    return items.filter((i) => i.status === activeSection);
  }, [items, activeSection, activeCollectionId, activeTag]);

  // Counts per time budget pill (across platform-filtered base items)
  const budgetCounts = useMemo(() => {
    const byPlatform =
      platformFilter === "all"
        ? baseItems
        : baseItems.filter((i) => i.sourceType === platformFilter);
    return {
      all: byPlatform.length,
      quick: byPlatform.filter((i) => matchesTimeBudget(i, "quick")).length,
      break: byPlatform.filter((i) => matchesTimeBudget(i, "break")).length,
      deep: byPlatform.filter((i) => matchesTimeBudget(i, "deep")).length,
    };
  }, [baseItems, platformFilter]);

  // Final filtered list
  const visibleItems = useMemo<MediaItem[]>(() => {
    return baseItems.filter((item) => {
      if (platformFilter !== "all" && item.sourceType !== platformFilter) {
        return false;
      }
      return matchesTimeBudget(item, timeBudget);
    });
  }, [baseItems, platformFilter, timeBudget]);

  // Highlights count per item
  const highlightCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of highlights) {
      map.set(h.itemId, (map.get(h.itemId) ?? 0) + 1);
    }
    return map;
  }, [highlights]);

  // Reset cursor when list changes
  useEffect(() => {
    setSelectedIdx(0);
  }, [activeSection, activeCollectionId, activeTag, timeBudget, platformFilter]);

  // Zero-animation J/K/Enter/Q/E/S triage keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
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
        if (item) openItem(item.id);
      } else if (e.key === "q" || e.key === "Q") {
        const item = visibleItems[selectedIdx];
        if (item) {
          setItemStatus(item.id, item.status === "queued" ? "inbox" : "queued");
        }
      } else if (e.key === "e" || e.key === "E") {
        const item = visibleItems[selectedIdx];
        if (item && item.status !== "archived") {
          setItemStatus(item.id, "archived");
        }
      } else if (e.key === "s" || e.key === "S") {
        const item = visibleItems[selectedIdx];
        if (item) {
          const d = new Date();
          d.setDate(d.getDate() + 1);
          d.setHours(9, 0, 0, 0);
          setItemStatus(item.id, "snoozed", d.toISOString());
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visibleItems, selectedIdx, keyboardNavActive, openItem, setItemStatus]);

  const activeCollection = activeCollectionId
    ? collections.find((c) => c.id === activeCollectionId)
    : undefined;

  const meta = activeCollection
    ? {
        title: activeCollection.name,
        subtitle: "Curated collection synced across all devices.",
      }
    : activeTag
    ? {
        title: `#${activeTag}`,
        subtitle: "Filtered by topic tag across your entire library.",
      }
    : {
        inbox: {
          title: "Inbox",
          subtitle:
            "Quietly enriched with archived covers, transcripts, and Reader mode.",
        },
        queued: {
          title: "Up Next Queue",
          subtitle: "Your intentional watch and read list — zero algorithmic noise.",
        },
        archived: {
          title: "Archive",
          subtitle: "Finished talks, essays, and threads preserved forever.",
        },
        snoozed: {
          title: "Snoozed",
          subtitle: "Resurfaces calmly when you have focus again.",
        },
        cold: {
          title: "Cold Storage",
          subtitle: "Auto-faded after 60 days untouched to keep your inbox crisp.",
        },
        vault: {
          title: "Highlights Vault",
          subtitle: "",
        },
      }[activeSection];

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-7 lg:px-10 py-6 sm:py-8">
      {/* Editorial View Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-serif text-[30px] sm:text-[34px] font-medium leading-[1.1] tracking-[-0.028em] text-ink-primary">
              {meta.title}
            </h1>
            <span className="mt-1 inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 font-mono text-[11.5px] font-medium text-ink-secondary tabular">
              {visibleItems.length}
            </span>
          </div>
          <p className="mt-1.5 text-[13.5px] text-ink-secondary max-w-xl">
            {meta.subtitle}
          </p>
        </div>

        {/* Desktop quick utility buttons */}
        <div className="hidden md:flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="pressable inline-flex items-center gap-2.5 rounded-[10px] border border-hairline bg-surface px-3 py-2 text-[12.5px] text-ink-secondary hover:border-border-strong hover:text-ink-primary"
          >
            <Search className="h-3.5 w-3.5 text-ink-tertiary" />
            <span>Search library & transcripts…</span>
            <kbd className="rounded-[5px] bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-ink-tertiary tabular">
              ⌘K
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => setCaptureOpen(true)}
            className="pressable inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3.5 py-2 text-[13px] font-medium text-white shadow-sm hover:bg-accent-hover"
          >
            <Plus className="h-4 w-4" />
            Capture
          </button>
        </div>
      </header>

      {/* Cold storage notice banner */}
      {activeSection === "cold" && !activeCollectionId && !activeTag && (
        <div className="mt-5 flex items-center gap-3 rounded-[12px] border border-hairline bg-surface px-4 py-3 text-[13px] text-ink-secondary">
          <Snowflake className="h-4 w-4 shrink-0 text-ink-tertiary" />
          <span>
            Items untouched for 60 days fade gracefully here instead of cluttering your Inbox. Restore any item with one click.
          </span>
        </div>
      )}

      {/* Time-Budget Smart Queue Bar + View Switcher */}
      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Segmented Time-Budget Control */}
        <div
          role="tablist"
          aria-label="Filter by available time"
          className="inline-flex w-full sm:w-auto overflow-x-auto no-scrollbar items-center gap-0.5 rounded-[11px] bg-muted p-1 border border-hairline"
        >
          {TIME_BUDGETS.map((tab) => {
            const active = timeBudget === tab.id;
            const count = budgetCounts[tab.id];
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
                    layoutId="time-budget-active-pill"
                    transition={{ type: "spring", duration: 0.28, bounce: 0.08 }}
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
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Platform Filter Chips + Grid/List Toggle */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 pr-6 sm:pr-0 max-sm:[mask-image:linear-gradient(to_right,black_88%,transparent)]">
            {PLATFORM_CHIPS.map((chip) => {
              const active = platformFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setPlatformFilter(chip.id)}
                  className={cn(
                    "pressable inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium",
                    active
                      ? "border-ink-primary bg-ink-primary text-canvas"
                      : "border-hairline bg-surface text-ink-secondary hover:border-border-strong hover:text-ink-primary"
                  )}
                >
                  {chip.id !== "all" && (
                    <PlatformGlyph sourceType={chip.id} />
                  )}
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div
            className="hidden sm:inline-flex shrink-0 items-center rounded-[9px] bg-muted p-0.5 border border-hairline"
            role="group"
            aria-label="View layout"
          >
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-label="Editorial grid view"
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

      {/* Active filter hint strip */}
      {(activeCollectionId || activeTag || timeBudget !== "all" || platformFilter !== "all") && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[12px] text-ink-secondary">
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          <span>Showing filtered view</span>
          <button
            type="button"
            onClick={() => {
              setTimeBudget("all");
              setPlatformFilter("all");
              setActiveCollectionId(null);
              setActiveTag(null);
            }}
            className="font-medium text-accent hover:underline"
          >
            Clear filters
          </button>
        </div>
      )}

      {/* Feed Cards Grid or Compact List */}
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
              highlightsCount={highlightCounts.get(item.id) ?? 0}
              onOpen={() => {
                setSelectedIdx(idx);
                openItem(item.id);
              }}
              onQueueToggle={() =>
                setItemStatus(
                  item.id,
                  item.status === "queued" ? "inbox" : "queued"
                )
              }
              onArchive={() => setItemStatus(item.id, "archived")}
              onRestore={() => setItemStatus(item.id, "inbox")}
              onSnooze={(iso) => setItemStatus(item.id, "snoozed", iso)}
            />
          ))}
        </div>
      ) : (
        /* Restrained Editorial Empty State */
        <div className="mt-12 flex flex-col items-center justify-center rounded-[16px] border border-dashed border-border-strong bg-surface/50 px-6 py-16 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-ink-tertiary">
            <InboxIcon className="h-5 w-5" />
          </div>
          <h2 className="mt-4 font-serif text-[22px] font-medium text-ink-primary">
            Quiet and clear here
          </h2>
          <p className="mt-1.5 max-w-sm text-[13.5px] text-ink-secondary">
            No items match this time budget or source filter right now. Clear filters, capture a fresh link, or restore the sample studio library.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setTimeBudget("all");
                setPlatformFilter("all");
              }}
              className="pressable rounded-[9px] border border-hairline bg-surface px-3.5 py-2 text-[12.5px] font-medium text-ink-primary hover:bg-surface-hover"
            >
              Show all items
            </button>
            <button
              type="button"
              onClick={() => setCaptureOpen(true)}
              className="pressable inline-flex items-center gap-1.5 rounded-[9px] bg-accent px-3.5 py-2 text-[12.5px] font-medium text-white hover:bg-accent-hover"
            >
              <Plus className="h-3.5 w-3.5" />
              Capture link
            </button>
            <button
              type="button"
              onClick={resetDemoData}
              className="pressable inline-flex items-center gap-1.5 rounded-[9px] px-3 py-2 text-[12.5px] text-ink-tertiary hover:text-ink-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset demo
            </button>
          </div>
        </div>
      )}

      {/* Subtle Bottom Keyboard Hint Bar (desktop only) */}
      <div className="mt-10 hidden lg:flex items-center justify-center gap-5 text-[11.5px] text-ink-tertiary">
        {[
          { k: "J / K", l: "Move" },
          { k: "Enter", l: "Open" },
          { k: "Q", l: "Queue" },
          { k: "E", l: "Archive" },
          { k: "S", l: "Snooze" },
          { k: "N", l: "Capture" },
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
    </div>
  );
}
