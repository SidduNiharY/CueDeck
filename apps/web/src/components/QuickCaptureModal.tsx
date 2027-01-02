"use client";

import React, { useEffect, useState } from "react";
import { Lightbulb, Link2, Sparkles, X } from "lucide-react";
import { useCueDeck } from "@/lib/store";
import type { IdeaPriority } from "@/lib/types";
import {
  cn,
  detectSourceType,
  getSourceLabel,
  IDEA_PRIORITY_LIST,
  IDEA_PRIORITY_META,
} from "@/lib/utils";
import { PlatformBadge } from "./BrandMarks";

export function QuickCaptureModal() {
  const { isCaptureOpen, setCaptureOpen, collections, addItem } = useCueDeck();

  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [isIdea, setIsIdea] = useState(false);
  const [ideaPriority, setIdeaPriority] = useState<IdeaPriority>("medium");
  const [ideaNotes, setIdeaNotes] = useState("");
  const [savedExcerpt, setSavedExcerpt] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [selectedCols, setSelectedCols] = useState<string[]>([]);

  useEffect(() => {
    if (!isCaptureOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCaptureOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isCaptureOpen, setCaptureOpen]);

  if (!isCaptureOpen) return null;

  const detected = url.trim() ? detectSourceType(url) : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    const tags = tagsInput
      .split(",")
      .map((t) => t.trim().toLowerCase().replace(/^#/, ""))
      .filter(Boolean);

    addItem({
      url: url.trim(),
      title: title.trim() || undefined,
      isIdea,
      ideaPriority,
      ideaNotes: ideaNotes.trim() || undefined,
      savedExcerpt: savedExcerpt.trim() || undefined,
      collectionIds: selectedCols,
      tags,
    });

    setUrl("");
    setTitle("");
    setIsIdea(false);
    setIdeaPriority("medium");
    setIdeaNotes("");
    setSavedExcerpt("");
    setTagsInput("");
    setSelectedCols([]);
    setCaptureOpen(false);
  };

  const toggleCol = (id: string) => {
    setSelectedCols((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const sectionName = detected
    ? detected === "youtube" || detected === "youtube_short"
      ? "Videos"
      : detected === "blog"
      ? "Blogs"
      : detected === "linkedin"
      ? "LinkedIn"
      : detected === "x"
      ? "X"
      : "Other Links"
    : null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[3px]"
      onClick={() => setCaptureOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Save link"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          animation: "capturePop 170ms cubic-bezier(0.23, 1, 0.32, 1)",
        }}
        className="w-full max-w-lg overflow-hidden rounded-[16px] bg-elevated shadow-floating border border-hairline"
      >
        <style jsx>{`
          @keyframes capturePop {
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
            <Link2 className="h-4 w-4 text-accent" />
            <div>
              <h2 className="font-serif text-[21px] font-medium leading-tight">
                Save Link
              </h2>
              <p className="text-[12px] text-ink-secondary">
                Auto-sorted by source type with permanent preview cover &amp; backup.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCaptureOpen(false)}
            aria-label="Close save modal"
            className="rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="capture-url"
                className="text-[12px] font-medium text-ink-secondary"
              >
                URL
              </label>
              {detected && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-secondary">
                  Routes to <strong>{sectionName}</strong>
                  <PlatformBadge sourceType={detected} />
                </span>
              )}
            </div>
            <input
              id="capture-url"
              type="text"
              autoFocus
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Paste YouTube, Blog, LinkedIn, X, GitHub, or any link…"
              className="w-full rounded-[10px] border border-hairline bg-canvas px-3.5 py-2.5 text-[13.5px] placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="capture-title"
              className="mb-1.5 block text-[12px] font-medium text-ink-secondary"
            >
              Title (optional)
            </label>
            <input
              id="capture-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Auto-fetched by worker if blank"
              className="w-full rounded-[10px] border border-hairline bg-canvas px-3.5 py-2 text-[13px] placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
            />
          </div>

          {/* Save straight to Ideas to Build toggle */}
          <div className="rounded-[12px] border border-hairline bg-canvas p-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Lightbulb
                  className={cn(
                    "h-4 w-4",
                    isIdea ? "text-accent fill-current" : "text-ink-tertiary"
                  )}
                />
                <span className="text-[13px] font-medium text-ink-primary">
                  Save straight to Ideas to Build
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isIdea}
                onClick={() => setIsIdea((v) => !v)}
                className={cn(
                  "relative h-5 w-10 rounded-full transition-colors",
                  isIdea ? "bg-accent" : "bg-muted border border-border-strong"
                )}
              >
                <span
                  className={cn(
                    "block h-4 w-4 rounded-full bg-white shadow-sm transition-transform",
                    isIdea ? "translate-x-[21px]" : "translate-x-[2px]"
                  )}
                />
              </button>
            </div>

            {isIdea && (
              <div className="space-y-2.5 pt-2 border-t border-hairline">
                <div className="flex items-center gap-1.5">
                  {IDEA_PRIORITY_LIST.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setIdeaPriority(p)}
                      className={cn(
                        "pressable inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium",
                        ideaPriority === p
                          ? "border-border-strong bg-surface text-ink-primary shadow-sm"
                          : "border-hairline text-ink-secondary"
                      )}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: IDEA_PRIORITY_META[p].fg }}
                      />
                      {IDEA_PRIORITY_META[p].label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={ideaNotes}
                  onChange={(e) => setIdeaNotes(e.target.value)}
                  placeholder="Quick note: why save this or how you'll implement it…"
                  className="w-full resize-none rounded-[9px] border border-hairline bg-surface px-3 py-2 text-[12.5px] placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Projects */}
          <div>
            <span className="mb-1.5 block text-[12px] font-medium text-ink-secondary">
              Project
            </span>
            <div className="flex flex-wrap gap-1.5">
              {collections.map((col) => {
                const active = selectedCols.includes(col.id);
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => toggleCol(col.id)}
                    className={cn(
                      "pressable inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px]",
                      active
                        ? "border-accent bg-accent-soft text-accent font-medium"
                        : "border-hairline bg-surface text-ink-secondary hover:text-ink-primary"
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

          <div>
            <label
              htmlFor="capture-tags"
              className="mb-1.5 block text-[12px] font-medium text-ink-secondary"
            >
              Tags (comma separated)
            </label>
            <input
              id="capture-tags"
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="go, ui-craft, postgres"
              className="w-full rounded-[10px] border border-hairline bg-canvas px-3 py-2 text-[13px] placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-hairline">
            <span className="text-[11.5px] text-ink-tertiary">
              {detected
                ? `Detected: ${getSourceLabel(detected)} → ${sectionName}`
                : "Auto-detects YouTube, Blogs, LinkedIn, X & Other"}
            </span>
            <button
              type="submit"
              className="pressable inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-4 py-2 text-[13px] font-semibold text-white hover:bg-accent-hover"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isIdea ? "Save Idea" : "Save Link"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
