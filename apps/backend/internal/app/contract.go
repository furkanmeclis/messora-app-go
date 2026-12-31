package app

import (
	"fmt"
	"sync"
	"sync/atomic"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/apidocs"
	"github.com/furkanmeclis/messora-app-go/internal/platform/apiguard"
)

// contract is what the API derives from the embedded OpenAPI spec: the
// guard's checked routes and the MCP tools. The spec never changes while the
// process runs and nothing writes to what is derived from it.
type contract struct {
	guard             *apiguard.Contract
	tools, adminTools *mcp.Catalogue
}

// specValidated says that the embedded spec need not be validated (again):
// the worker sets it, because the API checks the same spec when it starts.
var specValidated atomic.Bool

// embeddedContract reads the spec once per process. That takes seconds, and
// the tests mount the API once per test.
var embeddedContract = sync.OnceValues(func() (*contract, error) {
	spec, err := api.GetSpec()
	if err != nil {
		return nil, fmt.Errorf("load embedded spec: %w", err)
	}
	c := &contract{}
	if c.guard, err = apiguard.NewContract(spec, specValidated.Load()); err != nil {
		return nil, err
	}
	if c.tools, err = mcp.NewCatalogue(spec); err != nil {
		return nil, err
	}
	if c.adminTools, err = mcp.NewAdminCatalogue(spec); err != nil {
		return nil, err
	}
	return c, nil
})

var (
	docsMu sync.Mutex
	docs   = map[apidocs.Options]*apidocs.Published{}
)

// publishedDocs is the public document for o, derived from the embedded spec
// once per process: a server asks for one of each document.
func publishedDocs(o apidocs.Options) (*apidocs.Published, error) {
	docsMu.Lock()
	defer docsMu.Unlock()
	if p, ok := docs[o]; ok {
		return p, nil
	}
	raw, err := api.GetSpecJSON()
	if err != nil {
		return nil, fmt.Errorf("load embedded spec: %w", err)
	}
	p, err := apidocs.NewPublished(raw, o)
	if err != nil {
		return nil, err
	}
	docs[o] = p
	return p, nil
}
