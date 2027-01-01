"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CornerDownLeft,
  FileText,
  Highlighter,
  Play,
  Search,
} from "lucide-react";
import { useCueDeck } from "@/lib/store";
import { cn, formatDuration, HIGHLIGHT_COLORS } from "@/lib/utils";
import { PlatformBadge } from "./BrandMarks";

/**
 * Zero-animation instant Cmd+K search palette (per Emil Kowalski discipline:
 * keyboard-initiated actions triggered frequently must never animate).
 */
export function CommandPalette() {
  const { isCommandOpen, setCommandOpen, searchLibrary, openItem } = useCueDeck();
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const hits = useMemo(() => searchLibrary(query), [searchLibrary, query]);

  useEffect(() => {
    if (isCommandOpen) {
      setQuery("");
      setActiveIdx(0);
      // Focus synchronously on open
      queueMicrotask(() => inputRef.current?.focus());
    }
  }, [isCommandOpen]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!isCommandOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setCommandOpen(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIdx((i) => Math.min(Math.max(0, hits.length - 1), i + 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === "Enter") {
        const hit = hits[activeIdx];
        if (hit) {
          e.preventDefault();
          openItem(hit.itemId, hit.timestampSec);
          setCommandOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isCommandOpen, hits, activeIdx, openItem, setCommandOpen]);

  if (!isCommandOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center bg-black/50 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={() => setCommandOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Instant library and transcript search"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[640px] flex-col overflow-hidden rounded-[16px] bg-elevated shadow-floating border border-hairline"
      >
        {/* Instant Search Input */}
        <div className="flex items-center gap-3 border-b border-hairline px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-accent" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search titles, highlights, markdown, or spoken YouTube transcripts…"
            className="flex-1 bg-transparent text-[14.5px] text-ink-primary placeholder:text-ink-tertiary focus:outline-none"
          />
          <kbd className="rounded-[6px] border border-hairline bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-ink-tertiary">
            Esc
          </kbd>
        </div>

        {/* Helpful quick query pills when blank */}
        {!query && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-subtle bg-sidebar/60 px-4 py-2 text-[11.5px] text-ink-secondary">
            <span>Try spoken video keywords:</span>
            {["idempotency", "backpressure", "BlurHash", "autovacuum"].map(
              (term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => setQuery(term)}
                  className="rounded-full border border-hairline bg-surface px-2 py-0.5 font-mono text-[10.5px] text-ink-primary hover:border-accent hover:text-accent"
                >
                  {term}
                </button>
              )
            )}
          </div>
        )}

        {/* Search Results */}
        <div className="max-h-[420px] overflow-y-auto quiet-scroll p-2">
          {hits.length === 0 ? (
            <div className="py-12 text-center">
              <p className="font-serif text-[19px] text-ink-primary">
                No matches for “{query}”
              </p>
              <p className="mt-1 text-[12.5px] text-ink-tertiary">
                Try a keyword like <span className="font-mono">idempotency</span>,{" "}
                <span className="font-mono">RabbitMQ</span>, or{" "}
                <span className="font-mono">delta cursor</span>.
              </p>
            </div>
          ) : (
            hits.map((hit, idx) => {
              const selected = idx === activeIdx;
              const isTranscript = hit.kind === "transcript";
              const isHighlight = hit.kind === "highlight";

              return (
                <button
                  key={hit.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    openItem(hit.itemId, hit.timestampSec);
                    setCommandOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-[10px] px-3 py-2.5 text-left",
                    selected ? "bg-accent-soft" : "hover:bg-surface-hover"
                  )}
                >
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-surface text-ink-secondary">
                    {isTranscript ? (
                      <Play className="h-3.5 w-3.5 text-accent fill-accent" />
                    ) : isHighlight ? (
                      <Highlighter
                        className="h-3.5 w-3.5"
                        style={{
                          color: hit.highlightColor
                            ? HIGHLIGHT_COLORS[hit.highlightColor].dotVar
                            : "var(--accent)",
                        }}
                      />
                    ) : (
                      <FileText className="h-3.5 w-3.5" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[13.5px] font-semibold text-ink-primary">
                        {hit.title}
                      </span>
                      <PlatformBadge sourceType={hit.item.sourceType} compact />
                      {hit.timestampSec !== undefined && (
                        <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 font-mono text-[10.5px] font-semibold text-white tabular">
                          {formatDuration(hit.timestampSec)}
                        </span>
                      )}
                      {isHighlight && !hit.timestampSec && (
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-ink-secondary">
                          Highlight
                        </span>
                      )}
                      {isTranscript && (
                        <span className="hidden sm:inline shrink-0 text-[10.5px] font-medium text-accent">
                          Transcript hit
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[12px] leading-relaxed text-ink-secondary">
                      {hit.snippet}
                    </p>
                  </div>

                  {selected && (
                    <CornerDownLeft className="mt-1.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-hairline bg-sidebar/70 px-4 py-2 text-[11px] text-ink-tertiary">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="font-mono">↑↓</kbd> Navigate
            </span>
            <span>
              <kbd className="font-mono">↵</kbd> Open / Jump to timestamp
            </span>
          </div>
          <span className="font-mono tabular">&lt; 5ms local index</span>
        </div>
      </div>
    </div>
  );
}
