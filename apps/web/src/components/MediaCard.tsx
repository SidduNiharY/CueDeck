"use client";

import React from "react";
import {
  ArrowUpRight,
  Check,
  Lightbulb,
  ListChecks,
  StickyNote,
  Trash2,
} from "lucide-react";
import type { MediaItem } from "@/lib/types";
import {
  cn,
  formatDuration,
  formatReadTime,
  getOpenInLabel,
  IDEA_STATUS_META,
  relativeDate,
  safeExternalUrl,
} from "@/lib/utils";
import { PlatformBadge } from "./BrandMarks";
import { CoverArtwork } from "./CoverArtwork";

interface MediaCardProps {
  item: MediaItem;
  selected?: boolean;
  onOpenPanel: () => void;
  onToggleIdea: () => void;
  onDelete: () => void;
  variant: "grid" | "list";
}

export function MediaCard({
  item,
  selected = false,
  onOpenPanel,
  onToggleIdea,
  onDelete,
  variant,
}: MediaCardProps) {
  const isVideo =
    item.sourceType === "youtube" || item.sourceType === "youtube_short";
  const showDuration = isVideo || item.sourceType === "blog";
  const durationLabel = isVideo
    ? formatDuration(item.durationSeconds)
    : item.readTimeSeconds
    ? formatReadTime(item.readTimeSeconds)
    : null;

  const totalSteps = item.ideaChecklist.length;
  const doneSteps = item.ideaChecklist.filter((s) => s.done).length;
  const statusMeta = IDEA_STATUS_META[item.ideaStatus];
  const externalUrl = safeExternalUrl(item.canonicalUrl);

  if (variant === "list") {
    return (
      <article
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && e.key === "Enter") {
            e.preventDefault();
            onOpenPanel();
          }
        }}
        className={cn(
          "media-card-surface group relative flex items-center gap-4 rounded-[12px] p-3",
          selected && "media-card-selected"
        )}
      >
        {/* Thumbnail -> direct external redirect */}
        <a
          href={externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`${getOpenInLabel(item.sourceType)} ↗`}
          className="relative h-16 w-28 shrink-0 overflow-hidden rounded-[8px] ring-1 ring-inset ring-black/5 dark:ring-white/10"
        >
          <CoverArtwork item={item} aspectClass="h-full w-full" compact />
          <span className="card-open-pill absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white">
            <ArrowUpRight className="h-3 w-3" />
          </span>
        </a>

        {/* Footer area -> opens Idea Panel */}
        <div
          onClick={onOpenPanel}
          className="min-w-0 flex-1 cursor-pointer"
        >
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-tertiary">
            <PlatformBadge sourceType={item.sourceType} />
            <span className="truncate font-mono">{item.domain}</span>
            {showDuration && durationLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular">{durationLabel}</span>
              </>
            )}
            {item.isIdea && (
              <span
                style={{ color: statusMeta.fg, backgroundColor: statusMeta.bg }}
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tabular"
              >
                {statusMeta.label}
                {totalSteps > 0 ? ` · ${doneSteps}/${totalSteps}` : ""}
              </span>
            )}
          </div>
          <h3 className="mt-1 truncate text-[14.5px] font-semibold leading-snug tracking-[-0.015em] text-ink-primary">
            {item.title}
          </h3>
          {item.ideaNotes.trim() && (
            <p className="mt-0.5 truncate text-[12px] text-ink-secondary">
              {item.ideaNotes.trim().split("\n")[0]}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-1">
          <span className="mr-2 hidden lg:inline font-mono text-[11px] text-ink-tertiary tabular">
            {relativeDate(item.createdAt)}
          </span>
          <button
            type="button"
            onClick={onOpenPanel}
            aria-label="Open Idea Panel"
            title="Idea notes & checklist"
            className="pressable rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
          >
            <StickyNote className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleIdea}
            aria-label={item.isIdea ? "Remove from Ideas" : "Save as Idea"}
            title={item.isIdea ? "Saved as Idea (I)" : "Save as Idea (I)"}
            className={cn(
              "pressable rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary",
              item.isIdea && "bg-accent-soft text-accent"
            )}
          >
            <Lightbulb
              className={cn("h-4 w-4", item.isIdea && "fill-current")}
            />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label="Done and delete"
            title="Done & Delete (D)"
            className="pressable rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-[#DC2626]"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </article>
    );
  }

  return (
    <article
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && e.key === "Enter") {
          e.preventDefault();
          onOpenPanel();
        }
      }}
      className={cn(
        "media-card-surface group relative flex flex-col rounded-[14px] overflow-hidden",
        selected && "media-card-selected"
      )}
    >
      {/* TOP: Permanent Visual Thumbnail -> DIRECT EXTERNAL REDIRECT */}
      <a
        href={externalUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${getOpenInLabel(item.sourceType)}: ${item.title}`}
        className="relative block w-full overflow-hidden ring-1 ring-inset ring-black/5 dark:ring-white/10"
      >
        <CoverArtwork item={item} aspectClass="aspect-[16/10]" />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/35 via-black/10 to-transparent"
        />

        {/* Top-left subtle source badge */}
        <div className="absolute left-3 top-3 z-10">
          <PlatformBadge sourceType={item.sourceType} />
        </div>

        {/* Top-right Open ↗ hover pill */}
        <span className="card-open-pill absolute right-3 top-3 z-10 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
          Open
          <ArrowUpRight className="h-3 w-3" />
        </span>

        {/* Bottom-left Duration / Read-Time pill (Videos & Blogs only) */}
        {showDuration && durationLabel && (
          <div className="absolute bottom-2.5 left-3 z-10">
            <span className="rounded-[6px] bg-black/75 px-2 py-1 font-mono text-[11px] font-medium leading-none text-white backdrop-blur-sm tabular">
              {durationLabel}
            </span>
          </div>
        )}
      </a>

      {/* BOTTOM: Clean Footer -> OPENS IDEA PANEL */}
      <div
        onClick={onOpenPanel}
        className="flex flex-1 flex-col p-4 cursor-pointer"
      >
        <h3 className="font-sans text-[15px] font-semibold leading-[1.34] tracking-[-0.015em] text-ink-primary line-clamp-2">
          {item.title}
        </h3>

        {/* Optional compact Idea status badge + checklist ratio or 1-line note */}
        {item.isIdea ? (
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span
              style={{ color: statusMeta.fg, backgroundColor: statusMeta.bg }}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-none"
            >
              {statusMeta.label}
            </span>
            {totalSteps > 0 && (
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-secondary tabular">
                <ListChecks className="h-3 w-3 text-ink-tertiary" />
                {doneSteps}/{totalSteps}
              </span>
            )}
          </div>
        ) : item.ideaNotes.trim() ? (
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-secondary line-clamp-1">
            {item.ideaNotes.trim().split("\n")[0]}
          </p>
        ) : null}

        {/* Quiet Metadata + Action Bar */}
        <div
          className="mt-auto pt-3.5 flex items-center justify-between gap-2 border-t border-subtle"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onOpenPanel}
            className="flex items-center gap-1.5 min-w-0 text-left text-[11.5px] text-ink-tertiary hover:text-ink-primary"
          >
            <span className="truncate font-mono text-[10.5px]">
              {item.domain}
            </span>
            {item.authorName && item.authorName !== item.domain && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate font-sans text-[11.5px] text-ink-secondary">
                  {item.authorName}
                </span>
              </>
            )}
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={onOpenPanel}
              aria-label="Open Idea Panel"
              title="Notes & checklist"
              className="pressable rounded-[7px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
            >
              <StickyNote className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleIdea}
              aria-label={item.isIdea ? "Saved as Idea" : "Save as Idea"}
              title={item.isIdea ? "Saved as Idea (I)" : "Save as Idea (I)"}
              className={cn(
                "pressable rounded-[7px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary",
                item.isIdea && "bg-accent-soft text-accent"
              )}
            >
              <Lightbulb
                className={cn("h-3.5 w-3.5", item.isIdea && "fill-current")}
              />
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label="Done and delete"
              title="Done & Delete (D)"
              className="pressable rounded-[7px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-[#16A34A]"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
