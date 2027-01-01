package telemetry

import (
	"io"
	"os"
)

func osStdout() io.Writer {
	return os.Stdout
}
