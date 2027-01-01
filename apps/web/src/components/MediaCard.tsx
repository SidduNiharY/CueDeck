"use client";

import React, { useState } from "react";
import {
  Archive,
  BookmarkCheck,
  BookmarkPlus,
  Clock,
  Layers,
  MessageSquareText,
  ArrowUpRight,
  RotateCcw,
} from "lucide-react";
import type { MediaItem } from "@/lib/types";
import {
  cn,
  formatDuration,
  formatReadTime,
  formatSnoozeLabel,
  getSourceLabel,
  relativeDate,
} from "@/lib/utils";
import { PlatformBadge } from "./BrandMarks";
import { CoverArtwork } from "./CoverArtwork";
import { SnoozePopover } from "./SnoozePopover";

interface MediaCardProps {
  item: MediaItem;
  highlightsCount: number;
  selected?: boolean;
  onOpen: () => void;
  onQueueToggle: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onSnooze: (iso: string) => void;
  variant: "grid" | "list";
}

export function MediaCard({
  item,
  highlightsCount,
  selected = false,
  onOpen,
  onQueueToggle,
  onArchive,
  onRestore,
  onSnooze,
  variant,
}: MediaCardProps) {
  const [snoozeOpen, setSnoozeOpen] = useState(false);

  const isVideo =
    item.sourceType === "youtube" || item.sourceType === "youtube_short";
  const durationLabel = isVideo
    ? formatDuration(item.durationSeconds)
    : formatReadTime(item.readTimeSeconds);

  const progressPct = isVideo
    ? item.durationSeconds && item.playbackProgress?.positionSeconds
      ? Math.min(
          100,
          Math.round(
            (item.playbackProgress.positionSeconds / item.durationSeconds) * 100
          )
        )
      : 0
    : item.playbackProgress?.scrollPercent ?? 0;

  const resumeLabel =
    isVideo &&
    item.playbackProgress &&
    item.playbackProgress.positionSeconds > 15 &&
    !item.playbackProgress.completed
      ? `Resume ${formatDuration(item.playbackProgress.positionSeconds)}`
      : !isVideo && progressPct > 5 && progressPct < 95
      ? `${progressPct}% read`
      : null;

  const isQueued = item.status === "queued";
  const isArchived = item.status === "archived" || item.status === "cold";

  if (variant === "list") {
    return (
      <article
        onClick={onOpen}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onOpen();
          }
        }}
        className={cn(
          "media-card-surface group relative flex items-center gap-4 rounded-[12px] p-3 cursor-pointer",
          selected && "media-card-selected"
        )}
      >
        <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-[8px]">
          <CoverArtwork item={item} aspectClass="h-full w-full" compact />
          {progressPct > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-black/25">
              <div
                className="h-full bg-accent"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[11px] text-ink-tertiary">
            <PlatformBadge sourceType={item.sourceType} />
            <span className="truncate">{item.authorName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular">{durationLabel}</span>
            {resumeLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular text-accent font-medium">
                  {resumeLabel}
                </span>
              </>
            )}
            {highlightsCount > 0 && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] text-accent tabular">
                {highlightsCount} note{highlightsCount > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <h3 className="mt-1 truncate text-[14.5px] font-semibold leading-snug tracking-[-0.015em] text-ink-primary">
            {item.title}
          </h3>
          <p className="mt-0.5 truncate text-[12.5px] text-ink-secondary">
            {item.previewExcerpt}
          </p>
        </div>

        <div
          className="relative flex shrink-0 items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="mr-2 hidden lg:inline font-mono text-[11px] text-ink-tertiary tabular">
            {item.status === "snoozed"
              ? formatSnoozeLabel(item.snoozedUntil)
              : relativeDate(item.createdAt)}
          </span>
          <button
            type="button"
            onClick={onQueueToggle}
            aria-label={isQueued ? "Remove from queue" : "Add to queue"}
            title={isQueued ? "Remove from queue (Q)" : "Queue (Q)"}
            className={cn(
              "pressable rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary",
              isQueued && "text-accent bg-accent-soft"
            )}
          >
            {isQueued ? (
              <BookmarkCheck className="h-4 w-4" />
            ) : (
              <BookmarkPlus className="h-4 w-4" />
            )}
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setSnoozeOpen((v) => !v)}
              aria-label="Snooze item"
              title="Snooze (S)"
              className="pressable rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
            >
              <Clock className="h-4 w-4" />
            </button>
            {snoozeOpen && (
              <SnoozePopover
                onSelect={onSnooze}
                onClose={() => setSnoozeOpen(false)}
              />
            )}
          </div>
          {isArchived ? (
            <button
              type="button"
              onClick={onRestore}
              aria-label="Restore to inbox"
              title="Restore to Inbox"
              className="pressable rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onArchive}
              aria-label="Archive item"
              title="Archive (E)"
              className="pressable rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
            >
              <Archive className="h-4 w-4" />
            </button>
          )}
        </div>
      </article>
    );
  }

  return (
    <article
      onClick={onOpen}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onOpen();
        }
      }}
      className={cn(
        "media-card-surface group relative flex flex-col rounded-[14px] overflow-hidden cursor-pointer",
        selected && "media-card-selected"
      )}
    >
      {/* Permanent Cover Image Slot */}
      <div className="relative w-full overflow-hidden ring-1 ring-inset ring-black/5 dark:ring-white/10">
        <CoverArtwork item={item} aspectClass="aspect-[16/10]" />

        {/* Subtle bottom scrim for duration legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/35 via-black/10 to-transparent"
        />

        {/* Top-left Platform badge */}
        <div className="absolute left-3 top-3 z-10">
          <PlatformBadge sourceType={item.sourceType} />
        </div>

        {/* Top-right Hover Quick-Actions */}
        <div
          data-pinned={snoozeOpen ? "true" : "false"}
          onClick={(e) => e.stopPropagation()}
          className="card-quick-actions absolute right-2.5 top-2.5 z-20 flex items-center gap-1 rounded-[10px] bg-elevated/95 p-1 backdrop-blur-md shadow-popover"
        >
          <button
            type="button"
            onClick={onQueueToggle}
            aria-label={isQueued ? "Remove from queue" : "Add to queue"}
            title={isQueued ? "In Queue (Q)" : "Queue (Q)"}
            className={cn(
              "pressable rounded-[7px] p-1.5 text-ink-secondary hover:bg-muted hover:text-ink-primary",
              isQueued && "text-accent bg-accent-soft"
            )}
          >
            {isQueued ? (
              <BookmarkCheck className="h-3.5 w-3.5" />
            ) : (
              <BookmarkPlus className="h-3.5 w-3.5" />
            )}
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setSnoozeOpen((v) => !v)}
              aria-label="Snooze item"
              title="Snooze (S)"
              className="pressable rounded-[7px] p-1.5 text-ink-secondary hover:bg-muted hover:text-ink-primary"
            >
              <Clock className="h-3.5 w-3.5" />
            </button>
            {snoozeOpen && (
              <SnoozePopover
                onSelect={onSnooze}
                onClose={() => setSnoozeOpen(false)}
              />
            )}
          </div>
          {isArchived ? (
            <button
              type="button"
              onClick={onRestore}
              aria-label="Restore to inbox"
              title="Restore"
              className="pressable rounded-[7px] p-1.5 text-ink-secondary hover:bg-muted hover:text-ink-primary"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onArchive}
              aria-label="Archive item"
              title="Archive (E)"
              className="pressable rounded-[7px] p-1.5 text-ink-secondary hover:bg-muted hover:text-ink-primary"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>
          )}
          <a
            href={item.canonicalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open original ${getSourceLabel(item.sourceType)} link`}
            title="Open original"
            className="pressable rounded-[7px] p-1.5 text-ink-secondary hover:bg-muted hover:text-ink-primary"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Bottom-left Duration / Reading Time + Platform-specific counts */}
        <div className="absolute bottom-2.5 left-3 right-3 z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="rounded-[6px] bg-black/75 px-2 py-1 font-mono text-[11px] font-medium leading-none text-white backdrop-blur-sm tabular">
              {durationLabel}
            </span>
            {isVideo && item.chapters && item.chapters.length > 0 && (
              <span className="rounded-[6px] bg-black/60 px-1.5 py-1 font-mono text-[10.5px] leading-none text-white/90 backdrop-blur-sm tabular">
                {item.chapters.length} ch
              </span>
            )}
            {item.carouselSlides && item.carouselSlides.length > 1 && (
              <span className="inline-flex items-center gap-1 rounded-[6px] bg-black/65 px-1.5 py-1 font-mono text-[10.5px] leading-none text-white/95 backdrop-blur-sm tabular">
                <Layers className="h-2.5 w-2.5" />
                {item.carouselSlides.length} slides
              </span>
            )}
            {item.threadPosts && item.threadPosts.length > 1 && (
              <span className="inline-flex items-center gap-1 rounded-[6px] bg-black/65 px-1.5 py-1 font-mono text-[10.5px] leading-none text-white/95 backdrop-blur-sm tabular">
                <MessageSquareText className="h-2.5 w-2.5" />
                {item.threadPosts.length} posts
              </span>
            )}
          </div>

          {resumeLabel && (
            <span className="rounded-[6px] bg-accent/95 px-2 py-1 font-mono text-[10.5px] font-medium leading-none text-white shadow-sm tabular">
              {resumeLabel}
            </span>
          )}
        </div>

        {/* Resume progress bar hugging bottom edge */}
        {progressPct > 0 && (
          <div className="absolute inset-x-0 bottom-0 z-20 h-[3px] bg-black/30">
            <div
              className="h-full bg-accent"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>

      {/* Editorial Card Body */}
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-sans text-[15.5px] font-semibold leading-[1.32] tracking-[-0.015em] text-ink-primary line-clamp-2">
          {item.title}
        </h3>
        <p className="mt-1.5 text-[13px] leading-[1.48] text-ink-secondary line-clamp-2">
          {item.previewExcerpt}
        </p>

        {/* Quiet Metadata Footer */}
        <div className="mt-auto pt-3.5 flex items-center justify-between gap-2 text-[11.5px] text-ink-tertiary border-t border-subtle">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate font-medium text-ink-secondary">
              {item.authorName}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[10.5px] truncate">
              {item.status === "snoozed"
                ? formatSnoozeLabel(item.snoozedUntil)
                : item.domain.replace(".com", "")}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {highlightsCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[10.5px] font-medium text-accent tabular">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: "var(--accent)" }}
                />
                {highlightsCount}
              </span>
            )}
            {item.ingestStatus === "pending" && (
              <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-ink-secondary">
                enriching…
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
