package queue

import (
	"fmt"

	amqp "github.com/rabbitmq/amqp091-go"
)

const (
	ExchangeIngest = "cuedeck.ingest"
	ExchangeDLX    = "cuedeck.dlx"

	QueueMetadata = "ingest.metadata"
	QueueCover    = "ingest.cover"
	QueueSearch   = "ingest.search"
	QueueDLQ      = "ingest.dlq"

	HeaderRetryCount    = "x-retry-count"
	HeaderOriginalQueue = "x-original-queue"
	HeaderFinalError    = "x-final-error"
	HeaderFailedAt      = "x-failed-at"
)

// WorkQueues lists the queues actively consumed by this worker service.
var WorkQueues = []string{QueueMetadata, QueueCover, QueueSearch}

// DeclareTopology idempotently declares CueDeck's exchanges, DLX, work queues, and DLQ.
func DeclareTopology(ch *amqp.Channel) error {
	if err := ch.ExchangeDeclare(ExchangeIngest, "direct", true, false, false, false, nil); err != nil {
		return fmt.Errorf("declare exchange %s: %w", ExchangeIngest, err)
	}
	if err := ch.ExchangeDeclare(ExchangeDLX, "direct", true, false, false, false, nil); err != nil {
		return fmt.Errorf("declare dlx %s: %w", ExchangeDLX, err)
	}

	if _, err := ch.QueueDeclare(QueueDLQ, true, false, false, false, nil); err != nil {
		return fmt.Errorf("declare queue %s: %w", QueueDLQ, err)
	}
	if err := ch.QueueBind(QueueDLQ, QueueDLQ, ExchangeDLX, false, nil); err != nil {
		return fmt.Errorf("bind queue %s: %w", QueueDLQ, err)
	}

	args := amqp.Table{
		"x-dead-letter-exchange":    ExchangeDLX,
		"x-dead-letter-routing-key": QueueDLQ,
	}
	for _, q := range WorkQueues {
		if _, err := ch.QueueDeclare(q, true, false, false, false, args); err != nil {
			return fmt.Errorf("declare queue %s: %w", q, err)
		}
		if err := ch.QueueBind(q, q, ExchangeIngest, false, nil); err != nil {
			return fmt.Errorf("bind queue %s: %w", q, err)
		}
	}
	return nil
}
