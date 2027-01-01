import { z } from 'zod';

export const SyncEntityTypeSchema = z.enum([
  'media_item',
  'highlight',
  'playback_progress',
  'collection',
  'tag',
]);
export type SyncEntityType = z.infer<typeof SyncEntityTypeSchema>;

export const SyncActionSchema = z.enum([
  'created',
  'updated',
  'enriched',
  'deleted',
]);
export type SyncAction = z.infer<typeof SyncActionSchema>;

export const SyncEventSchema = z.object({
  seq: z.coerce.number().int().nonnegative(),
  userId: z.string().uuid(),
  entityType: SyncEntityTypeSchema,
  entityId: z.string().uuid(),
  action: SyncActionSchema,
  payload: z.record(z.string(), z.unknown()),
  createdAt: z.string().datetime(),
});
export type SyncEvent = z.infer<typeof SyncEventSchema>;

export const DeltaSyncQuerySchema = z.object({
  cursor: z.coerce.number().int().nonnegative().optional().default(0),
  limit: z.coerce.number().int().min(1).max(500).optional().default(100),
});
export type DeltaSyncQuery = z.infer<typeof DeltaSyncQuerySchema>;

export const DeltaSyncResponseSchema = z.object({
  cursor: z.number().int().nonnegative(),
  nextCursor: z.number().int().nonnegative(),
  hasMore: z.boolean(),
  serverTime: z.string().datetime(),
  events: z.array(SyncEventSchema),
});
export type DeltaSyncResponse = z.infer<typeof DeltaSyncResponseSchema>;

export const LiveEventTypeSchema = z.enum([
  'item.created',
  'item.updated',
  'item.deleted',
  'item.enriched',
  'item.ingest_failed',
  'highlight.created',
  'highlight.updated',
  'highlight.deleted',
  'playback.updated',
  'collection.updated',
  'tag.updated',
]);
export type LiveEventType = z.infer<typeof LiveEventTypeSchema>;

/**
 * Canonical Redis Pub/Sub event payload on channel `cuedeck:events:{userId}`
 * and forwarded to connected WebSocket devices on `/ws`.
 */
export const LiveEventSchema = z.object({
  type: LiveEventTypeSchema,
  userId: z.string().uuid(),
  itemId: z.string().uuid().optional(),
  seq: z.number().int().nonnegative().optional(),
  payload: z.record(z.string(), z.unknown()),
  timestamp: z.string().datetime(),
});
export type LiveEvent = z.infer<typeof LiveEventSchema>;

export const WsClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('auth'),
    token: z.string().min(1),
  }),
  z.object({
    type: z.literal('ping'),
    ts: z.number().int().nonnegative(),
  }),
  z.object({
    type: z.literal('sync.resume'),
    cursor: z.number().int().nonnegative(),
  }),
]);
export type WsClientMessage = z.infer<typeof WsClientMessageSchema>;

export const WsServerMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('connected'),
    userId: z.string().uuid(),
    serverTime: z.string().datetime(),
  }),
  z.object({
    type: z.literal('pong'),
    ts: z.number().int().nonnegative(),
  }),
  z.object({
    type: z.literal('event'),
    event: LiveEventSchema,
  }),
  z.object({
    type: z.literal('error'),
    code: z.string(),
    message: z.string(),
  }),
]);
export type WsServerMessage = z.infer<typeof WsServerMessageSchema>;
