import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type {
  ContentSection,
  IdeaPriority,
  IdeaStatus,
  MediaItem,
  SourceType,
  TimeBudgetFilter,
} from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(totalSeconds?: number | null): string {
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

export function formatReadTime(seconds?: number | null): string {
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
  // Matches docs/CONTRACT.md canonical thresholds
  if (budget === "quick") return sec <= 180;
  if (budget === "break") return sec > 180 && sec <= 900;
  return sec >= 901;
}

export function matchesSection(
  item: MediaItem,
  section: ContentSection
): boolean {
  switch (section) {
    case "videos":
      return item.sourceType === "youtube" || item.sourceType === "youtube_short";
    case "blogs":
      return item.sourceType === "blog";
    case "linkedin":
      return item.sourceType === "linkedin";
    case "x":
      return item.sourceType === "x";
    case "other":
      return item.sourceType === "other";
    case "ideas":
      return item.isIdea;
  }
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
  // Heuristic for well-known developer blogs/articles vs general tool/docs links
  if (
    lower.includes("blog") ||
    lower.includes("medium.com") ||
    lower.includes("substack.com") ||
    lower.includes("dev.to") ||
    lower.includes("hashnode") ||
    lower.includes("/post") ||
    lower.includes("/article") ||
    lower.includes("engineering.") ||
    lower.includes("newsletter")
  ) {
    return "blog";
  }
  return "other";
}

export function extractDomain(rawUrl: string): string {
  try {
    const parsed = new URL(
      rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`
    );
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return "link";
  }
}

export function getSourceLabel(sourceType: SourceType): string {
  switch (sourceType) {
    case "youtube":
      return "YouTube";
    case "youtube_short":
      return "Short";
    case "blog":
      return "Blog";
    case "linkedin":
      return "LinkedIn";
    case "x":
      return "X";
    case "other":
      return "Link";
  }
}

export function getOpenInLabel(sourceType: SourceType): string {
  switch (sourceType) {
    case "youtube":
    case "youtube_short":
      return "Open in YouTube";
    case "linkedin":
      return "Open in LinkedIn";
    case "x":
      return "Open in X";
    case "blog":
      return "Open Article";
    case "other":
      return "Open Link";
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

export function deterministicSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export const IDEA_STATUS_META: Record<
  IdeaStatus,
  { label: string; fg: string; bg: string }
> = {
  saved: {
    label: "Saved",
    fg: "var(--st-saved-fg)",
    bg: "var(--st-saved-bg)",
  },
  planned: {
    label: "Planned",
    fg: "var(--st-planned-fg)",
    bg: "var(--st-planned-bg)",
  },
  building: {
    label: "Building",
    fg: "var(--st-building-fg)",
    bg: "var(--st-building-bg)",
  },
  implemented: {
    label: "Implemented",
    fg: "var(--st-implemented-fg)",
    bg: "var(--st-implemented-bg)",
  },
};

export const IDEA_STATUS_LIST: IdeaStatus[] = [
  "saved",
  "planned",
  "building",
  "implemented",
];

export const IDEA_PRIORITY_META: Record<
  IdeaPriority,
  { label: string; fg: string }
> = {
  high: { label: "High", fg: "var(--pr-high-fg)" },
  medium: { label: "Medium", fg: "var(--pr-medium-fg)" },
  low: { label: "Low", fg: "var(--pr-low-fg)" },
};

export const IDEA_PRIORITY_LIST: IdeaPriority[] = ["high", "medium", "low"];

export function safeExternalUrl(raw?: string | null): string {
  if (!raw) return "#";
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}
