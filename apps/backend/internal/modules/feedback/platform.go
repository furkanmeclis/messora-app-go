package feedback

import (
	"context"
	"encoding/json"
	"slices"
	"strings"
	"time"

	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The platform admin panel's side: what is on, the texts, the answers and
// what may be published. Every change is in the platform audit log, without
// a member's words.

func admin(ctx context.Context) (*principal.Principal, error) {
	p := principal.From(ctx)
	if p == nil || !p.Platform {
		return nil, apperr.Unauthorized("UNAUTHORIZED", "Authentication required")
	}
	return p, nil
}

func (s *Service) platformTx(ctx context.Context, fn func(ctx context.Context, q *db.Queries) error) error {
	c := tenant.Platform(ctx)
	return database.InTx(c, s.pool, func(tx pgx.Tx) error { return fn(c, s.q.WithTx(tx)) })
}

// SaveSettings turns parts of the engine on or off.
func (s *Service) SaveSettings(ctx context.Context, in api.PlatformFeedbackSettings) (api.PlatformFeedbackSettings, error) {
	if _, err := admin(ctx); err != nil {
		return in, err
	}
	raw, err := json.Marshal(in)
	if err != nil {
		return in, err
	}
	err = s.platformTx(ctx, func(ctx context.Context, q *db.Queries) error {
		if err := q.UpsertPlatformSetting(ctx, db.UpsertPlatformSettingParams{Key: SettingKey, Value: raw}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.feedback_settings_update", EntityType: "platform_setting",
			Changes: map[string]any{"enabled": in.Enabled, "module": in.Module, "periodic": in.Periodic, "general": in.General, "listing": in.Listing}})
	})
	s.invalidate()
	return in, err
}

// QuestionSets are the texts asked now, in every language.
func (s *Service) QuestionSets(ctx context.Context) ([]api.PlatformFeedbackQuestionSet, error) {
	rows, err := s.q.ListLatestFeedbackQuestionSets(tenant.Platform(ctx))
	if err != nil {
		return nil, err
	}
	out := make([]api.PlatformFeedbackQuestionSet, len(setOrder))
	for i, key := range setOrder {
		out[i] = api.PlatformFeedbackQuestionSet{Key: api.FeedbackQuestionSetKey(key), Version: 1, Texts: builtin[key]}
		if j := slices.IndexFunc(rows, func(r db.FeedbackQuestionSet) bool { return r.Key == key }); j >= 0 {
			if out[i], err = setView(rows[j]); err != nil {
				return nil, err
			}
		}
	}
	return out, nil
}

func setView(r db.FeedbackQuestionSet) (api.PlatformFeedbackQuestionSet, error) {
	v := api.PlatformFeedbackQuestionSet{Key: api.FeedbackQuestionSetKey(r.Key), Version: r.Version, UpdatedAt: &r.CreatedAt}
	return v, json.Unmarshal(r.Texts, &v.Texts)
}

// SaveQuestionSet opens a new version of a set's texts.
func (s *Service) SaveQuestionSet(ctx context.Context, key string, in api.PlatformFeedbackQuestionSetInput) (api.PlatformFeedbackQuestionSet, error) {
	a, err := admin(ctx)
	if err != nil {
		return api.PlatformFeedbackQuestionSet{}, err
	}
	if !slices.Contains(setOrder, key) {
		return api.PlatformFeedbackQuestionSet{}, apperr.NotFound("Question set not found.")
	}
	t, err := checkTexts(key, in.Texts)
	if err != nil {
		return api.PlatformFeedbackQuestionSet{}, err
	}
	raw, err := json.Marshal(t)
	if err != nil {
		return api.PlatformFeedbackQuestionSet{}, err
	}
	changed := apperr.Conflict("FEEDBACK_SET_CHANGED", "Somebody else changed these texts in the meantime; reload the page")
	var row db.FeedbackQuestionSet
	err = s.platformTx(ctx, func(ctx context.Context, q *db.Queries) error {
		current := int64(1)
		rows, err := q.ListLatestFeedbackQuestionSets(ctx)
		if err != nil {
			return err
		}
		for _, r := range rows {
			if r.Key == key {
				current = r.Version
			}
		}
		if in.BaseVersion != current {
			return changed
		}
		row, err = q.InsertFeedbackQuestionSet(ctx, db.InsertFeedbackQuestionSetParams{Key: key, Version: current + 1, Texts: raw, CreatedBy: &a.ID})
		if noRows(err) { // two at once
			return changed
		}
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "platform.feedback_questions_update", EntityType: "feedback_question_set",
			Changes: map[string]any{"set": key, "version": []int64{current, current + 1}}})
	})
	if err != nil {
		return api.PlatformFeedbackQuestionSet{}, err
	}
	return setView(row)
}

// istanbul is the admin panel's calendar.
var istanbul = zone("Europe/Istanbul")

// span is the time from the first to the end of the last day.
func span(from, to *openapi_types.Date) (start, end *time.Time) {
	at := func(d openapi_types.Date, add int) *time.Time {
		y, m, dd := d.Date()
		return ptr(time.Date(y, m, dd+add, 0, 0, 0, 0, istanbul))
	}
	if from != nil {
		start = at(*from, 0)
	}
	if to != nil {
		end = at(*to, 1)
	}
	return start, end
}

func short(n *int) *int16 {
	if n == nil {
		return nil
	}
	return ptr(int16(min(max(*n, 0), 11))) //nolint:gosec // clamped
}

func text[T ~string](v *T) *string {
	if v == nil || *v == "" {
		return nil
	}
	return ptr(string(*v))
}

// Responses are the answers, newest first.
func (s *Service) Responses(ctx context.Context, p api.ListPlatformFeedbackResponsesParams) ([]api.PlatformFeedbackResponse, error) {
	start, end := span(p.From, p.To)
	return s.responses(ctx, db.PlatformListFeedbackResponsesParams{Lim: 500, Kind: text(p.Kind), Module: text(p.Module), ScoreMin: short(p.ScoreMin),
		ScoreMax: short(p.ScoreMax), Locale: text(p.Locale), TenantID: p.TenantId, FromAt: start, ToAt: end, Status: text(p.Status), Tag: text(p.Tag)})
}

func (s *Service) responses(ctx context.Context, p db.PlatformListFeedbackResponsesParams) ([]api.PlatformFeedbackResponse, error) {
	c := tenant.Platform(ctx)
	rows, err := s.q.PlatformListFeedbackResponses(c, p)
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, len(rows))
	for i, r := range rows {
		ids[i] = r.FeedbackResponse.ID
	}
	files, err := s.q.PlatformListFeedbackResponseFiles(c, ids)
	if err != nil {
		return nil, err
	}
	byID := map[uuid.UUID][]api.SupportAttachment{}
	for _, a := range files {
		byID[*a.FeedbackResponseID] = append(byID[*a.FeedbackResponseID], api.SupportAttachment{Id: a.ID, Filename: a.Filename,
			ContentType: a.ContentType, SizeBytes: a.SizeBytes, UploaderKind: api.SupportAttachmentUploaderKind(a.UploaderKind), CreatedAt: a.CreatedAt})
	}
	out := make([]api.PlatformFeedbackResponse, len(rows))
	for i, r := range rows {
		f := r.FeedbackResponse
		v := api.PlatformFeedbackResponse{Id: f.ID, SubmissionId: f.SubmissionID, Kind: api.FeedbackResponseKind(f.Kind), Module: f.Module,
			Unused: f.Unused, Locale: f.Locale, Source: api.PlatformFeedbackResponseSource(f.Source), Invited: f.Invited,
			Status: api.PlatformFeedbackResponseStatus(f.Status), Tags: f.Tags, Tenant: api.TenantRef{Id: f.TenantID, Name: r.TenantName, Slug: r.TenantSlug},
			CreatedBy: api.SupportPerson{Id: f.CreatedBy, Name: r.CreatorName, Email: &r.CreatorEmail}, Attachments: byID[f.ID], CreatedAt: f.CreatedAt}
		if v.Attachments == nil {
			v.Attachments = []api.SupportAttachment{}
		}
		if f.Score != nil {
			v.Score = ptr(int(*f.Score))
		}
		if err := json.Unmarshal(f.Answers, &v.Answers); err != nil {
			return nil, err
		}
		out[i] = v
	}
	return out, nil
}

// UpdateResponse tags an answer or marks it reviewed.
func (s *Service) UpdateResponse(ctx context.Context, id uuid.UUID, in api.PlatformFeedbackPatch) (api.PlatformFeedbackResponse, error) {
	if _, err := admin(ctx); err != nil {
		return api.PlatformFeedbackResponse{}, err
	}
	p := db.PlatformUpdateFeedbackResponseParams{ID: id, Status: text(in.Status)}
	if in.Tags != nil {
		p.Tags = []string{}
		for _, t := range *in.Tags {
			t = strings.ToLower(strings.TrimSpace(t))
			if r := []rune(t); len(r) > 40 {
				t = string(r[:40])
			}
			if t != "" && !slices.Contains(p.Tags, t) {
				p.Tags = append(p.Tags, t)
			}
		}
		if len(p.Tags) > 20 {
			return api.PlatformFeedbackResponse{}, apperr.Validation("tags", "At most 20 tags")
		}
	}
	rows, err := s.responses(ctx, db.PlatformListFeedbackResponsesParams{ID: &id, Lim: 1})
	if err != nil {
		return api.PlatformFeedbackResponse{}, err
	}
	if len(rows) == 0 {
		return api.PlatformFeedbackResponse{}, apperr.NotFound("Answer not found.")
	}
	err = s.platformTx(ctx, func(ctx context.Context, q *db.Queries) error {
		if _, err := q.PlatformUpdateFeedbackResponse(ctx, p); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "tenant.feedback_response_update", EntityType: "feedback_response", EntityID: &id,
			Tenant: &rows[0].Tenant.Id, Changes: map[string]any{"tags": p.Tags, "status": p.Status}})
	})
	if err != nil {
		return api.PlatformFeedbackResponse{}, err
	}
	if rows, err = s.responses(ctx, db.PlatformListFeedbackResponsesParams{ID: &id, Lim: 1}); err != nil {
		return api.PlatformFeedbackResponse{}, err
	}
	if len(rows) == 0 {
		return api.PlatformFeedbackResponse{}, apperr.NotFound("Answer not found.")
	}
	return rows[0], nil
}

// sums adds up answers and 1–10 scores.
type sums struct{ responses, scored, total int64 }

func (a *sums) add(r db.PlatformFeedbackStatsRow) {
	a.responses += r.Responses
	a.scored += r.Scored
	a.total += r.Total
}

func (a sums) average() *float64 {
	if a.scored == 0 {
		return nil
	}
	return ptr(float64(a.total) / float64(a.scored))
}

// Stats are the averages per module and per week.
func (s *Service) Stats(ctx context.Context, p api.GetPlatformFeedbackStatsParams) (api.PlatformFeedbackStats, error) {
	out := api.PlatformFeedbackStats{}
	start, end := span(p.From, p.To)
	rows, err := s.q.PlatformFeedbackStats(tenant.Platform(ctx), db.PlatformFeedbackStatsParams{Kind: text(p.Kind), Module: text(p.Module),
		ScoreMin: short(p.ScoreMin), ScoreMax: short(p.ScoreMax), Locale: text(p.Locale), TenantID: p.TenantId, FromAt: start, ToAt: end})
	if err != nil {
		return out, err
	}
	raw, err := json.Marshal(stats(rows))
	if err != nil {
		return out, err
	}
	return out, json.Unmarshal(raw, &out)
}

type moduleStats struct {
	Module    *string  `json:"module"`
	Responses int64    `json:"responses"`
	Scored    int64    `json:"scored"`
	Average   *float64 `json:"average"`
}

type weekStats struct {
	Week      string   `json:"week"`
	Responses int64    `json:"responses"`
	Scored    int64    `json:"scored"`
	Average   *float64 `json:"average"`
}

type allStats struct {
	Responses int64         `json:"responses"`
	Scored    int64         `json:"scored"`
	Average   *float64      `json:"average"`
	Modules   []moduleStats `json:"modules"`
	Weeks     []weekStats   `json:"weeks"`
}

// stats sums rows (ordered by week) per module, most answers first, and per
// week.
func stats(rows []db.PlatformFeedbackStatsRow) allStats {
	var all sums
	byModule, byWeek := map[string]*sums{}, map[string]*sums{}
	modules, weeks := []string{}, []string{}
	into := func(m map[string]*sums, order *[]string, key string, r db.PlatformFeedbackStatsRow) {
		if m[key] == nil {
			m[key] = &sums{}
			*order = append(*order, key)
		}
		m[key].add(r)
	}
	for _, r := range rows {
		key := ""
		if r.Module != nil {
			key = *r.Module
		}
		all.add(r)
		into(byModule, &modules, key, r)
		into(byWeek, &weeks, r.Week.Time.Format(time.DateOnly), r)
	}
	slices.SortStableFunc(modules, func(a, b string) int { return int(byModule[b].responses - byModule[a].responses) })
	out := allStats{Responses: all.responses, Scored: all.scored, Average: all.average(), Modules: []moduleStats{}, Weeks: []weekStats{}}
	for _, k := range modules {
		v := byModule[k]
		m := moduleStats{Responses: v.responses, Scored: v.scored, Average: v.average()}
		if k != "" {
			m.Module = &k
		}
		out.Modules = append(out.Modules, m)
	}
	for _, k := range weeks {
		v := byWeek[k]
		out.Weeks = append(out.Weeks, weekStats{Week: k, Responses: v.responses, Scored: v.scored, Average: v.average()})
	}
	return out
}

// ── What may be published ──────────────────────────────────────────────────

func stateOf(p db.FeedbackPublication) api.FeedbackPublicationState {
	switch {
	case p.RemovedAt != nil:
		return api.FeedbackPublicationStateRemoved
	case p.PublishedAt != nil && p.WithdrawnAt != nil:
		return api.FeedbackPublicationStateToRemove
	case p.PublishedAt != nil:
		return api.FeedbackPublicationStatePublished
	case p.WithdrawnAt != nil:
		return api.FeedbackPublicationStateWithdrawn
	}
	return api.FeedbackPublicationStateReady
}

// Publications are the texts people allowed Messora to publish, and the
// published ones of deleted people and companies.
func (s *Service) Publications(ctx context.Context, state *api.FeedbackPublicationState) ([]api.PlatformFeedbackPublication, error) {
	c := tenant.Platform(ctx)
	rows, err := s.q.PlatformListFeedbackPublications(c)
	if err != nil {
		return nil, err
	}
	gone, err := s.q.PlatformListFeedbackTakedowns(c)
	if err != nil {
		return nil, err
	}
	out := []api.PlatformFeedbackPublication{}
	add := func(v api.PlatformFeedbackPublication) {
		if state == nil || *state == v.State {
			out = append(out, v)
		}
	}
	for _, g := range gone {
		add(api.PlatformFeedbackPublication{Id: g.ID, Kind: api.PlatformFeedbackPublicationKind(g.Kind), State: api.FeedbackPublicationStateToRemove, Module: g.Module,
			Text: g.Text, Display: displayOf(g.ShownAs), ShownAs: g.ShownAs, WithdrawnAt: &g.CreatedAt, PublishedAt: &g.PublishedAt})
	}
	for _, r := range rows {
		p := r.FeedbackPublication
		add(api.PlatformFeedbackPublication{Id: p.ID, Kind: api.PlatformFeedbackPublicationKind(p.Kind), State: stateOf(p), Module: p.Module,
			Text: p.Text, Display: api.FeedbackDisplay(p.Display), ShownAs: shownAs(p.ShownName, p.ShownCompany), Logo: p.ShowLogo,
			ConsentVersion: &p.ConsentVersion, ConsentText: p.ConsentText, Locale: p.Locale,
			Tenant:      &api.TenantRef{Id: p.TenantID, Name: r.TenantName, Slug: r.TenantSlug},
			ConsentedAt: &p.ConsentedAt, WithdrawnAt: p.WithdrawnAt, PublishedAt: p.PublishedAt, RemovedAt: p.RemovedAt})
	}
	return out, nil
}

func displayOf(shown string) api.FeedbackDisplay {
	if shown == "" {
		return api.FeedbackDisplayAnonymous
	}
	return api.FeedbackDisplayCompany
}

// Mark records that a text went on the website or came off it.
func (s *Service) Mark(ctx context.Context, id uuid.UUID, in api.PlatformFeedbackPublicationPatch) error {
	if _, err := admin(ctx); err != nil {
		return err
	}
	publish := in.State == api.PlatformFeedbackPublicationPatchStatePublished
	if !publish && in.State != api.PlatformFeedbackPublicationPatchStateRemoved {
		return apperr.Validation("state", "published or removed")
	}
	missing := apperr.NotFound("Text not found.")
	return s.platformTx(ctx, func(ctx context.Context, q *db.Queries) error {
		p, err := q.PlatformGetFeedbackPublication(ctx, id)
		if noRows(err) {
			if publish {
				return missing
			}
			n, err := q.PlatformDeleteFeedbackTakedown(ctx, id)
			if err != nil {
				return err
			}
			if n == 0 {
				return missing
			}
			return audit.Record(ctx, q, audit.Entry{Action: "platform.feedback_takedown", EntityType: "feedback_publication", EntityID: &id})
		}
		if err != nil {
			return err
		}
		action, now := "tenant.feedback_unpublish", s.now()
		switch {
		case publish && p.WithdrawnAt != nil:
			return apperr.Conflict("FEEDBACK_PERMISSION_ENDED", "The permission was taken back; this text may not be published")
		case publish:
			action, p.RemovedAt = "tenant.feedback_publish", nil
			if stateOf(p) != api.FeedbackPublicationStatePublished {
				p.PublishedAt = &now
			}
		case p.PublishedAt == nil:
			return apperr.Conflict("FEEDBACK_NOT_PUBLISHED", "This text was never published")
		case p.RemovedAt == nil:
			p.RemovedAt = &now
		}
		if err := q.PlatformMarkFeedbackPublication(ctx, db.PlatformMarkFeedbackPublicationParams{ID: id, PublishedAt: p.PublishedAt, RemovedAt: p.RemovedAt}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: action, EntityType: "feedback_publication", EntityID: &id, Tenant: &p.TenantID,
			Changes: map[string]any{"kind": p.Kind}})
	})
}
