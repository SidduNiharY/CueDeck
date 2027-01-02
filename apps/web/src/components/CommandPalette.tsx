"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  CornerDownLeft,
  FileText,
  Lightbulb,
  ListChecks,
  Search,
  StickyNote,
} from "lucide-react";
import { useCueDeck } from "@/lib/store";
import { cn, IDEA_STATUS_META, safeExternalUrl } from "@/lib/utils";
import { PlatformBadge } from "./BrandMarks";

const MATCH_LABEL: Record<string, string> = {
  title: "Title",
  idea_notes: "Note match",
  checklist: "Checklist",
  excerpt: "Excerpt backup",
  tag: "Tag",
  domain: "Domain",
};

/**
 * Zero-animation instant Cmd+K search across titles, domains, tags,
 * personal Idea notes, checklists, and saved excerpt backups.
 * Enter -> opens Idea Panel · Cmd/Ctrl+Enter -> redirects straight to external URL.
 */
export function CommandPalette() {
  const { isCommandOpen, setCommandOpen, searchLibrary, openIdeaPanel } =
    useCueDeck();
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const hits = useMemo(() => searchLibrary(query), [searchLibrary, query]);

  useEffect(() => {
    if (isCommandOpen) {
      setQuery("");
      setActiveIdx(0);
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
        if (!hit) return;
        e.preventDefault();
        if (e.metaKey || e.ctrlKey) {
          window.open(
            safeExternalUrl(hit.item.canonicalUrl),
            "_blank",
            "noopener,noreferrer"
          );
        } else {
          openIdeaPanel(hit.item.id);
        }
        setCommandOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isCommandOpen, hits, activeIdx, openIdeaPanel, setCommandOpen]);

  if (!isCommandOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center bg-black/50 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={() => setCommandOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Instant search"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[640px] flex-col overflow-hidden rounded-[16px] bg-elevated shadow-floating border border-hairline"
      >
        <div className="flex items-center gap-3 border-b border-hairline px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-accent" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search titles, domains, Idea notes, checklists, or excerpt backups…"
            className="flex-1 bg-transparent text-[14.5px] text-ink-primary placeholder:text-ink-tertiary focus:outline-none"
          />
          <kbd className="rounded-[6px] border border-hairline bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-ink-tertiary">
            Esc
          </kbd>
        </div>

        {!query && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-subtle bg-sidebar/60 px-4 py-2 text-[11.5px] text-ink-secondary">
            <span>Try searching notes or steps:</span>
            {["idempotency", "OPFS", "prefetch", "BlurHash"].map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setQuery(term)}
                className="rounded-full border border-hairline bg-surface px-2 py-0.5 font-mono text-[10.5px] text-ink-primary hover:border-accent hover:text-accent"
              >
                {term}
              </button>
            ))}
          </div>
        )}

        <div className="max-h-[420px] overflow-y-auto quiet-scroll p-2">
          {hits.length === 0 ? (
            <div className="py-12 text-center">
              <p className="font-serif text-[19px] text-ink-primary">
                No matches for “{query}”
              </p>
              <p className="mt-1 text-[12.5px] text-ink-tertiary">
                Try a keyword like <span className="font-mono">idempotency</span>,{" "}
                <span className="font-mono">DLQ</span>, or{" "}
                <span className="font-mono">SQLite</span>.
              </p>
            </div>
          ) : (
            hits.map((hit, idx) => {
              const selected = idx === activeIdx;
              const statusMeta = IDEA_STATUS_META[hit.item.ideaStatus];
              return (
                <div
                  key={hit.id}
                  onMouseEnter={() => setActiveIdx(idx)}
                  className={cn(
                    "flex items-start gap-3 rounded-[10px] px-3 py-2.5",
                    selected ? "bg-accent-soft" : "hover:bg-surface-hover"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      openIdeaPanel(hit.item.id);
                      setCommandOpen(false);
                    }}
                    className="flex flex-1 min-w-0 items-start gap-3 text-left"
                  >
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-hairline bg-surface text-ink-secondary">
                      {hit.matchedField === "idea_notes" ? (
                        <StickyNote className="h-3.5 w-3.5 text-accent" />
                      ) : hit.matchedField === "checklist" ? (
                        <ListChecks className="h-3.5 w-3.5 text-accent" />
                      ) : hit.item.isIdea ? (
                        <Lightbulb className="h-3.5 w-3.5 text-accent fill-accent" />
                      ) : (
                        <FileText className="h-3.5 w-3.5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-[13.5px] font-semibold text-ink-primary">
                          {hit.item.title}
                        </span>
                        <PlatformBadge
                          sourceType={hit.item.sourceType}
                          compact
                        />
                        {hit.item.isIdea && (
                          <span
                            style={{
                              color: statusMeta.fg,
                              backgroundColor: statusMeta.bg,
                            }}
                            className="rounded-full px-1.5 py-px text-[10px] font-semibold"
                          >
                            {statusMeta.label}
                          </span>
                        )}
                        {query && hit.matchedField !== "title" && (
                          <span className="rounded-full bg-muted px-1.5 py-px text-[10px] font-medium text-ink-secondary">
                            {MATCH_LABEL[hit.matchedField]}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[12px] text-ink-secondary">
                        {hit.snippet}
                      </p>
                    </div>
                  </button>

                  <div className="mt-1 flex shrink-0 items-center gap-1">
                    <a
                      href={safeExternalUrl(hit.item.canonicalUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setCommandOpen(false)}
                      title="Open original URL (⌘↵)"
                      aria-label={`Open ${hit.item.title} externally`}
                      className="rounded-[7px] p-1 text-ink-tertiary hover:bg-surface hover:text-accent"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                    {selected && (
                      <CornerDownLeft className="h-3.5 w-3.5 text-accent" />
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-hairline bg-sidebar/70 px-4 py-2 text-[11px] text-ink-tertiary">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="font-mono">↵</kbd> Idea Panel
            </span>
            <span>
              <kbd className="font-mono">⌘↵</kbd> Open external link
            </span>
          </div>
          <span className="font-mono tabular">&lt; 5ms local index</span>
        </div>
      </div>
    </div>
  );
}
