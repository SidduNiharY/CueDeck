package events

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/cuedeck/worker/internal/model"
	"github.com/redis/go-redis/v9"
)

// Publisher publishes real-time domain events to Redis Pub/Sub.
type Publisher interface {
	Ping(ctx context.Context) error
	PublishItemEnriched(ctx context.Context, userID, itemID string, payload map[string]any) error
	PublishItemIngestFailed(ctx context.Context, userID, itemID string, payload map[string]any) error
	Close() error
}

// RedisPublisher implements Publisher using go-redis/v9.
type RedisPublisher struct {
	client *redis.Client
}

// NewRedisPublisher parses redisURL and verifies connectivity.
func NewRedisPublisher(ctx context.Context, redisURL string) (*RedisPublisher, error) {
	opts, err := redis.ParseURL(redisURL)
	if err != nil {
		return nil, fmt.Errorf("parse redis url: %w", err)
	}
	client := redis.NewClient(opts)
	if err := client.Ping(ctx).Err(); err != nil {
		_ = client.Close()
		return nil, fmt.Errorf("ping redis: %w", err)
	}
	return &RedisPublisher{client: client}, nil
}

// ChannelForUser returns the shared Redis Pub/Sub channel matching NestJS.
func ChannelForUser(userID string) string {
	return "cuedeck:events:" + userID
}

// Ping checks Redis health.
func (p *RedisPublisher) Ping(ctx context.Context) error {
	return p.client.Ping(ctx).Err()
}

// Close closes the underlying Redis connection pool.
func (p *RedisPublisher) Close() error {
	return p.client.Close()
}

// PublishItemEnriched broadcasts item.enriched on cuedeck:events:{userId}.
func (p *RedisPublisher) PublishItemEnriched(ctx context.Context, userID, itemID string, payload map[string]any) error {
	return p.publishEvent(ctx, "item.enriched", userID, itemID, payload)
}

// PublishItemIngestFailed broadcasts item.ingest_failed on cuedeck:events:{userId}
// per docs/CONTRACT.md §4 when a job permanently fails and lands in ingest.dlq.
func (p *RedisPublisher) PublishItemIngestFailed(ctx context.Context, userID, itemID string, payload map[string]any) error {
	return p.publishEvent(ctx, "item.ingest_failed", userID, itemID, payload)
}

func (p *RedisPublisher) publishEvent(ctx context.Context, eventType, userID, itemID string, payload map[string]any) error {
	evt := model.RealtimeEvent{
		Type:      eventType,
		UserID:    userID,
		ItemID:    itemID,
		Payload:   payload,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	}
	raw, err := json.Marshal(evt)
	if err != nil {
		return fmt.Errorf("marshal realtime event: %w", err)
	}
	if err := p.client.Publish(ctx, ChannelForUser(userID), raw).Err(); err != nil {
		return fmt.Errorf("publish to %s: %w", ChannelForUser(userID), err)
	}
	return nil
}
