import React from 'react';
import type { ThemeMode } from '@cuedeck/ui-tokens';
import type { RecentSaveEntry } from '@/src/types';
import { getSectionDisplayLabel } from '@/src/lib/api';
import { getPlatformDotColor } from './PlatformBadge';

interface RecentSavesProps {
  items: RecentSaveEntry[];
  theme: ThemeMode;
  onOpenWeb: (section?: RecentSaveEntry['section']) => void;
}

function formatRelative(iso: string): string {
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function RecentSaves({ items, theme, onOpenWeb }: RecentSavesProps) {
  if (items.length === 0) return null;

  return (
    <div className="section-block">
      <div className="section-label">
        <span>Recent Captures</span>
        <span>{items.length}</span>
      </div>
      <div className="recent-list">
        {items.slice(0, 4).map((item) => (
          <button
            key={item.id}
            type="button"
            className="recent-item"
            onClick={() => onOpenWeb(item.section)}
            title={item.url}
          >
            <div className="recent-left">
              <span
                className="platform-dot"
                style={{
                  background: getPlatformDotColor(item.sourceType, theme),
                  flexShrink: 0,
                }}
              />
              <div style={{ minWidth: 0 }}>
                <div className="recent-title">{item.title}</div>
                <div className="recent-meta">
                  <span>{item.domain || item.authorName}</span>
                  <span>·</span>
                  <span>{getSectionDisplayLabel(item.section)}</span>
                  <span>·</span>
                  <span>{formatRelative(item.savedAt)}</span>
                </div>
              </div>
            </div>
            <span className={`status-tag ${item.isIdea ? 'idea' : item.status}`}>
              {item.isIdea
                ? 'Idea'
                : item.status === 'saved'
                  ? 'Synced'
                  : item.status === 'queued'
                    ? 'Queued'
                    : 'Demo'}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
