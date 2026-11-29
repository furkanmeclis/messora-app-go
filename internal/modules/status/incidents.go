package status

import (
	"context"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

var incidentStatuses = map[string][]string{
	"incident":    {"investigating", "identified", "monitoring", "resolved"},
	"maintenance": {"scheduled", "in_progress", "completed"},
}

func closedStatus(st string) bool { return st == "resolved" || st == "completed" }

func validStatus(kind, st string) bool { return slices.Contains(incidentStatuses[kind], st) }

// ListIncidents lists incidents and maintenance windows for the admin
// panel, drafts included, newest first.
func (s *Service) ListIncidents(ctx context.Context, open bool, limit int) ([]api.StatusIncident, error) {
	limit = min(max(limit, 1), 200)
	where := `true ORDER BY starts_at DESC, id DESC LIMIT $1`
	if open {
		where = `resolved_at IS NULL ORDER BY starts_at DESC, id DESC LIMIT $1`
	}
	list, err := incidents(tenant.Platform(ctx), s.pool, where, limit)
	if err != nil {
		return nil, err
	}
	out := make([]api.StatusIncident, len(list))
	for i, inc := range list {
		out[i] = inc.admin()
	}
	return out, nil
}

func (s *Service) incident(ctx context.Context, q querier, id uuid.UUID) (incident, error) {
	list, err := incidents(ctx, q, `id = $1`, id)
	if err != nil {
		return incident{}, err
	}
	if len(list) == 0 {
		return incident{}, apperr.NotFound("Incident not found")
	}
	return list[0], nil
}

func components(in []api.StatusComponentKey) []string {
	out := make([]string, 0, len(in))
	for _, c := range in {
		if !slices.Contains(out, string(c)) {
			out = append(out, string(c))
		}
	}
	return out
}

// platformTx runs fn in a platform transaction (the admin panel).
func (s *Service) platformTx(ctx context.Context, fn func(ctx context.Context, tx pgx.Tx) error) error {
	pctx := tenant.Platform(ctx)
	err := database.InTx(pctx, s.pool, func(tx pgx.Tx) error { return fn(pctx, tx) })
	if err == nil {
		s.Invalidate()
	}
	return err
}

func record(ctx context.Context, tx pgx.Tx, action string, id uuid.UUID, changes map[string]any) error {
	return audit.Record(ctx, db.New(tx), audit.Entry{Action: action, EntityType: "status_incident", EntityID: &id, Changes: changes})
}

// CreateIncident opens an incident or schedules a maintenance window with
// its first update.
func (s *Service) CreateIncident(ctx context.Context, in api.CreateStatusIncidentRequest) (api.StatusIncident, error) {
	kind := string(in.Kind)
	st := "investigating"
	if kind == "maintenance" {
		st = "scheduled"
	}
	if in.Status != nil {
		st = string(*in.Status)
	}
	if !validStatus(kind, st) {
		return api.StatusIncident{}, apperr.Validation("status", "Not a status of this kind")
	}
	imp := string(in.Impact)
	if kind == "maintenance" {
		imp = "maintenance"
	} else if imp == "maintenance" {
		return api.StatusIncident{}, apperr.Validation("impact", "An incident's impact is degraded, partial_outage or major_outage")
	}
	now := s.now()
	starts := now
	if in.StartsAt != nil {
		starts = *in.StartsAt
	}
	if in.EndsAt != nil && !in.EndsAt.After(starts) {
		return api.StatusIncident{}, apperr.Validation("ends_at", "Must be after starts_at")
	}
	var resolved *time.Time
	if closedStatus(st) {
		resolved = &now
	}
	published := in.Published != nil && *in.Published
	var id uuid.UUID
	err := s.platformTx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		if err := tx.QueryRow(ctx, `INSERT INTO status_incidents (kind, status, impact, title_tr, title_en, components, published,
			starts_at, ends_at, resolved_at, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11) RETURNING id`,
			kind, st, imp, in.Title.Tr, in.Title.En, components(in.Components), published, starts, in.EndsAt, resolved, now).Scan(&id); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `INSERT INTO status_incident_updates (incident_id, status, body_tr, body_en, created_at)
			VALUES ($1, $2, $3, $4, $5)`, id, st, in.Message.Tr, in.Message.En, now); err != nil {
			return err
		}
		return record(ctx, tx, "status.incident.create", id, map[string]any{"kind": kind, "status": st, "published": published})
	})
	if err != nil {
		return api.StatusIncident{}, err
	}
	inc, err := s.incident(tenant.Platform(ctx), s.pool, id)
	return inc.admin(), err
}

// UpdateIncident edits, publishes or hides an incident.
func (s *Service) UpdateIncident(ctx context.Context, id uuid.UUID, in api.UpdateStatusIncidentRequest) (api.StatusIncident, error) {
	err := s.platformTx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		cur, err := s.incident(ctx, tx, id)
		if err != nil {
			return err
		}
		changes := map[string]any{}
		if in.Title != nil {
			cur.TitleTR, cur.TitleEN = in.Title.Tr, in.Title.En
			changes["title"] = true
		}
		if in.Impact != nil {
			imp := string(*in.Impact)
			if (cur.Kind == "maintenance") != (imp == "maintenance") {
				return apperr.Validation("impact", "A maintenance window's impact is maintenance; an incident's is not")
			}
			cur.Impact, changes["impact"] = imp, imp
		}
		if in.Components != nil {
			cur.Components, changes["components"] = components(*in.Components), components(*in.Components)
		}
		if in.StartsAt != nil {
			cur.StartsAt = *in.StartsAt
		}
		if in.EndsAt != nil {
			e := *in.EndsAt
			cur.EndsAt = &e
		}
		if cur.EndsAt != nil && !cur.EndsAt.After(cur.StartsAt) {
			return apperr.Validation("ends_at", "Must be after starts_at")
		}
		if in.Published != nil {
			cur.Published, changes["published"] = *in.Published, *in.Published
		}
		if _, err := tx.Exec(ctx, `UPDATE status_incidents SET title_tr = $2, title_en = $3, impact = $4, components = $5,
			starts_at = $6, ends_at = $7, published = $8, updated_at = $9 WHERE id = $1`,
			id, cur.TitleTR, cur.TitleEN, cur.Impact, cur.Components, cur.StartsAt, cur.EndsAt, cur.Published, s.now()); err != nil {
			return err
		}
		return record(ctx, tx, "status.incident.update", id, changes)
	})
	if err != nil {
		return api.StatusIncident{}, err
	}
	inc, err := s.incident(tenant.Platform(ctx), s.pool, id)
	return inc.admin(), err
}

// AddUpdate posts an update; its status becomes the incident's (resolving
// or completing it, or reopening it).
func (s *Service) AddUpdate(ctx context.Context, id uuid.UUID, in api.StatusIncidentUpdateInput) (api.StatusIncident, error) {
	st := string(in.Status)
	now := s.now()
	err := s.platformTx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		cur, err := s.incident(ctx, tx, id)
		if err != nil {
			return err
		}
		if !validStatus(cur.Kind, st) {
			return apperr.Validation("status", "Not a status of this kind")
		}
		var resolved *time.Time
		if closedStatus(st) {
			resolved = &now
		}
		if _, err := tx.Exec(ctx, `UPDATE status_incidents SET status = $2, resolved_at = $3, updated_at = $4 WHERE id = $1`,
			id, st, resolved, now); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `INSERT INTO status_incident_updates (incident_id, status, body_tr, body_en, created_at)
			VALUES ($1, $2, $3, $4, $5)`, id, st, in.Message.Tr, in.Message.En, now); err != nil {
			return err
		}
		return record(ctx, tx, "status.incident.post_update", id, map[string]any{"status": st})
	})
	if err != nil {
		return api.StatusIncident{}, err
	}
	inc, err := s.incident(tenant.Platform(ctx), s.pool, id)
	return inc.admin(), err
}

// DeleteIncident removes an incident and its updates.
func (s *Service) DeleteIncident(ctx context.Context, id uuid.UUID) error {
	return s.platformTx(ctx, func(ctx context.Context, tx pgx.Tx) error {
		tag, err := tx.Exec(ctx, `DELETE FROM status_incidents WHERE id = $1`, id)
		if err != nil {
			return err
		}
		if tag.RowsAffected() == 0 {
			return apperr.NotFound("Incident not found")
		}
		return record(ctx, tx, "status.incident.delete", id, nil)
	})
}
