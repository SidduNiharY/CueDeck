"use client";

import React, { useEffect, useState } from "react";
import { Link2, Sparkles, X, FileCode2 } from "lucide-react";
import { useCueDeck } from "@/lib/store";
import { cn, detectSourceType, getSourceLabel } from "@/lib/utils";
import { PlatformBadge } from "./BrandMarks";

export function QuickCaptureModal() {
  const { isCaptureOpen, setCaptureOpen, collections, addItem } = useCueDeck();

  const [tab, setTab] = useState<"url" | "snapshot">("url");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [authorName, setAuthorName] = useState("");
  const [rawText, setRawText] = useState("");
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
    if (!url.trim() && tab === "url") return;
    const finalUrl =
      url.trim() ||
      (tab === "snapshot"
        ? "https://www.linkedin.com/feed/snapshot"
        : "");
    if (!finalUrl) return;

    const tags = tagsInput
      .split(",")
      .map((t) => t.trim().toLowerCase().replace(/^#/, ""))
      .filter(Boolean);

    addItem({
      url: finalUrl,
      title: title.trim() || undefined,
      authorName: authorName.trim() || undefined,
      rawText: tab === "snapshot" ? rawText.trim() : undefined,
      collectionIds: selectedCols,
      tags,
    });

    setUrl("");
    setTitle("");
    setAuthorName("");
    setRawText("");
    setTagsInput("");
    setSelectedCols([]);
    setCaptureOpen(false);
  };

  const toggleCol = (id: string) => {
    setSelectedCols((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[3px]"
      onClick={() => setCaptureOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Quick capture media"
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
          <div>
            <h2 className="font-serif text-[21px] font-medium leading-tight">
              Quick Capture
            </h2>
            <p className="text-[12px] text-ink-secondary">
              Save in &lt;150ms — covers, Reader Markdown &amp; transcripts enrich async.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCaptureOpen(false)}
            aria-label="Close capture modal"
            className="rounded-[8px] p-1.5 text-ink-tertiary hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1 rounded-[10px] bg-muted p-1">
            <button
              type="button"
              onClick={() => setTab("url")}
              className={cn(
                "pressable inline-flex items-center justify-center gap-1.5 rounded-[7px] py-1.5 text-[12.5px] font-medium",
                tab === "url"
                  ? "bg-surface text-ink-primary shadow-sm"
                  : "text-ink-secondary"
              )}
            >
              <Link2 className="h-3.5 w-3.5" />
              Paste URL
            </button>
            <button
              type="button"
              onClick={() => setTab("snapshot")}
              className={cn(
                "pressable inline-flex items-center justify-center gap-1.5 rounded-[7px] py-1.5 text-[12.5px] font-medium",
                tab === "snapshot"
                  ? "bg-surface text-ink-primary shadow-sm"
                  : "text-ink-secondary"
              )}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              LinkedIn / X Snapshot
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="capture-url"
                className="text-[12px] font-medium text-ink-secondary"
              >
                {tab === "url" ? "Link URL" : "Source Post URL (optional)"}
              </label>
              {detected && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-secondary">
                  Detected <PlatformBadge sourceType={detected} />
                </span>
              )}
            </div>
            <input
              id="capture-url"
              type="text"
              autoFocus
              required={tab === "url"}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://youtube.com/watch?v=... or blog / LinkedIn / X"
              className="w-full rounded-[10px] border border-hairline bg-canvas px-3.5 py-2.5 text-[13.5px] placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                placeholder="Auto-fetched if blank"
                className="w-full rounded-[10px] border border-hairline bg-canvas px-3 py-2 text-[13px] placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="capture-author"
                className="mb-1.5 block text-[12px] font-medium text-ink-secondary"
              >
                Author (optional)
              </label>
              <input
                id="capture-author"
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Speaker or handle"
                className="w-full rounded-[10px] border border-hairline bg-canvas px-3 py-2 text-[13px] placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          {tab === "snapshot" && (
            <div>
              <label
                htmlFor="capture-raw"
                className="mb-1.5 block text-[12px] font-medium text-ink-secondary"
              >
                Pasted Post / Thread Text
              </label>
              <textarea
                id="capture-raw"
                rows={4}
                required
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste rendered LinkedIn post or X thread text to preserve it permanently without login walls…"
                className="w-full resize-none rounded-[10px] border border-hairline bg-canvas p-3 text-[13px] leading-relaxed placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
              />
            </div>
          )}

          {/* Collections picker */}
          <div>
            <span className="mb-1.5 block text-[12px] font-medium text-ink-secondary">
              Collections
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
              placeholder="distributed-systems, ui-craft, postgres"
              className="w-full rounded-[10px] border border-hairline bg-canvas px-3 py-2 text-[13px] placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-hairline">
            <span className="text-[11.5px] text-ink-tertiary">
              {detected
                ? `Will save as ${getSourceLabel(detected)}`
                : "Auto-detects YouTube, Shorts, LinkedIn, X & Blogs"}
            </span>
            <button
              type="submit"
              className="pressable inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-4 py-2 text-[13px] font-semibold text-white hover:bg-accent-hover"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Save to Inbox
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
