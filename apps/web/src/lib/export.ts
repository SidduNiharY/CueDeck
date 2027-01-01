import type { Highlight, MediaItem } from "./types";
import { formatDuration, getSourceLabel } from "./utils";

export type ExportFormat = "markdown" | "obsidian" | "notion";

export function formatHighlightsExport(
  highlights: Highlight[],
  itemsById: Map<string, MediaItem>,
  format: ExportFormat
): string {
  const grouped = new Map<string, Highlight[]>();
  for (const hl of highlights) {
    const bucket = grouped.get(hl.itemId) ?? [];
    bucket.push(hl);
    grouped.set(hl.itemId, bucket);
  }

  const today = new Date().toISOString().slice(0, 10);

  if (format === "obsidian") {
    const lines: string[] = [
      "---",
      `title: "CueDeck Highlights Export"`,
      `exported: ${today}`,
      `total_highlights: ${highlights.length}`,
      `tags: [cuedeck, highlights, knowledge-vault]`,
      "---",
      "",
      "# CueDeck Highlights",
      "",
    ];

    for (const [itemId, group] of grouped.entries()) {
      const item = itemsById.get(itemId);
      if (!item) continue;
      lines.push(`## ${item.title}`);
      lines.push(
        `- **Source:** ${getSourceLabel(item.sourceType)} · ${item.authorName}`
      );
      lines.push(`- **Link:** [Open Original](${item.canonicalUrl})`);
      if (item.tags.length > 0) {
        lines.push(`- **Tags:** ${item.tags.map((t) => `#${t}`).join(" ")}`);
      }
      lines.push("");

      for (const hl of group) {
        const isVideo = hl.kind === "video_timestamp";
        const tsBadge = isVideo
          ? ` \`${formatDuration(hl.startOffsetOrSec)} – ${formatDuration(hl.endOffsetOrSec)}\``
          : "";
        lines.push(`> [!quote] ${hl.color.toUpperCase()}${tsBadge}`);
        lines.push(`> ${hl.quoteText}`);
        if (hl.note) {
          lines.push(`>`);
          lines.push(`> **Note:** ${hl.note}`);
        }
        lines.push("");
      }
    }

    return lines.join("\n").trim() + "\n";
  }

  if (format === "notion") {
    const lines: string[] = [
      `# CueDeck Highlights (${today})`,
      `${highlights.length} captured highlights across ${grouped.size} sources.`,
      "",
      "---",
      "",
    ];

    for (const [itemId, group] of grouped.entries()) {
      const item = itemsById.get(itemId);
      if (!item) continue;
      lines.push(`### ${item.title}`);
      lines.push(
        `**${getSourceLabel(item.sourceType)}** by ${item.authorName} — [Original Link](${item.canonicalUrl})`
      );
      lines.push("");
      for (const hl of group) {
        const prefix =
          hl.kind === "video_timestamp"
            ? `**[${formatDuration(hl.startOffsetOrSec)}–${formatDuration(hl.endOffsetOrSec)}]** `
            : "";
        lines.push(`- ${prefix}"${hl.quoteText}"`);
        if (hl.note) {
          lines.push(`  - *Note:* ${hl.note}`);
        }
      }
      lines.push("");
    }
    return lines.join("\n").trim() + "\n";
  }

  // Standard clean Markdown
  const lines: string[] = [
    `# CueDeck Highlights Vault`,
    `_Exported ${today} · ${highlights.length} highlights_`,
    "",
  ];

  for (const [itemId, group] of grouped.entries()) {
    const item = itemsById.get(itemId);
    if (!item) continue;
    lines.push(`## [${item.title}](${item.canonicalUrl})`);
    lines.push(
      `_${getSourceLabel(item.sourceType)} · ${item.authorName}_`
    );
    lines.push("");

    for (const hl of group) {
      const label =
        hl.kind === "video_timestamp"
          ? `**[${formatDuration(hl.startOffsetOrSec)} – ${formatDuration(hl.endOffsetOrSec)}]** `
          : "";
      lines.push(`> ${label}${hl.quoteText}`);
      if (hl.note) {
        lines.push(`> — *Note:* ${hl.note}`);
      }
      lines.push("");
    }
  }

  return lines.join("\n").trim() + "\n";
}

export function downloadMarkdownFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
