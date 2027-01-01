"use client";

import React, { useEffect, useRef, useState } from "react";
import type { MediaItem } from "@/lib/types";
import { cn, deterministicSeed } from "@/lib/utils";

const FALLBACK_THEMES = [
  {
    bg: "linear-gradient(155deg, #1E1D1B 0%, #2A2420 100%)",
    ink: "#F3F1EC",
    muted: "#A8A29A",
    accent: "#EA7A45",
  },
  {
    bg: "linear-gradient(155deg, #F5F0E7 0%, #EAE3D5 100%)",
    ink: "#1C1917",
    muted: "#57534E",
    accent: "#C2410C",
  },
  {
    bg: "linear-gradient(155deg, #162022 0%, #1C2A2D 100%)",
    ink: "#F0F4F3",
    muted: "#95A8AA",
    accent: "#58B894",
  },
  {
    bg: "linear-gradient(155deg, #EEF2F6 0%, #E2E9F1 100%)",
    ink: "#18212B",
    muted: "#506275",
    accent: "#1D67A8",
  },
];

/**
 * Reserved cover slot with shimmer placeholder (safe against cached-image onLoad
 * races via imgRef.complete check) and a collision-free deterministic typographic
 * fallback cover for text-only posts (X threads, minimalist essays).
 */
export function CoverArtwork({
  item,
  aspectClass = "aspect-[16/10]",
  compact = false,
  className,
}: {
  item: MediaItem;
  aspectClass?: string;
  compact?: boolean;
  className?: string;
}) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const hasImage = Boolean(item.coverUrl) && !errored;
  const isShort = item.sourceType === "youtube_short";

  useEffect(() => {
    setErrored(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [item.coverUrl]);

  const themeIdx =
    deterministicSeed(item.id + item.title) % FALLBACK_THEMES.length;
  const palette = FALLBACK_THEMES[themeIdx];
  const hookText = item.threadPosts?.[0]?.text.split("\n")[0] ?? item.title;

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden bg-muted select-none",
        aspectClass,
        className
      )}
    >
      {hasImage ? (
        isShort ? (
          /* 9:16 Short framed gracefully inside horizontal card slot */
          <div className="relative h-full w-full flex items-center justify-center bg-[#181513]">
            <img
              src={item.coverUrl}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover opacity-35 blur-2xl scale-125 pointer-events-none"
            />
            <div className="relative z-10 h-[88%] aspect-[9/16] overflow-hidden rounded-[8px] shadow-[0_8px_24px_rgba(0,0,0,0.45)] ring-1 ring-white/15">
              <img
                ref={imgRef}
                src={item.coverUrl}
                alt={item.title}
                onLoad={() => setLoaded(true)}
                onError={() => setErrored(true)}
                className={cn(
                  "card-cover-img h-full w-full object-cover",
                  loaded ? "opacity-100" : "opacity-0"
                )}
              />
            </div>
          </div>
        ) : (
          <>
            {!loaded && (
              <div className="absolute inset-0 cover-shimmer" aria-hidden="true" />
            )}
            <img
              ref={imgRef}
              src={item.coverUrl}
              alt={item.title}
              onLoad={() => setLoaded(true)}
              onError={() => setErrored(true)}
              className={cn(
                "card-cover-img h-full w-full object-cover",
                loaded ? "opacity-100" : "opacity-0"
              )}
            />
          </>
        )
      ) : (
        /* Deterministic typographic fallback cover — clear safe zones around card pills */
        <div
          style={{
            background: palette.bg,
            color: palette.ink,
          }}
          className={cn(
            "fallback-cover-surface relative flex h-full w-full flex-col justify-center",
            compact ? "items-center p-2" : "px-6 pt-11 pb-11"
          )}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 h-32 w-32 opacity-20"
            style={{
              background: `radial-gradient(circle at top right, ${palette.accent}, transparent 70%)`,
            }}
          />

          {!compact && item.authorHandle && (
            <span
              className="absolute right-4 top-3.5 font-mono text-[10.5px] opacity-80"
              style={{ color: palette.muted }}
            >
              {item.authorHandle}
            </span>
          )}

          {!compact ? (
            <div className="space-y-2">
              <p
                className="font-serif text-[16.5px] leading-[1.36] tracking-[-0.015em] line-clamp-3"
                style={{ color: palette.ink }}
              >
                “{hookText}”
              </p>
              <p
                className="font-sans text-[11.5px] font-medium"
                style={{ color: palette.accent }}
              >
                — {item.authorName}
              </p>
            </div>
          ) : (
            <span
              className="font-serif text-[16px] font-medium leading-none"
              style={{ color: palette.ink }}
            >
              {(item.authorName || "CD")
                .split(/\s+/)
                .slice(0, 2)
                .map((p) => p[0])
                .join("")
                .toUpperCase()}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
