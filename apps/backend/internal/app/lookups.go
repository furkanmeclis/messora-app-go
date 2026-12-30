package app

import (
	"errors"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/commerce"
	"github.com/furkanmeclis/messora-app-go/internal/modules/extensions"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge"
)

// registerLookups offers the modules' read-only tools to the AI (docs/AI.md
// "Lookups"). A module with something to look up adds its group here.
func registerLookups(s *ai.Service, stores *commerce.Service, kb *knowledge.Service, market *extensions.Service) error {
	kb.UseAI(s)
	return errors.Join(s.RegisterLookups(stores.Lookups()), s.RegisterLookups(kb.Lookups()), s.RegisterLookups(market.Lookups()))
}
