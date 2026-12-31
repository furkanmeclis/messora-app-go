package feedback

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// answer is one stored answer with the question as it was asked.
type answer struct {
	Key      string `json:"key"`
	Question string `json:"question"`
	Answer   string `json:"answer"`
}

func off() error {
	return apperr.Conflict("FEEDBACK_OFF", "This form is not offered at the moment")
}

// form is the form of kind about used modules and an unused one.
func (s *Service) form(ctx context.Context, m person, st api.PlatformFeedbackSettings, kind string, keys []string, unused string) (api.FeedbackForm, error) {
	set, err := s.set(ctx, kind, 0)
	if err != nil {
		return api.FeedbackForm{}, err
	}
	out := api.FeedbackForm{Kind: api.FeedbackFormKind(kind), Version: set.version, Parts: []api.FeedbackFormPart{}}
	add := func(key string, unused bool) {
		if mod, ok := moduleOf(key); ok {
			out.Parts = append(out.Parts, api.FeedbackFormPart{Module: &mod.key, Unused: unused, Questions: set.questions(m.locale, unused)})
		}
	}
	for _, k := range keys {
		add(k, false)
	}
	if unused != "" {
		add(unused, true)
	}
	if kind == setGeneral {
		out.Parts = append(out.Parts, api.FeedbackFormPart{Questions: set.questions(m.locale, false)})
	}
	if switchOf(st, kind).Publish && slices.ContainsFunc(out.Parts, func(p api.FeedbackFormPart) bool { return !p.Unused }) {
		if out.Publish, err = s.publishQuestion(ctx, m); err != nil {
			return out, err
		}
	}
	return out, nil
}

// signatures are the ways m may sign a published text.
func (s *Service) signatures(ctx context.Context, m person) (map[api.FeedbackDisplay][2]string, error) {
	out := map[api.FeedbackDisplay][2]string{api.FeedbackDisplayAnonymous: {}}
	if !m.company() {
		return out, nil
	}
	name, _, err := s.o.Company(ctx)
	if err != nil {
		return nil, err
	}
	out[api.FeedbackDisplayNameCompany], out[api.FeedbackDisplayCompany] = [2]string{m.user.Name, name}, [2]string{"", name}
	return out, nil
}

func (s *Service) publishQuestion(ctx context.Context, m person) (*api.FeedbackPublishQuestion, error) {
	set, err := s.set(ctx, setPublish, 0)
	if err != nil {
		return nil, err
	}
	signs, err := s.signatures(ctx, m)
	if err != nil {
		return nil, err
	}
	out := &api.FeedbackPublishQuestion{Version: set.version, Text: set.text(m.locale, "consent"), AnswerKey: quoteKey}
	for _, d := range []api.FeedbackDisplay{api.FeedbackDisplayNameCompany, api.FeedbackDisplayCompany, api.FeedbackDisplayAnonymous} {
		if n, ok := signs[d]; ok {
			out.Displays = append(out.Displays, struct {
				Key     api.FeedbackDisplay `json:"key"`
				ShownAs string              `json:"shown_as"`
			}{d, shownAs(n[0], n[1])})
		}
	}
	return out, nil
}

// shownAs is the signature under a published text.
func shownAs(name, company string) string {
	return strings.Join(slices.DeleteFunc([]string{name, company}, func(s string) bool { return s == "" }), " · ")
}

func (s *Service) listingForm(ctx context.Context, m person) (api.FeedbackForm, error) {
	set, err := s.set(ctx, setListing, 0)
	if err != nil {
		return api.FeedbackForm{}, err
	}
	name, logo, err := s.o.Company(ctx)
	if err != nil {
		return api.FeedbackForm{}, err
	}
	return api.FeedbackForm{Kind: api.FeedbackFormKind(setListing), Version: set.version, Parts: []api.FeedbackFormPart{},
		Listing: &api.FeedbackListingQuestion{Version: set.version, Consent: set.text(m.locale, "consent"),
			Question: set.text(m.locale, "question"), Company: name, HasLogo: logo}}, nil
}

// Form is a form the person opens without an invitation.
func (s *Service) Form(ctx context.Context, p api.GetFeedbackFormParams) (api.FeedbackForm, error) {
	st, err := s.Settings(ctx)
	if err != nil {
		return api.FeedbackForm{}, err
	}
	m, err := s.member(ctx, p.Locale)
	if err != nil {
		return api.FeedbackForm{}, err
	}
	kind := string(p.Kind)
	if !slices.Contains([]string{setModule, setGeneral, setListing}, kind) {
		return api.FeedbackForm{}, apperr.Validation("kind", "module, general or listing")
	}
	if !st.Enabled || !switchOf(st, kind).Enabled {
		return api.FeedbackForm{}, off()
	}
	switch kind {
	case setListing:
		if err := s.mayList(ctx, m); err != nil {
			return api.FeedbackForm{}, err
		}
		return s.listingForm(ctx, m)
	case setGeneral:
		return s.form(ctx, m, st, kind, nil, "")
	}
	key := ""
	if p.Module != nil {
		key = *p.Module
	}
	if err := s.mayAnswer(ctx, m, key); err != nil {
		return api.FeedbackForm{}, err
	}
	return s.form(ctx, m, st, kind, []string{key}, "")
}

// mayAnswer refuses a module the person cannot open here.
func (s *Service) mayAnswer(ctx context.Context, m person, key string) error {
	open, err := s.openModules(ctx, m.p)
	if err != nil {
		return err
	}
	if !slices.ContainsFunc(open, func(o module) bool { return o.key == key }) {
		return apperr.Validation("module", "Not a module you use in this workspace")
	}
	return nil
}

// Submit stores a filled-in form. No audit entry: the company's log would
// tell its admins what a member said to Messora.
func (s *Service) Submit(ctx context.Context, l *api.Locale, in api.FeedbackResponseRequest) (api.FeedbackState, error) {
	st, err := s.Settings(ctx)
	if err != nil {
		return api.FeedbackState{}, err
	}
	m, err := s.member(ctx, l)
	if err != nil {
		return api.FeedbackState{}, err
	}
	kind := string(in.Kind)
	if !slices.Contains([]string{setModule, setPeriodic, setGeneral}, kind) {
		return api.FeedbackState{}, apperr.Validation("kind", "module, periodic or general")
	}
	if !st.Enabled || !switchOf(st, kind).Enabled {
		return api.FeedbackState{}, off()
	}
	if len(in.Parts) == 0 || len(in.Parts) > 2 || (kind != setPeriodic && len(in.Parts) > 1) {
		return api.FeedbackState{}, apperr.Validation("parts", "One part; two at most in the periodic form")
	}
	set, err := s.set(ctx, kind, max(1, in.Version))
	if err != nil {
		return api.FeedbackState{}, err
	}
	submission := newID()
	rows := make([]db.InsertFeedbackResponseParams, len(in.Parts))
	quotes := []db.InsertFeedbackPublicationParams{}
	for i, part := range in.Parts {
		field := fmt.Sprintf("parts[%d]", i)
		row, answers, err := s.part(ctx, m, set, field, part)
		if err != nil {
			return api.FeedbackState{}, err
		}
		if row.Module != nil && i > 0 && *rows[0].Module == *row.Module {
			return api.FeedbackState{}, apperr.Validation(field+".module", "Each module once")
		}
		row.SubmissionID, row.CreatedBy, row.Kind = submission, m.p.ID, kind
		row.Source, row.Invited = source(m.p), in.Invited != nil && *in.Invited
		rows[i] = row
		if part.Publish == nil {
			continue
		}
		if !switchOf(st, kind).Publish {
			return api.FeedbackState{}, off()
		}
		quote, err := s.quote(ctx, m, field+".publish", part, answers)
		if err != nil {
			return api.FeedbackState{}, err
		}
		quote.ResponseID, quote.Module = &row.ID, row.Module
		quotes = append(quotes, quote)
	}
	lim, err := s.o.Attachments(ctx)
	if err != nil {
		return api.FeedbackState{}, err
	}
	err = s.tx(ctx, func(q *db.Queries) error {
		for _, r := range rows {
			if err := q.InsertFeedbackResponse(ctx, r); err != nil {
				return err
			}
		}
		for _, p := range quotes {
			if _, err := q.InsertFeedbackPublication(ctx, p); err != nil {
				return err
			}
		}
		if in.AttachmentIds != nil {
			if err := attach(ctx, q, *in.AttachmentIds, m.p.ID, rows[0].ID, min(maxFiles, lim.MaxFiles)); err != nil {
				return err
			}
		}
		return q.MarkFeedbackAnswered(ctx, db.MarkFeedbackAnsweredParams{UserID: m.p.ID, Now: s.now()})
	})
	if err != nil {
		return api.FeedbackState{}, err
	}
	return s.State(ctx, l)
}

// part checks one part of a form and returns its row and text answers.
func (s *Service) part(ctx context.Context, m person, set questionSet, field string, in api.FeedbackResponsePart) (db.InsertFeedbackResponseParams, map[string]string, error) {
	row := db.InsertFeedbackResponseParams{ID: newID(), Unused: in.Unused != nil && *in.Unused, SetVersion: set.version, Locale: m.locale}
	fail := func(err error) (db.InsertFeedbackResponseParams, map[string]string, error) { return row, nil, err }
	switch {
	case set.key == setGeneral:
		if in.Module != nil {
			return fail(apperr.Validation(field+".module", "This form is about Messora as a whole"))
		}
	case in.Module == nil:
		return fail(apperr.Validation(field+".module", "Required"))
	default:
		if err := s.mayAnswer(ctx, m, *in.Module); err != nil {
			return fail(err)
		}
		mod, _ := moduleOf(*in.Module)
		row.Module = &mod.key
	}
	if row.Unused && set.key != setPeriodic {
		return fail(apperr.Validation(field+".unused", "Only in the periodic form"))
	}
	score := 0
	switch {
	case row.Unused && in.Score != nil:
		return fail(apperr.Validation(field+".score", "An unused module has no score"))
	case row.Unused:
	case in.Score == nil || *in.Score < 1 || *in.Score > 10:
		return fail(apperr.Validation(field+".score", "1 to 10"))
	default:
		score = *in.Score
		row.Score = ptr(int16(score)) //nolint:gosec // 1..10
	}
	given := map[string]string{}
	if in.Answers != nil {
		given = *in.Answers
	}
	keys := partKeys(set.key, row.Unused)
	for k := range given {
		if k == "score" || !slices.Contains(keys, k) {
			return fail(apperr.Validation(field+".answers."+k, "Unknown question"))
		}
	}
	answers, stored := map[string]string{}, []answer{}
	for _, k := range keys {
		v := strings.TrimSpace(given[k])
		if len([]rune(v)) > maxAnswer {
			return fail(tooLong(field + ".answers." + k))
		}
		// Asked only after a low score; a text left from before the
		// person changed the score was not asked for.
		if v == "" || (k == "struggle" && score >= StruggleBelow) {
			continue
		}
		answers[k] = v
		stored = append(stored, answer{Key: k, Question: set.text(m.locale, k), Answer: v})
	}
	var err error
	row.Answers, err = json.Marshal(stored)
	return row, answers, err
}

// quote is the permission to publish a part's answer: exactly the text the
// person was shown, signed in a way they may sign.
func (s *Service) quote(ctx context.Context, m person, field string, part api.FeedbackResponsePart, answers map[string]string) (db.InsertFeedbackPublicationParams, error) {
	in := *part.Publish
	text := strings.TrimSpace(in.Text)
	if text == "" || text != answers[quoteKey] {
		return db.InsertFeedbackPublicationParams{}, apperr.Validation(field+".text", "The text to publish is the answer, word for word")
	}
	signs, err := s.signatures(ctx, m)
	if err != nil {
		return db.InsertFeedbackPublicationParams{}, err
	}
	sign, ok := signs[in.Display]
	if !ok {
		return db.InsertFeedbackPublicationParams{}, apperr.Validation(field+".display", "You can only publish anonymously")
	}
	set, err := s.set(ctx, setPublish, max(1, in.Version))
	if err != nil {
		return db.InsertFeedbackPublicationParams{}, err
	}
	return db.InsertFeedbackPublicationParams{Kind: "quote", UserID: m.p.ID, Text: text, Display: string(in.Display), ShownName: sign[0],
		ShownCompany: sign[1], ConsentVersion: set.version, ConsentText: set.text(m.locale, "consent"), Locale: m.locale}, nil
}

// attach links the person's uploads to an answer.
func attach(ctx context.Context, q *db.Queries, ids []uuid.UUID, by, response uuid.UUID, limit int) error {
	ids = slices.Clone(ids)
	slices.SortFunc(ids, func(a, b uuid.UUID) int { return strings.Compare(a.String(), b.String()) })
	ids = slices.Compact(ids)
	if len(ids) == 0 {
		return nil
	}
	if len(ids) > limit {
		return apperr.Validation("attachment_ids", fmt.Sprintf("At most %d files", limit))
	}
	got, err := q.LinkFeedbackResponseAttachments(ctx, db.LinkFeedbackResponseAttachmentsParams{ResponseID: response, Ids: ids, UploadedBy: &by})
	if err != nil {
		return err
	}
	if len(got) != len(ids) {
		return apperr.Validation("attachment_ids", "An attachment was not found or was sent already; upload it again")
	}
	return nil
}

// ── Permissions ────────────────────────────────────────────────────────────

func (s *Service) mayList(ctx context.Context, m person) error {
	if !m.company() {
		return apperr.Forbidden("FORBIDDEN", "Only members who manage the workspace can allow this")
	}
	has, err := s.q.HasFeedbackListing(ctx)
	if err == nil && has {
		return listed()
	}
	return err
}

func listed() error {
	return apperr.Conflict("FEEDBACK_LISTING_EXISTS", "The company is on the list already")
}

// AllowListing records the company's permission to be named as a customer.
func (s *Service) AllowListing(ctx context.Context, l *api.Locale, in api.FeedbackListingRequest) (api.FeedbackPermission, error) {
	st, err := s.Settings(ctx)
	if err != nil {
		return api.FeedbackPermission{}, err
	}
	m, err := s.member(ctx, l)
	if err != nil {
		return api.FeedbackPermission{}, err
	}
	if !st.Enabled || !st.Listing {
		return api.FeedbackPermission{}, off()
	}
	if err := s.mayList(ctx, m); err != nil {
		return api.FeedbackPermission{}, err
	}
	text := ""
	if in.Text != nil {
		text = strings.TrimSpace(*in.Text)
	}
	if len([]rune(text)) > maxAnswer {
		return api.FeedbackPermission{}, tooLong("text")
	}
	set, err := s.set(ctx, setListing, max(1, in.Version))
	if err != nil {
		return api.FeedbackPermission{}, err
	}
	name, logo, err := s.o.Company(ctx)
	if err != nil {
		return api.FeedbackPermission{}, err
	}
	var row db.FeedbackPublication
	err = s.tx(ctx, func(q *db.Queries) error {
		var err error
		row, err = q.InsertFeedbackPublication(ctx, db.InsertFeedbackPublicationParams{Kind: setListing, UserID: m.p.ID, Text: text,
			Display: string(api.FeedbackDisplayCompany), ShownCompany: name, ShowLogo: in.Logo && logo, ConsentVersion: set.version,
			ConsentText: set.text(m.locale, "consent"), Locale: m.locale})
		if err != nil {
			return err
		}
		return q.MarkFeedbackAnswered(ctx, db.MarkFeedbackAnsweredParams{UserID: m.p.ID, Now: s.now()})
	})
	if duplicate(err) {
		return api.FeedbackPermission{}, listed()
	}
	return permissionView(row), err
}

// Permissions are the texts the person allowed Messora to publish.
func (s *Service) Permissions(ctx context.Context) ([]api.FeedbackPermission, error) {
	m, err := s.member(ctx, nil)
	if err != nil {
		return nil, err
	}
	rows, err := s.q.ListFeedbackPublications(ctx, db.ListFeedbackPublicationsParams{UserID: m.p.ID, Company: m.company()})
	if err != nil {
		return nil, err
	}
	out := make([]api.FeedbackPermission, len(rows))
	for i, r := range rows {
		out[i] = permissionView(r)
	}
	return out, nil
}

// Withdraw takes a permission back. A published text then waits in the admin
// panel to come off the website.
func (s *Service) Withdraw(ctx context.Context, id uuid.UUID) (api.FeedbackPermission, error) {
	m, err := s.member(ctx, nil)
	if err != nil {
		return api.FeedbackPermission{}, err
	}
	row, err := s.q.WithdrawFeedbackPublication(ctx, db.WithdrawFeedbackPublicationParams{ID: id, UserID: m.p.ID, Company: m.company()})
	if noRows(err) {
		return api.FeedbackPermission{}, apperr.NotFound("Permission not found.")
	}
	return permissionView(row), err
}

func permissionView(r db.FeedbackPublication) api.FeedbackPermission {
	v := api.FeedbackPermission{Id: r.ID, Kind: api.FeedbackPermissionKind(r.Kind), Module: r.Module, Text: r.Text, Display: api.FeedbackDisplay(r.Display),
		ShownName: r.ShownName, ShownCompany: r.ShownCompany, Logo: r.ShowLogo, Published: r.PublishedAt != nil && r.RemovedAt == nil,
		ConsentedAt: r.ConsentedAt, WithdrawnAt: r.WithdrawnAt}
	return v
}
