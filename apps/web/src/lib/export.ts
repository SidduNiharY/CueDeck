import type { MediaItem } from "./types";
import { getSourceLabel, IDEA_PRIORITY_META, IDEA_STATUS_META } from "./utils";

export type IdeaExportFormat = "obsidian" | "markdown" | "notion" | "json";

export function formatIdeasExport(
  ideas: MediaItem[],
  format: IdeaExportFormat
): string {
  const today = new Date().toISOString().slice(0, 10);

  if (format === "json") {
    const payload = {
      exportedAt: new Date().toISOString(),
      totalIdeas: ideas.length,
      ideas: ideas.map((item) => ({
        id: item.id,
        title: item.title,
        sourceType: item.sourceType,
        url: item.canonicalUrl,
        domain: item.domain,
        authorName: item.authorName,
        status: item.ideaStatus,
        priority: item.ideaPriority,
        notes: item.ideaNotes,
        checklist: item.ideaChecklist,
        repoUrl: item.repoUrl ?? null,
        tags: item.tags,
      })),
    };
    return JSON.stringify(payload, null, 2) + "\n";
  }

  if (format === "obsidian") {
    const lines: string[] = [
      "---",
      `title: "CueDeck Ideas to Build"`,
      `exported: ${today}`,
      `total_ideas: ${ideas.length}`,
      `tags: [cuedeck, ideas, build-list]`,
      "---",
      "",
      "# Ideas to Build",
      "",
    ];

    for (const item of ideas) {
      lines.push(`## ${item.title}`);
      lines.push(
        `- **Status:** \`${IDEA_STATUS_META[item.ideaStatus].label}\` · **Priority:** \`${IDEA_PRIORITY_META[item.ideaPriority].label}\``
      );
      lines.push(
        `- **Source:** ${getSourceLabel(item.sourceType)} · [Open Original](${item.canonicalUrl})`
      );
      if (item.repoUrl) {
        lines.push(`- **My Build / Repo:** [View Repo](${item.repoUrl})`);
      }
      if (item.tags.length > 0) {
        lines.push(`- **Tags:** ${item.tags.map((t) => `#${t}`).join(" ")}`);
      }
      if (item.ideaNotes.trim()) {
        lines.push("");
        lines.push("> [!note] Implementation Notes");
        for (const nl of item.ideaNotes.trim().split("\n")) {
          lines.push(`> ${nl}`);
        }
      }
      if (item.ideaChecklist.length > 0) {
        lines.push("");
        for (const step of item.ideaChecklist) {
          lines.push(`- [${step.done ? "x" : " "}] ${step.text}`);
        }
      }
      lines.push("");
    }
    return lines.join("\n").trim() + "\n";
  }

  if (format === "notion") {
    const lines: string[] = [
      `# CueDeck Ideas to Build (${today})`,
      `${ideas.length} actionable ideas saved from Videos, Blogs, LinkedIn, X, and the web.`,
      "",
      "---",
      "",
    ];
    for (const item of ideas) {
      lines.push(
        `### ${item.title} — ${IDEA_STATUS_META[item.ideaStatus].label} (${IDEA_PRIORITY_META[item.ideaPriority].label})`
      );
      lines.push(
        `Source: **${getSourceLabel(item.sourceType)}** · [Original Link](${item.canonicalUrl})${
          item.repoUrl ? ` · [My Repo](${item.repoUrl})` : ""
        }`
      );
      if (item.ideaNotes.trim()) {
        lines.push("");
        lines.push(item.ideaNotes.trim());
      }
      if (item.ideaChecklist.length > 0) {
        lines.push("");
        for (const step of item.ideaChecklist) {
          lines.push(`- [${step.done ? "x" : " "}] ${step.text}`);
        }
      }
      lines.push("");
    }
    return lines.join("\n").trim() + "\n";
  }

  // Standard GitHub-Flavored Markdown
  const lines: string[] = [
    `# CueDeck — Ideas to Build`,
    `_Exported ${today} · ${ideas.length} ideas_`,
    "",
  ];
  for (const item of ideas) {
    lines.push(`## [${item.title}](${item.canonicalUrl})`);
    lines.push(
      `**${IDEA_STATUS_META[item.ideaStatus].label}** · Priority: **${IDEA_PRIORITY_META[item.ideaPriority].label}** · ${getSourceLabel(item.sourceType)} · ${item.domain}`
    );
    if (item.repoUrl) {
      lines.push(`Repo: ${item.repoUrl}`);
    }
    if (item.ideaNotes.trim()) {
      lines.push("");
      lines.push(item.ideaNotes.trim());
    }
    if (item.ideaChecklist.length > 0) {
      lines.push("");
      for (const step of item.ideaChecklist) {
        lines.push(`- [${step.done ? "x" : " "}] ${step.text}`);
      }
    }
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}

export function downloadExportFile(
  filename: string,
  content: string,
  mime = "text/markdown;charset=utf-8"
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
