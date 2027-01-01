import {
  createChromeStorageAdapter,
  MemoryStorageAdapter,
  OfflineMutationQueue,
  type ChromeStorageAreaLike,
  type SyncStorageAdapter,
} from '@cuedeck/sync';
import {
  DEFAULT_EXTENSION_SETTINGS,
  type ExtensionSettings,
  type RecentSaveEntry,
} from '@/src/types';

const SETTINGS_KEY = 'cuedeck:ext:settings_v1';
const RECENT_SAVES_KEY = 'cuedeck:ext:recent_saves_v1';
const MAX_RECENT_SAVES = 12;

function getChromeStorageArea(): ChromeStorageAreaLike | null {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    return {
      get: (keys) => chrome.storage.local.get(keys),
      set: (items) => chrome.storage.local.set(items),
      remove: (keys) => chrome.storage.local.remove(keys),
    };
  }
  return null;
}

export function createExtensionSyncStorage(): SyncStorageAdapter {
  const area = getChromeStorageArea();
  if (area) {
    return createChromeStorageAdapter(area, 'cuedeck:ext:sync:');
  }
  return new MemoryStorageAdapter();
}

let queueSingleton: OfflineMutationQueue | null = null;

export function getOfflineQueue(): OfflineMutationQueue {
  if (!queueSingleton) {
    queueSingleton = new OfflineMutationQueue({
      storage: createExtensionSyncStorage(),
      storageKey: 'extension_offline_queue_v1',
      defaultMaxAttempts: 5,
      baseRetryDelayMs: 2_000,
      maxRetryDelayMs: 120_000,
    });
  }
  return queueSingleton;
}

export async function loadSettings(): Promise<ExtensionSettings> {
  const area = getChromeStorageArea();
  if (!area) return { ...DEFAULT_EXTENSION_SETTINGS };
  try {
    const result = await area.get(SETTINGS_KEY);
    const stored = result[SETTINGS_KEY] as Partial<ExtensionSettings> | undefined;
    return {
      ...DEFAULT_EXTENSION_SETTINGS,
      ...stored,
    };
  } catch {
    return { ...DEFAULT_EXTENSION_SETTINGS };
  }
}

export async function saveSettings(
  partial: Partial<ExtensionSettings>,
): Promise<ExtensionSettings> {
  const current = await loadSettings();
  const next: ExtensionSettings = { ...current, ...partial };
  const area = getChromeStorageArea();
  if (area) {
    await area.set({ [SETTINGS_KEY]: next });
  }
  return next;
}

export async function loadRecentSaves(): Promise<RecentSaveEntry[]> {
  const area = getChromeStorageArea();
  if (!area) return [];
  try {
    const result = await area.get(RECENT_SAVES_KEY);
    const list = result[RECENT_SAVES_KEY];
    return Array.isArray(list) ? (list as RecentSaveEntry[]) : [];
  } catch {
    return [];
  }
}

export async function appendRecentSave(
  entry: RecentSaveEntry,
): Promise<RecentSaveEntry[]> {
  const existing = await loadRecentSaves();
  const deduped = existing.filter(
    (item) => item.id !== entry.id && item.url !== entry.url,
  );
  const next = [entry, ...deduped].slice(0, MAX_RECENT_SAVES);
  const area = getChromeStorageArea();
  if (area) {
    await area.set({ [RECENT_SAVES_KEY]: next });
  }
  return next;
}

export async function updateRecentSaveStatus(
  url: string,
  status: RecentSaveEntry['status'],
  itemId?: string,
): Promise<void> {
  const existing = await loadRecentSaves();
  let changed = false;
  const next = existing.map((item) => {
    if (item.url === url) {
      changed = true;
      return { ...item, status, ...(itemId ? { id: itemId } : {}) };
    }
    return item;
  });
  if (!changed) return;
  const area = getChromeStorageArea();
  if (area) {
    await area.set({ [RECENT_SAVES_KEY]: next });
  }
}
