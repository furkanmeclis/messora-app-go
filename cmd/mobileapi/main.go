// Command mobileapi writes the mobile app's OpenAPI subset
// (mobile/openapi.yaml) from api/openapi.yaml: the operations marked
// x-mobile: true and the components they reach (internal/platform/mobileapi).
// With -check it fails when the committed file is stale.
//
//	go run ./cmd/mobileapi -out mobile/openapi.yaml
//	go run ./cmd/mobileapi -out mobile/openapi.yaml -check
package main

import (
	"bytes"
	"flag"
	"fmt"
	"os"
	"path/filepath"

	"github.com/furkanmeclis/messora-app-go/internal/platform/mobileapi"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "mobileapi:", err)
		os.Exit(1)
	}
}

func run() error {
	spec := flag.String("spec", "api/openapi.yaml", "full OpenAPI spec")
	out := flag.String("out", "mobile/openapi.yaml", "the mobile subset")
	check := flag.Bool("check", false, "fail if -out is out of date instead of writing it")
	flag.Parse()
	raw, err := os.ReadFile(*spec)
	if err != nil {
		return err
	}
	sub, err := mobileapi.Generate(raw)
	if err != nil {
		return err
	}
	if *check {
		cur, _ := os.ReadFile(*out)
		if !bytes.Equal(cur, sub) {
			return fmt.Errorf("%s is stale: run make mobile-api", *out)
		}
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(*out), 0o750); err != nil {
		return err
	}
	return os.WriteFile(*out, sub, 0o644) //nolint:gosec // a generated API description
}
