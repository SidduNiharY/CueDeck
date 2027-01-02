import React, { useEffect, useMemo, useState } from 'react';
import {
  IDEA_PRIORITIES,
  type IdeaPriority,
} from '@cuedeck/types';
import {
  generateCssVariables,
  getIdeaPriorityToken,
  type ThemeMode,
} from '@cuedeck/ui-tokens';
import { buildFallbackCapture } from '@/src/extractors';
import {
  fetchCollections,
  formatClock,
  formatReadTime,
  getQueueStatus,
  getSectionDisplayLabel,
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

export function App() {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_EXTENSION_SETTINGS);
  const [resolvedTheme, setResolvedTheme] = useState<ThemeMode>('light');
  const [capture, setCapture] = useState<CapturedPageData>(DEMO_CAPTURE_FALLBACK);
  const [title, setTitle] = useState(DEMO_CAPTURE_FALLBACK.title);
  const [saveExcerptBackup, setSaveExcerptBackup] = useState(true);
  const [isIdea, setIsIdea] = useState(false);
  const [ideaPriority, setIdeaPriority] = useState<IdeaPriority>('medium');
  const [ideaNotes, setIdeaNotes] = useState('');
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

  useEffect(() => {
    const mode = resolveTheme(settings.theme);
    setResolvedTheme(mode);
    document.documentElement.setAttribute('data-theme', mode);
    const tokenVars = generateCssVariables(mode);
    for (const [k, v] of Object.entries(tokenVars)) {
      document.documentElement.style.setProperty(k, v);
    }
  }, [settings.theme]);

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
      setSaveExcerptBackup(loadedSettings.autoSaveExcerpt);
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
                  setIdeaNotes(res.capture.selectedText.slice(0, 280));
                }
                return;
              }
            } catch {
              // Content script not injected yet on already-open tab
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
    if (capture.sourceType === 'blog') {
      return formatReadTime(capture.readTimeSeconds);
    }
    return null;
  }, [capture]);

  const targetSectionLabel = getSectionDisplayLabel(isIdea ? 'ideas' : capture.section);
  const isLiveMode = Boolean(settings.authToken.trim());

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
    setSaveState('saving');
    setSaveMessage(null);

    const payload = {
      type: 'CUEDECK_QUICK_SAVE' as const,
      capture,
      titleOverride: title.trim() || capture.title,
      isIdea,
      ideaPriority,
      ideaNotes: ideaNotes.trim(),
      collectionIds: selectedCollectionIds,
      tagNames: tags,
      saveExcerptBackup,
    };

    try {
      let result: SaveResultPayload;
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        result = (await chrome.runtime.sendMessage(payload)) as SaveResultPayload;
      } else {
        result = {
          ok: true,
          status: isLiveMode ? 'saved' : 'demo',
          itemId: `preview_${Date.now()}`,
          queuedCount: queueStatus.pendingCount,
          entry: {
            id: `preview_${Date.now()}`,
            url: capture.canonicalUrl,
            domain: capture.domain,
            title: payload.titleOverride,
            sourceType: capture.sourceType,
            section: isIdea ? 'ideas' : capture.section,
            coverUrl: capture.coverUrl,
            authorName: capture.authorName,
            authorHandle: capture.authorHandle,
            savedAt: new Date().toISOString(),
            status: isLiveMode ? 'saved' : 'demo',
            isIdea,
            ideaPriority: isIdea ? ideaPriority : undefined,
            excerptBackupCaptured: saveExcerptBackup && capture.excerptBackupCaptured,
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
        setSaveMessage(
          isIdea
            ? result.status === 'demo'
              ? 'Saved Idea (Demo)'
              : 'Saved to Ideas'
            : result.status === 'demo'
              ? `Saved to ${targetSectionLabel} (Demo)`
              : `Saved to ${targetSectionLabel}`,
        );
      }
    } catch (err) {
      setSaveState('error');
      setSaveMessage(err instanceof Error ? err.message : 'Save failed');
    }
  }

  async function handleSaveSettings(partial: Partial<ExtensionSettings>) {
    const updated = await saveSettings(partial);
    setSettings(updated);
    setSaveExcerptBackup(updated.autoSaveExcerpt);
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

  function openWebApp(section?: RecentSaveEntry['section']) {
    const base = (settings.webAppUrl || 'http://localhost:3000').replace(/\/+$/, '');
    const target = section ? `${base}/?section=${section}` : base;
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
        {/* Minimal Preview Card */}
        <section className="preview-card" aria-label="Detected link preview">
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
                <div className="typographic-quote">{capture.title}</div>
                <div className="typographic-meta">
                  <span>{capture.domain}</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>
                    {metaBadge || capture.section.toUpperCase()}
                  </span>
                </div>
              </div>
            )}

            <div className="cover-overlay-top">
              <PlatformBadge sourceType={capture.sourceType} theme={resolvedTheme} />
              {metaBadge && <span className="mono-pill">{metaBadge}</span>}
            </div>

            <div className="cover-overlay-bottom">
              <span className={`mono-pill ${isIdea ? 'accent' : ''}`}>
                → {targetSectionLabel}
              </span>
            </div>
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
              aria-label="Link title"
            />
            <div className="author-row">
              <div className="author-left">
                <span className="author-name">
                  {capture.authorName || capture.authorHandle || capture.domain}
                </span>
              </div>
              <span className="host-label">{capture.domain}</span>
            </div>
          </div>
        </section>

        {/* Save as Idea to Build toggle */}
        <div className={`idea-card ${isIdea ? 'active' : ''}`}>
          <div className="idea-card-header">
            <div className="snapshot-text">
              <span className="snapshot-title">Save as Idea to Build</span>
              <span className="snapshot-sub">
                {isIdea
                  ? 'Tracks status, priority, notes & checklist'
                  : 'Keep as watch/read-once link (1-click Done & Delete)'}
              </span>
            </div>
            <button
              type="button"
              className={`toggle-btn ${isIdea ? 'active' : ''}`}
              aria-pressed={isIdea}
              aria-label="Save as Idea to Build"
              onClick={() => {
                setIsIdea((v) => !v);
                if (saveState !== 'idle') setSaveState('idle');
              }}
            >
              <span className="toggle-thumb" />
            </button>
          </div>

          {isIdea && (
            <div className="idea-card-body">
              <div className="chip-row" role="group" aria-label="Idea priority">
                {IDEA_PRIORITIES.map((priority) => {
                  const token = getIdeaPriorityToken(priority, resolvedTheme);
                  const selected = ideaPriority === priority;
                  return (
                    <button
                      key={priority}
                      type="button"
                      className={`chip ${selected ? 'selected' : ''}`}
                      aria-pressed={selected}
                      style={
                        selected
                          ? {
                              background: token.bg,
                              borderColor: token.border,
                              color: token.text,
                            }
                          : undefined
                      }
                      onClick={() => setIdeaPriority(priority)}
                    >
                      <span
                        className="chip-dot"
                        style={{ background: token.dot }}
                      />
                      {token.label}
                    </button>
                  );
                })}
              </div>
              <textarea
                className="note-input"
                rows={2}
                value={ideaNotes}
                onChange={(e) => setIdeaNotes(e.target.value)}
                placeholder="Why I saved this / how I'll build it…"
                aria-label="Idea note"
              />
            </div>
          )}
        </div>

        {/* Plain-Text Excerpt Backup Row */}
        {capture.excerptBackupCaptured && (
          <div className="snapshot-row">
            <div className="snapshot-info">
              <span className={`snapshot-icon ${saveExcerptBackup ? '' : 'muted'}`}>
                <SnapshotIcon />
              </span>
              <div className="snapshot-text">
                <span className="snapshot-title">Save Excerpt Backup</span>
                <span className="snapshot-sub">
                  Plain-text safety copy if original post is deleted
                </span>
              </div>
            </div>
            <button
              type="button"
              className={`toggle-btn ${saveExcerptBackup ? 'active' : ''}`}
              aria-pressed={saveExcerptBackup}
              aria-label="Toggle excerpt backup"
              onClick={() => setSaveExcerptBackup((v) => !v)}
            >
              <span className="toggle-thumb" />
            </button>
          </div>
        )}

        {/* Projects / Collections */}
        <div className="section-block">
          <div className="section-label">
            <span>Projects</span>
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
              {isIdea ? 'Save Idea to Build' : `Save to ${targetSectionLabel}`}
              <span className="shortcut-hint">⌥⇧S</span>
            </>
          )}
          {saveState === 'saving' && 'Saving…'}
          {saveState === 'saved' && (saveMessage || 'Saved to CueDeck')}
          {saveState === 'queued' && (saveMessage || 'Queued offline')}
          {saveState === 'error' && (saveMessage || 'Retry Save')}
        </button>

        {/* Recent Captures */}
        <RecentSaves
          items={recentSaves}
          theme={resolvedTheme}
          onOpenWeb={openWebApp}
        />
      </main>

      {/* Footer */}
      <footer className="popup-footer">
        <span>{isLiveMode ? 'API connected' : 'Demo preview'}</span>
        <button type="button" className="footer-link" onClick={() => openWebApp()}>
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
