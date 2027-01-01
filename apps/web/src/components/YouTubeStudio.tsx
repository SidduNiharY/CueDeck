"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Archive,
  BookmarkCheck,
  BookmarkPlus,
  ExternalLink,
  Highlighter,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  Tv,
  X,
} from "lucide-react";
import { useCueDeck } from "@/lib/store";
import type { HighlightColor, MediaItem } from "@/lib/types";
import {
  cn,
  formatDuration,
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_LIST,
} from "@/lib/utils";
import { PlatformBadge } from "./BrandMarks";

export function YouTubeStudio({
  item,
  initialSeekSec,
}: {
  item: MediaItem;
  initialSeekSec?: number | null;
}) {
  const {
    closeItem,
    highlights,
    addHighlight,
    deleteHighlight,
    updatePlayback,
    setItemStatus,
  } = useCueDeck();

  const duration = item.durationSeconds ?? 600;
  const startingTime =
    initialSeekSec !== null && initialSeekSec !== undefined
      ? Math.min(duration, Math.max(0, initialSeekSec))
      : Math.min(duration, item.playbackProgress?.positionSeconds ?? 0);

  const [currentSec, setCurrentSec] = useState(startingTime);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [useLiveEmbed, setUseLiveEmbed] = useState(false);
  const [transcriptQuery, setTranscriptQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"transcript" | "highlights">("transcript");

  // 1-Click Highlight Moment Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [rangeStart, setRangeStart] = useState(Math.max(0, startingTime - 15));
  const [rangeEnd, setRangeEnd] = useState(Math.min(duration, startingTime + 15));
  const [hlColor, setHlColor] = useState<HighlightColor>("amber");
  const [hlNote, setHlNote] = useState("");

  const activeSegmentRef = useRef<HTMLButtonElement | null>(null);

  const itemHighlights = useMemo(
    () =>
      highlights
        .filter((h) => h.itemId === item.id)
        .sort((a, b) => a.startOffsetOrSec - b.startOffsetOrSec),
    [highlights, item.id]
  );

  // Sync external seek changes (e.g., jumping from Cmd+K transcript hit)
  useEffect(() => {
    if (initialSeekSec !== null && initialSeekSec !== undefined) {
      setCurrentSec(Math.min(duration, Math.max(0, initialSeekSec)));
    }
  }, [initialSeekSec, duration]);

  // Simulated studio playback timer (always works reliably offline & in demos)
  useEffect(() => {
    if (!playing || useLiveEmbed) return;
    const id = window.setInterval(() => {
      setCurrentSec((prev) => {
        const next = Math.min(duration, prev + 0.5 * speed);
        if (next >= duration) {
          setPlaying(false);
          updatePlayback(item.id, duration, 100, true);
        }
        return next;
      });
    }, 500);
    return () => window.clearInterval(id);
  }, [playing, useLiveEmbed, speed, duration, item.id, updatePlayback]);

  // Persist resume position cleanly without excessive re-renders during playback
  const lastSavedSecRef = useRef<number>(Math.floor(startingTime));
  useEffect(() => {
    const rounded = Math.floor(currentSec);
    if (Math.abs(rounded - lastSavedSecRef.current) < 1) return;
    const timer = window.setTimeout(() => {
      lastSavedSecRef.current = rounded;
      updatePlayback(item.id, rounded, 0, rounded >= duration - 2);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [currentSec, duration, item.id, updatePlayback]);

  const activeChapterIdx = useMemo(() => {
    const chapters = item.chapters ?? [];
    let idx = 0;
    for (let i = 0; i < chapters.length; i++) {
      if (currentSec >= chapters[i].startSec) idx = i;
    }
    return idx;
  }, [item.chapters, currentSec]);

  const activeSegment = useMemo(() => {
    const segs = item.transcript ?? [];
    return segs.find(
      (s) => currentSec >= s.startSec && currentSec < s.endSec
    );
  }, [item.transcript, currentSec]);

  const filteredTranscript = useMemo(() => {
    const segs = item.transcript ?? [];
    const q = transcriptQuery.trim().toLowerCase();
    if (!q) return segs;
    return segs.filter((s) => s.text.toLowerCase().includes(q));
  }, [item.transcript, transcriptQuery]);

  // Auto-scroll active transcript line gently into view
  useEffect(() => {
    if (transcriptQuery) return;
    activeSegmentRef.current?.scrollIntoView({
      block: "nearest",
      behavior: "smooth",
    });
  }, [activeSegment?.startSec, transcriptQuery]);

  const openMomentComposer = useCallback(() => {
    const s = Math.max(0, Math.floor(currentSec - 12));
    const e = Math.min(duration, Math.floor(currentSec + 20));
    setRangeStart(s);
    setRangeEnd(e);
    setHlNote("");
    setComposerOpen(true);
  }, [currentSec, duration]);

  // Derived transcript excerpt for the selected highlight range
  const momentExcerpt = useMemo(() => {
    const segs = (item.transcript ?? []).filter(
      (s) => s.endSec >= rangeStart && s.startSec <= rangeEnd
    );
    if (segs.length > 0) return segs.map((s) => s.text).join(" ");
    return `Captured moment from ${item.title} (${formatDuration(rangeStart)} – ${formatDuration(rangeEnd)}).`;
  }, [item.transcript, item.title, rangeStart, rangeEnd]);

  // Keyboard shortcuts for Studio Player
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      if (e.key === "Escape") {
        if (composerOpen) setComposerOpen(false);
        else closeItem();
      } else if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === "ArrowLeft") {
        setCurrentSec((c) => Math.max(0, c - 10));
      } else if (e.key === "ArrowRight") {
        setCurrentSec((c) => Math.min(duration, c + 10));
      } else if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        openMomentComposer();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeItem, composerOpen, duration, openMomentComposer]);

  const progressPct = Math.min(100, (currentSec / Math.max(1, duration)) * 100);
  const currentChapter = item.chapters?.[activeChapterIdx];

  const handleSaveMoment = (e: React.FormEvent) => {
    e.preventDefault();
    addHighlight({
      itemId: item.id,
      kind: "video_timestamp",
      quoteText: momentExcerpt,
      note: hlNote.trim() || undefined,
      color: hlColor,
      startOffsetOrSec: rangeStart,
      endOffsetOrSec: Math.max(rangeStart + 5, rangeEnd),
    });
    setComposerOpen(false);
    setHlNote("");
    setActiveTab("highlights");
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-canvas text-ink-primary">
      {/* Zero-Clutter Studio Header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-hairline bg-surface/95 px-4 sm:px-6 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={closeItem}
            className="pressable inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[13px] font-medium hover:bg-muted"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Library</span>
          </button>
          <span className="h-4 w-px bg-hairline hidden sm:block" />
          <div className="flex items-center gap-2 min-w-0">
            <PlatformBadge sourceType={item.sourceType} />
            <span className="truncate text-[13px] font-semibold text-ink-primary">
              {item.title}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 font-mono text-[11px] font-medium text-accent tabular">
            Resume {formatDuration(currentSec)}
          </span>
          <button
            type="button"
            onClick={() =>
              setUseLiveEmbed((v) => {
                setPlaying(false);
                return !v;
              })
            }
            className={cn(
              "pressable hidden sm:inline-flex items-center gap-1.5 rounded-[8px] border border-hairline px-2.5 py-1.5 text-[12px] font-medium",
              useLiveEmbed
                ? "bg-accent-soft text-accent border-accent/30"
                : "text-ink-secondary hover:bg-muted hover:text-ink-primary"
            )}
            title="Switch between offline-safe Studio Stage and live YouTube embed"
          >
            <Tv className="h-3.5 w-3.5" />
            {useLiveEmbed ? "Studio Stage" : "Live Embed"}
          </button>
          <button
            type="button"
            onClick={() =>
              setItemStatus(
                item.id,
                item.status === "queued" ? "inbox" : "queued"
              )
            }
            aria-label="Toggle queue"
            className="pressable rounded-[8px] border border-hairline p-1.5 hover:bg-muted"
          >
            {item.status === "queued" ? (
              <BookmarkCheck className="h-4 w-4 text-accent" />
            ) : (
              <BookmarkPlus className="h-4 w-4 text-ink-secondary" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setItemStatus(item.id, "archived");
              closeItem();
            }}
            aria-label="Archive video"
            className="pressable rounded-[8px] border border-hairline p-1.5 hover:bg-muted"
          >
            <Archive className="h-4 w-4 text-ink-secondary" />
          </button>
          <a
            href={item.canonicalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open on YouTube"
            className="pressable rounded-[8px] border border-hairline p-1.5 hover:bg-muted"
          >
            <ExternalLink className="h-4 w-4 text-ink-secondary" />
          </a>
        </div>
      </header>

      {/* Main Split: Distraction-Free Player Stage + Synced Transcript Sidebar */}
      <div className="flex flex-1 min-h-0 flex-col lg:flex-row overflow-hidden">
        {/* Left Player Column */}
        <div className="flex-1 overflow-y-auto quiet-scroll p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-[960px]">
            {/* 16:9 Clean Video Stage */}
            <div className="relative w-full aspect-video overflow-hidden rounded-[16px] bg-[#111215] shadow-floating ring-1 ring-white/10">
              {useLiveEmbed && item.youtubeVideoId ? (
                <iframe
                  title={item.title}
                  src={`https://www.youtube-nocookie.com/embed/${item.youtubeVideoId}?start=${Math.floor(
                    currentSec
                  )}&rel=0&modestbranding=1`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              ) : (
                /* Reliable Offline/Portfolio Interactive Studio Stage */
                <div className="relative flex h-full w-full flex-col justify-between">
                  {item.coverUrl ? (
                    <img
                      src={item.coverUrl}
                      alt={item.title}
                      className="absolute inset-0 h-full w-full object-cover opacity-20 blur-md scale-105"
                    />
                  ) : null}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0D0E10] via-[#0D0E10]/85 to-[#0D0E10]/75"
                  />

                  {/* Top Studio Overlay */}
                  <div className="relative z-10 flex items-center justify-between px-5 pt-4 text-[11.5px] text-white/75">
                    <span className="inline-flex items-center gap-2 rounded-full bg-black/50 px-3 py-1 font-mono backdrop-blur-md">
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          playing ? "bg-[#4ADE80]" : "bg-[#EA7A45]"
                        )}
                      />
                      {playing ? "PLAYING" : "PAUSED"} · ZERO DISTRACTION MODE
                    </span>
                    <span className="font-mono tabular text-white/70">
                      Chapter {activeChapterIdx + 1} / {item.chapters?.length ?? 1}
                    </span>
                  </div>

                  {/* Center Active Subtitle / Play Trigger */}
                  <div
                    onClick={() => setPlaying((p) => !p)}
                    className="relative z-10 flex flex-1 cursor-pointer flex-col items-center justify-center px-6 text-center"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPlaying((p) => !p);
                      }}
                      aria-label={playing ? "Pause video" : "Play video"}
                      className="pressable mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-accent text-white shadow-[0_12px_32px_rgba(194,65,12,0.45)] hover:bg-accent-hover"
                    >
                      {playing ? (
                        <Pause className="h-6 w-6 fill-current" />
                      ) : (
                        <Play className="h-6 w-6 fill-current translate-x-0.5" />
                      )}
                    </button>

                    {currentChapter && (
                      <p className="font-serif text-[22px] sm:text-[26px] font-medium text-white tracking-[-0.02em] max-w-xl">
                        {currentChapter.title}
                      </p>
                    )}

                    {/* Live synced caption */}
                    {activeSegment && (
                      <div className="mt-4 max-w-2xl rounded-[10px] bg-black/65 px-4 py-2.5 text-[13.5px] leading-relaxed text-[#F3F1EC] backdrop-blur-md ring-1 ring-white/10">
                        {activeSegment.text}
                      </div>
                    )}
                  </div>

                  {/* Bottom Scrubber & Pinned Highlight Markers */}
                  <div className="relative z-10 px-5 pb-4 pt-2 space-y-2.5">
                    {/* Scrubber Bar */}
                    <div className="relative flex items-center h-6">
                      <div className="relative h-1.5 w-full rounded-full bg-white/20 overflow-visible">
                        {/* Played fill */}
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${progressPct}%` }}
                        />
                        {/* Pinned Highlight Moment Markers */}
                        {itemHighlights.map((hl) => {
                          const leftPct = (hl.startOffsetOrSec / Math.max(1, duration)) * 100;
                          const widthPct = Math.max(
                            1.2,
                            ((hl.endOffsetOrSec - hl.startOffsetOrSec) / Math.max(1, duration)) * 100
                          );
                          return (
                            <span
                              key={hl.id}
                              title={`${formatDuration(hl.startOffsetOrSec)} – ${hl.note || hl.quoteText.slice(0, 60)}`}
                              style={{
                                left: `${leftPct}%`,
                                width: `${widthPct}%`,
                                backgroundColor: HIGHLIGHT_COLORS[hl.color].hex,
                              }}
                              className="absolute -top-0.5 h-2.5 rounded-full opacity-90 shadow-sm pointer-events-none"
                            />
                          );
                        })}
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={duration}
                        step={1}
                        value={currentSec}
                        aria-label="Seek video timeline"
                        onChange={(e) => setCurrentSec(Number(e.target.value))}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </div>

                    {/* Controls row */}
                    <div className="flex items-center justify-between gap-3 text-white">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPlaying((p) => !p)}
                          aria-label={playing ? "Pause" : "Play"}
                          className="pressable rounded-[8px] p-1.5 hover:bg-white/10"
                        >
                          {playing ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCurrentSec((c) => Math.max(0, c - 10))}
                          aria-label="Seek back 10 seconds"
                          className="pressable rounded-[8px] p-1.5 hover:bg-white/10"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCurrentSec((c) => Math.min(duration, c + 10))
                          }
                          aria-label="Seek forward 10 seconds"
                          className="pressable rounded-[8px] p-1.5 hover:bg-white/10"
                        >
                          <RotateCw className="h-4 w-4" />
                        </button>
                        <span className="ml-1 font-mono text-[12px] text-white/85 tabular">
                          {formatDuration(currentSec)}{" "}
                          <span className="text-white/45">/ {formatDuration(duration)}</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="hidden sm:flex items-center rounded-[7px] bg-white/10 p-0.5">
                          {[1, 1.25, 1.5, 2].map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setSpeed(s)}
                              className={cn(
                                "rounded-[5px] px-2 py-0.5 font-mono text-[10.5px] tabular",
                                speed === s
                                  ? "bg-white text-[#111215] font-semibold"
                                  : "text-white/75 hover:text-white"
                              )}
                            >
                              {s}×
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Title, Speaker & 1-Click Highlight Action Strip */}
            <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h1 className="font-serif text-[26px] sm:text-[30px] font-medium leading-[1.18] tracking-[-0.024em]">
                  {item.title}
                </h1>
                <p className="mt-1.5 text-[13.5px] text-ink-secondary">
                  {item.authorName}
                  {item.authorRole ? ` · ${item.authorRole}` : ""} ·{" "}
                  <span className="font-mono text-[12px] tabular">
                    {formatDuration(duration)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={openMomentComposer}
                className="pressable inline-flex shrink-0 items-center justify-center gap-2 rounded-[10px] border border-accent/35 bg-accent-soft px-4 py-2 text-[13px] font-semibold text-accent hover:bg-accent hover:text-white"
              >
                <Highlighter className="h-4 w-4" />
                Highlight Moment
                <kbd className="rounded bg-white/70 dark:bg-black/30 px-1.5 py-0.5 font-mono text-[10px]">
                  M
                </kbd>
              </button>
            </div>

            {/* 1-Click Highlight Moment Composer */}
            {composerOpen && (
              <form
                onSubmit={handleSaveMoment}
                style={{
                  animation: "composerIn 170ms cubic-bezier(0.23, 1, 0.32, 1)",
                }}
                className="mt-5 rounded-[14px] border border-accent/35 bg-surface p-4 shadow-card space-y-3"
              >
                <style jsx>{`
                  @keyframes composerIn {
                    from {
                      opacity: 0;
                      transform: translateY(-4px) scale(0.98);
                    }
                    to {
                      opacity: 1;
                      transform: translateY(0) scale(1);
                    }
                  }
                `}</style>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-accent-soft px-2.5 py-1 font-mono text-[11.5px] font-semibold text-accent tabular">
                      {formatDuration(rangeStart)} – {formatDuration(rangeEnd)}
                    </span>
                    <div className="flex items-center gap-1 text-[11px] font-mono">
                      <button
                        type="button"
                        onClick={() => setRangeStart((s) => Math.max(0, s - 10))}
                        className="rounded border border-hairline px-1.5 py-0.5 hover:bg-muted"
                      >
                        −10s start
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRangeEnd((e) => Math.min(duration, e + 15))
                        }
                        className="rounded border border-hairline px-1.5 py-0.5 hover:bg-muted"
                      >
                        +15s end
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setComposerOpen(false)}
                    aria-label="Close moment composer"
                    className="rounded p-1 text-ink-tertiary hover:bg-muted"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="rounded-[9px] bg-canvas p-3 text-[12.5px] leading-relaxed text-ink-secondary border border-hairline">
                  “{momentExcerpt}”
                </p>

                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-1.5">
                    {HIGHLIGHT_COLOR_LIST.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setHlColor(c)}
                        aria-label={`Select color ${c}`}
                        style={{ backgroundColor: HIGHLIGHT_COLORS[c].dotVar }}
                        className={cn(
                          "h-5 w-5 rounded-full transition-transform",
                          hlColor === c
                            ? "scale-110 ring-2 ring-offset-2 ring-ink-primary/30"
                            : "opacity-45 hover:opacity-100"
                        )}
                      />
                    ))}
                  </div>
                  <input
                    type="text"
                    autoFocus
                    value={hlNote}
                    onChange={(e) => setHlNote(e.target.value)}
                    placeholder="Why does this moment matter? (optional note)"
                    className="flex-1 rounded-[9px] border border-hairline bg-canvas px-3 py-1.5 text-[13px] placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="pressable rounded-[9px] bg-accent px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-accent-hover"
                  >
                    Save Moment
                  </button>
                </div>
              </form>
            )}

            {/* Interactive Chapter Pills Timeline */}
            {item.chapters && item.chapters.length > 0 && (
              <div className="mt-6">
                <h2 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                  Chapters
                </h2>
                <div className="flex flex-wrap gap-2">
                  {item.chapters.map((ch, idx) => {
                    const active = idx === activeChapterIdx;
                    return (
                      <button
                        key={ch.title}
                        type="button"
                        onClick={() => {
                          setCurrentSec(ch.startSec);
                          setPlaying(true);
                        }}
                        className={cn(
                          "pressable inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px]",
                          active
                            ? "border-accent bg-accent-soft text-accent font-medium"
                            : "border-hairline bg-surface text-ink-secondary hover:border-border-strong hover:text-ink-primary"
                        )}
                      >
                        <span className="font-mono text-[10.5px] tabular opacity-80">
                          {formatDuration(ch.startSec)}
                        </span>
                        <span>{ch.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Synced Transcript & Moments Sidebar */}
        <aside className="flex w-full lg:w-[392px] shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-hairline bg-sidebar max-h-[42vh] lg:max-h-none">
          {/* Sidebar Tab Header */}
          <div className="flex items-center gap-1 border-b border-hairline p-2.5">
            <button
              type="button"
              onClick={() => setActiveTab("transcript")}
              className={cn(
                "pressable flex-1 rounded-[8px] py-1.5 text-[12.5px] font-medium",
                activeTab === "transcript"
                  ? "bg-surface text-ink-primary shadow-sm"
                  : "text-ink-secondary hover:text-ink-primary"
              )}
            >
              Transcript{" "}
              <span className="ml-1 font-mono text-[10.5px] text-ink-tertiary tabular">
                {item.transcript?.length ?? 0}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("highlights")}
              className={cn(
                "pressable flex-1 rounded-[8px] py-1.5 text-[12.5px] font-medium",
                activeTab === "highlights"
                  ? "bg-surface text-ink-primary shadow-sm"
                  : "text-ink-secondary hover:text-ink-primary"
              )}
            >
              Moments{" "}
              <span className="ml-1 font-mono text-[10.5px] text-accent tabular">
                {itemHighlights.length}
              </span>
            </button>
          </div>

          {activeTab === "transcript" ? (
            <>
              <div className="border-b border-hairline p-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-tertiary" />
                  <input
                    type="text"
                    value={transcriptQuery}
                    onChange={(e) => setTranscriptQuery(e.target.value)}
                    placeholder="Search spoken transcript…"
                    className="w-full rounded-[9px] border border-hairline bg-surface pr-8 py-1.5 pl-8 text-[12.5px] placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
                  />
                  {transcriptQuery && (
                    <button
                      type="button"
                      onClick={() => setTranscriptQuery("")}
                      aria-label="Clear transcript search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-tertiary hover:text-ink-primary"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto quiet-scroll p-2.5 pb-10 space-y-1">
                {filteredTranscript.length === 0 ? (
                  <p className="p-6 text-center text-[12.5px] text-ink-tertiary">
                    No transcript lines match “{transcriptQuery}”.
                  </p>
                ) : (
                  filteredTranscript.map((seg) => {
                    const isActive =
                      currentSec >= seg.startSec && currentSec < seg.endSec;
                    return (
                      <button
                        key={seg.startSec}
                        ref={isActive ? activeSegmentRef : undefined}
                        type="button"
                        onClick={() => {
                          setCurrentSec(seg.startSec);
                          setPlaying(true);
                        }}
                        className={cn(
                          "group flex w-full gap-3 rounded-[10px] p-2.5 text-left transition-colors",
                          isActive
                            ? "bg-surface shadow-card ring-1 ring-accent/35"
                            : "hover:bg-surface/70"
                        )}
                      >
                        <span
                          className={cn(
                            "mt-0.5 shrink-0 font-mono text-[11px] font-medium tabular",
                            isActive
                              ? "text-accent"
                              : "text-ink-tertiary group-hover:text-ink-secondary"
                          )}
                        >
                          {formatDuration(seg.startSec)}
                        </span>
                        <span
                          className={cn(
                            "text-[12.5px] leading-[1.52]",
                            isActive
                              ? "text-ink-primary font-medium"
                              : "text-ink-secondary"
                          )}
                        >
                          {seg.text}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto quiet-scroll p-3 space-y-2.5">
              {itemHighlights.length === 0 ? (
                <div className="rounded-[12px] border border-dashed border-border-strong p-6 text-center">
                  <Sparkles className="mx-auto h-5 w-5 text-ink-tertiary" />
                  <p className="mt-2 text-[13px] font-medium">
                    No moments pinned yet
                  </p>
                  <p className="mt-1 text-[12px] text-ink-secondary">
                    Press <kbd className="font-mono">M</kbd> or click Highlight Moment while watching to save the exact quote &amp; timestamp range.
                  </p>
                </div>
              ) : (
                itemHighlights.map((hl) => (
                  <div
                    key={hl.id}
                    className="rounded-[12px] bg-surface p-3.5 shadow-card space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentSec(hl.startOffsetOrSec);
                          setPlaying(true);
                        }}
                        style={{
                          backgroundColor: HIGHLIGHT_COLORS[hl.color].bgVar,
                          color: HIGHLIGHT_COLORS[hl.color].dotVar,
                        }}
                        className="pressable inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular"
                      >
                        <Play className="h-2.5 w-2.5 fill-current" />
                        {formatDuration(hl.startOffsetOrSec)} –{" "}
                        {formatDuration(hl.endOffsetOrSec)}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteHighlight(hl.id)}
                        aria-label="Delete moment highlight"
                        className="rounded p-1 text-ink-tertiary hover:bg-muted hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <p className="text-[12.5px] leading-relaxed text-ink-primary">
                      “{hl.quoteText}”
                    </p>
                    {hl.note && (
                      <p className="border-t border-subtle pt-2 text-[12px] text-ink-secondary italic">
                        {hl.note}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
