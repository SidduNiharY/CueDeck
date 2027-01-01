import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  HighlightColor,
  MediaItem,
  SourceType,
  TimeBudgetFilter,
} from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(totalSeconds?: number): string {
  if (!totalSeconds || totalSeconds <= 0) return "0:00";
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatReadTime(seconds?: number): string {
  if (!seconds) return "1 min read";
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${mins} min read`;
}

export function getEffectiveDurationSeconds(item: MediaItem): number {
  if (item.sourceType === "youtube" || item.sourceType === "youtube_short") {
    return item.durationSeconds ?? 180;
  }
  return item.readTimeSeconds ?? 180;
}

export function matchesTimeBudget(
  item: MediaItem,
  budget: TimeBudgetFilter
): boolean {
  if (budget === "all") return true;
  const sec = getEffectiveDurationSeconds(item);
  // Matches docs/CONTRACT.md §2 canonical thresholds
  if (budget === "quick") return sec <= 180;
  if (budget === "break") return sec > 180 && sec <= 900;
  return sec >= 901;
}

export function detectSourceType(rawUrl: string): SourceType {
  const lower = rawUrl.trim().toLowerCase();
  if (lower.includes("youtube.com/shorts/") || lower.includes("/shorts/")) {
    return "youtube_short";
  }
  if (lower.includes("youtube.com") || lower.includes("youtu.be")) {
    return "youtube";
  }
  if (lower.includes("linkedin.com")) {
    return "linkedin";
  }
  if (lower.includes("x.com") || lower.includes("twitter.com")) {
    return "x";
  }
  return "blog";
}

export function extractDomain(rawUrl: string): string {
  try {
    const parsed = new URL(
      rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`
    );
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return "web.article";
  }
}

export function extractYouTubeId(rawUrl: string): string | undefined {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.includes("youtu.be")) {
      return parsed.pathname.slice(1).split("/")[0] || undefined;
    }
    const v = parsed.searchParams.get("v");
    if (v) return v;
    const match = parsed.pathname.match(/\/(shorts|embed)\/([a-zA-Z0-9_-]+)/);
    return match?.[2];
  } catch {
    return undefined;
  }
}

export function getSourceLabel(sourceType: SourceType): string {
  switch (sourceType) {
    case "youtube":
      return "YouTube";
    case "youtube_short":
      return "Short";
    case "linkedin":
      return "LinkedIn";
    case "x":
      return "X Thread";
    case "blog":
      return "Blog";
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function relativeDate(iso: string): string {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diffMin = Math.round((now - then) / 60000);
  if (diffMin < 2) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay === 1) return "yesterday";
  if (diffDay < 30) return `${diffDay}d ago`;
  const diffMo = Math.round(diffDay / 30);
  return `${diffMo}mo ago`;
}

export function formatSnoozeLabel(iso?: string): string {
  if (!iso) return "Snoozed";
  const date = new Date(iso);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export const HIGHLIGHT_COLORS: Record<
  HighlightColor,
  { label: string; dotVar: string; bgVar: string; hex: string }
> = {
  amber: {
    label: "Amber",
    dotVar: "var(--hl-amber-dot)",
    bgVar: "var(--hl-amber-bg)",
    hex: "#D97706",
  },
  emerald: {
    label: "Emerald",
    dotVar: "var(--hl-emerald-dot)",
    bgVar: "var(--hl-emerald-bg)",
    hex: "#059669",
  },
  sky: {
    label: "Sky",
    dotVar: "var(--hl-sky-dot)",
    bgVar: "var(--hl-sky-bg)",
    hex: "#0284C7",
  },
  rose: {
    label: "Rose",
    dotVar: "var(--hl-rose-dot)",
    bgVar: "var(--hl-rose-bg)",
    hex: "#E11D48",
  },
  violet: {
    label: "Violet",
    dotVar: "var(--hl-violet-dot)",
    bgVar: "var(--hl-violet-bg)",
    hex: "#7C3AED",
  },
};

export const HIGHLIGHT_COLOR_LIST: HighlightColor[] = [
  "amber",
  "emerald",
  "sky",
  "rose",
  "violet",
];

/** Deterministic editorial palette index for text-only fallback covers */
export function deterministicSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}
