"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileText,
  Highlighter,
  Play,
  Trash2,
  X,
} from "lucide-react";
import { useCueDeck } from "@/lib/store";
import {
  downloadMarkdownFile,
  formatHighlightsExport,
  type ExportFormat,
} from "@/lib/export";
import type { HighlightColor, HighlightKind, SourceType } from "@/lib/types";
import {
  cn,
  formatDuration,
  HIGHLIGHT_COLORS,
  HIGHLIGHT_COLOR_LIST,
} from "@/lib/utils";
import { PlatformBadge } from "./BrandMarks";

export function HighlightsVault() {
  const {
    highlights,
    items,
    openItem,
    deleteHighlight,
    updateHighlight,
    pushToast,
  } = useCueDeck();

  const [kindFilter, setKindFilter] = useState<"all" | HighlightKind>("all");
  const [colorFilter, setColorFilter] = useState<"all" | HighlightColor>("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | SourceType>("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("obsidian");
  const [copied, setCopied] = useState(false);

  const itemsById = useMemo(
    () => new Map(items.map((i) => [i.id, i])),
    [items]
  );

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const h of highlights) {
      const it = itemsById.get(h.itemId);
      it?.tags.forEach((t) => set.add(t));
    }
    return Array.from(set).sort();
  }, [highlights, itemsById]);

  const filtered = useMemo(() => {
    return highlights.filter((h) => {
      const item = itemsById.get(h.itemId);
      if (!item) return false;
      if (kindFilter !== "all" && h.kind !== kindFilter) return false;
      if (colorFilter !== "all" && h.color !== colorFilter) return false;
      if (sourceFilter !== "all" && item.sourceType !== sourceFilter) return false;
      if (tagFilter !== "all" && !item.tags.includes(tagFilter)) return false;
      return true;
    });
  }, [highlights, itemsById, kindFilter, colorFilter, sourceFilter, tagFilter]);

  const textCount = highlights.filter((h) => h.kind === "text").length;
  const videoCount = highlights.filter((h) => h.kind === "video_timestamp").length;

  const exportPreview = useMemo(
    () => formatHighlightsExport(filtered, itemsById, exportFormat),
    [filtered, itemsById, exportFormat]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportPreview);
      setCopied(true);
      pushToast(`Copied ${exportFormat} export to clipboard`, { tone: "accent" });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      pushToast("Copy unavailable — use Download .md instead", { tone: "error" });
    }
  };

  const handleDownload = () => {
    downloadMarkdownFile(
      `cuedeck-highlights-${exportFormat}-${new Date().toISOString().slice(0, 10)}.md`,
      exportPreview
    );
    pushToast("Downloaded Markdown file", { tone: "accent" });
  };

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-7 lg:px-10 py-6 sm:py-8">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-serif text-[30px] sm:text-[34px] font-medium leading-[1.1] tracking-[-0.028em]">
              Highlights Vault
            </h1>
            <span className="mt-1 inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 font-mono text-[11.5px] font-medium text-ink-secondary tabular">
              {filtered.length}
            </span>
          </div>
          <p className="mt-1.5 text-[13.5px] text-ink-secondary">
            <span className="font-mono tabular">{textCount}</span> text passages &amp;{" "}
            <span className="font-mono tabular">{videoCount}</span> video moments unified across every source.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExportOpen(true)}
          className="pressable inline-flex items-center justify-center gap-2 rounded-[10px] bg-accent px-4 py-2 text-[13px] font-semibold text-white shadow-sm hover:bg-accent-hover"
        >
          <Download className="h-4 w-4" />
          Export Markdown / Obsidian
        </button>
      </header>

      {/* Filter Bar */}
      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-[14px] border border-hairline bg-surface p-3 shadow-card">
        {/* Kind */}
        <div className="inline-flex rounded-[9px] bg-muted p-0.5">
          {([
            { id: "all", label: "All" },
            { id: "text", label: "Text" },
            { id: "video_timestamp", label: "Video Moments" },
          ] as const).map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setKindFilter(k.id)}
              className={cn(
                "pressable rounded-[7px] px-2.5 py-1 text-[12px] font-medium",
                kindFilter === k.id
                  ? "bg-surface text-ink-primary shadow-sm"
                  : "text-ink-secondary hover:text-ink-primary"
              )}
            >
              {k.label}
            </button>
          ))}
        </div>

        <span className="hidden sm:block h-5 w-px bg-hairline" />

        {/* Color Swatches */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setColorFilter("all")}
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-medium border",
              colorFilter === "all"
                ? "border-ink-primary bg-ink-primary text-canvas"
                : "border-hairline text-ink-secondary"
            )}
          >
            All colors
          </button>
          {HIGHLIGHT_COLOR_LIST.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColorFilter(colorFilter === c ? "all" : c)}
              aria-label={`Filter by ${HIGHLIGHT_COLORS[c].label}`}
              title={HIGHLIGHT_COLORS[c].label}
              style={{ backgroundColor: HIGHLIGHT_COLORS[c].dotVar }}
              className={cn(
                "pressable h-5 w-5 rounded-full",
                colorFilter === c
                  ? "ring-2 ring-offset-2 ring-ink-primary/40 scale-110"
                  : "opacity-55 hover:opacity-100"
              )}
            />
          ))}
        </div>

        <span className="hidden sm:block h-5 w-px bg-hairline" />

        {/* Source Select */}
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as "all" | SourceType)}
          aria-label="Filter by platform"
          className="rounded-[8px] border border-hairline bg-canvas px-2.5 py-1 text-[12px] text-ink-primary focus:border-accent focus:outline-none"
        >
          <option value="all">All platforms</option>
          <option value="youtube">YouTube</option>
          <option value="youtube_short">Shorts</option>
          <option value="blog">Blogs</option>
          <option value="linkedin">LinkedIn</option>
          <option value="x">X Threads</option>
        </select>

        {/* Tag Select */}
        <select
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          aria-label="Filter by tag"
          className="rounded-[8px] border border-hairline bg-canvas px-2.5 py-1 text-[12px] text-ink-primary focus:border-accent focus:outline-none"
        >
          <option value="all">All tags</option>
          {availableTags.map((t) => (
            <option key={t} value={t}>
              #{t}
            </option>
          ))}
        </select>
      </div>

      {/* Highlights Grid */}
      {filtered.length === 0 ? (
        <div className="mt-10 rounded-[16px] border border-dashed border-border-strong bg-surface/50 px-6 py-16 text-center">
          <Highlighter className="mx-auto h-6 w-6 text-ink-tertiary" />
          <p className="mt-3 font-serif text-[21px]">No matching highlights</p>
          <p className="mt-1 text-[13px] text-ink-secondary">
            Adjust filters or highlight passages inside any Reader article or YouTube talk.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((hl) => {
            const item = itemsById.get(hl.itemId);
            if (!item) return null;
            const isVideo = hl.kind === "video_timestamp";
            const colorCfg = HIGHLIGHT_COLORS[hl.color];

            return (
              <article
                key={hl.id}
                className="media-card-surface flex flex-col rounded-[14px] p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <PlatformBadge sourceType={item.sourceType} />
                    {isVideo && (
                      <button
                        type="button"
                        onClick={() => openItem(item.id, hl.startOffsetOrSec)}
                        style={{
                          backgroundColor: colorCfg.bgVar,
                          color: colorCfg.dotVar,
                        }}
                        className="pressable inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular"
                      >
                        <Play className="h-2.5 w-2.5 fill-current" />
                        {formatDuration(hl.startOffsetOrSec)} –{" "}
                        {formatDuration(hl.endOffsetOrSec)}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {HIGHLIGHT_COLOR_LIST.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Change highlight to ${c}`}
                        onClick={() => updateHighlight(hl.id, { color: c })}
                        style={{ backgroundColor: HIGHLIGHT_COLORS[c].dotVar }}
                        className={cn(
                          "h-2.5 w-2.5 rounded-full transition-transform",
                          hl.color === c
                            ? "scale-125 ring-1 ring-offset-1 ring-ink-primary/30"
                            : "opacity-30 hover:opacity-90"
                        )}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => deleteHighlight(hl.id)}
                      aria-label="Delete highlight"
                      className="ml-1 rounded p-1 text-ink-tertiary hover:bg-muted hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <blockquote
                  className="mt-3.5 rounded-[9px] px-3.5 py-2.5 font-serif text-[16px] leading-[1.58] text-ink-primary"
                  style={{
                    backgroundColor: colorCfg.bgVar,
                    borderLeft: `3px solid ${colorCfg.dotVar}`,
                  }}
                >
                  {hl.quoteText}
                </blockquote>

                {hl.note && (
                  <p className="mt-3 text-[13px] leading-relaxed text-ink-secondary">
                    <span className="font-semibold text-ink-primary">Note:</span>{" "}
                    {hl.note}
                  </p>
                )}

                <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-subtle text-[12px]">
                  <button
                    type="button"
                    onClick={() =>
                      openItem(
                        item.id,
                        isVideo ? hl.startOffsetOrSec : undefined
                      )
                    }
                    className="truncate text-left font-medium text-ink-secondary hover:text-accent transition-colors"
                  >
                    {item.title}
                  </button>
                  <span className="shrink-0 font-mono text-[10.5px] text-ink-tertiary">
                    {isVideo ? "Jump →" : "Open →"}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Live Markdown / Obsidian / Notion Export Modal */}
      {exportOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[3px]"
          onClick={() => setExportOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Export highlights"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              animation: "exportPop 180ms cubic-bezier(0.23, 1, 0.32, 1)",
            }}
            className="flex max-h-[86vh] w-full max-w-2xl flex-col rounded-[16px] bg-elevated shadow-floating overflow-hidden"
          >
            <style jsx>{`
              @keyframes exportPop {
                from {
                  opacity: 0;
                  transform: scale(0.96);
                }
                to {
                  opacity: 1;
                  transform: scale(1);
                }
              }
            `}</style>
            <div className="flex items-center justify-between px-5 py-4 border-b border-hairline">
              <div className="flex items-center gap-2.5">
                <FileText className="h-4 w-4 text-accent" />
                <div>
                  <h2 className="font-serif text-[20px] font-medium leading-tight">
                    Export Highlights
                  </h2>
                  <p className="text-[12px] text-ink-secondary">
                    {filtered.length} selected highlights ready for your knowledge base.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExportOpen(false)}
                aria-label="Close export modal"
                className="rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 px-5 py-3 bg-sidebar border-b border-hairline">
              <div className="inline-flex rounded-[9px] bg-muted p-0.5">
                {([
                  { id: "obsidian", label: "Obsidian" },
                  { id: "markdown", label: "Markdown" },
                  { id: "notion", label: "Notion" },
                ] as const).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setExportFormat(fmt.id)}
                    className={cn(
                      "pressable rounded-[7px] px-3 py-1 text-[12px] font-medium",
                      exportFormat === fmt.id
                        ? "bg-surface text-ink-primary shadow-sm"
                        : "text-ink-secondary hover:text-ink-primary"
                    )}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
              <span className="hidden sm:inline font-mono text-[11px] text-ink-tertiary">
                {exportFormat === "obsidian"
                  ? "YAML + callouts"
                  : exportFormat === "notion"
                  ? "Clean toggle list"
                  : "GFM blockquotes"}
              </span>
            </div>

            <pre className="flex-1 overflow-y-auto quiet-scroll bg-[#141519] p-5 font-mono text-[12px] leading-[1.6] text-[#E6E4DF] whitespace-pre-wrap">
              {exportPreview}
            </pre>

            <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-hairline bg-surface">
              <button
                type="button"
                onClick={handleCopy}
                className="pressable inline-flex items-center gap-1.5 rounded-[9px] border border-hairline bg-surface px-3.5 py-2 text-[12.5px] font-medium hover:bg-surface-hover"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="pressable inline-flex items-center gap-1.5 rounded-[9px] bg-accent px-4 py-2 text-[12.5px] font-semibold text-white hover:bg-accent-hover"
              >
                <Download className="h-3.5 w-3.5" />
                Download .md
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
