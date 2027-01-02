import type { IdeaExportFormat } from '@cuedeck/types';
import type { MobileMediaItem } from '../types/mobile.js';
import { getSourceLabel } from './format.js';

export function formatIdeasExport(
  ideas: readonly MobileMediaItem[],
  format: IdeaExportFormat = 'markdown',
): string {
  const today = new Date().toISOString().slice(0, 10);

  if (format === 'json') {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        itemCount: ideas.length,
        ideas: ideas.map((item) => ({
          id: item.id,
          title: item.title,
          sourceType: item.sourceType,
          domain: item.domain,
          canonicalUrl: item.canonicalUrl,
          ideaStatus: item.ideaStatus,
          ideaPriority: item.ideaPriority,
          ideaNotes: item.ideaNotes,
          ideaChecklist: item.ideaChecklist,
          repoUrl: item.repoUrl ?? null,
          tags: item.tags,
        })),
      },
      null,
      2,
    );
  }

  if (format === 'obsidian') {
    const lines: string[] = [
      '---',
      'title: "CueDeck Ideas to Build"',
      `exported: ${today}`,
      `total_ideas: ${ideas.length}`,
      'tags: [cuedeck, ideas, build-backlog]',
      '---',
      '',
      '# CueDeck Ideas to Build',
      '',
    ];

    for (const item of ideas) {
      lines.push(`## ${item.title}`);
      lines.push(
        `- **Status:** \`${item.ideaStatus}\` · **Priority:** \`${item.ideaPriority}\``,
      );
      lines.push(
        `- **Source:** ${getSourceLabel(item.sourceType)} (${item.domain}) · [Open Original](${item.canonicalUrl})`,
      );
      if (item.repoUrl) {
        lines.push(`- **My Repo / Build:** [Open Repo](${item.repoUrl})`);
      }
      if (item.tags.length > 0) {
        lines.push(`- **Tags:** ${item.tags.map((t) => `#${t}`).join(' ')}`);
      }
      if (item.ideaNotes.trim()) {
        lines.push('');
        lines.push(`> [!note] Implementation Notes`);
        for (const noteLine of item.ideaNotes.trim().split('\n')) {
          lines.push(`> ${noteLine}`);
        }
      }
      if (item.ideaChecklist.length > 0) {
        lines.push('');
        for (const step of item.ideaChecklist) {
          lines.push(`- [${step.done ? 'x' : ' '}] ${step.text}`);
        }
      }
      lines.push('');
    }

    return `${lines.join('\n').trim()}\n`;
  }

  if (format === 'notion') {
    const lines: string[] = [
      `# CueDeck Ideas to Build (${today})`,
      `${ideas.length} implementation ideas ready to ship.`,
      '',
      '---',
      '',
    ];

    for (const item of ideas) {
      lines.push(`### ${item.title}`);
      lines.push(
        `**${item.ideaStatus.toUpperCase()}** · Priority: **${item.ideaPriority.toUpperCase()}** · [Original Link](${item.canonicalUrl})${item.repoUrl ? ` · [Repo](${item.repoUrl})` : ''}`,
      );
      if (item.ideaNotes.trim()) {
        lines.push('');
        lines.push(item.ideaNotes.trim());
      }
      if (item.ideaChecklist.length > 0) {
        lines.push('');
        for (const step of item.ideaChecklist) {
          lines.push(`- [${step.done ? 'x' : ' '}] ${step.text}`);
        }
      }
      lines.push('');
    }

    return `${lines.join('\n').trim()}\n`;
  }

  // Clean standard Markdown
  const lines: string[] = [
    '# CueDeck Ideas to Build',
    `_Exported ${today} · ${ideas.length} ideas_`,
    '',
  ];

  for (const item of ideas) {
    lines.push(`## [${item.title}](${item.canonicalUrl})`);
    lines.push(
      `_${getSourceLabel(item.sourceType)} · ${item.domain} · Status: ${item.ideaStatus} · Priority: ${item.ideaPriority}_`,
    );
    if (item.repoUrl) {
      lines.push(`- **Repo:** ${item.repoUrl}`);
    }
    if (item.ideaNotes.trim()) {
      lines.push('');
      lines.push(item.ideaNotes.trim());
    }
    if (item.ideaChecklist.length > 0) {
      lines.push('');
      for (const step of item.ideaChecklist) {
        lines.push(`- [${step.done ? 'x' : ' '}] ${step.text}`);
      }
    }
    lines.push('');
  }

  return `${lines.join('\n').trim()}\n`;
}
