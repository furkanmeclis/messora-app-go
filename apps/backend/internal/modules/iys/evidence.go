package iys

import (
	"context"
	"encoding/csv"
	"io"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// EvidenceColumns are the evidence CSV's header row.
var EvidenceColumns = []string{"phone", "name", "marketing_consent", "consent_source", "consent_at", "consent_wording", "channel",
	"iys_status", "iys_checked_at", "report_status", "report_state", "report_sent_at", "report_ref"}

// maxEvidenceDays bounds one export.
const maxEvidenceDays = 366

// evidenceRange reads the from and to dates (to inclusive, Istanbul days)
// as [from, to+1 day).
func evidenceRange(from, to string) (time.Time, time.Time, error) {
	f, err := time.ParseInLocation(time.DateOnly, from, provider.Istanbul)
	if err != nil {
		return f, f, apperr.Validation("from", "Use a date (YYYY-MM-DD)")
	}
	t, err := time.ParseInLocation(time.DateOnly, to, provider.Istanbul)
	if err != nil {
		return f, t, apperr.Validation("to", "Use a date (YYYY-MM-DD)")
	}
	t = t.AddDate(0, 0, 1)
	switch {
	case !t.After(f):
		return f, t, apperr.Validation("to", "The end is before the start")
	case t.Sub(f) > maxEvidenceDays*24*time.Hour:
		return f, t, apperr.Validation("to", "Export at most 366 days at a time")
	}
	return f, t, nil
}

func ts(t *time.Time) string {
	if t == nil {
		return ""
	}
	return t.UTC().Format(time.RFC3339)
}

func evidenceRecord(r db.ListIysEvidenceRow) []string {
	return []string{strOr(r.PhoneE164), r.Name, r.MarketingConsent, strOr(r.MarketingConsentSource), ts(r.MarketingConsentAt),
		strOr(r.MarketingConsentReason), "whatsapp", strOr(r.IysStatus), ts(r.IysCheckedAt), r.ReportStatus, r.ReportState,
		ts(r.ReportSentAt), strOr(r.ReportRef)}
}

// CheckEvidence validates an export before the response starts.
func (s *Service) CheckEvidence(ctx context.Context, from, to string) (time.Time, time.Time, error) {
	if err := s.ensureActive(ctx); err != nil {
		return time.Time{}, time.Time{}, err
	}
	return evidenceRange(from, to)
}

// WriteEvidence streams the evidence CSV of [from, to) to w and records
// the export in the audit log.
func (s *Service) WriteEvidence(ctx context.Context, w io.Writer, from, to time.Time) error {
	cw := csv.NewWriter(w)
	if err := cw.Write(EvidenceColumns); err != nil {
		return err
	}
	rows := 0
	var after *uuid.UUID
	for {
		page, err := s.q.ListIysEvidence(ctx, db.ListIysEvidenceParams{After: after, FromAt: &from, ToAt: &to, Lim: 1000})
		if err != nil {
			return err
		}
		for _, r := range page {
			if err := cw.Write(evidenceRecord(r)); err != nil {
				return err
			}
		}
		rows += len(page)
		cw.Flush()
		if err := cw.Error(); err != nil {
			return err
		}
		if len(page) < 1000 {
			break
		}
		last := page[len(page)-1].ID
		after = &last
	}
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		return audit.Record(ctx, q, audit.Entry{Action: "iys.evidence_export", EntityType: "iys_evidence", Changes: map[string]any{
			"from": from.Format(time.DateOnly), "to": to.AddDate(0, 0, -1).Format(time.DateOnly), "rows": rows}})
	})
}
