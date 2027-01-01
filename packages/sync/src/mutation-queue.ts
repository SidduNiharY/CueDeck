import type { SyncStorageAdapter } from './storage.js';

export type OfflineMutationKind =
  | 'item.create'
  | 'item.update'
  | 'item.delete'
  | 'item.snooze'
  | 'playback.upsert'
  | 'highlight.create'
  | 'highlight.update'
  | 'highlight.delete'
  | 'collection.create'
  | 'tag.create';

export interface QueuedMutation<TPayload = Record<string, unknown>> {
  id: string;
  kind: OfflineMutationKind;
  entityId?: string;
  coalesceKey?: string;
  payload: TPayload;
  createdAt: string;
  updatedAt: string;
  attempts: number;
  maxAttempts: number;
  lastError?: string;
  nextRetryAt?: number;
}

export interface MutationQueueSnapshot {
  pending: QueuedMutation[];
  deadLetters: QueuedMutation[];
}

export interface FlushResult {
  succeeded: number;
  failed: number;
  deadLettered: number;
  remaining: number;
}

export interface OfflineMutationQueueOptions {
  storage: SyncStorageAdapter;
  storageKey?: string;
  defaultMaxAttempts?: number;
  baseRetryDelayMs?: number;
  maxRetryDelayMs?: number;
}

export type MutationExecutor = (mutation: QueuedMutation) => Promise<void>;

export type QueueChangeListener = (snapshot: MutationQueueSnapshot) => void;

function generateId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `mut_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export class OfflineMutationQueue {
  private readonly storage: SyncStorageAdapter;
  private readonly storageKey: string;
  private readonly defaultMaxAttempts: number;
  private readonly baseRetryDelayMs: number;
  private readonly maxRetryDelayMs: number;

  private pending: QueuedMutation[] = [];
  private deadLetters: QueuedMutation[] = [];
  private loaded = false;
  private flushing = false;
  private readonly listeners = new Set<QueueChangeListener>();

  constructor(options: OfflineMutationQueueOptions) {
    this.storage = options.storage;
    this.storageKey = options.storageKey ?? 'mutation_queue_v1';
    this.defaultMaxAttempts = options.defaultMaxAttempts ?? 5;
    this.baseRetryDelayMs = options.baseRetryDelayMs ?? 1_500;
    this.maxRetryDelayMs = options.maxRetryDelayMs ?? 60_000;
  }

  public subscribe(listener: QueueChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async hydrate(): Promise<MutationQueueSnapshot> {
    if (this.loaded) {
      return this.getSnapshot();
    }
    const raw = await this.storage.getItem(this.storageKey);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<MutationQueueSnapshot>;
        this.pending = Array.isArray(parsed.pending) ? parsed.pending : [];
        this.deadLetters = Array.isArray(parsed.deadLetters)
          ? parsed.deadLetters
          : [];
      } catch {
        this.pending = [];
        this.deadLetters = [];
      }
    }
    this.loaded = true;
    return this.getSnapshot();
  }

  public getSnapshot(): MutationQueueSnapshot {
    return {
      pending: [...this.pending],
      deadLetters: [...this.deadLetters],
    };
  }

  /**
   * Enqueues a mutation for offline replay.
   * When `coalesceKey` is provided (e.g., `playback:${itemId}` or `item.update:${itemId}`),
   * an existing pending entry with the same `coalesceKey` is merged instead of duplicated.
   */
  public async enqueue<TPayload extends Record<string, unknown>>(input: {
    kind: OfflineMutationKind;
    entityId?: string;
    coalesceKey?: string;
    payload: TPayload;
    maxAttempts?: number;
  }): Promise<QueuedMutation<TPayload>> {
    await this.hydrate();
    const now = new Date().toISOString();

    if (input.coalesceKey) {
      const existingIdx = this.pending.findIndex(
        (m) => m.coalesceKey === input.coalesceKey && m.kind === input.kind,
      );
      if (existingIdx !== -1) {
        const existing = this.pending[existingIdx]!;
        const merged: QueuedMutation<TPayload> = {
          ...existing,
          payload: {
            ...(existing.payload as Record<string, unknown>),
            ...input.payload,
          } as TPayload,
          updatedAt: now,
          nextRetryAt: undefined,
        };
        this.pending[existingIdx] = merged;
        await this.persist();
        return merged;
      }
    }

    const entry: QueuedMutation<TPayload> = {
      id: generateId(),
      kind: input.kind,
      entityId: input.entityId,
      coalesceKey: input.coalesceKey,
      payload: input.payload,
      createdAt: now,
      updatedAt: now,
      attempts: 0,
      maxAttempts: input.maxAttempts ?? this.defaultMaxAttempts,
    };

    this.pending.push(entry);
    await this.persist();
    return entry;
  }

  /**
   * Convenience helper for coalesced playback progress updates while offline.
   */
  public enqueuePlaybackProgress(
    itemId: string,
    payload: {
      positionSeconds?: number;
      scrollPercent?: number;
      completed?: boolean;
    },
  ): Promise<QueuedMutation> {
    return this.enqueue({
      kind: 'playback.upsert',
      entityId: itemId,
      coalesceKey: `playback:${itemId}`,
      payload: { itemId, ...payload },
    });
  }

  public async flush(
    executor: MutationExecutor,
    opts: { ignoreBackoff?: boolean } = {},
  ): Promise<FlushResult> {
    await this.hydrate();
    if (this.flushing) {
      return {
        succeeded: 0,
        failed: 0,
        deadLettered: 0,
        remaining: this.pending.length,
      };
    }

    this.flushing = true;
    let succeeded = 0;
    let failed = 0;
    let deadLettered = 0;

    try {
      const now = Date.now();
      const nextPending: QueuedMutation[] = [];

      for (const mutation of this.pending) {
        if (
          !opts.ignoreBackoff &&
          mutation.nextRetryAt &&
          mutation.nextRetryAt > now
        ) {
          nextPending.push(mutation);
          continue;
        }

        try {
          await executor(mutation);
          succeeded += 1;
        } catch (err) {
          const attempts = mutation.attempts + 1;
          const errorMessage =
            err instanceof Error ? err.message : String(err);

          if (attempts >= mutation.maxAttempts) {
            deadLettered += 1;
            this.deadLetters.push({
              ...mutation,
              attempts,
              lastError: errorMessage,
              updatedAt: new Date().toISOString(),
            });
          } else {
            failed += 1;
            const backoff = Math.min(
              this.maxRetryDelayMs,
              this.baseRetryDelayMs * Math.pow(2, attempts - 1),
            );
            nextPending.push({
              ...mutation,
              attempts,
              lastError: errorMessage,
              nextRetryAt: Date.now() + backoff,
              updatedAt: new Date().toISOString(),
            });
          }
        }
      }

      this.pending = nextPending;
      await this.persist();
    } finally {
      this.flushing = false;
    }

    return {
      succeeded,
      failed,
      deadLettered,
      remaining: this.pending.length,
    };
  }

  public async retryDeadLetters(): Promise<number> {
    await this.hydrate();
    const count = this.deadLetters.length;
    if (count === 0) return 0;

    const revived = this.deadLetters.map((m) => ({
      ...m,
      attempts: 0,
      nextRetryAt: undefined,
      updatedAt: new Date().toISOString(),
    }));
    this.pending.push(...revived);
    this.deadLetters = [];
    await this.persist();
    return count;
  }

  public async clear(): Promise<void> {
    this.pending = [];
    this.deadLetters = [];
    this.loaded = true;
    await this.persist();
  }

  private async persist(): Promise<void> {
    const snapshot = this.getSnapshot();
    await this.storage.setItem(this.storageKey, JSON.stringify(snapshot));
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
