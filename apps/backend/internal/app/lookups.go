package app

import (
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/commerce"
)

// registerLookups offers the modules' read-only tools to the AI (docs/AI.md
// "Lookups"). A module with something to look up adds its group here.
func registerLookups(s *ai.Service, stores *commerce.Service) error {
	return s.RegisterLookups(stores.Lookups())
}
