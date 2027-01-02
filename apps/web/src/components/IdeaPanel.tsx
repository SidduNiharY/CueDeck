"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  GitBranch,
  Lightbulb,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useCueDeck } from "@/lib/store";
import type { IdeaPriority, IdeaStatus, MediaItem } from "@/lib/types";
import {
  cn,
  formatDuration,
  formatReadTime,
  getOpenInLabel,
  IDEA_PRIORITY_LIST,
  IDEA_PRIORITY_META,
  IDEA_STATUS_LIST,
  IDEA_STATUS_META,
  safeExternalUrl,
} from "@/lib/utils";
import { PlatformBadge } from "./BrandMarks";
import { CoverArtwork } from "./CoverArtwork";

/**
 * Lightweight right-hand slide-over Idea Panel.
 * Zero platform mimicking — only CueDeck's own notes, status, checklist,
 * repo link, projects/tags, and a collapsed plain-text excerpt backup.
 */
export function IdeaPanel({ item }: { item: MediaItem }) {
  const {
    closeIdeaPanel,
    updateItem,
    deleteItemWithUndo,
    collections,
    pushToast,
  } = useCueDeck();

  const [newStep, setNewStep] = useState("");
  const [newTag, setNewTag] = useState("");
  const [excerptOpen, setExcerptOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeIdeaPanel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeIdeaPanel]);

  const totalSteps = item.ideaChecklist.length;
  const doneSteps = item.ideaChecklist.filter((s) => s.done).length;
  const progressPct =
    totalSteps > 0 ? Math.round((doneSteps / totalSteps) * 100) : 0;

  const isVideo =
    item.sourceType === "youtube" || item.sourceType === "youtube_short";
  const metaTime = isVideo
    ? item.durationSeconds
      ? formatDuration(item.durationSeconds)
      : null
    : item.readTimeSeconds
    ? formatReadTime(item.readTimeSeconds)
    : null;

  const handleAddStep = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newStep.trim();
    if (!text) return;
    const step = {
      id: `step_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      text,
      done: false,
    };
    updateItem(item.id, {
      isIdea: true,
      ideaChecklist: [...item.ideaChecklist, step],
    });
    setNewStep("");
  };

  const handleToggleStep = (stepId: string) => {
    updateItem(item.id, {
      ideaChecklist: item.ideaChecklist.map((s) =>
        s.id === stepId ? { ...s, done: !s.done } : s
      ),
    });
  };

  const handleDeleteStep = (stepId: string) => {
    updateItem(item.id, {
      ideaChecklist: item.ideaChecklist.filter((s) => s.id !== stepId),
    });
  };

  const handleToggleCollection = (colId: string) => {
    const next = item.collectionIds.includes(colId)
      ? item.collectionIds.filter((c) => c !== colId)
      : [...item.collectionIds, colId];
    updateItem(item.id, { collectionIds: next });
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTag.trim().toLowerCase().replace(/^#/, "");
    if (!clean) return;
    if (!item.tags.includes(clean)) {
      updateItem(item.id, { tags: [...item.tags, clean] });
    }
    setNewTag("");
  };

  const handleRemoveTag = (tag: string) => {
    updateItem(item.id, { tags: item.tags.filter((t) => t !== tag) });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      onClick={closeIdeaPanel}
      role="dialog"
      aria-modal="true"
      aria-label="CueDeck Idea Panel"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        style={{
          animation: "panelSlideIn 210ms cubic-bezier(0.32, 0.72, 0, 1)",
        }}
        className="flex h-full w-full sm:w-[468px] flex-col bg-surface text-ink-primary shadow-floating border-l border-hairline"
      >
        <style jsx>{`
          @keyframes panelSlideIn {
            from {
              transform: translateX(100%);
            }
            to {
              transform: translateX(0);
            }
          }
        `}</style>

        {/* Sticky Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-hairline px-5 bg-surface/95 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <PlatformBadge sourceType={item.sourceType} />
            <span className="truncate font-mono text-[11px] text-ink-tertiary">
              {item.domain}
            </span>
            {metaTime && (
              <span className="hidden sm:inline font-mono text-[11px] text-ink-tertiary tabular">
                · {metaTime}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={closeIdeaPanel}
            aria-label="Close Idea Panel"
            className="pressable rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto quiet-scroll p-5 space-y-6">
          {/* Preview Thumbnail -> Direct External Redirect */}
          <a
            href={safeExternalUrl(item.canonicalUrl)}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative block overflow-hidden rounded-[12px] ring-1 ring-inset ring-hairline"
          >
            <CoverArtwork item={item} aspectClass="aspect-[16/9]" />
            <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
              {getOpenInLabel(item.sourceType)}
              <ArrowUpRight className="h-3 w-3" />
            </span>
          </a>

          {/* Title + Primary External Redirect & Done/Delete CTAs */}
          <div className="space-y-3.5">
            <div>
              <h2 className="font-serif text-[24px] font-medium leading-[1.18] tracking-[-0.022em]">
                {item.title}
              </h2>
              {item.authorName && (
                <p className="mt-1 text-[12.5px] text-ink-secondary">
                  {item.authorName}
                  {item.authorHandle ? ` · ${item.authorHandle}` : ""}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <a
                href={safeExternalUrl(item.canonicalUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="pressable flex-1 inline-flex items-center justify-center gap-2 rounded-[10px] bg-accent px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm hover:bg-accent-hover"
              >
                {getOpenInLabel(item.sourceType)}
                <ArrowUpRight className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={() => deleteItemWithUndo(item.id)}
                className="pressable inline-flex items-center gap-1.5 rounded-[10px] border border-hairline bg-canvas px-3.5 py-2.5 text-[13px] font-medium text-ink-secondary hover:border-[#DC2626]/40 hover:text-[#DC2626]"
              >
                <Trash2 className="h-4 w-4" />
                Done
              </button>
            </div>
          </div>

          {/* Save as Idea Toggle */}
          <div className="flex items-center justify-between rounded-[12px] border border-hairline bg-canvas p-3.5">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-[9px]",
                  item.isIdea
                    ? "bg-accent-soft text-accent"
                    : "bg-muted text-ink-tertiary"
                )}
              >
                <Lightbulb
                  className={cn("h-4 w-4", item.isIdea && "fill-current")}
                />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-ink-primary">
                  Save as Idea to Build
                </p>
                <p className="text-[11.5px] text-ink-secondary">
                  Track status, notes, checklist &amp; your repo link.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={item.isIdea}
              onClick={() => {
                const next = !item.isIdea;
                updateItem(item.id, { isIdea: next });
                pushToast(
                  next ? "Added to Ideas to Build" : "Removed from Ideas"
                );
              }}
              className={cn(
                "relative h-6 w-11 rounded-full transition-colors duration-150",
                item.isIdea ? "bg-accent" : "bg-muted border border-border-strong"
              )}
            >
              <span
                className={cn(
                  "block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-150",
                  item.isIdea ? "translate-x-[22px]" : "translate-x-[2px]"
                )}
              />
            </button>
          </div>

          {/* Status & Priority (always editable, promotes on edit) */}
          <div className="space-y-4">
            <div>
              <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                Build Status
              </span>
              <div className="grid grid-cols-4 gap-1 rounded-[10px] bg-muted p-1 border border-hairline">
                {IDEA_STATUS_LIST.map((st: IdeaStatus) => {
                  const active = item.ideaStatus === st;
                  const meta = IDEA_STATUS_META[st];
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        updateItem(item.id, { isIdea: true, ideaStatus: st })
                      }
                      style={
                        active
                          ? { color: meta.fg, backgroundColor: "var(--bg-surface)" }
                          : undefined
                      }
                      className={cn(
                        "pressable rounded-[7px] py-1.5 text-[11.5px] font-medium transition-colors",
                        active
                          ? "shadow-sm font-semibold"
                          : "text-ink-secondary hover:text-ink-primary"
                      )}
                    >
                      {st === "implemented" ? "Done" : meta.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                Priority
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {IDEA_PRIORITY_LIST.map((pr: IdeaPriority) => {
                  const active = item.ideaPriority === pr;
                  const meta = IDEA_PRIORITY_META[pr];
                  return (
                    <button
                      key={pr}
                      type="button"
                      onClick={() =>
                        updateItem(item.id, { isIdea: true, ideaPriority: pr })
                      }
                      className={cn(
                        "pressable inline-flex items-center justify-center gap-1.5 rounded-[9px] border py-1.5 text-[12px] font-medium",
                        active
                          ? "border-border-strong bg-canvas text-ink-primary shadow-sm"
                          : "border-hairline bg-transparent text-ink-secondary hover:bg-canvas"
                      )}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: meta.fg }}
                      />
                      {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Implementation Notes */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="idea-notes"
                className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary"
              >
                Implementation Notes
              </label>
              <span className="font-mono text-[10px] text-ink-tertiary">
                Auto-saved · Markdown
              </span>
            </div>
            <textarea
              id="idea-notes"
              rows={5}
              value={item.ideaNotes}
              onChange={(e) =>
                updateItem(item.id, { ideaNotes: e.target.value })
              }
              placeholder="Why I saved this / how I'll build it in my own project…"
              className="w-full resize-y rounded-[11px] border border-hairline bg-canvas px-3.5 py-2.5 text-[13px] leading-[1.6] text-ink-primary placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
            />
          </div>

          {/* Action Checklist */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                Action Checklist
              </span>
              {totalSteps > 0 && (
                <span className="font-mono text-[11px] text-ink-secondary tabular">
                  {doneSteps}/{totalSteps} · {progressPct}%
                </span>
              )}
            </div>

            {totalSteps > 0 && (
              <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}

            <div className="space-y-1.5">
              {item.ideaChecklist.map((step) => (
                <div
                  key={step.id}
                  className="group flex items-center gap-2.5 rounded-[9px] border border-hairline bg-canvas px-3 py-2"
                >
                  <input
                    type="checkbox"
                    checked={step.done}
                    onChange={() => handleToggleStep(step.id)}
                    aria-label={step.text}
                    className="h-4 w-4 rounded accent-[#C2410C] cursor-pointer"
                  />
                  <span
                    className={cn(
                      "flex-1 text-[13px] leading-snug",
                      step.done && "line-through text-ink-tertiary"
                    )}
                  >
                    {step.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteStep(step.id)}
                    aria-label="Remove step"
                    className="opacity-0 group-hover:opacity-100 rounded p-1 text-ink-tertiary hover:text-[#DC2626] transition-opacity"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddStep} className="mt-2 flex gap-2">
              <input
                type="text"
                value={newStep}
                onChange={(e) => setNewStep(e.target.value)}
                placeholder="Add implementation step…"
                className="flex-1 rounded-[9px] border border-hairline bg-canvas px-3 py-1.5 text-[12.5px] placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add checklist step"
                className="pressable inline-flex items-center gap-1 rounded-[9px] border border-hairline bg-surface px-3 py-1.5 text-[12.5px] font-medium hover:bg-surface-hover"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>
          </div>

          {/* My Repo / Build URL */}
          <div>
            <label
              htmlFor="idea-repo-url"
              className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary"
            >
              <GitBranch className="h-3 w-3" />
              My Repo / Build URL
            </label>
            <div className="flex gap-2">
              <input
                id="idea-repo-url"
                type="text"
                value={item.repoUrl ?? ""}
                onChange={(e) =>
                  updateItem(item.id, {
                    repoUrl: e.target.value.trim() ? e.target.value : null,
                  })
                }
                placeholder="https://github.com/you/project"
                className="flex-1 rounded-[9px] border border-hairline bg-canvas px-3 py-2 font-mono text-[12px] placeholder:font-sans placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
              />
              {item.repoUrl && (
                <a
                  href={safeExternalUrl(item.repoUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open repo URL"
                  className="pressable inline-flex items-center justify-center rounded-[9px] border border-hairline bg-surface px-3 text-ink-secondary hover:text-accent hover:border-accent/40"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>

          {/* Projects */}
          <div>
            <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
              Projects
            </span>
            <div className="flex flex-wrap gap-1.5">
              {collections.map((col) => {
                const active = item.collectionIds.includes(col.id);
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => handleToggleCollection(col.id)}
                    className={cn(
                      "pressable inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px]",
                      active
                        ? "border-accent bg-accent-soft text-accent font-medium"
                        : "border-hairline bg-canvas text-ink-secondary hover:text-ink-primary"
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: col.color }}
                    />
                    {col.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tags */}
          <div>
            <span className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
              Tags
            </span>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {item.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-hairline bg-canvas px-2.5 py-0.5 font-mono text-[11px] text-ink-secondary"
                >
                  #{tag}
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    aria-label={`Remove tag ${tag}`}
                    className="text-ink-tertiary hover:text-ink-primary"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <form onSubmit={handleAddTag} className="flex gap-2">
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                placeholder="Add tag…"
                className="flex-1 rounded-[9px] border border-hairline bg-canvas px-3 py-1.5 font-mono text-[12px] placeholder:font-sans placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                className="pressable rounded-[9px] border border-hairline bg-surface px-3 py-1.5 text-[12px] font-medium hover:bg-surface-hover"
              >
                Add
              </button>
            </form>
          </div>

          {/* Collapsed Plain-Text Backup Accordion */}
          <div className="rounded-[12px] border border-hairline bg-canvas overflow-hidden">
            <button
              type="button"
              onClick={() => setExcerptOpen((v) => !v)}
              aria-expanded={excerptOpen}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-[12.5px] font-medium text-ink-secondary hover:text-ink-primary"
            >
              <span>Saved Excerpt Backup</span>
              {excerptOpen ? (
                <ChevronDown className="h-4 w-4 text-ink-tertiary" />
              ) : (
                <ChevronRight className="h-4 w-4 text-ink-tertiary" />
              )}
            </button>
            {excerptOpen && (
              <div className="border-t border-hairline px-3.5 py-3 space-y-2">
                <p className="text-[11px] text-ink-tertiary">
                  Plain-text snapshot saved in case the original post is removed.
                </p>
                <p className="text-[12.5px] leading-relaxed text-ink-secondary whitespace-pre-line">
                  {item.savedExcerpt || "No backup excerpt was captured for this link."}
                </p>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
