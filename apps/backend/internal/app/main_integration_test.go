//go:build integration

package app

import (
	"os"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/extract"
	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// TestMain stops the binary's shared PostgreSQL and Redis after the tests.
// The knowledge base starts its own binary again to read a file, as the
// server does (cmd/messora): then this binary is the reader.
func TestMain(m *testing.M) {
	if len(os.Args) > 1 && os.Args[1] == extract.Command {
		if err := extract.Child(os.Args[2:]); err != nil {
			os.Exit(1)
		}
		return
	}
	testutil.Main(m)
}
