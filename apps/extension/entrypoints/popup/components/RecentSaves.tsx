import React from 'react';
import type { ThemeMode } from '@cuedeck/ui-tokens';
import type { RecentSaveEntry } from '@/src/types';
import { formatClock } from '@/src/lib/api';
import { getPlatformDotColor } from './PlatformBadge';

interface RecentSavesProps {
  items: RecentSaveEntry[];
  theme: ThemeMode;
  onOpenWeb: (url?: string) => void;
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
        <span>Recent Saves</span>
        <span>{items.length}</span>
      </div>
      <div className="recent-list">
        {items.slice(0, 4).map((item) => {
          const ts = formatClock(item.currentTimestampSeconds);
          return (
            <button
              key={item.id}
              type="button"
              className="recent-item"
              onClick={() => onOpenWeb()}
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
                    {item.authorName && <span>{item.authorName}</span>}
                    {ts && (
                      <span style={{ fontFamily: 'var(--font-mono)' }}>
                        at {ts}
                      </span>
                    )}
                    <span>{formatRelative(item.savedAt)}</span>
                  </div>
                </div>
              </div>
              <span className={`status-tag ${item.status}`}>
                {item.status === 'saved'
                  ? 'Synced'
                  : item.status === 'queued'
                    ? 'Queued'
                    : 'Demo'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
