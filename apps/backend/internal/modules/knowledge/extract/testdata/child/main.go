// Command child is the reading process of the tests, built without the race
// detector so that the memory limit applies as in production.
package main

import (
	"fmt"
	"os"

	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/extract"
)

func main() {
	if err := extract.Child(os.Args[2:]); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
