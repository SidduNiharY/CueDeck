import { z } from 'zod';
import { RABBITMQ_TOPOLOGY, SOURCE_TYPES } from './constants.js';

export const IngestQueueNameSchema = z.enum([
  RABBITMQ_TOPOLOGY.QUEUES.METADATA,
  RABBITMQ_TOPOLOGY.QUEUES.COVER,
  RABBITMQ_TOPOLOGY.QUEUES.SEARCH,
  RABBITMQ_TOPOLOGY.QUEUES.DLQ,
]);
export type IngestQueueName = z.infer<typeof IngestQueueNameSchema>;

/**
 * Canonical RabbitMQ job payload exchanged between NestJS API and Go Media Worker
 * over exchange `cuedeck.ingest` (direct) -> queues `ingest.metadata`, `ingest.cover`, `ingest.search`, `ingest.dlq`.
 */
export const IngestJobPayloadSchema = z.object({
  jobId: z.string().uuid(),
  itemId: z.string().uuid(),
  userId: z.string().uuid(),
  url: z.string().url(),
  sourceType: z.enum(SOURCE_TYPES),
  coverUrl: z.string().url().optional(),
  rawHtml: z.string().optional(),
  rawText: z.string().optional(),
  title: z.string().optional(),
  authorName: z.string().optional(),
  authorHandle: z.string().optional(),
  mediaUrls: z.array(z.string().url()).optional(),
  attempt: z.number().int().nonnegative().default(0),
});
export type IngestJobPayload = z.infer<typeof IngestJobPayloadSchema>;

export const DlqMessageSchema = z.object({
  jobId: z.string(),
  itemId: z.string(),
  userId: z.string(),
  sourceType: z.enum(SOURCE_TYPES),
  url: z.string(),
  attempt: z.number().int().nonnegative(),
  error: z.string().optional(),
  failedAt: z.string().datetime().optional(),
  payload: IngestJobPayloadSchema,
});
export type DlqMessage = z.infer<typeof DlqMessageSchema>;

export const DlqReplayRequestSchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).optional().default(50),
  targetQueue: z
    .enum([
      RABBITMQ_TOPOLOGY.QUEUES.METADATA,
      RABBITMQ_TOPOLOGY.QUEUES.COVER,
      RABBITMQ_TOPOLOGY.QUEUES.SEARCH,
    ])
    .optional()
    .default(RABBITMQ_TOPOLOGY.QUEUES.METADATA),
});
export type DlqReplayRequest = z.infer<typeof DlqReplayRequestSchema>;

export const DlqReplayResponseSchema = z.object({
  replayedCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  targetQueue: IngestQueueNameSchema,
  replayedJobIds: z.array(z.string()),
});
export type DlqReplayResponse = z.infer<typeof DlqReplayResponseSchema>;
