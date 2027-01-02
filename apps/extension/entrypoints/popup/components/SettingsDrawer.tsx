import React, { useState } from 'react';
import type { ExtensionSettings, QueueStatusPayload } from '@/src/types';
import { CloseIcon, RefreshIcon } from './Icons';

interface SettingsDrawerProps {
  settings: ExtensionSettings;
  queueStatus: QueueStatusPayload;
  onSave: (partial: Partial<ExtensionSettings>) => Promise<void>;
  onFlushQueue: () => Promise<string>;
  onClose: () => void;
}

export function SettingsDrawer({
  settings,
  queueStatus,
  onSave,
  onFlushQueue,
  onClose,
}: SettingsDrawerProps) {
  const [apiBaseUrl, setApiBaseUrl] = useState(settings.apiBaseUrl);
  const [webAppUrl, setWebAppUrl] = useState(settings.webAppUrl);
  const [authToken, setAuthToken] = useState(settings.authToken);
  const [demoMode, setDemoMode] = useState(settings.demoMode);
  const [autoSaveExcerpt, setAutoSaveExcerpt] = useState(settings.autoSaveExcerpt);
  const [saving, setSaving] = useState(false);
  const [flushMsg, setFlushMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        apiBaseUrl: apiBaseUrl.trim() || 'http://localhost:4000/api/v1',
        webAppUrl: webAppUrl.trim() || 'http://localhost:3000',
        authToken: authToken.trim(),
        demoMode,
        autoSaveExcerpt,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleFlush() {
    setFlushMsg('Syncing…');
    const summary = await onFlushQueue();
    setFlushMsg(summary);
  }

  return (
    <div className="drawer-backdrop" role="dialog" aria-modal="true" aria-label="CueDeck Settings">
      <form className="drawer-panel" onSubmit={handleSubmit}>
        <div className="drawer-header">
          <div className="drawer-title">Connection & Preferences</div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close settings"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="queue-card">
          <div>
            <div style={{ fontSize: 12, fontWeight: 600 }}>Offline Queue</div>
            <div style={{ fontSize: 10.5, color: 'var(--ink-tertiary)' }}>
              {queueStatus.pendingCount} pending · {queueStatus.deadLetterCount} failed
              {flushMsg ? ` — ${flushMsg}` : ''}
            </div>
          </div>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => void handleFlush()}
            disabled={queueStatus.pendingCount === 0}
          >
            <RefreshIcon />
            Flush
          </button>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="cd-api-url">
            CueDeck API URL
          </label>
          <input
            id="cd-api-url"
            className="text-input"
            value={apiBaseUrl}
            onChange={(e) => setApiBaseUrl(e.target.value)}
            placeholder="http://localhost:4000/api/v1"
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="cd-web-url">
            Web App URL
          </label>
          <input
            id="cd-web-url"
            className="text-input"
            value={webAppUrl}
            onChange={(e) => setWebAppUrl(e.target.value)}
            placeholder="http://localhost:3000"
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="cd-token">
            Auth / Device Bearer Token
          </label>
          <input
            id="cd-token"
            type="password"
            className="text-input"
            value={authToken}
            onChange={(e) => setAuthToken(e.target.value)}
            placeholder="Paste JWT or device token…"
          />
        </div>

        <div className="snapshot-row">
          <div className="snapshot-text">
            <span className="snapshot-title">Demo Preview Mode</span>
            <span className="snapshot-sub">Save locally when no auth token is set</span>
          </div>
          <button
            type="button"
            className={`toggle-btn ${demoMode ? 'active' : ''}`}
            aria-pressed={demoMode}
            onClick={() => setDemoMode((v) => !v)}
          >
            <span className="toggle-thumb" />
          </button>
        </div>

        <div className="snapshot-row">
          <div className="snapshot-text">
            <span className="snapshot-title">Save Excerpt Backup</span>
            <span className="snapshot-sub">Stores plain-text backup if source post is deleted</span>
          </div>
          <button
            type="button"
            className={`toggle-btn ${autoSaveExcerpt ? 'active' : ''}`}
            aria-pressed={autoSaveExcerpt}
            onClick={() => setAutoSaveExcerpt((v) => !v)}
          >
            <span className="toggle-thumb" />
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
          <button type="button" className="secondary-btn" onClick={onClose} style={{ flex: 1 }}>
            Cancel
          </button>
          <button type="submit" className="save-btn" disabled={saving} style={{ flex: 1.4, height: 32 }}>
            {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
