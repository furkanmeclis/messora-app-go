package extensions

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// AutomationPoints are the installed extensions' automation triggers and
// actions in lang, with their connections (the automation editor).
func (s *Service) AutomationPoints(ctx context.Context, l string) ([]api.ExtensionAutomationPoints, error) {
	l = lang(l)
	insts, err := s.q.ListExtensionInstallations(ctx)
	if err != nil {
		return nil, err
	}
	conns, err := s.q.ListAllExtensionConnections(ctx)
	if err != nil {
		return nil, err
	}
	out := []api.ExtensionAutomationPoints{}
	for _, inst := range insts {
		row, err := s.q.GetExtensionVersion(ctx, db.GetExtensionVersionParams{Key: inst.ExtensionKey, Version: inst.Version})
		if err != nil {
			return nil, err
		}
		v, err := decode(row)
		if err != nil {
			continue
		}
		pts, err := registry.ParseContributions(row.Manifest)
		if err != nil || (len(pts.Contributes.Triggers) == 0 && len(pts.Contributes.Actions) == 0) {
			continue
		}
		e := api.ExtensionAutomationPoints{Extension: inst.ExtensionKey, Name: v.text(l, v.manifest.Name),
			IconSvg:     s.currentIcon(ctx, s.q, inst.ExtensionKey, row.Icon),
			Connections: []api.ExtensionAutomationPointConnection{}, Triggers: pointsToAPI(v, l, pts.Contributes.Triggers),
			Actions: pointsToAPI(v, l, pts.Contributes.Actions)}
		for _, c := range conns {
			if c.ExtensionKey == inst.ExtensionKey && c.Status != connect.StatusPending {
				e.Connections = append(e.Connections, api.ExtensionAutomationPointConnection{Id: c.ID, Name: c.Name,
					Status: api.ExtensionConnectionStatus(c.Status)})
			}
		}
		out = append(out, e)
	}
	return out, nil
}

func pointsToAPI(v version, l string, ps []registry.Point) []api.ExtensionAutomationPoint {
	out := make([]api.ExtensionAutomationPoint, 0, len(ps))
	for _, p := range ps {
		ap := api.ExtensionAutomationPoint{Id: p.ID, Label: v.text(l, p.Label), Params: []api.ExtensionPointParam{},
			Variables: []api.ExtensionPointVariable{}}
		if p.Description != "" {
			d := v.text(l, p.Description)
			ap.Description = &d
		}
		for _, pa := range p.Params {
			label := pa.Label
			if label == "" {
				label = pa.Key
			}
			x := api.ExtensionPointParam{Key: pa.Key, Type: api.ExtensionPointParamType(pa.Type), Label: v.text(l, label),
				Required: pa.Required, Placeholders: pa.Placeholders, MaxLength: pa.MaxLen(), Options: []api.ExtensionPointOption{}}
			if pa.Help != "" {
				h := v.text(l, pa.Help)
				x.Help = &h
			}
			if pa.Default != "" {
				d := pa.Default
				x.Default = &d
			}
			for _, o := range pa.Options {
				ol := o.Value
				if o.Label != "" {
					ol = v.text(l, o.Label)
				}
				x.Options = append(x.Options, api.ExtensionPointOption{Value: o.Value, Label: ol})
			}
			ap.Params = append(ap.Params, x)
		}
		for _, va := range p.Variables {
			ap.Variables = append(ap.Variables, api.ExtensionPointVariable{Key: va.Key, Label: v.text(l, va.Label)})
		}
		out = append(out, ap)
	}
	return out
}

// installedPoints are the automation points of an installed extension.
func (s *Service) installedPoints(ctx context.Context, key, path string) (registry.Contributions, error) {
	inst, err := s.q.GetExtensionInstallation(ctx, key)
	if errors.Is(err, pgx.ErrNoRows) {
		return registry.Contributions{}, apperr.Validation(path, "The extension is not installed.")
	}
	if err != nil {
		return registry.Contributions{}, err
	}
	row, err := s.q.GetExtensionVersion(ctx, db.GetExtensionVersionParams{Key: inst.ExtensionKey, Version: inst.Version})
	if err != nil {
		return registry.Contributions{}, err
	}
	return registry.ParseContributions(row.Manifest)
}

// CheckTrigger implements automation.ExtensionPoints.
func (s *Service) CheckTrigger(ctx context.Context, extension, event string, conn *uuid.UUID, params map[string]string) error {
	pts, err := s.installedPoints(ctx, extension, "trigger.extension")
	if err != nil {
		return err
	}
	p, ok := pts.Trigger(event)
	if !ok {
		return apperr.Validation("trigger.event", "The extension has no such event.")
	}
	if err := checkParams(p, params, "trigger.params", false); err != nil {
		return err
	}
	return s.checkConnection(ctx, extension, conn, "trigger.connection_id")
}

// CheckAction implements automation.ExtensionPoints.
func (s *Service) CheckAction(ctx context.Context, extension, action string, conn *uuid.UUID, params map[string]string) error {
	pts, err := s.installedPoints(ctx, extension, "steps.extension")
	if err != nil {
		return err
	}
	p, ok := pts.Action(action)
	if !ok {
		return apperr.Validation("steps.action", "The extension has no such action.")
	}
	if err := checkParams(p, params, "steps.params", true); err != nil {
		return err
	}
	return s.checkConnection(ctx, extension, conn, "steps.connection_id")
}

func (s *Service) checkConnection(ctx context.Context, extension string, conn *uuid.UUID, path string) error {
	if conn == nil {
		return nil
	}
	c, err := s.q.GetExtensionConnection(ctx, *conn)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (c.ExtensionKey != extension || c.Status == connect.StatusRemoving)) {
		return apperr.Validation(path, "Choose one of the extension's connections.")
	}
	return err
}

// checkParams checks options against the point's params: known keys,
// select values among the choices (a trigger's also "any"), the length,
// and for an action every required one set.
func checkParams(p registry.Point, params map[string]string, path string, action bool) error {
	for k, v := range params {
		i := slices.IndexFunc(p.Params, func(pa registry.Param) bool { return pa.Key == k })
		if i < 0 {
			return apperr.Validation(path+"."+k, "Unknown option.")
		}
		pa := p.Params[i]
		if len([]rune(v)) > pa.MaxLen() {
			return apperr.Validation(path+"."+k, fmt.Sprintf("At most %d characters.", pa.MaxLen()))
		}
		if strings.Contains(v, "{{") && !pa.Placeholders {
			return apperr.Validation(path+"."+k, "This option takes no placeholders.")
		}
		if pa.Type == "select" && v != "" && (v != "any" || action) && !strings.Contains(v, "{{") &&
			!slices.ContainsFunc(pa.Options, func(o registry.Option) bool { return o.Value == v }) {
			return apperr.Validation(path+"."+k, "Choose one of the options.")
		}
	}
	if action {
		for _, pa := range p.Params {
			if pa.Required && strings.TrimSpace(params[pa.Key]) == "" && pa.Default == "" {
				return apperr.Validation(path+"."+pa.Key, "This option is required.")
			}
		}
	}
	return nil
}
