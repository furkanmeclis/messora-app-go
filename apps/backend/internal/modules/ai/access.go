package ai

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
)

// AI access (departments spec D24): AI routing and department AI profiles
// depend on one check, whether the company has AI access: the ai-agents
// extension active, AI on, and a usable channel (its own key, or Messora
// AI with credits left).

// Reasons a company has no AI access.
const (
	AccessExtensionInactive = "extension_inactive"
	AccessAIOff             = "ai_off"
	AccessNoChannel         = "no_channel"
	AccessNoCredits         = "no_credits"
	AccessKeyFailed         = "key_failed"
)

// AccessState is whether the company has AI access, and why not.
type AccessState struct {
	OK     bool
	Reason string
}

// AccessNotifier tells the people who manage AI that the company lost AI
// access (reason), in tx. Installed by the app (notify kind
// ai.access_lost); nil: nobody is told.
type AccessNotifier func(ctx context.Context, tx pgx.Tx, reason string) error

// SetAccessNotifier installs the notifier of a lost AI access.
func (s *Service) SetAccessNotifier(fn AccessNotifier) { s.accessLost = fn }

// accessKey stores the last access state seen (to tell a loss once).
const accessKey = "ai_access_state"

// accessLostKey marks the day whose loss of access admins were told about.
func accessLostKey(day string) string { return "ai_access_lost_notified." + day }

// accessOf reads a resolved call (its route and error) as an access state;
// err is returned only when it is not an answer about access (a database
// failure).
func accessOf(rt route, err error) (AccessState, error) {
	if err == nil {
		if rt.tenant != nil && (KeyStatus(rt.tenant.Status) == StatusInvalid || KeyStatus(rt.tenant.Status) == StatusNoBalance) {
			return AccessState{Reason: AccessKeyFailed}, nil
		}
		return AccessState{OK: true}, nil
	}
	switch KindOf(err) {
	case KindNotInPlan:
		return AccessState{Reason: AccessExtensionInactive}, nil
	case KindDisabled:
		return AccessState{Reason: AccessAIOff}, nil
	case KindCreditsExhausted:
		return AccessState{Reason: AccessNoCredits}, nil
	case KindNotConfigured:
		if rt.tenant != nil {
			return AccessState{Reason: AccessKeyFailed}, nil
		}
		return AccessState{Reason: AccessNoChannel}, nil
	}
	return AccessState{}, err
}

// Access reports whether the context's company has AI access. The first
// loss after access (at most once a day) tells the people who manage AI.
func (s *Service) Access(ctx context.Context) (AccessState, error) {
	rt, err := s.resolve(ctx, Call{Purpose: PurposeRoute})
	st, err := accessOf(rt, err)
	if err != nil {
		return st, err
	}
	return st, s.recordAccess(ctx, st)
}

// recordAccess stores a changed access state; a change from access to
// none is told once a day.
func (s *Service) recordAccess(ctx context.Context, st AccessState) error {
	var prev struct {
		OK bool `json:"ok"`
	}
	raw, err := s.q.GetSetting(ctx, accessKey)
	known := err == nil
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return err
	}
	if known {
		_ = json.Unmarshal(raw, &prev)
		if prev.OK == st.OK {
			return nil
		}
	}
	return s.txWith(ctx, func(tx pgx.Tx, q *db.Queries) error {
		val, _ := json.Marshal(map[string]any{"ok": st.OK, "reason": st.Reason})
		if err := q.UpsertSetting(ctx, db.UpsertSettingParams{Key: accessKey, Value: val}); err != nil {
			return err
		}
		if st.OK || !known || !prev.OK {
			return nil
		}
		day := s.opts.Now().UTC().Format("2006_01_02")
		n, err := q.InsertSettingIfAbsent(ctx, db.InsertSettingIfAbsentParams{Key: accessLostKey(day), Value: val})
		if err != nil || n == 0 {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "ai.access_lost", EntityType: "ai_settings",
			Changes: map[string]any{"reason": st.Reason}}); err != nil {
			return err
		}
		if s.accessLost == nil {
			return nil
		}
		return s.accessLost(ctx, tx, st.Reason)
	})
}
