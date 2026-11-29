//go:build integration

package scheduler_test

import (
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/testutil"
)

// TestMain stops the binary's shared PostgreSQL and Redis after the tests.
func TestMain(m *testing.M) { testutil.Main(m) }
