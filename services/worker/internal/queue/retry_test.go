package queue

import (
	"testing"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

func TestExtractRetryCount(t *testing.T) {
	if got := ExtractRetryCount(nil); got != 0 {
		t.Errorf("nil headers = %d, want 0", got)
	}
	if got := ExtractRetryCount(amqp.Table{HeaderRetryCount: int32(2)}); got != 2 {
		t.Errorf("int32(2) = %d, want 2", got)
	}
	if got := ExtractRetryCount(amqp.Table{HeaderRetryCount: int64(3)}); got != 3 {
		t.Errorf("int64(3) = %d, want 3", got)
	}
	if got := ExtractRetryCount(amqp.Table{HeaderRetryCount: "1"}); got != 1 {
		t.Errorf(`"1" = %d, want 1`, got)
	}
}

func TestDecideRetryExponentialBackoffAndDLQ(t *testing.T) {
	base := 2 * time.Second

	d0 := DecideRetry(0, 3, base, false)
	if d0.Action != ActionRetry || d0.NextRetry != 1 || d0.Delay != 2*time.Second {
		t.Errorf("attempt 0: %+v", d0)
	}
	d1 := DecideRetry(1, 3, base, false)
	if d1.Action != ActionRetry || d1.NextRetry != 2 || d1.Delay != 4*time.Second {
		t.Errorf("attempt 1: %+v", d1)
	}
	d2 := DecideRetry(2, 3, base, false)
	if d2.Action != ActionRetry || d2.NextRetry != 3 || d2.Delay != 8*time.Second {
		t.Errorf("attempt 2: %+v", d2)
	}
	d3 := DecideRetry(3, 3, base, false)
	if d3.Action != ActionDLQ {
		t.Errorf("attempt 3 should go to DLQ: %+v", d3)
	}
	perm := DecideRetry(0, 3, base, true)
	if perm.Action != ActionDLQ {
		t.Errorf("permanent error should skip retries and go to DLQ: %+v", perm)
	}
}
