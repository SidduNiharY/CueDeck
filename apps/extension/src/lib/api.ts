import { CueDeckApiClient, createCueDeckClient } from '@cuedeck/api-client';
import type { CreateItemDto, IdeaPriority } from '@cuedeck/types';
import type {
  CapturedPageData,
  ExtensionCollectionOption,
  ExtensionSettings,
  QueueStatusPayload,
  RecentSaveEntry,
  SaveResultPayload,
} from '@/src/types';
import {
  appendRecentSave,
  getOfflineQueue,
  loadSettings,
  updateRecentSaveStatus,
} from './storage';
import { DEMO_COLLECTIONS } from './demo';

export function buildApiClient(settings: ExtensionSettings): CueDeckApiClient {
  return createCueDeckClient({
    baseUrl: settings.apiBaseUrl,
    getAccessToken: () => (settings.authToken.trim() ? settings.authToken.trim() : null),
  });
}

export interface SaveOptions {
  titleOverride?: string;
  isIdea?: boolean;
  ideaPriority?: IdeaPriority;
  ideaNotes?: string;
  collectionIds?: string[];
  tagNames?: string[];
  saveExcerptBackup?: boolean;
}

export function buildCreateItemDto(
  capture: CapturedPageData,
  options: SaveOptions = {},
): CreateItemDto {
  const includeExcerpt = options.saveExcerptBackup ?? true;
  const finalTitle = (options.titleOverride ?? capture.title).trim();
  const isIdea = Boolean(options.isIdea);

  return {
    url: capture.canonicalUrl || capture.url,
    sourceType: capture.sourceType,
    title: finalTitle || undefined,
    authorName: capture.authorName,
    authorHandle: capture.authorHandle,
    coverUrl: capture.coverUrl,
    ...(includeExcerpt && capture.savedExcerpt
      ? { savedExcerpt: capture.savedExcerpt }
      : {}),
    ...(includeExcerpt && capture.rawText ? { rawText: capture.rawText } : {}),
    ...(includeExcerpt ? { snapshot: capture.snapshot } : {}),
    isIdea,
    ideaStatus: 'saved',
    ideaPriority: options.ideaPriority ?? 'medium',
    ideaNotes: options.ideaNotes?.trim() ?? '',
    ...(options.collectionIds && options.collectionIds.length > 0
      ? { collectionIds: options.collectionIds }
      : {}),
    ...(options.tagNames && options.tagNames.length > 0
      ? { tagNames: options.tagNames }
      : {}),
  };
}

export async function getQueueStatus(): Promise<QueueStatusPayload> {
  const queue = getOfflineQueue();
  const snap = await queue.hydrate();
  return {
    pendingCount: snap.pending.length,
    deadLetterCount: snap.deadLetters.length,
  };
}

export async function fetchCollections(
  settings: ExtensionSettings,
): Promise<ExtensionCollectionOption[]> {
  if (settings.demoMode && !settings.authToken.trim()) {
    return DEMO_COLLECTIONS;
  }
  try {
    const client = buildApiClient(settings);
    const list = await client.collections.list();
    return list.map((c) => ({ id: c.id, name: c.name, color: c.color }));
  } catch {
    return settings.demoMode ? DEMO_COLLECTIONS : [];
  }
}

export async function saveCaptureWithOfflineQueue(
  capture: CapturedPageData,
  options: SaveOptions = {},
): Promise<SaveResultPayload> {
  const settings = await loadSettings();
  const dto = buildCreateItemDto(capture, options);
  const queue = getOfflineQueue();
  await queue.hydrate();

  const isIdea = Boolean(options.isIdea);

  const baseEntry: RecentSaveEntry = {
    id: `local_${Date.now().toString(36)}`,
    url: dto.url,
    domain: capture.domain,
    title: dto.title ?? capture.title ?? dto.url,
    sourceType: capture.sourceType,
    section: isIdea ? 'ideas' : capture.section,
    coverUrl: capture.coverUrl,
    authorName: capture.authorName,
    authorHandle: capture.authorHandle,
    savedAt: new Date().toISOString(),
    status: 'saved',
    isIdea,
    ideaPriority: isIdea ? (options.ideaPriority ?? 'medium') : undefined,
    excerptBackupCaptured:
      Boolean(options.saveExcerptBackup ?? true) && capture.excerptBackupCaptured,
  };

  if (settings.demoMode && !settings.authToken.trim()) {
    const demoEntry: RecentSaveEntry = {
      ...baseEntry,
      id: `demo_${Date.now().toString(36)}`,
      status: 'demo',
    };
    await appendRecentSave(demoEntry);
    const status = await getQueueStatus();
    return {
      ok: true,
      status: 'demo',
      itemId: demoEntry.id,
      queuedCount: status.pendingCount,
      entry: demoEntry,
    };
  }

  try {
    const client = buildApiClient(settings);
    const created = await client.items.create(dto);
    const savedEntry: RecentSaveEntry = {
      ...baseEntry,
      id: created.id,
      title: created.title || baseEntry.title,
      coverUrl: created.coverUrl ?? baseEntry.coverUrl,
      status: 'saved',
    };
    await appendRecentSave(savedEntry);
    const status = await getQueueStatus();
    return {
      ok: true,
      status: 'saved',
      itemId: created.id,
      queuedCount: status.pendingCount,
      entry: savedEntry,
    };
  } catch (err) {
    await queue.enqueue({
      kind: 'item.create',
      coalesceKey: `item.create:${dto.url}`,
      payload: dto as unknown as Record<string, unknown>,
    });

    const queuedEntry: RecentSaveEntry = {
      ...baseEntry,
      status: 'queued',
    };
    await appendRecentSave(queuedEntry);
    const status = await getQueueStatus();
    return {
      ok: true,
      status: 'queued',
      error: err instanceof Error ? err.message : 'API unreachable — queued offline',
      queuedCount: status.pendingCount,
      entry: queuedEntry,
    };
  }
}

export async function flushOfflineQueue(): Promise<{
  succeeded: number;
  failed: number;
  deadLettered: number;
  remaining: number;
}> {
  const settings = await loadSettings();
  const queue = getOfflineQueue();
  const client = buildApiClient(settings);

  return queue.flush(async (mutation) => {
    if (mutation.kind === 'item.create') {
      const dto = mutation.payload as unknown as CreateItemDto;
      const created = await client.items.create(dto);
      await updateRecentSaveStatus(dto.url, 'saved', created.id);
      return;
    }
    if (mutation.kind === 'item.update' && mutation.entityId) {
      await client.items.update(mutation.entityId, mutation.payload);
      return;
    }
    if (mutation.kind === 'item.delete' && mutation.entityId) {
      await client.items.delete(mutation.entityId);
    }
  });
}

export function formatClock(seconds?: number): string | null {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const whole = Math.floor(seconds);
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatReadTime(seconds?: number): string | null {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${mins} min read`;
}

export function getSectionDisplayLabel(
  section: RecentSaveEntry['section'],
): string {
  switch (section) {
    case 'videos':
      return 'Videos';
    case 'blogs':
      return 'Blogs';
    case 'linkedin':
      return 'LinkedIn';
    case 'x':
      return 'X';
    case 'other':
      return 'Other Links';
    case 'ideas':
      return 'Ideas to Build';
  }
}
