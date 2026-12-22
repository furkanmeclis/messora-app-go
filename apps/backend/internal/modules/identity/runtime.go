package identity

import (
	"context"
	"sync"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/platformcfg"
)

// The platform's runtime settings the identity module reads:
// the trial of new workspaces, the brand of every e-mail and the links of
// the sign-in screens.

// runtimeState holds the settings source and the renderer of the last
// brand seen (templates are parsed once; a brand change only copies).
type runtimeState struct {
	src *platformcfg.Source

	mu    sync.Mutex
	brand platformcfg.Branding
	tpl   *templates.Renderer
}

// SetRuntime installs the runtime settings source.
func (s *Service) SetRuntime(src *platformcfg.Source) { s.rt.src = src }

func (s *Service) runtime(ctx context.Context) platformcfg.Settings { return s.rt.src.Get(ctx) }

// trial is the trial of a new workspace.
func (s *Service) trial(ctx context.Context) time.Duration {
	return time.Duration(s.runtime(ctx).Signup.TrialDays) * 24 * time.Hour
}

// renderer is the e-mail renderer with the platform's current brand. A
// brand the templates refuse (it is validated when saved) keeps the
// built-in one.
func (s *Service) renderer(ctx context.Context) *templates.Renderer {
	if s.rt.src == nil {
		return s.tpl
	}
	b := s.runtime(ctx).Branding
	s.rt.mu.Lock()
	defer s.rt.mu.Unlock()
	if s.rt.tpl != nil && s.rt.brand == b {
		return s.rt.tpl
	}
	r, err := s.tpl.WithBrand(templates.Brand{ProductName: b.ProductName, CompanyName: b.CompanyName, CompanyAddress: b.CompanyAddress,
		WebsiteURL: b.WebsiteURL, SupportURL: b.SupportURL, HelpURL: b.HelpURL})
	if err != nil {
		s.o.Logger.WarnContext(ctx, "e-mail branding refused; using the built-in brand", "error", err)
		r = s.tpl
	}
	s.rt.brand, s.rt.tpl = b, r
	return r
}

// PublicLinks sets the legal and help pages the sign-in screens link to.
func (s *Service) PublicLinks(ctx context.Context, c *api.AuthCapabilities) {
	rt := s.runtime(ctx)
	help := rt.Branding.HelpURL
	if help == "" {
		help = rt.Branding.SupportURL
	}
	c.Links.Privacy, c.Links.Terms, c.Links.Help, c.Links.Support = rt.Legal.PrivacyURL, rt.Legal.TermsURL, help, rt.Branding.SupportURL
	if rt.Legal.KVKKURL != "" {
		kvkk := rt.Legal.KVKKURL
		c.Links.Kvkk = &kvkk
	}
}
