"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Archive,
  BookmarkCheck,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Highlighter,
  MessageSquare,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useCueDeck } from "@/lib/store";
import type { Highlight, HighlightColor, MediaItem, ReaderSurface } from "@/lib/types";
import {
  cn,
  formatReadTime,
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_LIST,
  getInitials,
} from "@/lib/utils";
import { PlatformBadge } from "./BrandMarks";

interface SelectionState {
  text: string;
  rect: { top: number; left: number };
}

function renderInlineText(
  text: string,
  highlights: Highlight[],
  onHighlightClick: (hl: Highlight) => void
): React.ReactNode {
  // First split by matching highlight quotes (simple deterministic inline highlighting)
  let segments: Array<string | { highlight: Highlight; text: string }> = [text];

  for (const hl of highlights) {
    const target = hl.quoteText.trim();
    if (target.length < 10) continue;
    const next: Array<string | { highlight: Highlight; text: string }> = [];
    for (const seg of segments) {
      if (typeof seg !== "string") {
        next.push(seg);
        continue;
      }
      const idx = seg.toLowerCase().indexOf(target.toLowerCase());
      if (idx === -1) {
        next.push(seg);
      } else {
        if (idx > 0) next.push(seg.slice(0, idx));
        next.push({
          highlight: hl,
          text: seg.slice(idx, idx + target.length),
        });
        if (idx + target.length < seg.length) {
          next.push(seg.slice(idx + target.length));
        }
      }
    }
    segments = next;
  }

  return segments.map((seg, i) => {
    if (typeof seg !== "string") {
      return (
        <mark
          key={`${seg.highlight.id}_${i}`}
          data-color={seg.highlight.color}
          onClick={() => onHighlightClick(seg.highlight)}
          title={seg.highlight.note || "Click to inspect highlight"}
          className="cue-highlight text-inherit"
        >
          {seg.text}
        </mark>
      );
    }

    // Parse inline markdown: `code`, **bold**, *italic*
    const parts = seg.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return (
      <React.Fragment key={i}>
        {parts.map((part, j) => {
          if (part.startsWith("`") && part.endsWith("`")) {
            return <code key={j}>{part.slice(1, -1)}</code>;
          }
          if (part.startsWith("**") && part.endsWith("**")) {
            return <strong key={j} className="font-semibold">{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith("*") && part.endsWith("*")) {
            return <em key={j}>{part.slice(1, -1)}</em>;
          }
          return <React.Fragment key={j}>{part}</React.Fragment>;
        })}
      </React.Fragment>
    );
  });
}

function SafeMarkdown({
  markdown,
  highlights,
  onHighlightClick,
}: {
  markdown: string;
  highlights: Highlight[];
  onHighlightClick: (hl: Highlight) => void;
}) {
  const blocks = useMemo(() => {
    const out: Array<
      | { type: "code"; lang: string; content: string }
      | { type: "h2" | "h3" | "quote" | "p"; content: string }
      | { type: "ul"; items: string[] }
    > = [];
    const lines = markdown.split("\n");
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      if (line.trim().startsWith("```")) {
        const lang = line.trim().slice(3).trim();
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith("```")) {
          codeLines.push(lines[i]);
          i++;
        }
        out.push({ type: "code", lang, content: codeLines.join("\n") });
        i++;
        continue;
      }
      if (line.trim().startsWith("## ")) {
        out.push({ type: "h2", content: line.trim().slice(3) });
        i++;
        continue;
      }
      if (line.trim().startsWith("### ")) {
        out.push({ type: "h3", content: line.trim().slice(4) });
        i++;
        continue;
      }
      if (line.trim().startsWith("> ")) {
        out.push({ type: "quote", content: line.trim().slice(2) });
        i++;
        continue;
      }
      if (line.trim().startsWith("- ")) {
        const items: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith("- ")) {
          items.push(lines[i].trim().slice(2));
          i++;
        }
        out.push({ type: "ul", items });
        continue;
      }
      if (line.trim() === "") {
        i++;
        continue;
      }
      const para: string[] = [line.trim()];
      i++;
      while (
        i < lines.length &&
        lines[i].trim() !== "" &&
        !lines[i].trim().startsWith("#") &&
        !lines[i].trim().startsWith("> ") &&
        !lines[i].trim().startsWith("- ") &&
        !lines[i].trim().startsWith("```")
      ) {
        para.push(lines[i].trim());
        i++;
      }
      out.push({ type: "p", content: para.join(" ") });
    }
    return out;
  }, [markdown]);

  return (
    <div className="reader-prose">
      {blocks.map((block, idx) => {
        if (block.type === "code") {
          return (
            <pre key={idx}>
              <code>{block.content}</code>
            </pre>
          );
        }
        if (block.type === "h2") {
          return (
            <h2 key={idx}>
              {renderInlineText(block.content, highlights, onHighlightClick)}
            </h2>
          );
        }
        if (block.type === "h3") {
          return (
            <h3 key={idx}>
              {renderInlineText(block.content, highlights, onHighlightClick)}
            </h3>
          );
        }
        if (block.type === "quote") {
          return (
            <blockquote key={idx}>
              {renderInlineText(block.content, highlights, onHighlightClick)}
            </blockquote>
          );
        }
        if (block.type === "ul") {
          return (
            <ul key={idx} className="list-disc">
              {block.items.map((it, j) => (
                <li key={j}>
                  {renderInlineText(it, highlights, onHighlightClick)}
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={idx}>
            {renderInlineText(block.content, highlights, onHighlightClick)}
          </p>
        );
      })}
    </div>
  );
}

export function ReaderView({ item }: { item: MediaItem }) {
  const {
    theme,
    closeItem,
    highlights,
    addHighlight,
    updateHighlight,
    deleteHighlight,
    setItemStatus,
    updatePlayback,
    pushToast,
  } = useCueDeck();

  const scrollRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLDivElement>(null);
  const progressTimerRef = useRef<number | null>(null);

  const [fontFamily, setFontFamily] = useState<"serif" | "sans">("serif");
  const [fontSize, setFontSize] = useState<number>(17.5);
  const [measure, setMeasure] = useState<"narrow" | "balanced" | "wide">("balanced");
  const [surface, setSurface] = useState<ReaderSurface>(
    theme === "dark" ? "dark" : "paper"
  );
  const [typoOpen, setTypoOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [scrollPct, setScrollPct] = useState(item.playbackProgress?.scrollPercent ?? 0);
  const [slideIdx, setSlideIdx] = useState(0);

  // Open Marginalia drawer by default on wide desktop screens only
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      setNotesOpen(true);
    }
  }, []);

  // Floating highlight selection toolbar state
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const [pendingColor, setPendingColor] = useState<HighlightColor>("amber");
  const [noteInputOpen, setNoteInputOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");

  useEffect(() => {
    setSurface(theme === "dark" ? "dark" : "paper");
  }, [theme]);

  const itemHighlights = useMemo(
    () => highlights.filter((h) => h.itemId === item.id),
    [highlights, item.id]
  );

  // Keyboard shortcuts: Esc to close, Left/Right for LinkedIn Carousel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      if (e.key === "Escape") {
        if (selection) setSelection(null);
        else if (typoOpen) setTypoOpen(false);
        else closeItem();
      } else if (item.carouselSlides && item.carouselSlides.length > 1) {
        if (e.key === "ArrowRight") {
          setSlideIdx((i) => Math.min(item.carouselSlides!.length - 1, i + 1));
        } else if (e.key === "ArrowLeft") {
          setSlideIdx((i) => Math.max(0, i - 1));
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeItem, selection, typoOpen, item.carouselSlides]);

  // Scroll-depth progress sync (debounced for 120fps scrolling)
  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    const pct = max > 0 ? Math.min(100, Math.round((el.scrollTop / max) * 100)) : 100;
    setScrollPct(pct);
    if (progressTimerRef.current) window.clearTimeout(progressTimerRef.current);
    progressTimerRef.current = window.setTimeout(() => {
      updatePlayback(item.id, 0, pct, pct >= 95);
    }, 500);
  }, [item.id, updatePlayback]);

  useEffect(() => {
    return () => {
      if (progressTimerRef.current) window.clearTimeout(progressTimerRef.current);
    };
  }, []);

  // Text selection detection -> silky floating highlight toolbar
  const handleMouseUp = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      return;
    }
    const text = sel.toString().trim();
    if (text.length < 8) return;
    if (!articleRef.current?.contains(sel.anchorNode)) return;
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    setSelection({
      text,
      rect: {
        top: Math.max(76, rect.top - 10),
        left: Math.min(
          window.innerWidth - 180,
          Math.max(180, rect.left + rect.width / 2)
        ),
      },
    });
    setNoteInputOpen(false);
    setNoteDraft("");
  }, []);

  const commitHighlight = useCallback(
    (color: HighlightColor, note?: string) => {
      if (!selection) return;
      addHighlight({
        itemId: item.id,
        kind: "text",
        quoteText: selection.text,
        note: note?.trim() || undefined,
        color,
        startOffsetOrSec: 0,
        endOffsetOrSec: selection.text.length,
      });
      setSelection(null);
      setNoteDraft("");
      setNoteInputOpen(false);
      setNotesOpen(true);
      window.getSelection()?.removeAllRanges();
    },
    [selection, addHighlight, item.id]
  );

  const surfaceClasses =
    surface === "sepia"
      ? "bg-[#F4ECD8] text-[#2C2218]"
      : surface === "dark"
      ? "bg-[#111215] text-[#F1EFE9]"
      : "bg-[#FAF8F4] text-[#1C1917]";

  const measureClass =
    measure === "narrow"
      ? "max-w-[580px]"
      : measure === "wide"
      ? "max-w-[820px]"
      : "max-w-[680px]";

  const mutedText =
    surface === "sepia"
      ? "text-[#6B5A45]"
      : surface === "dark"
      ? "text-[#A09C94]"
      : "text-[#57534E]";

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex flex-col transition-colors duration-200",
        surfaceClasses
      )}
    >
      {/* Top Hairline Reading Progress Bar */}
      <div className="h-[2.5px] w-full bg-hairline shrink-0">
        <div
          className="h-full bg-accent transition-[width] duration-150"
          style={{ width: `${scrollPct}%` }}
        />
      </div>

      {/* Quiet Reader Utility Header */}
      <header
        className={cn(
          "flex h-14 shrink-0 items-center justify-between gap-3 px-4 sm:px-6 border-b",
          surface === "sepia"
            ? "border-[#2C2218]/10 bg-[#F4ECD8]/95"
            : surface === "dark"
            ? "border-white/10 bg-[#111215]/95"
            : "border-hairline bg-[#FAF8F4]/95",
          "backdrop-blur-md"
        )}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={closeItem}
            className="pressable inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[13px] font-medium hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Library</span>
          </button>
          <span className="h-4 w-px bg-hairline hidden sm:block" />
          <div className="hidden sm:flex items-center gap-2 min-w-0">
            <PlatformBadge sourceType={item.sourceType} />
            <span className={cn("truncate text-[12.5px] font-medium", mutedText)}>
              {item.authorName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 relative">
          <span
            className={cn(
              "mr-1 hidden md:inline font-mono text-[11px] tabular",
              mutedText
            )}
          >
            {scrollPct}% read
          </span>

          {/* Typography Controls Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setTypoOpen((v) => !v)}
              aria-label="Reading typography settings"
              className={cn(
                "pressable inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[12.5px] font-medium border border-hairline",
                typoOpen && "bg-accent-soft text-accent border-accent/30"
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Aa</span>
            </button>

            {typoOpen && (
              <div
                style={{
                  transformOrigin: "top right",
                  animation: "typoPop 150ms cubic-bezier(0.23, 1, 0.32, 1)",
                }}
                className="absolute right-0 top-full mt-2 z-40 w-64 rounded-[14px] bg-elevated p-4 text-ink-primary shadow-floating space-y-4"
              >
                <style jsx>{`
                  @keyframes typoPop {
                    from {
                      opacity: 0;
                      transform: scale(0.95) translateY(-2px);
                    }
                    to {
                      opacity: 1;
                      transform: scale(1) translateY(0);
                    }
                  }
                `}</style>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                    Typeface
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-[9px] bg-muted p-0.5">
                    {(["serif", "sans"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFontFamily(f)}
                        className={cn(
                          "pressable rounded-[7px] py-1.5 text-[12.5px]",
                          f === "serif" ? "font-serif" : "font-sans",
                          fontFamily === f
                            ? "bg-surface font-semibold shadow-sm text-ink-primary"
                            : "text-ink-secondary"
                        )}
                      >
                        {f === "serif" ? "Newsreader" : "Inter"}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                    Size
                  </span>
                  <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-[9px] bg-muted p-0.5">
                    {[15.5, 17.5, 19.5, 21.5].map((sz, i) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setFontSize(sz)}
                        className={cn(
                          "pressable rounded-[7px] py-1 font-mono text-[11.5px]",
                          fontSize === sz
                            ? "bg-surface font-semibold shadow-sm text-ink-primary"
                            : "text-ink-secondary"
                        )}
                      >
                        {["S", "M", "L", "XL"][i]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                    Width
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-[9px] bg-muted p-0.5">
                    {(["narrow", "balanced", "wide"] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setMeasure(w)}
                        className={cn(
                          "pressable rounded-[7px] py-1 text-[11.5px] capitalize",
                          measure === w
                            ? "bg-surface font-semibold shadow-sm text-ink-primary"
                            : "text-ink-secondary"
                        )}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-tertiary">
                    Surface
                  </span>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {([
                      { id: "paper", label: "Paper", bg: "#FAF8F4", fg: "#1C1917" },
                      { id: "sepia", label: "Sepia", bg: "#F4ECD8", fg: "#2C2218" },
                      { id: "dark", label: "Ink", bg: "#111215", fg: "#F1EFE9" },
                    ] as const).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSurface(s.id)}
                        style={{ backgroundColor: s.bg, color: s.fg }}
                        className={cn(
                          "pressable rounded-[8px] border py-1.5 text-[12px] font-medium",
                          surface === s.id
                            ? "border-accent ring-1 ring-accent"
                            : "border-black/15"
                        )}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setNotesOpen((v) => !v)}
            aria-label="Toggle marginalia notes drawer"
            className={cn(
              "pressable inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[12.5px] font-medium border border-hairline",
              notesOpen && "bg-accent-soft text-accent border-accent/30"
            )}
          >
            <Highlighter className="h-3.5 w-3.5" />
            <span className="font-mono text-[11px] tabular">{itemHighlights.length}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setItemStatus(
                item.id,
                item.status === "queued" ? "inbox" : "queued"
              )
            }
            aria-label={item.status === "queued" ? "Remove from queue" : "Queue item"}
            className="pressable rounded-[8px] p-1.5 border border-hairline hover:bg-black/5"
          >
            {item.status === "queued" ? (
              <BookmarkCheck className="h-4 w-4 text-accent" />
            ) : (
              <BookmarkPlus className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setItemStatus(item.id, "archived");
              closeItem();
            }}
            aria-label="Archive and close"
            title="Archive"
            className="pressable rounded-[8px] p-1.5 border border-hairline hover:bg-black/5"
          >
            <Archive className="h-4 w-4" />
          </button>

          <a
            href={item.canonicalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open original URL"
            className="pressable rounded-[8px] p-1.5 border border-hairline hover:bg-black/5"
          >
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </header>

      {/* Main Split: Distraction-Free Prose + Marginalia Drawer */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          onMouseUp={handleMouseUp}
          className="flex-1 overflow-y-auto quiet-scroll px-5 sm:px-10 py-10 sm:py-14"
        >
          <article ref={articleRef} className={cn("mx-auto transition-[max-width] duration-200", measureClass)}>
            {/* Tip bar for inline highlighting */}
            <div
              className={cn(
                "mb-7 inline-flex items-center gap-2 rounded-full border border-hairline px-3 py-1 text-[11.5px]",
                mutedText
              )}
            >
              <Highlighter className="h-3 w-3 text-accent" />
              <span>Select any sentence below to highlight &amp; annotate</span>
            </div>

            {/* Article Header */}
            <h1 className="font-serif text-[32px] sm:text-[42px] font-medium leading-[1.12] tracking-[-0.028em]">
              {item.title}
            </h1>

            <div className={cn("mt-5 flex flex-wrap items-center gap-3 text-[13px]", mutedText)}>
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-white">
                {getInitials(item.authorName)}
              </span>
              <span className="font-medium opacity-95">{item.authorName}</span>
              {item.authorHandle && (
                <span className="font-mono text-[12px]">{item.authorHandle}</span>
              )}
              {item.authorRole && (
                <span className="hidden sm:inline">· {item.authorRole}</span>
              )}
              <span>·</span>
              <span className="font-mono text-[12px] tabular">
                {formatReadTime(item.readTimeSeconds)}
              </span>
              <span>·</span>
              <span className="font-mono text-[12px]">{item.domain}</span>
            </div>

            {/* LinkedIn Swipeable Carousel Viewer */}
            {item.carouselSlides && item.carouselSlides.length > 0 && (
              <div className="mt-8 rounded-[16px] border border-hairline bg-surface p-3 shadow-card">
                <div className="relative overflow-hidden rounded-[11px] bg-muted aspect-[16/10]">
                  <img
                    src={item.carouselSlides[slideIdx].imageUrl}
                    alt={
                      item.carouselSlides[slideIdx].caption ||
                      `Slide ${slideIdx + 1}`
                    }
                    className="h-full w-full object-cover"
                  />
                  {item.carouselSlides.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                        disabled={slideIdx === 0}
                        aria-label="Previous slide"
                        className="pressable absolute left-2.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface/90 text-ink-primary shadow-md backdrop-blur-md disabled:opacity-30 hover:bg-surface"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSlideIdx((i) =>
                            Math.min(item.carouselSlides!.length - 1, i + 1)
                          )
                        }
                        disabled={slideIdx === item.carouselSlides.length - 1}
                        aria-label="Next slide"
                        className="pressable absolute right-2.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface/90 text-ink-primary shadow-md backdrop-blur-md disabled:opacity-30 hover:bg-surface"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  <span className="absolute bottom-3 right-3 rounded-full bg-black/70 px-2.5 py-1 font-mono text-[11px] text-white backdrop-blur-sm tabular">
                    {slideIdx + 1} / {item.carouselSlides.length}
                  </span>
                </div>
                <div className="mt-3 flex items-center justify-between gap-4 px-1">
                  <p className="text-[12.5px] text-ink-secondary">
                    {item.carouselSlides[slideIdx].caption}
                  </p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.carouselSlides.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSlideIdx(idx)}
                        aria-label={`Go to slide ${idx + 1}`}
                        className={cn(
                          "h-1.5 rounded-full transition-all",
                          idx === slideIdx
                            ? "w-5 bg-accent"
                            : "w-1.5 bg-border-strong hover:bg-ink-tertiary"
                        )}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Cover Image for Blogs without carousel */}
            {!item.carouselSlides && item.coverUrl && (
              <div className="mt-8 overflow-hidden rounded-[16px] border border-hairline shadow-card">
                <img
                  src={item.coverUrl}
                  alt={item.title}
                  className="w-full aspect-[16/10] object-cover"
                />
              </div>
            )}

            {/* X Unrolled Thread Timeline */}
            {item.threadPosts && item.threadPosts.length > 0 && (
              <div className="mt-10 space-y-0">
                {item.threadPosts.map((post, idx) => (
                  <div key={post.id} className="relative flex gap-4 pb-7">
                    {/* Vertical Thread Connector Line */}
                    <div className="flex flex-col items-center shrink-0">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface font-mono text-[11px] font-semibold text-ink-primary tabular">
                        {post.index}
                      </span>
                      {idx < item.threadPosts!.length - 1 && (
                        <div className="mt-2 w-[1.5px] flex-1 bg-border-strong" />
                      )}
                    </div>
                    <div
                      className={cn(
                        "flex-1 pt-0.5 leading-[1.68]",
                        fontFamily === "serif" ? "font-serif" : "font-sans"
                      )}
                      style={{ fontSize: `${fontSize}px` }}
                    >
                      <div className={cn("mb-1.5 flex items-center gap-2 text-[12px]", mutedText)}>
                        <span className="font-semibold opacity-95">{item.authorName}</span>
                        <span className="font-mono text-[11px]">{item.authorHandle}</span>
                        <span>·</span>
                        <span className="font-mono text-[11px]">{post.timestamp}</span>
                      </div>
                      <p className="whitespace-pre-line">
                        {renderInlineText(post.text, itemHighlights, (hl) => {
                          setNotesOpen(true);
                          pushToast(hl.note ? `Note: ${hl.note}` : "Highlighted passage");
                        })}
                      </p>
                      {post.mediaUrl && (
                        <figure className="mt-4 overflow-hidden rounded-[12px] border border-hairline bg-surface">
                          <img
                            src={post.mediaUrl}
                            alt={post.mediaCaption || "Thread media"}
                            className="w-full object-cover"
                          />
                          {post.mediaCaption && (
                            <figcaption className="px-3 py-2 text-[12px] text-ink-secondary border-t border-hairline">
                              {post.mediaCaption}
                            </figcaption>
                          )}
                        </figure>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Blog / LinkedIn Reader Markdown Body */}
            {item.readerMarkdown && (
              <div
                className={cn(
                  "mt-10 leading-[1.74]",
                  fontFamily === "serif" ? "font-serif" : "font-sans"
                )}
                style={{ fontSize: `${fontSize}px` }}
              >
                <SafeMarkdown
                  markdown={item.readerMarkdown}
                  highlights={itemHighlights}
                  onHighlightClick={(hl) => {
                    setNotesOpen(true);
                    pushToast(hl.note ? `Note: ${hl.note}` : "Highlighted passage");
                  }}
                />
              </div>
            )}

            {/* End-of-article calm completion action */}
            <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-6 pb-12">
              <span className={cn("text-[13px]", mutedText)}>
                Finished reading? Keep your inbox spotless.
              </span>
              <button
                type="button"
                onClick={() => {
                  setItemStatus(item.id, "archived");
                  closeItem();
                }}
                className="pressable inline-flex items-center gap-2 rounded-[10px] bg-accent px-4 py-2 text-[13px] font-medium text-white hover:bg-accent-hover"
              >
                <Archive className="h-4 w-4" />
                Mark Finished &amp; Archive
              </button>
            </div>
          </article>
        </div>

        {/* Collapsible Marginalia / Highlights Drawer (Desktop side rail + Mobile overlay sheet) */}
        {notesOpen && (
          <div
            onClick={() => setNotesOpen(false)}
            className="fixed inset-0 z-40 flex justify-end bg-black/40 lg:static lg:inset-auto lg:z-auto lg:bg-transparent"
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-[min(90vw,340px)] lg:w-[336px] shrink-0 flex-col border-l border-hairline bg-sidebar text-ink-primary shadow-floating lg:shadow-none"
            >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-hairline">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-accent" />
                <h2 className="text-[13px] font-semibold">Marginalia</h2>
                <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10.5px] text-ink-secondary tabular">
                  {itemHighlights.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setNotesOpen(false)}
                aria-label="Close marginalia drawer"
                className="rounded-md p-1 text-ink-tertiary hover:bg-muted hover:text-ink-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto quiet-scroll p-4 space-y-3">
              {itemHighlights.length === 0 ? (
                <div className="rounded-[12px] border border-dashed border-border-strong p-5 text-center">
                  <Highlighter className="mx-auto h-5 w-5 text-ink-tertiary" />
                  <p className="mt-2 text-[12.5px] font-medium text-ink-primary">
                    No highlights yet
                  </p>
                  <p className="mt-1 text-[12px] text-ink-secondary leading-relaxed">
                    Drag across any passage in the reader to save color-coded quotes and personal notes.
                  </p>
                </div>
              ) : (
                itemHighlights.map((hl) => (
                  <div
                    key={hl.id}
                    className="rounded-[12px] bg-surface p-3.5 shadow-card space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {HIGHLIGHT_COLOR_LIST.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => updateHighlight(hl.id, { color: c })}
                            aria-label={`Set highlight color ${c}`}
                            style={{ backgroundColor: HIGHLIGHT_COLORS[c].dotVar }}
                            className={cn(
                              "h-3 w-3 rounded-full transition-transform",
                              hl.color === c
                                ? "scale-125 ring-2 ring-offset-1 ring-ink-primary/30"
                                : "opacity-40 hover:opacity-100"
                            )}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteHighlight(hl.id)}
                        aria-label="Delete highlight"
                        className="rounded p-1 text-ink-tertiary hover:bg-muted hover:text-[#DC2626]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <blockquote
                      className="rounded-[6px] px-2.5 py-1.5 text-[12.5px] leading-relaxed text-ink-primary"
                      style={{
                        backgroundColor: HIGHLIGHT_COLORS[hl.color].bgVar,
                        borderLeft: `2.5px solid ${HIGHLIGHT_COLORS[hl.color].dotVar}`,
                      }}
                    >
                      {hl.quoteText}
                    </blockquote>
                    <textarea
                      value={hl.note ?? ""}
                      onChange={(e) =>
                        updateHighlight(hl.id, { note: e.target.value })
                      }
                      placeholder="Add a personal note…"
                      rows={hl.note ? 2 : 1}
                      className="w-full resize-none rounded-[7px] border border-transparent bg-transparent px-1.5 py-1 text-[12px] text-ink-secondary placeholder:text-ink-tertiary focus:border-border-strong focus:bg-canvas focus:outline-none"
                    />
                  </div>
                ))
              )}
            </div>
          </aside>
          </div>
        )}
      </div>

      {/* Silky Floating Text Selection Highlight Toolbar */}
      {selection && (
        <div
          style={{
            top: selection.rect.top,
            left: selection.rect.left,
            transform: "translate(-50%, -100%)",
            animation: "toolbarPop 140ms cubic-bezier(0.23, 1, 0.32, 1)",
          }}
          className="fixed z-[90] rounded-[12px] bg-[#191A1E] text-[#F3F1EC] p-2 shadow-floating ring-1 ring-white/10"
        >
          <style jsx>{`
            @keyframes toolbarPop {
              from {
                opacity: 0;
                transform: translate(-50%, -94%) scale(0.95);
              }
              to {
                opacity: 1;
                transform: translate(-50%, -100%) scale(1);
              }
            }
          `}</style>
          {!noteInputOpen ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 px-1">
                {HIGHLIGHT_COLOR_LIST.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setPendingColor(c);
                      commitHighlight(c);
                    }}
                    title={`Highlight ${HIGHLIGHT_COLORS[c].label}`}
                    aria-label={`Highlight ${HIGHLIGHT_COLORS[c].label}`}
                    style={{ backgroundColor: HIGHLIGHT_COLORS[c].hex }}
                    className="pressable h-5 w-5 rounded-full ring-1 ring-white/25 hover:scale-110"
                  />
                ))}
              </div>
              <span className="h-4 w-px bg-white/15" />
              <button
                type="button"
                onClick={() => setNoteInputOpen(true)}
                className="pressable inline-flex items-center gap-1 rounded-[7px] px-2 py-1 text-[12px] font-medium hover:bg-white/10"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Note
              </button>
              <button
                type="button"
                onClick={() => setSelection(null)}
                aria-label="Cancel highlight"
                className="rounded-[7px] p-1 text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitHighlight(pendingColor, noteDraft);
              }}
              className="flex w-72 flex-col gap-2 p-1"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  {HIGHLIGHT_COLOR_LIST.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setPendingColor(c)}
                      style={{ backgroundColor: HIGHLIGHT_COLORS[c].hex }}
                      className={cn(
                        "h-4 w-4 rounded-full",
                        pendingColor === c
                          ? "ring-2 ring-white"
                          : "opacity-50"
                      )}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setNoteInputOpen(false)}
                  className="text-[11px] text-white/60 hover:text-white"
                >
                  Back
                </button>
              </div>
              <input
                type="text"
                autoFocus
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Write a quick annotation…"
                className="rounded-[8px] bg-white/10 px-2.5 py-1.5 text-[12.5px] text-white placeholder:text-white/45 focus:outline-none focus:ring-1 focus:ring-accent"
              />
              <button
                type="submit"
                className="pressable rounded-[8px] bg-accent py-1.5 text-[12px] font-semibold text-white hover:bg-accent-hover"
              >
                Save Highlight
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
