package queue

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/cuedeck/worker/internal/model"
	"github.com/cuedeck/worker/internal/telemetry"
	amqp "github.com/rabbitmq/amqp091-go"
)

// PermanentError wraps an error that should skip retries and route directly to the DLQ.
type PermanentError struct {
	Err error
}

func (e *PermanentError) Error() string { return e.Err.Error() }
func (e *PermanentError) Unwrap() error { return e.Err }

// Permanent wraps err as non-retryable.
func Permanent(err error) error {
	if err == nil {
		return nil
	}
	return &PermanentError{Err: err}
}

// JobPublisher enqueues follow-up jobs across CueDeck ingestion queues.
type JobPublisher interface {
	Publish(ctx context.Context, routingKey string, job model.IngestJob) error
}

// Handler processes a single decoded IngestJob from the named queue.
type Handler func(ctx context.Context, queueName string, job model.IngestJob) error

// FailureRecorder is invoked when a job is permanently routed to the DLQ.
type FailureRecorder func(ctx context.Context, queueName string, job model.IngestJob, err error)

// Client manages the RabbitMQ connection, publisher channel, consumers, and queue depth polling.
type Client struct {
	conn            *amqp.Connection
	pubCh           *amqp.Channel
	pubMu           sync.Mutex
	logger          *slog.Logger
	metrics         *telemetry.Metrics
	prefetch        int
	concurrency     int
	maxRetries      int
	baseBackoff     time.Duration
	onPermanentFail FailureRecorder
}

// Dial connects to RabbitMQ and declares CueDeck exchanges & queues.
func Dial(
	rabbitURL string,
	prefetch, concurrency, maxRetries int,
	baseBackoff time.Duration,
	logger *slog.Logger,
	metrics *telemetry.Metrics,
	onPermanentFail FailureRecorder,
) (*Client, error) {
	conn, err := amqp.Dial(rabbitURL)
	if err != nil {
		return nil, fmt.Errorf("dial rabbitmq: %w", err)
	}
	ch, err := conn.Channel()
	if err != nil {
		_ = conn.Close()
		return nil, fmt.Errorf("open rabbitmq channel: %w", err)
	}
	if err := DeclareTopology(ch); err != nil {
		_ = ch.Close()
		_ = conn.Close()
		return nil, err
	}
	return &Client{
		conn:            conn,
		pubCh:           ch,
		logger:          logger,
		metrics:         metrics,
		prefetch:        prefetch,
		concurrency:     concurrency,
		maxRetries:      maxRetries,
		baseBackoff:     baseBackoff,
		onPermanentFail: onPermanentFail,
	}, nil
}

// Ping reports whether the RabbitMQ connection is open.
func (c *Client) Ping(_ context.Context) error {
	if c.conn == nil || c.conn.IsClosed() {
		return errors.New("rabbitmq connection is closed")
	}
	return nil
}

// Close closes the channel and connection cleanly.
func (c *Client) Close() error {
	c.pubMu.Lock()
	defer c.pubMu.Unlock()
	if c.pubCh != nil {
		_ = c.pubCh.Close()
	}
	if c.conn != nil {
		return c.conn.Close()
	}
	return nil
}

// Publish sends a durable JSON job to cuedeck.ingest using routingKey.
func (c *Client) Publish(ctx context.Context, routingKey string, job model.IngestJob) error {
	return c.publishRaw(ctx, ExchangeIngest, routingKey, job, amqp.Table{
		HeaderRetryCount: int32(job.Attempt),
	})
}

func (c *Client) publishRaw(ctx context.Context, exchange, routingKey string, job model.IngestJob, headers amqp.Table) error {
	body, err := json.Marshal(job)
	if err != nil {
		return fmt.Errorf("marshal ingest job: %w", err)
	}
	c.pubMu.Lock()
	defer c.pubMu.Unlock()
	return c.pubCh.PublishWithContext(ctx, exchange, routingKey, false, false, amqp.Publishing{
		ContentType:  "application/json",
		DeliveryMode: amqp.Persistent,
		Timestamp:    time.Now().UTC(),
		MessageId:    job.JobID,
		Headers:      headers,
		Body:         body,
	})
}

// PublishDLQ routes raw bytes directly to cuedeck.dlx -> ingest.dlq with failure metadata.
func (c *Client) PublishDLQ(ctx context.Context, queueName string, body []byte, headers amqp.Table, finalErr error) error {
	h := CloneHeaders(headers)
	h[HeaderOriginalQueue] = queueName
	h[HeaderFinalError] = finalErr.Error()
	h[HeaderFailedAt] = time.Now().UTC().Format(time.RFC3339)

	c.pubMu.Lock()
	defer c.pubMu.Unlock()
	return c.pubCh.PublishWithContext(ctx, ExchangeDLX, QueueDLQ, false, false, amqp.Publishing{
		ContentType:  "application/json",
		DeliveryMode: amqp.Persistent,
		Timestamp:    time.Now().UTC(),
		Headers:      h,
		Body:         body,
	})
}

// StartConsumers spawns worker goroutines for ingest.metadata, ingest.cover, and ingest.search.
// Blocks until ctx is cancelled and all active deliveries finish.
func (c *Client) StartConsumers(ctx context.Context, handler Handler) error {
	var (
		wg       sync.WaitGroup
		openedCh []*amqp.Channel
	)
	closeOpened := func() {
		for _, ch := range openedCh {
			_ = ch.Close()
		}
	}
	errCh := make(chan error, len(WorkQueues))

	for _, q := range WorkQueues {
		ch, err := c.conn.Channel()
		if err != nil {
			closeOpened()
			return fmt.Errorf("open consumer channel for %s: %w", q, err)
		}
		if err := ch.Qos(c.prefetch, 0, false); err != nil {
			_ = ch.Close()
			closeOpened()
			return fmt.Errorf("set qos for %s: %w", q, err)
		}
		deliveries, err := ch.Consume(q, fmt.Sprintf("cuedeck-worker-%s", q), false, false, false, false, nil)
		if err != nil {
			_ = ch.Close()
			closeOpened()
			return fmt.Errorf("consume %s: %w", q, err)
		}
		openedCh = append(openedCh, ch)

		c.logger.Info("started rabbitmq consumer", "queue", q, "concurrency", c.concurrency)

		for i := 0; i < c.concurrency; i++ {
			wg.Add(1)
			go func(queueName string, msgs <-chan amqp.Delivery) {
				defer wg.Done()
				for {
					select {
					case <-ctx.Done():
						return
					case d, ok := <-msgs:
						if !ok {
							errCh <- fmt.Errorf("delivery channel closed for %s", queueName)
							return
						}
						c.processDelivery(ctx, queueName, d, handler)
					}
				}
			}(q, deliveries)
		}
		go func(channel *amqp.Channel) {
			<-ctx.Done()
			_ = channel.Close()
		}(ch)
	}

	<-ctx.Done()
	wg.Wait()
	select {
	case err := <-errCh:
		return err
	default:
		return nil
	}
}

// StartQueueDepthPoller periodically inspects queue lengths and updates Prometheus gauges.
func (c *Client) StartQueueDepthPoller(ctx context.Context, period time.Duration) {
	if period <= 0 {
		period = 15 * time.Second
	}
	queues := append(append([]string{}, WorkQueues...), QueueDLQ)
	ticker := time.NewTicker(period)
	go func() {
		defer ticker.Stop()
		c.pollDepths(queues)
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				c.pollDepths(queues)
			}
		}
	}()
}

func (c *Client) pollDepths(queues []string) {
	ch, err := c.conn.Channel()
	if err != nil {
		return
	}
	defer ch.Close()
	for _, q := range queues {
		qi, err := ch.QueueDeclarePassive(q, true, false, false, false, nil)
		if err != nil {
			continue
		}
		c.metrics.QueueDepth.WithLabelValues(q).Set(float64(qi.Messages))
	}
}

func (c *Client) processDelivery(ctx context.Context, queueName string, d amqp.Delivery, handler Handler) {
	c.metrics.ActiveJobs.WithLabelValues(queueName).Inc()
	defer c.metrics.ActiveJobs.WithLabelValues(queueName).Dec()

	var job model.IngestJob
	if err := json.Unmarshal(d.Body, &job); err != nil {
		c.logger.Error("malformed ingest job; routing to DLQ", "queue", queueName, "error", err)
		_ = c.PublishDLQ(ctx, queueName, d.Body, d.Headers, err)
		c.metrics.IngestJobsTotal.WithLabelValues("unknown", queueName, "dlq").Inc()
		c.metrics.IngestDLQTotal.WithLabelValues("unknown").Inc()
		_ = d.Ack(false)
		return
	}

	retryCount := ExtractRetryCount(d.Headers)
	if job.Attempt > retryCount {
		retryCount = job.Attempt
	}
	job.Attempt = retryCount

	sourceLabel := string(job.SourceType)
	if sourceLabel == "" {
		sourceLabel = "unknown"
	}

	start := time.Now()
	err := handler(ctx, queueName, job)
	duration := time.Since(start).Seconds()
	c.metrics.IngestDuration.WithLabelValues(sourceLabel, queueName).Observe(duration)

	if err == nil {
		c.metrics.IngestJobsTotal.WithLabelValues(sourceLabel, queueName, "success").Inc()
		_ = d.Ack(false)
		return
	}

	var permErr *PermanentError
	isPermanent := errors.As(err, &permErr)
	decision := DecideRetry(retryCount, c.maxRetries, c.baseBackoff, isPermanent)

	if decision.Action == ActionDLQ {
		c.logger.Error("job routed to DLQ",
			"queue", queueName,
			"itemId", job.ItemID,
			"source", sourceLabel,
			"retries", retryCount,
			"permanent", isPermanent,
			"error", err,
		)
		if pubErr := c.PublishDLQ(ctx, queueName, d.Body, d.Headers, err); pubErr != nil {
			c.logger.Error("failed to publish to DLQ; nacking without requeue", "error", pubErr)
			_ = d.Nack(false, false)
			return
		}
		if c.onPermanentFail != nil {
			c.onPermanentFail(ctx, queueName, job, err)
		}
		c.metrics.IngestJobsTotal.WithLabelValues(sourceLabel, queueName, "dlq").Inc()
		c.metrics.IngestDLQTotal.WithLabelValues(sourceLabel).Inc()
		_ = d.Ack(false)
		return
	}

	// Retry with exponential backoff before republishing.
	c.logger.Warn("retrying failed job",
		"queue", queueName,
		"itemId", job.ItemID,
		"source", sourceLabel,
		"nextRetry", decision.NextRetry,
		"backoff", decision.Delay.String(),
		"error", err,
	)
	c.metrics.IngestJobsTotal.WithLabelValues(sourceLabel, queueName, "retried").Inc()
	c.metrics.IngestRetriesTotal.WithLabelValues(sourceLabel, queueName).Inc()

	timer := time.NewTimer(decision.Delay)
	select {
	case <-ctx.Done():
		timer.Stop()
		_ = d.Nack(false, true)
		return
	case <-timer.C:
	}

	job.Attempt = decision.NextRetry
	headers := CloneHeaders(d.Headers)
	headers[HeaderRetryCount] = int32(decision.NextRetry)
	if pubErr := c.publishRaw(ctx, ExchangeIngest, queueName, job, headers); pubErr != nil {
		c.logger.Error("failed to republish retry; nacking with requeue", "error", pubErr)
		_ = d.Nack(false, true)
		return
	}
	_ = d.Ack(false)
}
