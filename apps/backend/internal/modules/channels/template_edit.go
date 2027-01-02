package channels

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"path"
	"reflect"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Meta's rules for editing a submitted template: one that is approved,
// rejected or paused; an approved one once in 24 hours and ten times in 30
// days. Meta does not say how many are left: Messora counts its own edits.
const (
	maxEditsPerDay   = 1
	maxEditsPerMonth = 10
	editDay          = 24 * time.Hour
	editMonth        = 30 * 24 * time.Hour
)

var editableStatuses = []string{templateApproved, templateRejected, templatePaused}

// Why a template cannot be edited now (TemplateEditState.reason).
const (
	editBlockedStatus   = "status"
	editBlockedCampaign = "campaign"
	editBlockedLimit    = "limit"
)

// editState is whether a template can be edited now.
type editState struct {
	Reason         string // "" when it can
	CategoryLocked bool
	Limited        bool
	LeftDay        int
	LeftMonth      int
	NextAt         *time.Time
	Campaigns      []db.TemplateActiveCampaignsRow
}

func (s *Service) editState(ctx context.Context, q *db.Queries, t db.MessageTemplate, now time.Time) (editState, error) {
	st := editState{CategoryLocked: t.Status == templateApproved, Limited: t.Status == templateApproved}
	if st.Limited {
		edits, err := q.ApprovedTemplateEdits(ctx, db.ApprovedTemplateEditsParams{AccountID: t.AccountID, TemplateName: t.Name,
			Language: t.Language, MetaTemplateID: t.MetaTemplateID})
		if err != nil {
			return st, err
		}
		st.LeftDay, st.LeftMonth, st.NextAt = editsLeft(edits, now)
	}
	var err error
	if st.Campaigns, err = q.TemplateActiveCampaigns(ctx, db.TemplateActiveCampaignsParams{AccountID: t.AccountID, TemplateName: t.Name,
		Language: t.Language}); err != nil {
		return st, err
	}
	switch {
	case !slices.Contains(editableStatuses, t.Status):
		st.Reason = editBlockedStatus
	case len(st.Campaigns) > 0:
		st.Reason = editBlockedCampaign
	case st.NextAt != nil:
		st.Reason = editBlockedLimit
	}
	return st, nil
}

// editsLeft counts what Meta's limits leave after edits (newest first), and
// when the next edit is possible (nil: now).
func editsLeft(edits []time.Time, now time.Time) (day, month int, next *time.Time) {
	day, month = maxEditsPerDay, maxEditsPerMonth
	var inMonth []time.Time
	for _, at := range edits {
		if at.After(now.Add(-editDay)) {
			day--
		}
		if at.After(now.Add(-editMonth)) {
			month--
			inMonth = append(inMonth, at)
		}
	}
	day, month = max(day, 0), max(month, 0)
	if day == 0 {
		at := edits[maxEditsPerDay-1].Add(editDay)
		next = &at
	}
	if month == 0 {
		if at := inMonth[maxEditsPerMonth-1].Add(editMonth); next == nil || at.After(*next) {
			next = &at
		}
	}
	return day, month, next
}

// refusal is the error of an edit st does not allow.
func (st editState) refusal(t db.MessageTemplate) error {
	switch st.Reason {
	case editBlockedStatus:
		return apperr.Conflict("TEMPLATE_NOT_EDITABLE", "Only approved, rejected and paused templates can be edited.")
	case editBlockedCampaign:
		names := make([]string, len(st.Campaigns))
		details := make([]apperr.Detail, len(st.Campaigns))
		for i, c := range st.Campaigns {
			names[i] = c.Name
			details[i] = apperr.Detail{Field: c.ID.String(), Code: "CAMPAIGN", Message: c.Name}
		}
		e := apperr.Conflict("TEMPLATE_IN_CAMPAIGN", "A scheduled, running or paused campaign uses this template: "+strings.Join(names, ", "))
		e.Details = details
		return e
	case editBlockedLimit:
		e := apperr.Conflict("TEMPLATE_EDIT_LIMIT", "Meta allows one edit of an approved template in 24 hours and 10 in 30 days.")
		e.Details = []apperr.Detail{{Field: "next_at", Code: "NEXT_AT", Message: st.NextAt.UTC().Format(time.RFC3339)}}
		return e
	}
	return nil
}

// TemplateEdit is what an edit replaces; empty Category and
// ParameterFormat stay as they are.
type TemplateEdit struct {
	Category        string
	ParameterFormat string
	Components      json.RawMessage
}

// CheckTemplateEdit reports whether e could be sent to Meta now, without
// sending it (an edit that waits for approval), and returns the template.
func (s *Service) CheckTemplateEdit(ctx context.Context, id uuid.UUID, e TemplateEdit) (db.MessageTemplate, error) {
	t, err := s.q.GetTemplate(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return t, apperr.NotFound("Template not found.")
	}
	if err != nil {
		return t, err
	}
	_, _, err = s.checkEdit(ctx, s.q, t, e)
	return t, err
}

// checkEdit returns e with what stays filled in, and the parts it changes.
func (s *Service) checkEdit(ctx context.Context, q *db.Queries, t db.MessageTemplate, e TemplateEdit) (TemplateEdit, []string, error) {
	if e.Category == "" {
		e.Category = t.Category
	}
	if e.ParameterFormat == "" {
		e.ParameterFormat = t.ParameterFormat
	}
	st, err := s.editState(ctx, q, t, time.Now())
	if err != nil {
		return e, nil, err
	}
	if err := st.refusal(t); err != nil {
		return e, nil, err
	}
	if st.CategoryLocked && e.Category != t.Category {
		return e, nil, apperr.Validation("category", "The category of an approved template cannot be changed.")
	}
	if err := ValidateComponents(e.Category, e.ParameterFormat, e.Components); err != nil {
		return e, nil, err
	}
	changed := changedParts(t.Components, e.Components)
	if e.Category != t.Category {
		changed = append(changed, "category")
	}
	if len(changed) == 0 && e.ParameterFormat == t.ParameterFormat {
		return e, nil, apperr.Validation("components", "Nothing was changed.")
	}
	return e, changed, nil
}

// EditTemplate replaces what a submitted template says and sends it to
// Meta's review again. The edit is recorded before Meta is asked, so that
// two at once cannot pass Meta's limits here, and removed when Meta
// refuses it.
func (s *Service) EditTemplate(ctx context.Context, id uuid.UUID, e TemplateEdit) (db.MessageTemplate, error) {
	first, err := s.CheckTemplateEdit(ctx, id, e)
	if err != nil {
		return first, err
	}
	acc, token, err := s.accountToken(ctx, first.AccountID)
	if err != nil {
		return first, err
	}
	sent, err := s.keepSamples(ctx, first, e.Components)
	if err != nil {
		return first, err
	}
	by := memberID(ctx)
	var before, reserved db.MessageTemplate
	var editID uuid.UUID
	if err := s.tx(ctx, func(q *db.Queries) error {
		if before, err = q.LockTemplate(ctx, id); errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Template not found.")
		} else if err != nil {
			return err
		}
		var changed []string
		if e, changed, err = s.checkEdit(ctx, q, before, e); err != nil {
			return err
		}
		if editID, err = q.InsertTemplateEdit(ctx, db.InsertTemplateEditParams{AccountID: before.AccountID, TemplateID: id,
			MetaTemplateID: before.MetaTemplateID, TemplateName: before.Name, Language: before.Language, StatusBefore: before.Status,
			CategoryFrom: before.Category, CategoryTo: e.Category, Changed: changed, PreviousComponents: before.Components,
			SubmittedBy: by}); err != nil {
			return err
		}
		// A sync that runs now read the old content: it leaves the row alone.
		reserved, err = storeTemplate(ctx, q, before)
		return err
	}); err != nil {
		return first, err
	}

	body := map[string]any{"components": sent}
	if e.Category != before.Category {
		body["category"] = e.Category
	}
	if e.ParameterFormat != before.ParameterFormat {
		body["parameter_format"] = e.ParameterFormat
	}
	raw, _ := json.Marshal(body)
	// What Meta was asked is finished even when the browser goes away.
	ctx = context.WithoutCancel(ctx)
	if err := s.wa.EditTemplate(ctx, before.MetaTemplateID, token, raw); err != nil {
		return first, s.editRefused(ctx, before, editID, err)
	}
	// Meta's answer does not say whether it reviews the template again.
	status := templatePending
	info, infoErr := s.wa.GetTemplate(ctx, before.MetaTemplateID, token)
	if infoErr != nil {
		s.log.WarnContext(ctx, "template not read after its edit", "template_id", id, "error", infoErr)
	} else if info.Status != "" && (info.Status != before.Status || before.Status == templateApproved) {
		// A rejected or paused one always goes to review: its old status is
		// one Meta has not updated yet.
		status = info.Status
	}

	var out db.MessageTemplate
	err = s.rawTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if err := q.SetTemplateEditSubmitted(ctx, editID); err != nil {
			return err
		}
		cur, err := q.LockTemplate(ctx, id)
		if err != nil {
			return err
		}
		t := cur
		now := time.Now().UTC()
		t.Components, t.Category, t.ParameterFormat = e.Components, e.Category, e.ParameterFormat
		if infoErr == nil && json.Valid(info.Components) && string(info.Components) != "null" {
			t.Components = info.Components // with the addresses of its media
		}
		t.SubmittedBy, t.SubmittedAt = by, &now
		// Unless Meta's webhook about the edit came first.
		if cur.ChangeSeenAt == nil || reserved.ChangeSeenAt == nil || cur.ChangeSeenAt.Equal(*reserved.ChangeSeenAt) {
			if t.Status != status {
				t.Status, t.StatusAt = status, &now
			}
			t.StatusTitle, t.StatusDetail, t.DisableAt = "", "", nil
			if status != templateRejected {
				t.RejectedReason, t.RejectionDetail, t.RejectionRecommendation = "NONE", "", ""
			}
		}
		if out, err = storeTemplate(ctx, q, t); err != nil {
			return err
		}
		if err := rememberFiles(ctx, q, out, e.Components, before.Components); err != nil {
			return err
		}
		// Told by the person who edits: an event for the API, no notification.
		if err := webhooks.TemplateStatus(ctx, tx, webhooks.TemplateChange{ID: out.ID, AccountID: out.AccountID, MetaTemplateID: out.MetaTemplateID,
			Name: out.Name, Language: out.Language, Category: out.Category, Status: out.Status, PreviousStatus: cur.Status, Source: "edit"}); err != nil {
			return err
		}
		if err := audit.Record(ctx, q, audit.Entry{Action: "template.update", EntityType: "message_template", EntityID: &out.ID,
			Changes: map[string]any{"name": out.Name, "language": out.Language, "category": []string{before.Category, e.Category},
				"changed": changedParts(before.Components, e.Components)}}); err != nil {
			return err
		}
		return QueueTemplateSync(ctx, tx, acc.ID, 2*time.Minute)
	})
	return out, err
}

// editRefused takes back the record of an edit Meta did not take, and reads
// the template again: Meta may have changed it without saying so. Without an
// answer the edit may have been made all the same: a sync finds out.
func (s *Service) editRefused(ctx context.Context, t db.MessageTemplate, edit uuid.UUID, cause error) error {
	s.logTemplateRefusal(ctx, "edit", t.AccountID, t.ID, cause)
	var refused *whatsapp.APIError
	answered := errors.As(cause, &refused) || errors.Is(cause, whatsapp.ErrDryRun)
	if err := s.rawTx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if answered {
			return q.DeleteTemplateEdit(ctx, edit)
		}
		if err := q.SetTemplateEditSubmitted(ctx, edit); err != nil {
			return err
		}
		return QueueTemplateSync(ctx, tx, t.AccountID, 0)
	}); err != nil {
		s.log.ErrorContext(ctx, "template edit not taken back", "edit_id", edit, "error", err)
	}
	s.flag(ctx, t.AccountID, cause)
	// Code 100 is about the request or the template; the others (the token, a
	// limit, a moment's fault) have explanations of their own.
	if refused == nil || refused.Code != codeInvalidRequest || refused.NoAccess() {
		return metaFailure(cause)
	}
	if _, err := s.ReadTemplate(ctx, t.AccountID, t.Name, t.Language); err != nil {
		s.log.WarnContext(ctx, "template not read after Meta refused its edit", "template_id", t.ID, "error", err)
	}
	return metaFailureAt(cause, whatsapp.StepTemplateEdit)
}

// codeInvalidRequest is Meta's code for a request it does not accept.
const codeInvalidRequest = 100

// logTemplateRefusal writes down what Meta answered when it refused to create,
// edit or delete a template: the numbers its support asks for. Never Meta's
// message (it may quote the template), the template's text or the token.
func (s *Service) logTemplateRefusal(ctx context.Context, operation string, account, template uuid.UUID, cause error) {
	var refused *whatsapp.APIError
	if !errors.As(cause, &refused) {
		return
	}
	attrs := []any{"operation", operation, "account_id", account, "http_status", refused.HTTPStatus, "code", refused.Code,
		"subcode", refused.Subcode, "fbtrace_id", refused.FBTraceID}
	if template != uuid.Nil {
		attrs = append(attrs, "template_id", template)
	}
	s.log.WarnContext(ctx, "meta refused a template request", attrs...)
}

// ── What changed ─────────────────────────────────────────────────────────

// changedParts are the parts of a template that differ between two sets of
// components: header, body, footer, buttons, other.
func changedParts(before, after json.RawMessage) []string {
	a, b := componentsByType(before), componentsByType(after)
	out := []string{}
	for _, part := range []struct{ kind, name string }{{"HEADER", "header"}, {"BODY", "body"}, {"FOOTER", "footer"}, {"BUTTONS", "buttons"}} {
		if !reflect.DeepEqual(a[part.kind], b[part.kind]) {
			out = append(out, part.name)
		}
		delete(a, part.kind)
		delete(b, part.kind)
	}
	if !reflect.DeepEqual(a, b) {
		out = append(out, "other")
	}
	return out
}

func componentsByType(raw json.RawMessage) map[string]map[string]any {
	var list []map[string]any
	_ = json.Unmarshal(raw, &list)
	out := map[string]map[string]any{}
	for _, c := range list {
		kind, _ := c["type"].(string)
		kind = strings.ToUpper(kind)
		c["type"] = kind
		out[kind] = c
	}
	return out
}

// ── Media examples that stay ─────────────────────────────────────────────

// maxKeptSample is the largest example file taken over from the template as
// it is; a larger one is uploaded again by the member.
const maxKeptSample = 16 << 20

// metaCDN are the hosts Meta serves template examples from.
var metaCDN = []string{".whatsapp.net", ".fbcdn.net", ".fbsbx.com"}

func metaSamples() *safehttp.Client {
	return safehttp.New(safehttp.Options{Timeout: 20 * time.Second, MaxResponseBytes: maxKeptSample, MaxRedirects: 2,
		Allow: func(u *url.URL) error {
			if p := u.Port(); p != "" && p != "443" {
				return errors.New("unexpected port")
			}
			for _, h := range metaCDN {
				if strings.HasSuffix(strings.ToLower(u.Hostname()), h) {
					return nil
				}
			}
			return errors.New("not a host of Meta's CDN")
		}})
}

// SetSampleClient replaces the client that reads media examples (tests).
func (s *Service) SetSampleClient(c *safehttp.Client) { s.samples = c }

// keepSamples returns comps for Meta: a media example given as the address
// t has it at is uploaded again, because Meta takes only fresh handles.
// Other addresses are refused.
func (s *Service) keepSamples(ctx context.Context, t db.MessageTemplate, comps json.RawMessage) (json.RawMessage, error) {
	var list []any
	if err := json.Unmarshal(comps, &list); err != nil {
		return nil, apperr.Validation("components", "The components are malformed.")
	}
	var stored []any
	_ = json.Unmarshal(t.Components, &stored)
	known := map[string]bool{}
	_ = eachSample(stored, func(handle string) (string, error) { known[handle] = true; return handle, nil })
	done := map[string]string{}
	err := eachSample(list, func(handle string) (string, error) {
		if !strings.HasPrefix(handle, "https://") && !strings.HasPrefix(handle, "http://") {
			return handle, nil
		}
		if h, ok := done[handle]; ok {
			return h, nil
		}
		if !known[handle] {
			return "", apperr.Validation("components", "Upload the example file again.")
		}
		h, err := s.reuploadSample(ctx, t.AccountID, handle)
		done[handle] = h
		return h, err
	})
	if err != nil {
		return nil, err
	}
	return json.Marshal(list)
}

func (s *Service) reuploadSample(ctx context.Context, account uuid.UUID, address string) (string, error) {
	again := apperr.Validation("components", "Upload the example file again.")
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return "", again
	}
	res, err := s.samples.Do(req)
	if err != nil || res.StatusCode != http.StatusOK || res.Truncated {
		s.log.WarnContext(ctx, "media example of a template not read", "error", fmt.Sprintf("%T", err))
		return "", again
	}
	mime := strings.TrimSpace(strings.SplitN(http.DetectContentType(res.Body), ";", 2)[0])
	name := path.Base(req.URL.Path)
	handle, _, _, err := s.UploadTemplateSample(ctx, account, name, mime, bytes.NewReader(res.Body))
	return handle, err
}

// eachSample calls fn for every header_handle in components (cards
// included) and puts what it returns in its place.
func eachSample(v any, fn func(string) (string, error)) error {
	switch x := v.(type) {
	case []any:
		for _, e := range x {
			if err := eachSample(e, fn); err != nil {
				return err
			}
		}
	case map[string]any:
		for k, e := range x {
			if handles, ok := e.([]any); ok && k == "header_handle" {
				for i := range handles {
					h, ok := handles[i].(string)
					if !ok {
						continue
					}
					next, err := fn(h)
					if err != nil {
						return err
					}
					handles[i] = next
				}
				continue
			}
			if err := eachSample(e, fn); err != nil {
				return err
			}
		}
	}
	return nil
}

// memberID is the signed-in member of ctx; nil for an API key, a job or
// Messora's support.
func memberID(ctx context.Context) *uuid.UUID {
	p := principal.From(ctx)
	if p == nil || p.Kind != principal.KindUser || p.Platform || p.Support != nil {
		return nil
	}
	id := p.ID
	return &id
}
