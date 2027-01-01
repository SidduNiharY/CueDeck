"use client";

import React, { useEffect, useState } from "react";
import {
  Archive,
  Bookmark,
  Clock,
  FolderPlus,
  Hash,
  Highlighter,
  Inbox,
  Keyboard,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Snowflake,
  Sun,
  User,
  X,
} from "lucide-react";
import { useCueDeck } from "@/lib/store";
import type { SidebarSection } from "@/lib/types";
import { cn, getInitials } from "@/lib/utils";
import { CueDeckMark } from "./BrandMarks";
import { FeedView } from "./FeedView";
import { HighlightsVault } from "./HighlightsVault";
import { ReaderView } from "./ReaderView";
import { YouTubeStudio } from "./YouTubeStudio";
import { CommandPalette } from "./CommandPalette";
import { QuickCaptureModal } from "./QuickCaptureModal";
import { ShortcutsModal } from "./ShortcutsModal";
import { AuthModal } from "./AuthModal";
import { ToastStack } from "./ToastStack";

const NAV_ITEMS: {
  id: SidebarSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "queued", label: "Queue", icon: Bookmark },
  { id: "snoozed", label: "Snoozed", icon: Clock },
  { id: "archived", label: "Archive", icon: Archive },
  { id: "cold", label: "Cold Storage", icon: Snowflake },
  { id: "vault", label: "Highlights Vault", icon: Highlighter },
];

export function AppShell() {
  const {
    theme,
    toggleTheme,
    user,
    connectionState,
    toggleDemoMode,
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
    activeItemId,
    activeItemSeekSec,
    addCollection,
    setCommandOpen,
    setCaptureOpen,
    setShortcutsOpen,
    setAuthOpen,
    isCommandOpen,
    isCaptureOpen,
    isShortcutsOpen,
    isAuthOpen,
  } = useCueDeck();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newColOpen, setNewColOpen] = useState(false);
  const [newColName, setNewColName] = useState("");

  const activeItem = activeItemId
    ? items.find((i) => i.id === activeItemId) ?? null
    : null;

  // Global keyboard shortcuts (Cmd/Ctrl+K, N, T, H, ?)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen(!isCommandOpen);
        return;
      }

      // Skip single-key shortcuts when typing inside inputs or modals are open
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (inInput || e.metaKey || e.ctrlKey || e.altKey) return;
      if (activeItem || isCommandOpen || isCaptureOpen || isAuthOpen) return;

      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setCaptureOpen(true);
      } else if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        toggleTheme();
      } else if (e.key === "h" || e.key === "H") {
        e.preventDefault();
        setActiveSection("vault");
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(!isShortcutsOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    activeItem,
    isCommandOpen,
    isCaptureOpen,
    isShortcutsOpen,
    isAuthOpen,
    setCommandOpen,
    setCaptureOpen,
    setShortcutsOpen,
    setActiveSection,
    toggleTheme,
  ]);

  const counts: Record<SidebarSection, number> = {
    inbox: items.filter((i) => i.status === "inbox").length,
    queued: items.filter((i) => i.status === "queued").length,
    snoozed: items.filter((i) => i.status === "snoozed").length,
    archived: items.filter((i) => i.status === "archived").length,
    cold: items.filter((i) => i.status === "cold").length,
    vault: highlights.length,
  };

  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    addCollection(newColName);
    setNewColName("");
    setNewColOpen(false);
  };

  const statusColor =
    connectionState === "live"
      ? "var(--status-live)"
      : connectionState === "connecting"
      ? "var(--status-pending)"
      : "var(--status-demo)";

  const renderSidebarContent = (isMobileDrawer = false) => {
    const narrow = collapsed && !isMobileDrawer;

    return (
      <div className="flex h-full flex-col">
        {/* Brand Row */}
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b border-hairline",
            narrow ? "justify-center px-2" : "justify-between px-4"
          )}
        >
          <button
            type="button"
            onClick={() => {
              setActiveSection("inbox");
              setMobileMenuOpen(false);
            }}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <CueDeckMark />
            {!narrow && (
              <span className="font-sans text-[15px] font-semibold tracking-[-0.025em] text-ink-primary">
                CueDeck
              </span>
            )}
          </button>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            !narrow && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="pressable rounded-[7px] p-1 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )
          )}
        </div>

        {/* Expand toggle when collapsed */}
        {narrow && (
          <div className="flex justify-center pt-2.5">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="pressable rounded-[8px] p-2 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Quick Capture CTA */}
        <div className={cn("pt-3.5", narrow ? "px-2.5" : "px-3.5")}>
          <button
            type="button"
            onClick={() => {
              setCaptureOpen(true);
              setMobileMenuOpen(false);
            }}
            title="Quick Capture (N)"
            className={cn(
              "pressable flex w-full items-center justify-center gap-2 rounded-[10px] bg-accent text-white shadow-sm hover:bg-accent-hover",
              narrow ? "h-9 w-9 mx-auto p-0" : "px-3 py-2 text-[13px] font-semibold"
            )}
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!narrow && (
              <>
                <span className="flex-1 text-left">Quick Capture</span>
                <kbd className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">
                  N
                </kbd>
              </>
            )}
          </button>
        </div>

        {/* Primary Library Navigation */}
        <nav
          aria-label="Library navigation"
          className="flex-1 overflow-y-auto quiet-scroll px-2.5 py-4 space-y-6"
        >
          <div className="space-y-0.5">
            {NAV_ITEMS.map((nav) => {
              const Icon = nav.icon;
              const active =
                activeSection === nav.id &&
                !activeCollectionId &&
                !activeTag;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(nav.id);
                    setMobileMenuOpen(false);
                  }}
                  title={narrow ? `${nav.label} (${counts[nav.id]})` : undefined}
                  className={cn(
                    "pressable flex w-full items-center rounded-[9px] text-[13px] font-medium transition-colors",
                    narrow
                      ? "justify-center p-2"
                      : "justify-between px-2.5 py-1.5",
                    active
                      ? "bg-accent-soft text-accent"
                      : "text-ink-secondary hover:bg-muted/70 hover:text-ink-primary"
                  )}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-accent" : "text-ink-tertiary"
                      )}
                    />
                    {!narrow && <span className="truncate">{nav.label}</span>}
                  </span>
                  {!narrow && (
                    <span
                      className={cn(
                        "font-mono text-[11px] tabular",
                        active ? "text-accent font-semibold" : "text-ink-tertiary"
                      )}
                    >
                      {counts[nav.id]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Collections */}
          {!narrow && (
            <div>
              <div className="flex items-center justify-between px-2.5 mb-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                  Collections
                </span>
                <button
                  type="button"
                  onClick={() => setNewColOpen((v) => !v)}
                  aria-label="New collection"
                  title="New collection"
                  className="rounded p-0.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                </button>
              </div>

              {newColOpen && (
                <form onSubmit={handleCreateCollection} className="px-2 mb-2">
                  <input
                    type="text"
                    autoFocus
                    value={newColName}
                    onChange={(e) => setNewColName(e.target.value)}
                    placeholder="Collection name…"
                    className="w-full rounded-[8px] border border-accent bg-surface px-2.5 py-1 text-[12.5px] focus:outline-none"
                  />
                </form>
              )}

              <div className="space-y-0.5">
                {collections.map((col) => {
                  const active = activeCollectionId === col.id;
                  const colCount = items.filter((i) =>
                    i.collectionIds.includes(col.id)
                  ).length;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => {
                        setActiveCollectionId(col.id);
                        setMobileMenuOpen(false);
                      }}
                      className={cn(
                        "pressable flex w-full items-center justify-between rounded-[9px] px-2.5 py-1.5 text-[12.5px]",
                        active
                          ? "bg-surface text-ink-primary font-medium shadow-card"
                          : "text-ink-secondary hover:bg-muted/70 hover:text-ink-primary"
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: col.color }}
                        />
                        <span className="truncate">{col.name}</span>
                      </span>
                      <span className="font-mono text-[10.5px] text-ink-tertiary tabular">
                        {colCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tags */}
          {!narrow && allTags.length > 0 && (
            <div>
              <span className="block px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                Tags
              </span>
              <div className="flex flex-wrap gap-1.5 px-2">
                {allTags.slice(0, 10).map((tag) => {
                  const active = activeTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        setActiveTag(active ? null : tag);
                        setMobileMenuOpen(false);
                      }}
                      className={cn(
                        "pressable inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 font-mono text-[10.5px]",
                        active
                          ? "border-accent bg-accent-soft text-accent font-medium"
                          : "border-hairline bg-surface/70 text-ink-secondary hover:border-border-strong hover:text-ink-primary"
                      )}
                    >
                      <Hash className="h-2.5 w-2.5 opacity-60" />
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </nav>

        {/* Bottom Studio Controls */}
        <div
          className={cn(
            "border-t border-hairline p-2.5 space-y-2 shrink-0",
            narrow && "flex flex-col items-center"
          )}
        >
          {/* Sync Status Pill */}
          {!narrow && (
            <button
              type="button"
              onClick={toggleDemoMode}
              title="Click to toggle Live API probe / local Demo Mode"
              className="pressable flex w-full items-center justify-between rounded-[9px] border border-hairline bg-surface px-2.5 py-1.5 text-[11.5px] hover:border-border-strong"
            >
              <span className="flex items-center gap-2 text-ink-secondary">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: statusColor }}
                />
                {connectionState === "live"
                  ? "Live Sync Connected"
                  : connectionState === "connecting"
                  ? "Connecting…"
                  : "Demo Studio · Local"}
              </span>
              <span className="font-mono text-[10px] text-ink-tertiary">
                {connectionState === "live" ? "WS" : "local"}
              </span>
            </button>
          )}

          {/* Utility Row: Theme + Shortcuts + Account */}
          <div
            className={cn(
              "flex items-center",
              narrow ? "flex-col gap-1.5" : "justify-between gap-1"
            )}
          >
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className={cn(
                "pressable flex items-center gap-2 rounded-[9px] hover:bg-muted/80",
                narrow ? "p-1.5" : "flex-1 min-w-0 px-1.5 py-1"
              )}
              title="Account & sync settings"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-primary text-[11px] font-semibold text-canvas">
                {user ? getInitials(user.displayName) : <User className="h-3.5 w-3.5" />}
              </span>
              {!narrow && (
                <div className="min-w-0 text-left">
                  <p className="truncate text-[12px] font-semibold text-ink-primary leading-tight">
                    {user.displayName}
                  </p>
                  <p className="truncate text-[10.5px] text-ink-tertiary leading-tight">
                    {user.mode === "live" ? "Synced account" : "Demo workspace"}
                  </p>
                </div>
              )}
            </button>

            <div className={cn("flex items-center gap-0.5", narrow && "flex-col")}>
              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                aria-label="Keyboard shortcuts"
                title="Keyboard shortcuts (?)"
                className="pressable rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
              >
                <Keyboard className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${theme === "light" ? "Obsidian Ink dark" : "Warm Paper light"} theme`}
                title={`Toggle theme (${theme === "light" ? "Dark" : "Light"}) · T`}
                className="pressable rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
              >
                {theme === "light" ? (
                  <Moon className="h-4 w-4" />
                ) : (
                  <Sun className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen w-full bg-canvas text-ink-primary">
      {/* Desktop Collapsible Rail Sidebar */}
      <aside
        className={cn(
          "hidden md:flex shrink-0 flex-col border-r border-hairline bg-sidebar sticky top-0 h-screen transition-[width] duration-200 ease-out",
          collapsed ? "w-[64px]" : "w-[248px]"
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden bg-black/45 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            style={{
              animation: "drawerSlide 220ms cubic-bezier(0.32, 0.72, 0, 1)",
            }}
            className="h-full w-[276px] bg-sidebar shadow-floating"
          >
            <style jsx>{`
              @keyframes drawerSlide {
                from {
                  transform: translateX(-100%);
                }
                to {
                  transform: translateX(0);
                }
              }
            `}</style>
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Stage */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Mobile Top Header */}
        <header className="sticky top-0 z-30 flex md:hidden h-14 items-center justify-between gap-2 border-b border-hairline bg-canvas/95 px-4 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="pressable rounded-[8px] p-1.5 text-ink-primary hover:bg-muted"
            >
              <Menu className="h-5 w-5" />
            </button>
            <CueDeckMark className="h-5 w-5" />
            <span className="font-sans text-[14.5px] font-semibold tracking-[-0.02em]">
              CueDeck
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Search library"
              className="pressable rounded-[8px] p-2 text-ink-secondary hover:bg-muted"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="pressable rounded-[8px] p-2 text-ink-secondary hover:bg-muted"
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setCaptureOpen(true)}
              aria-label="Quick capture"
              className="pressable flex h-8 w-8 items-center justify-center rounded-[9px] bg-accent text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0">
          {activeSection === "vault" && !activeCollectionId && !activeTag ? (
            <HighlightsVault />
          ) : (
            <FeedView />
          )}
        </main>
      </div>

      {/* Focused Full-Screen Overlays: Distraction-Free YouTube Studio or Reader */}
      {activeItem &&
        (activeItem.sourceType === "youtube" ||
        activeItem.sourceType === "youtube_short" ? (
          <YouTubeStudio
            key={activeItem.id}
            item={activeItem}
            initialSeekSec={activeItemSeekSec}
          />
        ) : (
          <ReaderView key={activeItem.id} item={activeItem} />
        ))}

      {/* Global Dialogs & Feedback */}
      <CommandPalette />
      <QuickCaptureModal />
      <ShortcutsModal />
      <AuthModal />
      <ToastStack />
    </div>
  );
}
