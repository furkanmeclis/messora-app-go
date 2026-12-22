package departments

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/crypto"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// ClassifierSettings is the classifier as the API shows it (never the
// secret).
type ClassifierSettings struct {
	URL, Mode        string
	TimeoutMs        int64
	WaitSeconds      int64
	SendPhone        bool
	ContactFields    []string
	SecretSet        bool
	SecretPreview    string
	BreakerOpenUntil *time.Time
}

// ClassifierInput changes the classifier; nil keeps the value.
type ClassifierInput struct {
	URL, Mode     string
	TimeoutMs     *int64
	WaitSeconds   *int64
	SendPhone     *bool
	ContactFields *[]string
}

func classifierDefaults() db.DepartmentClassifier {
	return db.DepartmentClassifier{Mode: ClassifierDirect, TimeoutMs: 3000, WaitSeconds: 60, SendPhone: true, ContactFields: []string{}}
}

func classifierOut(c db.DepartmentClassifier) ClassifierSettings {
	out := ClassifierSettings{URL: c.Url, Mode: c.Mode, TimeoutMs: c.TimeoutMs, WaitSeconds: c.WaitSeconds, SendPhone: c.SendPhone,
		ContactFields: c.ContactFields, SecretSet: len(c.SecretSealed) > 0, SecretPreview: c.SecretLast4, BreakerOpenUntil: c.BreakerOpenUntil}
	if out.ContactFields == nil {
		out.ContactFields = []string{}
	}
	return out
}

// manageOnly lets owners and admins (departments.manage) through.
func (s *Service) manageOnly(ctx context.Context, p *principal.Principal) error {
	if err := s.Require(ctx); err != nil {
		return err
	}
	return authorizeManage(actor{manage: p != nil && p.Has(PermManage)})
}

func (s *Service) storedClassifier(ctx context.Context, q *db.Queries) (db.DepartmentClassifier, error) {
	c, err := q.GetClassifier(ctx)
	if errors.Is(err, pgx.ErrNoRows) {
		return classifierDefaults(), nil
	}
	return c, err
}

// Classifier returns the classifier settings (owners and admins).
func (s *Service) Classifier(ctx context.Context, p *principal.Principal) (ClassifierSettings, error) {
	if err := s.manageOnly(ctx, p); err != nil {
		return ClassifierSettings{}, err
	}
	c, err := s.storedClassifier(ctx, db.New(s.pool))
	return classifierOut(c), err
}

// UpdateClassifier changes the classifier settings (owners and admins).
func (s *Service) UpdateClassifier(ctx context.Context, p *principal.Principal, in ClassifierInput) (ClassifierSettings, error) {
	if err := s.manageOnly(ctx, p); err != nil {
		return ClassifierSettings{}, err
	}
	url := strings.TrimSpace(in.URL)
	if s.classifier == nil || url == "" {
		return ClassifierSettings{}, apperr.Validation("url", "The classifier needs a public HTTPS address.")
	}
	if _, err := s.classifier.client.CheckURL(url); err != nil {
		return ClassifierSettings{}, apperr.Validation("url", "The classifier needs a public HTTPS address.")
	}
	if in.Mode != ClassifierDirect && in.Mode != ClassifierWebhook {
		return ClassifierSettings{}, apperr.Validation("mode", "The classifier mode is direct or webhook.")
	}
	var out ClassifierSettings
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		cur, err := s.storedClassifier(ctx, q)
		if err != nil {
			return err
		}
		cur.Url, cur.Mode = url, in.Mode
		if in.TimeoutMs != nil {
			if *in.TimeoutMs < 500 || *in.TimeoutMs > 5000 {
				return apperr.Validation("timeout_ms", "The timeout is 500 to 5000 ms.")
			}
			cur.TimeoutMs = *in.TimeoutMs
		}
		if in.WaitSeconds != nil {
			if *in.WaitSeconds < 10 || *in.WaitSeconds > 300 {
				return apperr.Validation("wait_seconds", "The waiting time is 10 to 300 seconds.")
			}
			cur.WaitSeconds = *in.WaitSeconds
		}
		if in.SendPhone != nil {
			cur.SendPhone = *in.SendPhone
		}
		if in.ContactFields != nil {
			fields := []string{}
			for _, f := range *in.ContactFields {
				if f = strings.TrimSpace(f); f != "" && !slices.Contains(fields, f) {
					fields = append(fields, f)
				}
			}
			cur.ContactFields = fields
		}
		saved, err := q.UpsertClassifier(ctx, db.UpsertClassifierParams{Url: cur.Url, Mode: cur.Mode, TimeoutMs: cur.TimeoutMs,
			WaitSeconds: cur.WaitSeconds, SendPhone: cur.SendPhone, ContactFields: cur.ContactFields})
		if err != nil {
			return err
		}
		out = classifierOut(saved)
		return audit.Record(ctx, q, audit.Entry{Action: "department.classifier", EntityType: "department_classifier",
			Changes: map[string]any{"mode": saved.Mode, "timeout_ms": saved.TimeoutMs, "wait_seconds": saved.WaitSeconds,
				"send_phone": saved.SendPhone, "contact_fields": saved.ContactFields}})
	})
	return out, err
}

// RotateClassifierSecret makes a new signing secret, returned once; the
// previous one still signs for SecretOverlap.
func (s *Service) RotateClassifierSecret(ctx context.Context, p *principal.Principal) (string, ClassifierSettings, error) {
	if err := s.manageOnly(ctx, p); err != nil {
		return "", ClassifierSettings{}, err
	}
	if s.classifier == nil {
		return "", ClassifierSettings{}, errors.New("departments: no classifier client")
	}
	secret, err := crypto.NewToken("mcls_")
	if err != nil {
		return "", ClassifierSettings{}, err
	}
	sealed, err := s.classifier.sealer.Seal([]byte(secret), secretAD(ctx))
	if err != nil {
		return "", ClassifierSettings{}, err
	}
	var out ClassifierSettings
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		c, err := q.SetClassifierSecret(ctx, db.SetClassifierSecretParams{SecretSealed: sealed, SecretLast4: secret[len(secret)-4:],
			PrevExpiresAt: s.now().Add(SecretOverlap).UTC()})
		if err != nil {
			return err
		}
		out = classifierOut(c)
		return audit.Record(ctx, q, audit.Entry{Action: "department.classifier_secret", EntityType: "department_classifier"})
	})
	return secret, out, err
}

// ClassifierCalls lists the call log, newest first, before a call id.
func (s *Service) ClassifierCalls(ctx context.Context, p *principal.Principal, before *uuid.UUID, limit int) ([]db.DepartmentClassifierCall, error) {
	if err := s.manageOnly(ctx, p); err != nil {
		return nil, err
	}
	if limit <= 0 {
		limit = 50
	}
	if limit > 100 {
		return nil, apperr.Validation("limit", "The limit is 1 to 100.")
	}
	return db.New(s.pool).ListClassifierCalls(ctx, db.ListClassifierCallsParams{Before: before, Lim: int32(limit)}) //nolint:gosec // bounded above
}

// ClassifierRetention removes call log rows older than 30 days.
func (s *Service) ClassifierRetention(ctx context.Context) (int64, error) {
	return db.New(s.pool).DeleteOldClassifierCalls(ctx)
}
