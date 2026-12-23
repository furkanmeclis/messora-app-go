package departments

import (
	"context"
	"errors"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

var transferVisibilities = []string{"nobody", "transferrer", "old_department"}

// Settings are the package's workspace-wide settings.
type Settings struct {
	TransferVisibility  string
	AIThreshold         float64
	SetupCompletedAt    *time.Time
	AIReplyChoice       *string
	Mode                bool
	DefaultDepartmentID *uuid.UUID
}

// SettingsInput changes settings; nil keeps the value.
type SettingsInput struct {
	TransferVisibility *string
	AIThreshold        *float64
	AIReplyChoice      *string
	SetupCompleted     *bool
}

func defaultSettings() db.GetDepartmentSettingsRow {
	return db.GetDepartmentSettingsRow{TransferVisibility: "transferrer", AiThreshold: 0.7}
}

func (s *Service) settings(ctx context.Context, q *db.Queries) (Settings, error) {
	row, err := q.GetDepartmentSettings(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		row, err = defaultSettings(), nil
	}
	if err != nil {
		return Settings{}, err
	}
	out := Settings{TransferVisibility: row.TransferVisibility, AIThreshold: row.AiThreshold,
		SetupCompletedAt: row.SetupCompletedAt, AIReplyChoice: row.AiReplyChoice, Mode: row.SetupCompletedAt != nil}
	if d, err := q.GetDefaultDepartment(ctx); err == nil {
		out.DefaultDepartmentID = &d.ID
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return Settings{}, err
	}
	return out, nil
}

// Settings returns the package's settings (Mode: Departments mode runs).
func (s *Service) Settings(ctx context.Context) (Settings, error) {
	if err := s.Require(ctx); err != nil {
		return Settings{}, err
	}
	return s.settings(ctx, db.New(s.pool))
}

// UpdateSettings changes the settings (owners and admins). Finishing the
// setup needs an active default department.
func (s *Service) UpdateSettings(ctx context.Context, p *principal.Principal, in SettingsInput) (Settings, error) {
	if err := s.Require(ctx); err != nil {
		return Settings{}, err
	}
	if err := authorizeManage(actor{manage: p != nil && p.Has(PermManage)}); err != nil {
		return Settings{}, err
	}
	var out Settings
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		cur, err := s.settings(ctx, q)
		if err != nil {
			return err
		}
		changed := map[string]any{}
		if in.TransferVisibility != nil {
			if !slices.Contains(transferVisibilities, *in.TransferVisibility) {
				return apperr.Validation("transfer_visibility", "Transfer visibility is nobody, transferrer or old_department.")
			}
			cur.TransferVisibility = *in.TransferVisibility
			changed["transfer_visibility"] = cur.TransferVisibility
		}
		if in.AIThreshold != nil {
			if *in.AIThreshold < 0 || *in.AIThreshold > 1 {
				return apperr.Validation("ai_threshold", "The AI threshold is between 0 and 1.")
			}
			cur.AIThreshold = *in.AIThreshold
			changed["ai_threshold"] = cur.AIThreshold
		}
		if in.AIReplyChoice != nil {
			if *in.AIReplyChoice != "on" && *in.AIReplyChoice != "off" {
				return apperr.Validation("ai_reply_choice", "The AI reply choice is on or off.")
			}
			v := *in.AIReplyChoice
			cur.AIReplyChoice = &v
			changed["ai_reply_choice"] = v
		}
		if in.SetupCompleted != nil {
			switch {
			case !*in.SetupCompleted:
				cur.SetupCompletedAt = nil
			case cur.SetupCompletedAt == nil:
				if cur.DefaultDepartmentID == nil {
					return apperr.Conflict("DEPARTMENT_DEFAULT_REQUIRED", "Choose a default department before finishing the setup.")
				}
				now := s.now().UTC()
				cur.SetupCompletedAt = &now
			}
			changed["setup_completed"] = *in.SetupCompleted
		}
		if _, err := q.UpsertDepartmentSettings(ctx, db.UpsertDepartmentSettingsParams{TransferVisibility: cur.TransferVisibility,
			AiThreshold: cur.AIThreshold, SetupCompletedAt: cur.SetupCompletedAt, AiReplyChoice: cur.AIReplyChoice}); err != nil {
			return err
		}
		if out, err = s.settings(ctx, q); err != nil {
			return err
		}
		if len(changed) == 0 {
			return nil
		}
		return audit.Record(ctx, q, audit.Entry{Action: "department.settings", EntityType: "department_settings", Changes: changed})
	})
	return out, err
}
