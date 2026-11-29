package health

import (
	"context"
	"errors"
	"testing"
	"time"
)

// An optional check that fails reports "degraded" and keeps the process
// ready; a required one makes it unready.
func TestOptionalCheck(t *testing.T) {
	down := func(context.Context) (any, error) { return nil, errors.New("down") }
	up := func(context.Context) (any, error) { return nil, nil }
	res, ok := NewChecker(time.Second).Add("db", up).AddOptional("search", down).Run(context.Background())
	if !ok || res["search"].Status != "degraded" || res["db"].Status != "ok" {
		t.Fatalf("%v %v", ok, res)
	}
	if _, ok := NewChecker(time.Second).Add("db", down).AddOptional("search", up).Run(context.Background()); ok {
		t.Fatal("a required check still fails the run")
	}
}
