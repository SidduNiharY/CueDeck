"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Link2,
  Moon,
  Sun,
  Undo2,
} from "lucide-react";
import { CueDeckMark, PlatformBadge } from "@/components/BrandMarks";
import { useCueDeck } from "@/lib/store";
import type { MediaItem } from "@/lib/types";
import { cn, detectSourceType, extractDomain } from "@/lib/utils";

function extractFirstUrl(candidates: Array<string | null>): string | null {
  for (const raw of candidates) {
    if (!raw) continue;
    const match = raw.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
    if (match?.[0]) {
      return match[0].replace(/[.,;:!?)]+$/, "");
    }
  }
  return null;
}

function sectionForSource(sourceType: MediaItem["sourceType"]): {
  id: string;
  label: string;
} {
  switch (sourceType) {
    case "youtube":
    case "youtube_short":
      return { id: "videos", label: "Videos" };
    case "blog":
      return { id: "blogs", label: "Blogs" };
    case "linkedin":
      return { id: "linkedin", label: "LinkedIn" };
    case "x":
      return { id: "x", label: "X" };
    default:
      return { id: "other", label: "Other Links" };
  }
}

function ShareTargetInner() {
  const params = useSearchParams();
  const {
    hydrated,
    theme,
    toggleTheme,
    addItem,
    updateItem,
    deleteItemWithUndo,
  } = useCueDeck();

  const savedRef = useRef(false);
  const [savedItem, setSavedItem] = useState<MediaItem | null>(null);
  const [undone, setUndone] = useState(false);
  const [missingUrl, setMissingUrl] = useState(false);
  const [manualUrl, setManualUrl] = useState("");
  const [quickNote, setQuickNote] = useState("");

  useEffect(() => {
    if (!hydrated || savedRef.current) return;
    const urlParam = params.get("url");
    const textParam = params.get("text");
    const titleParam = params.get("title")?.trim();
    const extracted = extractFirstUrl([urlParam, textParam]);

    if (!extracted) {
      setMissingUrl(true);
      return;
    }

    // Guard against React StrictMode duplicate auto-save
    savedRef.current = true;
    const sourceType = detectSourceType(extracted);
    const cleanedExcerpt =
      textParam && textParam.trim() !== extracted
        ? textParam.replace(extracted, "").trim()
        : undefined;

    const item = addItem({
      url: extracted,
      sourceType,
      title: titleParam || undefined,
      savedExcerpt: cleanedExcerpt || undefined,
    });
    setSavedItem(item);
  }, [hydrated, params, addItem]);

  const handleManualSave = (e: React.FormEvent) => {
    e.preventDefault();
    const extracted = extractFirstUrl([manualUrl]) ?? (manualUrl.trim() ? `https://${manualUrl.trim()}` : null);
    if (!extracted) return;
    const item = addItem({ url: extracted });
    setSavedItem(item);
    setMissingUrl(false);
    setUndone(false);
  };

  const handlePromoteIdea = () => {
    if (!savedItem) return;
    const next = !savedItem.isIdea;
    updateItem(savedItem.id, { isIdea: next });
    setSavedItem({ ...savedItem, isIdea: next });
  };

  const handleNoteChange = (val: string) => {
    setQuickNote(val);
    if (!savedItem) return;
    updateItem(savedItem.id, { isIdea: true, ideaNotes: val });
    setSavedItem({ ...savedItem, isIdea: true, ideaNotes: val });
  };

  const handleUndo = () => {
    if (!savedItem) return;
    deleteItemWithUndo(savedItem.id);
    setUndone(true);
  };

  const targetSection = savedItem
    ? sectionForSource(savedItem.sourceType)
    : { id: "videos", label: "Videos" };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 text-ink-primary">
      <div className="absolute left-5 top-5 right-5 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-[14px] font-semibold tracking-[-0.02em]"
        >
          <CueDeckMark className="h-6 w-6" />
          <span>CueDeck</span>
        </Link>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="pressable rounded-[9px] border border-hairline bg-surface p-2 text-ink-secondary hover:text-ink-primary"
        >
          {theme === "light" ? (
            <Moon className="h-4 w-4" />
          ) : (
            <Sun className="h-4 w-4" />
          )}
        </button>
      </div>

      <div className="w-full max-w-[460px] rounded-[18px] border border-hairline bg-elevated p-6 sm:p-7 shadow-floating">
        {missingUrl && !savedItem ? (
          <form onSubmit={handleManualSave} className="space-y-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft text-accent">
              <Link2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-serif text-[26px] font-medium leading-tight">
                1-Tap Share Capture
              </h1>
              <p className="mt-1.5 text-[13px] text-ink-secondary">
                No URL was passed in the share payload. Paste any link below to save it straight into the right CueDeck section.
              </p>
            </div>
            <input
              type="text"
              autoFocus
              required
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              placeholder="https://youtube.com/watch?v=... or any link"
              className="w-full rounded-[10px] border border-hairline bg-canvas px-3.5 py-2.5 text-[13.5px] focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              className="pressable w-full rounded-[10px] bg-accent py-2.5 text-[13.5px] font-semibold text-white hover:bg-accent-hover"
            >
              Save Link
            </button>
          </form>
        ) : undone ? (
          <div className="text-center space-y-4 py-4">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-muted text-ink-tertiary">
              <Undo2 className="h-5 w-5" />
            </div>
            <h1 className="font-serif text-[24px] font-medium">
              Removed from {targetSection.label}
            </h1>
            <p className="text-[13px] text-ink-secondary">
              The shared link was undone and won’t clutter your deck.
            </p>
            <Link
              href="/"
              className="pressable inline-flex items-center justify-center gap-2 rounded-[10px] bg-accent px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-accent-hover"
            >
              Open CueDeck
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : savedItem ? (
          <div className="space-y-5">
            {/* Calm Confirmation Header */}
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#16A34A]/14 text-[#16A34A]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="font-serif text-[26px] font-medium leading-[1.12] tracking-[-0.024em]">
                  Saved to {targetSection.label}
                </h1>
                <p className="mt-1 text-[12.5px] text-ink-secondary">
                  Auto-saved in 1 click. Close this tab or promote it to an Idea below.
                </p>
              </div>
            </div>

            {/* Compact Saved Preview Card */}
            <div className="rounded-[12px] border border-hairline bg-canvas p-4 space-y-2">
              <div className="flex items-center gap-2">
                <PlatformBadge sourceType={savedItem.sourceType} />
                <span className="truncate font-mono text-[11px] text-ink-tertiary">
                  {extractDomain(savedItem.canonicalUrl)}
                </span>
              </div>
              <p className="font-sans text-[14.5px] font-semibold leading-snug text-ink-primary line-clamp-2">
                {savedItem.title}
              </p>
              <p className="truncate font-mono text-[11px] text-ink-tertiary">
                {savedItem.canonicalUrl}
              </p>
            </div>

            {/* 1-Tap Promote to Idea to Build */}
            <div className="rounded-[12px] border border-hairline bg-surface p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Lightbulb
                    className={cn(
                      "h-4 w-4",
                      savedItem.isIdea
                        ? "text-accent fill-current"
                        : "text-ink-tertiary"
                    )}
                  />
                  <span className="text-[13px] font-semibold text-ink-primary">
                    Promote to Idea to Build
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={savedItem.isIdea}
                  onClick={handlePromoteIdea}
                  className={cn(
                    "relative h-6 w-11 rounded-full transition-colors",
                    savedItem.isIdea
                      ? "bg-accent"
                      : "bg-muted border border-border-strong"
                  )}
                >
                  <span
                    className={cn(
                      "block h-5 w-5 rounded-full bg-white shadow-sm transition-transform",
                      savedItem.isIdea
                        ? "translate-x-[22px]"
                        : "translate-x-[2px]"
                    )}
                  />
                </button>
              </div>
              {savedItem.isIdea && (
                <textarea
                  rows={2}
                  value={quickNote}
                  onChange={(e) => handleNoteChange(e.target.value)}
                  placeholder="Optional quick note on how you’ll build this…"
                  className="w-full resize-none rounded-[9px] border border-hairline bg-canvas px-3 py-2 text-[12.5px] placeholder:text-ink-tertiary focus:border-accent focus:outline-none"
                />
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleUndo}
                className="pressable inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-hairline bg-surface px-4 py-2.5 text-[13px] font-medium text-ink-secondary hover:border-[#DC2626]/40 hover:text-[#DC2626]"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </button>
              <Link
                href={`/?section=${savedItem.isIdea ? "ideas" : targetSection.id}`}
                className="pressable flex-1 inline-flex items-center justify-center gap-2 rounded-[10px] bg-accent px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-accent-hover"
              >
                Open in CueDeck
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="py-10 text-center text-[13px] text-ink-secondary">
            Saving shared link…
          </div>
        )}
      </div>
    </div>
  );
}

export default function SharePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas text-ink-secondary text-[13px]">
          Saving shared link…
        </div>
      }
    >
      <ShareTargetInner />
    </Suspense>
  );
}
