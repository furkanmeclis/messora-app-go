package ai

import (
	"context"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// The in-panel assistant's model calls (docs/ASSISTANT.md). They always
// use Messora's keys (the assistant's provider and model of the platform
// settings, else the platform default) and are paid with the workspace's
// AI credits; the company's AI switch applies as to every other AI call. Each call is one ai_usage row of purpose
// assistant.

// assistStepTimeout bounds one model call of the assistant (the loop has
// its own overall budget).
//
// It fits an answer of the assistant's whole output limit (8,192 tokens, with
// the model's thinking) from a model that writes 45 tokens a second.
const assistStepTimeout = 3 * time.Minute

// AssistantReady reports why the assistant cannot answer now (nil: it
// can): AI switched off, not in the plan, the credits used up, or no key/model chosen. The model is always SystemName: the
// platform's model is not shown.
func (s *Service) AssistantReady(ctx context.Context) (model string, err error) {
	if _, err := s.assistRoute(ctx); err != nil {
		return "", err
	}
	return SystemName, nil
}

// assistRoute resolves the assistant's key and model and checks the
// company switch, the plan and the credits.
func (s *Service) assistRoute(ctx context.Context) (route, error) {
	st, err := s.Settings(ctx)
	if err != nil {
		return route{}, err
	}
	if !st.Enabled {
		return route{}, &Error{Kind: KindDisabled, Message: "AI is turned off for the company"}
	}
	plan, err := s.plan(ctx)
	if err != nil {
		return route{}, err
	}
	if err := plan.Require(entitlements.AIAssistant); err != nil {
		return route{}, NotInPlan("the AI assistant is not included in the workspace's plan", err)
	}
	def, err := s.PlatformDefaults(ctx)
	if err != nil {
		return route{}, err
	}
	pid, model := def.AssistantProviderID, def.AssistantModel
	if pid == nil {
		pid, model = def.DefaultProviderID, def.DefaultModel
	}
	rt, err := s.platformRoute(ctx, pid, model)
	if err != nil {
		return rt, err
	}
	return rt, s.checkSpare(ctx)
}

// Assist runs one model call of the assistant, handing the answer's text
// to onText while it is generated (in one piece for providers without
// streaming), and records its usage and credits like Generate.
func (s *Service) Assist(ctx context.Context, req Request, onText func(string)) (Result, error) {
	c := Call{Purpose: assistPurpose(ctx), Request: req}
	start := s.opts.Now()
	res := Result{}
	rt, err := s.assistRoute(ctx)
	model := rt.model
	if rt.platform != nil {
		res.PlatformProviderID, res.ProviderName, res.ProviderKind, res.KeySource = &rt.platform.ID, rt.platform.Name, Kind(rt.platform.Kind), KeySourcePlatform
	}
	if err == nil {
		var cfg ProviderConfig
		if cfg, err = s.platformConfig(*rt.platform); err == nil {
			var client Client
			if client, err = NewClient(cfg); err == nil {
				r := req
				r.Model = model
				r.MaxTokens = capOutput(r.MaxTokens, s.modelMaxOutput(ctx, rt))
				cctx, cancel := context.WithTimeout(ctx, assistStepTimeout)
				res.Response, err = s.callWithImages(ctx, rt, r, func(r Request) (Response, error) {
					if st, ok := client.(Streamer); ok && r.Output == nil {
						return st.Stream(cctx, r, onText)
					}
					out, err := client.Generate(cctx, r)
					if err == nil && out.Text != "" && onText != nil {
						onText(out.Text)
					}
					return out, err
				})
				cancel()
			}
		}
	}
	if res.Model == "" {
		res.Model = model
	}
	if res.Latency == 0 {
		res.Latency = s.opts.Now().Sub(start)
	}
	// Recorded even when the member cancelled: the provider may have
	// billed the tokens it produced.
	s.record(context.WithoutCancel(ctx), c, model, start, &res, err)
	if err != nil {
		s.logSystemError(ctx, c, res, err)
		err = hideSystemError(err)
	}
	res.hideSystem()
	return res, err
}

// modelMaxOutput is the most the route's model writes in one answer, 0 when
// it is not known.
func (s *Service) modelMaxOutput(ctx context.Context, rt route) int64 {
	n, err := s.q.GetPlatformAIModelMaxOutput(ctx, db.GetPlatformAIModelMaxOutputParams{ProviderID: rt.platform.ID, ModelID: rt.model})
	if err != nil || n == nil {
		return 0
	}
	return *n
}

// capOutput is the output limit want within what the model allows: a provider
// refuses a call that asks for more.
func capOutput(want, model int64) int64 {
	if model > 0 && want > model {
		return model
	}
	return want
}
