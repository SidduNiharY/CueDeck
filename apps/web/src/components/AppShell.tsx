"use client";

import React, { useEffect, useState } from "react";
import {
  BookOpen,
  FolderPlus,
  Globe,
  Hash,
  Keyboard,
  Lightbulb,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sun,
  User,
  X,
} from "lucide-react";
import { useCueDeck } from "@/lib/store";
import type { ContentSection } from "@/lib/types";
import { cn, getInitials, matchesSection } from "@/lib/utils";
import { CueDeckMark } from "./BrandMarks";
import { DeckView } from "./DeckView";
import { IdeaPanel } from "./IdeaPanel";
import { CommandPalette } from "./CommandPalette";
import { QuickCaptureModal } from "./QuickCaptureModal";
import { ShortcutsModal } from "./ShortcutsModal";
import { AuthModal } from "./AuthModal";
import { ToastStack } from "./ToastStack";

function XIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={cn("h-4 w-4 fill-current", className)}
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function LinkedInIcon({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-4 w-4 items-center justify-center font-sans text-[12px] font-bold leading-none tracking-tight",
        className
      )}
    >
      in
    </span>
  );
}

const SECTION_NAV: {
  id: ContentSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "videos", label: "Videos", icon: Play },
  { id: "blogs", label: "Blogs", icon: BookOpen },
  { id: "linkedin", label: "LinkedIn", icon: LinkedInIcon },
  { id: "x", label: "X", icon: XIcon },
  { id: "other", label: "Other Links", icon: Globe },
];

export function AppShell() {
  const {
    theme,
    toggleTheme,
    user,
    connectionState,
    toggleDemoMode,
    items,
    collections,
    allTags,
    activeSection,
    setActiveSection,
    activeCollectionId,
    setActiveCollectionId,
    activeTag,
    setActiveTag,
    activePanelItemId,
    addCollection,
    resetDemoData,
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

  const activePanelItem = activePanelItemId
    ? items.find((i) => i.id === activePanelItemId) ?? null
    : null;

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen(!isCommandOpen);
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
      if (activePanelItem || isCommandOpen || isCaptureOpen || isAuthOpen) {
        return;
      }

      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setCaptureOpen(true);
      } else if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        toggleTheme();
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(!isShortcutsOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    activePanelItem,
    isCommandOpen,
    isCaptureOpen,
    isShortcutsOpen,
    isAuthOpen,
    setCommandOpen,
    setCaptureOpen,
    setShortcutsOpen,
    toggleTheme,
  ]);

  const sectionCounts: Record<ContentSection, number> = {
    videos: items.filter((i) => matchesSection(i, "videos")).length,
    blogs: items.filter((i) => matchesSection(i, "blogs")).length,
    linkedin: items.filter((i) => matchesSection(i, "linkedin")).length,
    x: items.filter((i) => matchesSection(i, "x")).length,
    other: items.filter((i) => matchesSection(i, "other")).length,
    ideas: items.filter((i) => matchesSection(i, "ideas")).length,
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
        {/* Brand Header */}
        <div
          className={cn(
            "flex h-14 shrink-0 items-center border-b border-hairline",
            narrow ? "justify-center px-2" : "justify-between px-4"
          )}
        >
          <button
            type="button"
            onClick={() => {
              setActiveSection("videos");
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
            title="Save Link (N)"
            className={cn(
              "pressable flex w-full items-center justify-center gap-2 rounded-[10px] bg-accent text-white shadow-sm hover:bg-accent-hover",
              narrow ? "h-9 w-9 mx-auto p-0" : "px-3 py-2 text-[13px] font-semibold"
            )}
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!narrow && (
              <>
                <span className="flex-1 text-left">Save Link</span>
                <kbd className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">
                  N
                </kbd>
              </>
            )}
          </button>
        </div>

        {/* Dedicated Sections Navigation */}
        <nav
          aria-label="Sections navigation"
          className="flex-1 overflow-y-auto quiet-scroll px-2.5 py-4 space-y-6"
        >
          {/* Sections */}
          <div>
            {!narrow && (
              <span className="block px-2.5 mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                Sections
              </span>
            )}
            <div className="space-y-0.5">
              {SECTION_NAV.map((nav) => {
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
                    title={
                      narrow ? `${nav.label} (${sectionCounts[nav.id]})` : undefined
                    }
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
                        {sectionCounts[nav.id]}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Workspace: Ideas to Build */}
          <div>
            {!narrow && (
              <span className="block px-2.5 mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                Workspace
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveSection("ideas");
                setMobileMenuOpen(false);
              }}
              title={
                narrow ? `Ideas to Build (${sectionCounts.ideas})` : undefined
              }
              className={cn(
                "pressable flex w-full items-center rounded-[9px] text-[13px] font-medium transition-colors",
                narrow
                  ? "justify-center p-2"
                  : "justify-between px-2.5 py-1.5",
                activeSection === "ideas" && !activeCollectionId && !activeTag
                  ? "bg-accent-soft text-accent"
                  : "text-ink-secondary hover:bg-muted/70 hover:text-ink-primary"
              )}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Lightbulb
                  className={cn(
                    "h-4 w-4 shrink-0",
                    activeSection === "ideas" &&
                      !activeCollectionId &&
                      !activeTag
                      ? "text-accent fill-current"
                      : "text-ink-tertiary"
                  )}
                />
                {!narrow && <span className="truncate">Ideas to Build</span>}
              </span>
              {!narrow && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-px font-mono text-[10.5px] tabular",
                    activeSection === "ideas" &&
                      !activeCollectionId &&
                      !activeTag
                      ? "bg-accent/15 text-accent font-semibold"
                      : "bg-surface/80 text-ink-secondary"
                  )}
                >
                  {sectionCounts.ideas}
                </span>
              )}
            </button>
          </div>

          {/* Projects (custom folders) */}
          {!narrow && (
            <div>
              <div className="flex items-center justify-between px-2.5 mb-1.5">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                  Projects
                </span>
                <button
                  type="button"
                  onClick={() => setNewColOpen((v) => !v)}
                  aria-label="New project"
                  title="New project"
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
                    placeholder="Project name…"
                    className="w-full rounded-[8px] border border-accent bg-surface px-2.5 py-1 text-[12.5px] focus:outline-none"
                  />
                </form>
              )}

              <div className="space-y-0.5">
                {collections.map((col) => {
                  const active = activeCollectionId === col.id;
                  const count = items.filter((i) =>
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
                        {count}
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
              <span className="block px-2.5 mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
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
          {!narrow && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleDemoMode}
                title="Toggle Live API probe / local Demo Mode"
                className="pressable flex flex-1 min-w-0 items-center justify-between rounded-[9px] border border-hairline bg-surface px-2.5 py-1.5 text-[11px] hover:border-border-strong"
              >
                <span className="flex items-center gap-1.5 truncate text-ink-secondary">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: statusColor }}
                  />
                  {connectionState === "live" ? "Live Sync" : "Local Studio"}
                </span>
                <span className="font-mono text-[10px] text-ink-tertiary">
                  {connectionState === "live" ? "WS" : "local"}
                </span>
              </button>
              <button
                type="button"
                onClick={resetDemoData}
                title="Reset demo items"
                aria-label="Reset demo"
                className="pressable inline-flex shrink-0 items-center gap-1 rounded-[9px] border border-hairline bg-surface px-2 py-1.5 text-[11px] text-ink-tertiary hover:text-ink-primary hover:border-border-strong"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>
          )}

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
                {user ? (
                  getInitials(user.displayName)
                ) : (
                  <User className="h-3.5 w-3.5" />
                )}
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
                aria-label={`Switch to ${
                  theme === "light" ? "Obsidian Ink dark" : "Warm Paper light"
                } theme`}
                title="Toggle theme (T)"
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
      {/* Desktop Collapsible Rail */}
      <aside
        className={cn(
          "hidden md:flex shrink-0 flex-col border-r border-hairline bg-sidebar sticky top-0 h-screen transition-[width] duration-200 ease-out",
          collapsed ? "w-[64px]" : "w-[248px]"
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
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

      {/* Main Stage */}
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
              aria-label="Save Link"
              className="pressable flex h-8 w-8 items-center justify-center rounded-[9px] bg-accent text-white"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0">
          <DeckView />
        </main>
      </div>

      {/* Lightweight Slide-Over Idea Panel */}
      {activePanelItem && <IdeaPanel item={activePanelItem} />}

      {/* Global Dialogs */}
      <CommandPalette />
      <QuickCaptureModal />
      <ShortcutsModal />
      <AuthModal />
      <ToastStack />
    </div>
  );
}
