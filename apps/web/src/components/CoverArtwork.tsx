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
    bg: "linear-gradient(155deg, #F5F0E7 0%, #E9E2D4 100%)",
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
 * Reserved cover image slot with cached-image-safe shimmer placeholder and a
 * calm, minimal typographic fallback card (title + domain + accent dot).
 * Never mimics any source platform UI (no fake tweets, no LinkedIn chrome).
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
    } else if (!item.coverUrl) {
      setLoaded(false);
    }
  }, [item.coverUrl]);

  const themeIdx =
    deterministicSeed(item.id + item.domain) % FALLBACK_THEMES.length;
  const palette = FALLBACK_THEMES[themeIdx];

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
          <div className="relative h-full w-full flex items-center justify-center bg-[#181513]">
            <img
              src={item.coverUrl!}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover opacity-35 blur-2xl scale-125 pointer-events-none"
            />
            <div className="relative z-10 h-[88%] aspect-[9/16] overflow-hidden rounded-[8px] shadow-[0_8px_24px_rgba(0,0,0,0.45)] ring-1 ring-white/15">
              <img
                ref={imgRef}
                src={item.coverUrl!}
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
              src={item.coverUrl!}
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
        /* Minimal editorial fallback card: title + domain + subtle accent dot */
        <div
          style={{ background: palette.bg, color: palette.ink }}
          className={cn(
            "fallback-cover-surface relative flex h-full w-full flex-col justify-center",
            compact ? "items-center p-2" : "px-6 pt-12 pb-10"
          )}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 h-32 w-32 opacity-20"
            style={{
              background: `radial-gradient(circle at top right, ${palette.accent}, transparent 70%)`,
            }}
          />

          {!compact ? (
            <div className="space-y-2.5">
              <p
                className="font-serif text-[18px] font-medium leading-[1.28] tracking-[-0.02em] line-clamp-3"
                style={{ color: palette.ink }}
              >
                {item.title}
              </p>
              <div className="flex items-center gap-2">
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: palette.accent }}
                />
                <span
                  className="font-mono text-[11px] truncate"
                  style={{ color: palette.muted }}
                >
                  {item.domain}
                </span>
              </div>
            </div>
          ) : (
            <span
              className="font-serif text-[15px] font-medium leading-none"
              style={{ color: palette.ink }}
            >
              {item.domain.slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
