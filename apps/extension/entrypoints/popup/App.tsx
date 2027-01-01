import React, { useEffect, useMemo, useState } from 'react';
import { generateCssVariables, type ThemeMode } from '@cuedeck/ui-tokens';
import { buildFallbackCapture } from '@/src/extractors';
import {
  fetchCollections,
  formatClock,
  formatReadTime,
  getQueueStatus,
} from '@/src/lib/api';
import { DEMO_CAPTURE_FALLBACK, DEMO_COLLECTIONS, DEMO_RECENT_SAVES } from '@/src/lib/demo';
import { loadRecentSaves, loadSettings, saveSettings } from '@/src/lib/storage';
import {
  DEFAULT_EXTENSION_SETTINGS,
  type CapturedPageData,
  type ExtensionCollectionOption,
  type ExtensionSettings,
  type QueueStatusPayload,
  type RecentSaveEntry,
  type SaveResultPayload,
} from '@/src/types';
import {
  CheckIcon,
  CueDeckLogo,
  ExternalIcon,
  MoonIcon,
  SettingsIcon,
  SnapshotIcon,
  SunIcon,
} from './components/Icons';
import { PlatformBadge } from './components/PlatformBadge';
import { RecentSaves } from './components/RecentSaves';
import { SettingsDrawer } from './components/SettingsDrawer';

type SaveButtonState = 'idle' | 'saving' | 'saved' | 'queued' | 'error';

function resolveTheme(pref: ExtensionSettings['theme']): ThemeMode {
  if (pref === 'light' || pref === 'dark') return pref;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function getHostname(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function App() {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_EXTENSION_SETTINGS);
  const [resolvedTheme, setResolvedTheme] = useState<ThemeMode>('light');
  const [capture, setCapture] = useState<CapturedPageData>(DEMO_CAPTURE_FALLBACK);
  const [title, setTitle] = useState(DEMO_CAPTURE_FALLBACK.title);
  const [captureSnapshot, setCaptureSnapshot] = useState(true);
  const [collections, setCollections] = useState<ExtensionCollectionOption[]>(DEMO_COLLECTIONS);
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [recentSaves, setRecentSaves] = useState<RecentSaveEntry[]>([]);
  const [queueStatus, setQueueStatus] = useState<QueueStatusPayload>({
    pendingCount: 0,
    deadLetterCount: 0,
  });
  const [saveState, setSaveState] = useState<SaveButtonState>('idle');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Sync @cuedeck/ui-tokens variables & Quiet Studio data-theme onto document root
  useEffect(() => {
    const mode = resolveTheme(settings.theme);
    setResolvedTheme(mode);
    document.documentElement.setAttribute('data-theme', mode);
    const tokenVars = generateCssVariables(mode);
    for (const [k, v] of Object.entries(tokenVars)) {
      document.documentElement.style.setProperty(k, v);
    }
  }, [settings.theme]);

  // Hydrate settings, recent saves, queue status, and active tab DOM capture
  useEffect(() => {
    let active = true;

    async function hydrate() {
      const [loadedSettings, loadedRecent, loadedQueue] = await Promise.all([
        loadSettings(),
        loadRecentSaves(),
        getQueueStatus(),
      ]);
      if (!active) return;

      setSettings(loadedSettings);
      setCaptureSnapshot(loadedSettings.autoCaptureDom);
      setQueueStatus(loadedQueue);
      setRecentSaves(
        loadedRecent.length > 0
          ? loadedRecent
          : loadedSettings.demoMode
            ? DEMO_RECENT_SAVES
            : [],
      );

      void fetchCollections(loadedSettings).then((cols) => {
        if (active && cols.length > 0) setCollections(cols);
      });

      // Ask active browser tab for DOM snapshot
      if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
        try {
          const [tab] = await chrome.tabs.query({
            active: true,
            currentWindow: true,
          });
          if (tab?.id && tab.url) {
            try {
              const res = (await chrome.tabs.sendMessage(tab.id, {
                type: 'CUEDECK_CAPTURE_PAGE',
              })) as { ok?: boolean; capture?: CapturedPageData } | undefined;

              if (active && res?.ok && res.capture) {
                setCapture(res.capture);
                setTitle(res.capture.title);
                if (res.capture.selectedText) {
                  setTags((prev) => (prev.includes('highlight') ? prev : [...prev, 'highlight']));
                }
                return;
              }
            } catch {
              // Tab may not have content script injected yet
            }
            if (active && /^https?:/i.test(tab.url)) {
              const fallback = buildFallbackCapture(tab.url, tab.title);
              setCapture(fallback);
              setTitle(fallback.title);
            }
          }
        } catch {
          // Stay on demo fallback card
        }
      }
    }

    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  const metaBadge = useMemo(() => {
    if (capture.sourceType === 'youtube' || capture.sourceType === 'youtube_short') {
      return formatClock(capture.durationSeconds);
    }
    if (capture.slideCount && capture.slideCount > 1) {
      return `1/${capture.slideCount} slides`;
    }
    if (capture.threadCount && capture.threadCount > 1) {
      return `Thread · ${capture.threadCount}`;
    }
    return formatReadTime(capture.readTimeSeconds);
  }, [capture]);

  const resumeBadge = formatClock(capture.currentTimestampSeconds);
  const hostLabel = getHostname(capture.canonicalUrl || capture.url);

  const isLiveMode = Boolean(settings.authToken.trim());
  const snapshotRecommended =
    capture.sourceType === 'linkedin' ||
    capture.sourceType === 'x' ||
    capture.domSnapshotCaptured;

  function toggleTheme() {
    const next: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    setSettings((prev) => ({ ...prev, theme: next }));
    void saveSettings({ theme: next });
  }

  function toggleCollection(id: string) {
    setSelectedCollectionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function commitTagInput() {
    const cleaned = tagInput.trim().replace(/^#/, '').toLowerCase();
    if (!cleaned) return;
    if (!tags.includes(cleaned)) {
      setTags((prev) => [...prev, cleaned].slice(0, 8));
    }
    setTagInput('');
  }

  function removeTag(tag: string) {
    setTags((prev) => prev.filter((t) => t !== tag));
  }

  async function handleSave() {
    if (saveState === 'saving') return;
    // Instant tactile optimistic state (<150ms)
    setSaveState('saving');
    setSaveMessage(null);

    const payload = {
      type: 'CUEDECK_QUICK_SAVE' as const,
      capture,
      titleOverride: title.trim() || capture.title,
      collectionIds: selectedCollectionIds,
      tagNames: tags,
      captureSnapshot,
    };

    try {
      let result: SaveResultPayload;
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        result = (await chrome.runtime.sendMessage(payload)) as SaveResultPayload;
      } else {
        // Standalone popup preview fallback
        result = {
          ok: true,
          status: isLiveMode ? 'saved' : 'demo',
          itemId: `preview_${Date.now()}`,
          queuedCount: queueStatus.pendingCount,
          entry: {
            id: `preview_${Date.now()}`,
            url: capture.canonicalUrl,
            title: payload.titleOverride,
            sourceType: capture.sourceType,
            coverUrl: capture.coverUrl,
            authorName: capture.authorName,
            authorHandle: capture.authorHandle,
            savedAt: new Date().toISOString(),
            status: isLiveMode ? 'saved' : 'demo',
            domSnapshotCaptured: captureSnapshot && capture.domSnapshotCaptured,
            currentTimestampSeconds: capture.currentTimestampSeconds,
          },
        };
      }

      if (!result?.ok || result.status === 'error') {
        setSaveState('error');
        setSaveMessage(result?.error ?? 'Could not save');
        return;
      }

      setQueueStatus((prev) => ({ ...prev, pendingCount: result.queuedCount }));
      if (result.entry) {
        setRecentSaves((prev) => [result.entry!, ...prev.filter((i) => i.url !== result.entry!.url)].slice(0, 12));
      }

      if (result.status === 'queued') {
        setSaveState('queued');
        setSaveMessage('Saved to offline queue');
      } else {
        setSaveState('saved');
        setSaveMessage(result.status === 'demo' ? 'Saved (Demo)' : 'Saved to CueDeck');
      }
    } catch (err) {
      setSaveState('error');
      setSaveMessage(err instanceof Error ? err.message : 'Save failed');
    }
  }

  async function handleSaveSettings(partial: Partial<ExtensionSettings>) {
    const updated = await saveSettings(partial);
    setSettings(updated);
    setCaptureSnapshot(updated.autoCaptureDom);
    const cols = await fetchCollections(updated);
    if (cols.length > 0) setCollections(cols);
  }

  async function handleFlushQueue(): Promise<string> {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      return 'Extension runtime unavailable';
    }
    const res = (await chrome.runtime.sendMessage({
      type: 'CUEDECK_FLUSH_QUEUE',
    })) as { ok?: boolean; succeeded?: number; remaining?: number; error?: string };

    const q = await getQueueStatus();
    setQueueStatus(q);
    if (!res?.ok) return res?.error ?? 'Sync failed';
    return `Synced ${res.succeeded ?? 0}, ${res.remaining ?? 0} remaining`;
  }

  function openWebApp() {
    const target = settings.webAppUrl || 'http://localhost:3000';
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      void chrome.tabs.create({ url: target });
    } else {
      window.open(target, '_blank', 'noopener,noreferrer');
    }
  }

  return (
    <div className="popup-shell">
      {/* Header */}
      <header className="popup-header">
        <div className="brand">
          <span className="brand-mark">
            <CueDeckLogo />
          </span>
          <span className="brand-name">CueDeck</span>
          <span
            className={`mode-pill ${
              queueStatus.pendingCount > 0
                ? 'queued'
                : isLiveMode
                  ? 'live'
                  : ''
            }`}
          >
            {queueStatus.pendingCount > 0
              ? `${queueStatus.pendingCount} QUEUED`
              : isLiveMode
                ? 'LIVE'
                : 'DEMO'}
          </span>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            title={resolvedTheme === 'dark' ? 'Switch to Warm Paper light' : 'Switch to Obsidian Ink dark'}
            aria-label="Toggle theme"
          >
            {resolvedTheme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSettingsOpen(true)}
            title="API & Extension Settings"
            aria-label="Open settings"
          >
            <SettingsIcon />
          </button>
        </div>
      </header>

      {/* Body */}
      <main className="popup-body">
        {/* Live Preview Card */}
        <section className="preview-card" aria-label="Detected page preview">
          <div className="cover-stage">
            {capture.coverUrl ? (
              <img
                src={capture.coverUrl}
                alt=""
                className="cover-img"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="typographic-cover">
                <div className="typographic-quote">
                  {capture.previewExcerpt || capture.title}
                </div>
                <div className="typographic-meta">
                  <span>{capture.authorHandle || hostLabel}</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>
                    {metaBadge || 'SNAPSHOT'}
                  </span>
                </div>
              </div>
            )}

            <div className="cover-overlay-top">
              <PlatformBadge sourceType={capture.sourceType} theme={resolvedTheme} />
              {metaBadge && <span className="mono-pill">{metaBadge}</span>}
            </div>

            {resumeBadge && (
              <div className="cover-overlay-bottom">
                <span className="mono-pill accent">Resume {resumeBadge}</span>
              </div>
            )}
          </div>

          <div className="preview-content">
            <textarea
              className="title-input"
              rows={2}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (saveState !== 'idle') setSaveState('idle');
              }}
              aria-label="Item title"
            />
            <div className="author-row">
              <div className="author-left">
                <span className="author-name">
                  {capture.authorName || capture.authorHandle || 'Captured Page'}
                </span>
              </div>
              <span className="host-label">{hostLabel}</span>
            </div>
          </div>
        </section>

        {/* DOM Snapshot Indicator */}
        {snapshotRecommended && (
          <div className="snapshot-row">
            <div className="snapshot-info">
              <span className={`snapshot-icon ${captureSnapshot ? '' : 'muted'}`}>
                <SnapshotIcon />
              </span>
              <div className="snapshot-text">
                <span className="snapshot-title">Capture DOM Snapshot</span>
                <span className="snapshot-sub">
                  {capture.sourceType === 'linkedin'
                    ? capture.mediaUrls.length > 0
                      ? `Post text + ${capture.mediaUrls.length} image${capture.mediaUrls.length === 1 ? '' : 's'} preserved`
                      : 'Preserves logged-in LinkedIn post text'
                    : capture.sourceType === 'x'
                      ? capture.threadCount && capture.threadCount > 1
                        ? `Unrolls ${capture.threadCount} tweets + media`
                        : 'Preserves tweet text & media'
                      : capture.sourceType === 'youtube' || capture.sourceType === 'youtube_short'
                        ? resumeBadge
                          ? `Saves metadata + resume at ${resumeBadge}`
                          : 'Saves HD thumbnail & video metadata'
                        : 'Offline HTML snapshot for Reader Mode'}
                </span>
              </div>
            </div>
            <button
              type="button"
              className={`toggle-btn ${captureSnapshot ? 'active' : ''}`}
              aria-pressed={captureSnapshot}
              aria-label="Toggle DOM snapshot capture"
              onClick={() => setCaptureSnapshot((v) => !v)}
            >
              <span className="toggle-thumb" />
            </button>
          </div>
        )}

        {/* Collections */}
        <div className="section-block">
          <div className="section-label">
            <span>Collections</span>
            {selectedCollectionIds.length > 0 && (
              <span>{selectedCollectionIds.length} selected</span>
            )}
          </div>
          <div className="chip-row">
            {collections.map((col) => {
              const selected = selectedCollectionIds.includes(col.id);
              return (
                <button
                  key={col.id}
                  type="button"
                  className={`chip ${selected ? 'selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => toggleCollection(col.id)}
                >
                  <span
                    className="chip-dot"
                    style={{ background: col.color || 'var(--accent)' }}
                  />
                  {col.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tags */}
        <div className="section-block">
          <div className="section-label">
            <span>Tags</span>
          </div>
          <div className="tag-input-row">
            <input
              className="text-input"
              placeholder="Add tag (press Enter)…"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  commitTagInput();
                }
              }}
            />
          </div>
          {tags.length > 0 && (
            <div className="chip-row">
              {tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className="chip selected"
                  onClick={() => removeTag(tag)}
                  title="Remove tag"
                >
                  #{tag} ×
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Primary 1-Click Save Action */}
        <button
          type="button"
          className={`save-btn ${saveState === 'idle' || saveState === 'saving' ? '' : saveState}`}
          onClick={() => void handleSave()}
          disabled={saveState === 'saving'}
        >
          {saveState === 'saved' && <CheckIcon size={15} />}
          {saveState === 'idle' && (
            <>
              Save to CueDeck
              <span className="shortcut-hint">⌥⇧S</span>
            </>
          )}
          {saveState === 'saving' && 'Saving…'}
          {saveState === 'saved' && (saveMessage || 'Saved to CueDeck')}
          {saveState === 'queued' && (saveMessage || 'Queued offline')}
          {saveState === 'error' && (saveMessage || 'Retry Save')}
        </button>

        {/* Recent Saves */}
        <RecentSaves
          items={recentSaves}
          theme={resolvedTheme}
          onOpenWeb={openWebApp}
        />
      </main>

      {/* Footer */}
      <footer className="popup-footer">
        <span>{isLiveMode ? 'API connected' : 'Demo preview'}</span>
        <button type="button" className="footer-link" onClick={openWebApp}>
          Open CueDeck
          <ExternalIcon />
        </button>
      </footer>

      {settingsOpen && (
        <SettingsDrawer
          settings={settings}
          queueStatus={queueStatus}
          onSave={handleSaveSettings}
          onFlushQueue={handleFlushQueue}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
