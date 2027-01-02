"use client";

import React from "react";
import { Play, BookOpen, Film, Globe } from "lucide-react";
import type { SourceType } from "@/lib/types";
import { cn, getSourceLabel } from "@/lib/utils";

/** Minimal editorial CueDeck mark: layered visual cue cards with play notch */
export function CueDeckMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={cn("h-6 w-6 shrink-0", className)}
    >
      <rect x="3" y="5" width="18" height="18" rx="4.5" fill="var(--accent)" />
      <rect
        x="8"
        y="2.5"
        width="17"
        height="17"
        rx="4"
        fill="var(--bg-surface)"
        stroke="var(--ink-primary)"
        strokeWidth="1.5"
        strokeOpacity="0.85"
      />
      <path d="M14.2 8.2L19.4 11L14.2 13.8V8.2Z" fill="var(--accent)" />
    </svg>
  );
}

export function PlatformGlyph({
  sourceType,
  className,
}: {
  sourceType: SourceType;
  className?: string;
}) {
  if (sourceType === "youtube") {
    return <Play className={cn("h-3 w-3 fill-current", className)} />;
  }
  if (sourceType === "youtube_short") {
    return <Film className={cn("h-3 w-3", className)} />;
  }
  if (sourceType === "x") {
    return (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={cn("h-3 w-3 fill-current", className)}
      >
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    );
  }
  if (sourceType === "linkedin") {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "font-sans text-[10px] font-bold leading-none tracking-tight",
          className
        )}
      >
        in
      </span>
    );
  }
  if (sourceType === "other") {
    return <Globe className={cn("h-3 w-3", className)} />;
  }
  return <BookOpen className={cn("h-3 w-3", className)} />;
}

export function PlatformBadge({
  sourceType,
  compact = false,
  className,
}: {
  sourceType: SourceType;
  compact?: boolean;
  className?: string;
}) {
  const colorVar: Record<SourceType, string> = {
    youtube: "var(--brand-youtube)",
    youtube_short: "var(--brand-youtube)",
    blog: "var(--brand-blog)",
    linkedin: "var(--brand-linkedin)",
    x: "var(--brand-x)",
    other: "var(--brand-other)",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium leading-none tracking-[-0.01em] bg-surface/90 text-ink-primary backdrop-blur-sm border border-hairline",
        className
      )}
    >
      <span
        style={{ color: colorVar[sourceType] }}
        className="inline-flex items-center"
      >
        <PlatformGlyph sourceType={sourceType} />
      </span>
      {!compact && (
        <span>{sourceType === "x" ? "Post" : getSourceLabel(sourceType)}</span>
      )}
    </span>
  );
}
