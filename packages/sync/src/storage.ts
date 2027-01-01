export interface SyncStorageAdapter {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<void> | void;
  removeItem(key: string): Promise<void> | void;
}

/**
 * In-memory storage adapter for unit tests, SSR, or ephemeral sessions.
 */
export class MemoryStorageAdapter implements SyncStorageAdapter {
  private readonly store = new Map<string, string>();

  public getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  public setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  public removeItem(key: string): void {
    this.store.delete(key);
  }
}

/**
 * Browser localStorage adapter with safe fallback when localStorage is unavailable (SSR / private mode).
 */
export class WebStorageAdapter implements SyncStorageAdapter {
  private readonly fallback = new MemoryStorageAdapter();
  private readonly prefix: string;

  constructor(prefix = 'cuedeck:sync:') {
    this.prefix = prefix;
  }

  private getStorage(): Storage | null {
    try {
      if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
        return globalThis.localStorage;
      }
      return null;
    } catch {
      return null;
    }
  }

  public getItem(key: string): string | null {
    const storage = this.getStorage();
    if (!storage) return this.fallback.getItem(key);
    try {
      return storage.getItem(`${this.prefix}${key}`);
    } catch {
      return this.fallback.getItem(key);
    }
  }

  public setItem(key: string, value: string): void {
    const storage = this.getStorage();
    if (!storage) {
      this.fallback.setItem(key, value);
      return;
    }
    try {
      storage.setItem(`${this.prefix}${key}`, value);
    } catch {
      this.fallback.setItem(key, value);
    }
  }

  public removeItem(key: string): void {
    const storage = this.getStorage();
    if (!storage) {
      this.fallback.removeItem(key);
      return;
    }
    try {
      storage.removeItem(`${this.prefix}${key}`);
    } catch {
      this.fallback.removeItem(key);
    }
  }
}

export interface AsyncStorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/**
 * Wraps React Native AsyncStorage (`@react-native-async-storage/async-storage`)
 * or Expo SecureStore-compatible async key/value stores.
 */
export function createAsyncStorageAdapter(
  asyncStorage: AsyncStorageLike,
  prefix = 'cuedeck:sync:',
): SyncStorageAdapter {
  return {
    getItem: (key) => asyncStorage.getItem(`${prefix}${key}`),
    setItem: (key, value) => asyncStorage.setItem(`${prefix}${key}`, value),
    removeItem: (key) => asyncStorage.removeItem(`${prefix}${key}`),
  };
}

export interface ChromeStorageAreaLike {
  get(keys: string | string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}

/**
 * Wraps Browser Extension `chrome.storage.local` / `browser.storage.local`.
 */
export function createChromeStorageAdapter(
  storageArea: ChromeStorageAreaLike,
  prefix = 'cuedeck:sync:',
): SyncStorageAdapter {
  return {
    async getItem(key) {
      const fullKey = `${prefix}${key}`;
      const result = await storageArea.get(fullKey);
      const val = result[fullKey];
      return typeof val === 'string' ? val : null;
    },
    async setItem(key, value) {
      await storageArea.set({ [`${prefix}${key}`]: value });
    },
    async removeItem(key) {
      await storageArea.remove(`${prefix}${key}`);
    },
  };
}
