// Command extensions is messora-extensions (docs/EXTENSIONS.md): the
// service that publishes the extensions registry (the repository's
// extensions/ folder, copied into its image) into the database for the
// market. It is its own binary and image so a registry change ships
// without rebuilding the API; it shares the API's code (internal/app).
package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"

	"github.com/furkanmeclis/messora-app-go/internal/app"
)

const usage = `messora-extensions — publishes the extensions registry for the Messora market

Usage:
  extensions [serve]          Validate and publish the registry, then serve /healthz and /readyz
  extensions validate [dir]   Validate the registry in dir (default EXTENSIONS_REGISTRY_DIR) and exit
  extensions healthcheck <url> Exit 0 if GET <url> returns 200 (container healthcheck)
  extensions version          Print the version
`

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	cmd := "serve"
	if len(os.Args) > 1 {
		cmd = os.Args[1]
	}
	var err error
	switch cmd {
	case "serve":
		err = app.RunExtensions(ctx)
	case "validate":
		dir := os.Getenv("EXTENSIONS_REGISTRY_DIR")
		if len(os.Args) > 2 {
			dir = os.Args[2]
		}
		if dir == "" {
			dir = app.DefaultRegistryDir
		}
		if err = app.ValidateRegistry(dir); err != nil {
			fmt.Fprintln(os.Stderr, err)
		}
	case "healthcheck":
		if len(os.Args) != 3 {
			fmt.Fprintln(os.Stderr, "usage: extensions healthcheck <url>")
			os.Exit(2)
		}
		if err = app.RunHealthcheck(ctx, os.Args[2]); err != nil {
			fmt.Fprintln(os.Stderr, err)
		}
	case "version", "--version", "-v":
		fmt.Println(app.Version)
	case "help", "--help", "-h":
		fmt.Print(usage)
	default:
		fmt.Fprintf(os.Stderr, "unknown command %q\n\n%s", cmd, usage)
		os.Exit(2)
	}
	if err != nil {
		os.Exit(1)
	}
}
