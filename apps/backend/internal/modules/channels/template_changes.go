package channels

import (
	"context"
	"errors"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Template statuses Messora acts on; Meta has more.
const (
	templateApproved = "APPROVED"
	templatePending  = "PENDING"
	templateRejected = "REJECTED"
	templatePaused   = "PAUSED"
	templateDisabled = "DISABLED"
)

// lateWebhook is how much older than the stored status a webhook may be
// (clocks differ, Meta's times are whole seconds) before it is taken for a
// late one that must not undo what came after it.
const lateWebhook = 2 * time.Minute

// templateStatus is the status an event of Meta's webhook leaves the
// template in: Meta's API calls a reinstated or unarchived one approved.
func templateStatus(event string) string {
	switch event = strings.ToUpper(event); event {
	case "REINSTATED", "UNARCHIVED":
		return templateApproved
	}
	return event
}

// TemplateStatusReported stores what message_template_status_update says
// and reports what changed.
func (s *Service) TemplateStatusReported(ctx context.Context, tx pgx.Tx, q *db.Queries, v whatsapp.TemplateStatusValue, at time.Time) error {
	rows, err := q.LockTemplatesByMetaID(ctx, v.MessageTemplateID.String())
	if err != nil {
		return err
	}
	for _, before := range rows {
		if before.StatusAt != nil && at.Before(before.StatusAt.Add(-lateWebhook)) {
			continue
		}
		t := before
		if status := templateStatus(v.Event); status != "" && status != t.Status {
			t.Status, t.StatusAt = status, &at
		}
		t.StatusTitle, t.StatusDetail, t.DisableAt = v.OtherInfo.Title, v.OtherInfo.Description, v.DisableAt()
		if t.Status == templateRejected {
			t.RejectedReason, t.RejectionDetail, t.RejectionRecommendation = v.Reason, v.RejectionInfo.Reason, v.RejectionInfo.Recommendation
		} else {
			t.RejectionDetail, t.RejectionRecommendation = "", ""
		}
		setCategory(&t, v.MessageTemplateCategory)
		if err := s.storeReported(ctx, tx, q, before, t); err != nil {
			return err
		}
	}
	return nil
}

// TemplateQualityReported stores what message_template_quality_update
// says. The reasons are only in Meta's API: a sync reads them.
func (s *Service) TemplateQualityReported(ctx context.Context, tx pgx.Tx, q *db.Queries, v whatsapp.TemplateQualityValue, at time.Time) error {
	if v.MessageTemplateID.String() == "" || v.NewQualityScore == "" {
		return nil
	}
	rows, err := q.LockTemplatesByMetaID(ctx, v.MessageTemplateID.String())
	if err != nil {
		return err
	}
	for _, before := range rows {
		if before.QualityScore == v.NewQualityScore || (before.QualityAt != nil && at.Before(before.QualityAt.Add(-lateWebhook))) {
			continue
		}
		t := before
		t.QualityScore, t.QualityAt, t.QualityReasons = v.NewQualityScore, &at, []string{}
		if err := s.storeReported(ctx, tx, q, before, t); err != nil {
			return err
		}
		if err := QueueTemplateSync(ctx, tx, t.AccountID, 0); err != nil {
			return err
		}
	}
	return nil
}

// TemplateCategoryReported stores what template_category_update says: a
// change Meta made, or one it announces.
func (s *Service) TemplateCategoryReported(ctx context.Context, tx pgx.Tx, q *db.Queries, v whatsapp.TemplateCategoryValue) error {
	rows, err := q.LockTemplatesByMetaID(ctx, v.MessageTemplateID.String())
	if err != nil {
		return err
	}
	for _, before := range rows {
		t := before
		if v.CorrectCategory != "" && v.CorrectCategory != t.Category {
			t.AnnouncedCategory, t.AnnouncedCategoryAt = v.CorrectCategory, v.ChangesAt()
		} else if v.CorrectCategory == "" {
			setCategory(&t, v.NewCategory)
		}
		if err := s.storeReported(ctx, tx, q, before, t); err != nil {
			return err
		}
	}
	return nil
}

// setCategory moves t to category; an announced change to it is done.
func setCategory(t *db.MessageTemplate, category string) {
	if category == "" || category == t.Category {
		return
	}
	t.PreviousCategory, t.Category = t.Category, category
	t.AnnouncedCategory, t.AnnouncedCategoryAt = "", nil
}

func (s *Service) storeReported(ctx context.Context, tx pgx.Tx, q *db.Queries, before, t db.MessageTemplate) error {
	after, err := storeTemplate(ctx, q, t)
	if err != nil {
		return err
	}
	var news []templateNews
	if err := templateChanged(ctx, tx, before, after, "meta", &news); err != nil {
		return err
	}
	if err := s.categoryMoved(ctx, tx, q, before, after); err != nil {
		return err
	}
	return tellTemplateNews(ctx, tx, news)
}

func storeTemplate(ctx context.Context, q *db.Queries, t db.MessageTemplate) (db.MessageTemplate, error) {
	if t.QualityReasons == nil {
		t.QualityReasons = []string{}
	}
	return q.SetTemplateState(ctx, db.SetTemplateStateParams{ID: t.ID, Category: t.Category, Status: t.Status, StatusAt: t.StatusAt,
		StatusTitle: t.StatusTitle, StatusDetail: t.StatusDetail, DisableAt: t.DisableAt, RejectedReason: t.RejectedReason,
		RejectionDetail: t.RejectionDetail, RejectionRecommendation: t.RejectionRecommendation, PreviousCategory: t.PreviousCategory,
		AnnouncedCategory: t.AnnouncedCategory, AnnouncedCategoryAt: t.AnnouncedCategoryAt, QualityScore: t.QualityScore,
		QualityReasons: t.QualityReasons, QualityAt: t.QualityAt, ParameterFormat: t.ParameterFormat, Components: t.Components,
		SubmittedBy: t.SubmittedBy, SubmittedAt: t.SubmittedAt})
}

// templateChanged reports how a template Messora knew changed, however it
// was found (source: "meta" a webhook, "sync", "edit" a member's edit): the
// template.status event now, and what people are told is added to news. A
// change is stored before it is reported, so the other way of finding it
// sees no difference any more: nothing is reported twice.
func templateChanged(ctx context.Context, tx pgx.Tx, before, after db.MessageTemplate, source string, news *[]templateNews) error {
	if err := webhooks.TemplateStatus(ctx, tx, webhooks.TemplateChange{ID: after.ID, AccountID: after.AccountID,
		MetaTemplateID: after.MetaTemplateID, Name: after.Name, Language: after.Language, Category: after.Category, Status: after.Status,
		PreviousStatus: before.Status, Reason: changeReason(after), Detail: changeDetail(after), Source: source}); err != nil {
		return err
	}
	add := func(kind newsKind) { *news = append(*news, templateNews{kind: kind, before: before, after: after}) }
	if after.Status != before.Status {
		switch after.Status {
		case templateApproved:
			// Not after a warning (FLAGGED) or a limit: it could be sent
			// all along.
			if slices.Contains([]string{templatePending, templateRejected, templatePaused, templateDisabled, "IN_APPEAL", "ARCHIVED"}, before.Status) {
				add(newsApproved)
			}
		case templateRejected:
			add(newsRejected)
		case templatePaused:
			add(newsPaused)
		case templateDisabled:
			add(newsDisabled)
		}
	}
	if qualityRank(after.QualityScore) < qualityRank(before.QualityScore) {
		add(newsQuality)
	}
	switch {
	case after.Category != before.Category:
		add(newsCategory)
	case after.AnnouncedCategory != "" && after.AnnouncedCategory != before.AnnouncedCategory:
		add(newsCategoryAnnounced)
	}
	return nil
}

// qualityRank orders Meta's scores; one not rated yet counts as good.
func qualityRank(score string) int {
	switch strings.ToUpper(score) {
	case "RED":
		return 0
	case "YELLOW":
		return 1
	}
	return 2
}

// changeReason is the reason template.status carries: Meta's code of a
// rejection, else its title (FIRST_PAUSE …).
func changeReason(t db.MessageTemplate) string {
	if t.Status == templateRejected {
		return t.RejectedReason
	}
	return t.StatusTitle
}

func changeDetail(t db.MessageTemplate) string {
	if t.Status == templateRejected && t.RejectionDetail != "" {
		return t.RejectionDetail
	}
	return t.StatusDetail
}

// QueueTemplateSync has the account's templates read from Meta again.
func QueueTemplateSync(ctx context.Context, tx outbox.DBTX, account uuid.UUID, after time.Duration) error {
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeTemplateSync), map[string]string{"account_id": account.String()}, after)
	return err
}

// CategoryHook is told, inside the transaction that stores it, that Meta
// moved template t to another category; was is the old one.
type CategoryHook func(ctx context.Context, tx pgx.Tx, q *db.Queries, t db.MessageTemplate, was string) error

// SetCategoryHook installs the hook: the campaigns that send the template
// stop until somebody approves the new category.
func (s *Service) SetCategoryHook(h CategoryHook) { s.onCategory = h }

func (s *Service) categoryMoved(ctx context.Context, tx pgx.Tx, q *db.Queries, before, after db.MessageTemplate) error {
	if s.onCategory == nil || before.Category == after.Category {
		return nil
	}
	return s.onCategory(ctx, tx, q, after, before.Category)
}

// ReadTemplate asks Meta for one template and stores what it says like a
// sync does, news and hooks included. In dry-run mode, where Meta is never
// called, it returns the stored template.
func (s *Service) ReadTemplate(ctx context.Context, account uuid.UUID, name, language string) (db.MessageTemplate, error) {
	t, err := s.q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: account, Name: name, Language: language})
	if errors.Is(err, pgx.ErrNoRows) {
		return t, apperr.NotFound("Template not found.")
	}
	if err != nil {
		return t, err
	}
	acc, token, err := s.accountToken(ctx, account)
	if err != nil {
		return t, err
	}
	var since time.Time
	if err := s.pool.QueryRow(ctx, "SELECT now()").Scan(&since); err != nil {
		return t, err
	}
	info, err := s.wa.GetTemplate(ctx, t.MetaTemplateID, token)
	if errors.Is(err, whatsapp.ErrDryRun) {
		return t, nil
	}
	if err != nil {
		s.flag(ctx, acc.ID, err)
		return t, metaFailure(err)
	}
	if info.Name != t.Name || info.Language != t.Language || info.Category == "" {
		return t, apperr.Unavailable("META_API_ERROR", "Meta's answer about the template could not be read.")
	}
	out := t
	err = s.rawTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		before, err := q.LockTemplate(ctx, t.ID)
		if err != nil {
			return err
		}
		if before.ChangeSeenAt != nil && before.ChangeSeenAt.After(since) {
			out = before // a webhook said something newer meanwhile
			return nil
		}
		if out, err = syncTemplate(ctx, q, account, info, since); err != nil {
			return err
		}
		var news []templateNews
		if err := templateChanged(ctx, tx, before, out, "sync", &news); err != nil {
			return err
		}
		if err := s.categoryMoved(ctx, tx, q, before, out); err != nil {
			return err
		}
		return tellTemplateNews(ctx, tx, news)
	})
	return out, err
}
