package queue

import (
	"strconv"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

// RetryAction instructs the consumer whether to requeue with backoff or send to DLQ.
type RetryAction int

const (
	ActionRetry RetryAction = iota
	ActionDLQ
)

// RetryDecision holds the outcome of evaluating a failed job delivery.
type RetryDecision struct {
	Action    RetryAction
	NextRetry int
	Delay     time.Duration
}

// ExtractRetryCount reads the integer retry count from AMQP headers (tolerating numeric variants).
func ExtractRetryCount(headers amqp.Table) int {
	if headers == nil {
		return 0
	}
	raw, ok := headers[HeaderRetryCount]
	if !ok || raw == nil {
		return 0
	}
	switch v := raw.(type) {
	case int:
		return v
	case int8:
		return int(v)
	case int16:
		return int(v)
	case int32:
		return int(v)
	case int64:
		return int(v)
	case uint:
		return int(v)
	case uint32:
		return int(v)
	case uint64:
		return int(v)
	case float64:
		return int(v)
	case string:
		n, err := strconv.Atoi(v)
		if err == nil && n >= 0 {
			return n
		}
	}
	return 0
}

// DecideRetry determines exponential retry backoff or dead-letter routing.
// With maxRetries=3 and base=2s: retries fire at 2s (attempt 1), 4s (attempt 2), 8s (attempt 3),
// then DLQ on the 4th failure.
func DecideRetry(currentRetry, maxRetries int, baseBackoff time.Duration, permanent bool) RetryDecision {
	if permanent || currentRetry >= maxRetries {
		return RetryDecision{
			Action:    ActionDLQ,
			NextRetry: currentRetry,
			Delay:     0,
		}
	}
	if baseBackoff <= 0 {
		baseBackoff = 2 * time.Second
	}
	next := currentRetry + 1
	multiplier := time.Duration(1 << currentRetry) // 1, 2, 4, ...
	delay := baseBackoff * multiplier
	const maxBackoff = 60 * time.Second
	if delay > maxBackoff {
		delay = maxBackoff
	}
	return RetryDecision{
		Action:    ActionRetry,
		NextRetry: next,
		Delay:     delay,
	}
}

// CloneHeaders creates a shallow copy of AMQP headers table.
func CloneHeaders(in amqp.Table) amqp.Table {
	out := amqp.Table{}
	for k, v := range in {
		out[k] = v
	}
	return out
}
