package ai

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
)

// profileFromRow reads a row.
func profileFromRow(r db.AiProfile, phone string) Profile {
	p := Profile{ID: r.ID, Name: r.Name, PhoneNumberID: r.PhoneNumberID, PhoneDisplay: phone, SystemPrompt: r.SystemPrompt,
		AutoReply: r.AutoReply, DisclosureMode: r.DisclosureMode, Status: r.Status,
		CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt}
	_ = json.Unmarshal(r.Handoff, &p.Handoff)
	p.Handoff.OnRequest = true
	if p.Handoff.OnCriticalIntents == nil {
		p.Handoff.OnCriticalIntents = []string{}
	}
	_ = json.Unmarshal(r.DataCollection, &p.DataCollection)
	if p.DataCollection.Fields == nil {
		p.DataCollection.Fields = []DataField{}
	}
	_ = json.Unmarshal(r.AllowedActions, &p.AllowedActions)
	if p.AllowedActions == nil {
		p.AllowedActions = []string{}
	}
	_ = json.Unmarshal(r.Lookups, &p.Lookups)
	if p.Lookups == nil {
		p.Lookups = []string{}
	}
	pace := DefaultReplyPace()
	_ = json.Unmarshal(r.ReplyPace, &pace)
	p.ReplyPace = &pace
	var opts HandoffOptions
	_ = json.Unmarshal(r.HandoffOptions, &opts)
	p.HandoffOptions = &opts
	p.ReadFiles = ptr(r.ReadFiles)
	return p
}

// ListProfiles returns every AI profile.
func (s *Service) ListProfiles(ctx context.Context) ([]Profile, error) {
	rows, err := s.q.ListAIProfiles(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]Profile, len(rows))
	for i, r := range rows {
		row := db.AiProfile{ID: r.ID, Name: r.Name, PhoneNumberID: r.PhoneNumberID, SystemPrompt: r.SystemPrompt,
			AutoReply: r.AutoReply, Handoff: r.Handoff, DataCollection: r.DataCollection,
			AllowedActions: r.AllowedActions, DisclosureMode: r.DisclosureMode, Status: r.Status, Lookups: r.Lookups, ReplyPace: r.ReplyPace, HandoffOptions: r.HandoffOptions, ReadFiles: r.ReadFiles, CreatedBy: r.CreatedBy,
			CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt}
		out[i] = profileFromRow(row, deref(r.PhoneDisplay))
	}
	return out, nil
}

// GetProfile returns one profile.
func (s *Service) GetProfile(ctx context.Context, id uuid.UUID) (Profile, error) {
	r, err := s.q.GetAIProfile(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return Profile{}, ErrNotFound
	}
	if err != nil {
		return Profile{}, err
	}
	return profileFromRow(r, ""), nil
}

// ProfileForNumber returns the profile bound to a phone number (by its
// Messora id), or ErrNotFound.
func (s *Service) ProfileForNumber(ctx context.Context, phoneNumberID uuid.UUID) (Profile, error) {
	r, err := s.q.GetAIProfileForNumber(ctx, &phoneNumberID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Profile{}, ErrNotFound
	}
	if err != nil {
		return Profile{}, err
	}
	return profileFromRow(r, ""), nil
}

// ProfileForDepartment returns the AI profile of a department
// (ErrNotFound when it has none).
func (s *Service) ProfileForDepartment(ctx context.Context, departmentID uuid.UUID) (Profile, error) {
	r, err := s.q.GetAIProfileForDepartment(ctx, departmentID)
	if errors.Is(err, pgx.ErrNoRows) {
		return Profile{}, ErrNotFound
	}
	if err != nil {
		return Profile{}, err
	}
	return profileFromRow(r, ""), nil
}

// checkRefs verifies the number and automations a profile names.
func (s *Service) checkRefs(ctx context.Context, q *db.Queries, p Profile) error {
	if p.PhoneNumberID != nil {
		ok, err := q.PhoneNumberExists(ctx, *p.PhoneNumberID)
		if err != nil {
			return err
		}
		if !ok {
			return &FieldError{"phone_number_id", "Unknown phone number."}
		}
	}
	if o := p.HandoffOptions; o != nil && o.AssignTo != nil {
		_, err := q.GetAssignableUser(ctx, *o.AssignTo)
		if errors.Is(err, pgx.ErrNoRows) {
			return &FieldError{"handoff_options.assign_to", "Choose an active user who can read conversations."}
		}
		if err != nil {
			return err
		}
	}
	for _, a := range p.AllowedActions {
		if id, ok := strings.CutPrefix(a, "automation:"); ok {
			exists, err := q.AutomationExists(ctx, uuid.MustParse(id))
			if err != nil {
				return err
			}
			if !exists {
				return &FieldError{"allowed_actions", "Unknown automation " + id + "."}
			}
		}
	}
	return nil
}

// checkLookups refuses a group nobody registered, unless the profile has
// it already.
func (s *Service) checkLookups(p Profile, stored []string) error {
	known := s.LookupGroups()
	for _, g := range p.Lookups {
		if !slices.Contains(known, g) && !slices.Contains(stored, g) {
			return &FieldError{"lookups", fmt.Sprintf("Unknown lookups %q.", g)}
		}
	}
	return nil
}

func profileJSON(p Profile) (handoff, data, actions []byte) {
	handoff, _ = json.Marshal(p.Handoff)
	data, _ = json.Marshal(p.DataCollection)
	actions, _ = json.Marshal(p.AllowedActions)
	return
}

// CreateProfile stores a new profile. A number has at most one profile.
func (s *Service) CreateProfile(ctx context.Context, p Profile, actor *uuid.UUID) (Profile, error) {
	if p.DisclosureMode == "" {
		p.DisclosureMode = DiscloseFirstMessage
	}
	if p.Status == "" {
		p.Status = ProfileActive
	}
	if p.Lookups == nil {
		p.Lookups = []string{}
	}
	if p.ReplyPace == nil {
		pace := DefaultReplyPace()
		p.ReplyPace = &pace
	}
	if p.HandoffOptions == nil {
		p.HandoffOptions = &HandoffOptions{}
	}
	if p.ReadFiles == nil {
		p.ReadFiles = ptr(false)
	}
	if err := p.normalize(); err != nil {
		return Profile{}, err
	}
	if err := s.checkLookups(p, nil); err != nil {
		return Profile{}, err
	}
	lookups, _ := json.Marshal(p.Lookups)
	pace, _ := json.Marshal(p.ReplyPace)
	opts, _ := json.Marshal(p.HandoffOptions)
	var out Profile
	err := s.tx(ctx, func(q *db.Queries) error {
		// AI agents are a plan feature with a count.
		plan, err := s.plan(ctx)
		if err != nil {
			return err
		}
		if err := plan.Require(entitlements.AIAgents); err != nil {
			return err
		}
		if err := entitlements.Check(ctx, q, s.plans, entitlements.AIAgentCount, func() (int64, error) { return q.CountAIProfilesForPlan(ctx) }); err != nil {
			return err
		}
		if err := s.checkRefs(ctx, q, p); err != nil {
			return err
		}
		h, d, a := profileJSON(p)
		r, err := q.InsertAIProfile(ctx, db.InsertAIProfileParams{Name: p.Name, PhoneNumberID: p.PhoneNumberID, SystemPrompt: p.SystemPrompt,
			AutoReply: p.AutoReply, Handoff: h, DataCollection: d, AllowedActions: a,
			DisclosureMode: p.DisclosureMode, Status: p.Status, Lookups: lookups, ReplyPace: pace, HandoffOptions: opts, ReadFiles: p.ReadsFiles(), CreatedBy: actor})
		if isUnique(err) {
			return &FieldError{"phone_number_id", "This number already has an AI profile."}
		}
		if err != nil {
			return err
		}
		out = profileFromRow(r, "")
		return audit.Record(ctx, q, audit.Entry{Action: "ai.profile.create", EntityType: "ai_profile", EntityID: &r.ID,
			Changes: profileAudit(Profile{}, out)})
	})
	if err != nil {
		return out, err
	}
	return s.GetProfile(ctx, out.ID)
}

// UpdateProfile replaces a profile's configuration.
func (s *Service) UpdateProfile(ctx context.Context, id uuid.UUID, p Profile) (Profile, error) {
	cur, err := s.GetProfile(ctx, id)
	if err != nil {
		return Profile{}, err
	}
	if p.Lookups == nil {
		p.Lookups = cur.Lookups
	}
	if p.ReplyPace == nil {
		p.ReplyPace = cur.ReplyPace
	}
	if p.HandoffOptions == nil {
		p.HandoffOptions = cur.HandoffOptions
	}
	if p.HandoffOptions != nil && p.HandoffOptions.AskTeam == nil && cur.HandoffOptions != nil {
		// A client that does not know it keeps it.
		p.HandoffOptions.AskTeam = cur.HandoffOptions.AskTeam
	}
	if p.ReadFiles == nil {
		p.ReadFiles = cur.ReadFiles
	}
	if err := p.normalize(); err != nil {
		return Profile{}, err
	}
	if err := s.checkLookups(p, cur.Lookups); err != nil {
		return Profile{}, err
	}
	lookups, _ := json.Marshal(p.Lookups)
	pace, _ := json.Marshal(p.ReplyPace)
	opts, _ := json.Marshal(p.HandoffOptions)
	var out Profile
	err = s.tx(ctx, func(q *db.Queries) error {
		if err := s.checkRefs(ctx, q, p); err != nil {
			return err
		}
		h, d, a := profileJSON(p)
		r, err := q.UpdateAIProfile(ctx, db.UpdateAIProfileParams{ID: id, Name: p.Name, PhoneNumberID: p.PhoneNumberID,
			SystemPrompt: p.SystemPrompt, AutoReply: p.AutoReply, Handoff: h,
			DataCollection: d, AllowedActions: a, DisclosureMode: p.DisclosureMode, Status: p.Status, Lookups: lookups, ReplyPace: pace, HandoffOptions: opts, ReadFiles: p.ReadsFiles()})
		if isUnique(err) {
			return &FieldError{"phone_number_id", "This number already has an AI profile."}
		}
		if err != nil {
			return err
		}
		out = profileFromRow(r, "")
		return audit.Record(ctx, q, audit.Entry{Action: "ai.profile.update", EntityType: "ai_profile", EntityID: &id,
			Changes: profileAudit(cur, out)})
	})
	if err != nil {
		return out, err
	}
	return s.GetProfile(ctx, out.ID)
}

// DeleteProfile removes a profile.
func (s *Service) DeleteProfile(ctx context.Context, id uuid.UUID) error {
	cur, err := s.GetProfile(ctx, id)
	if err != nil {
		return err
	}
	return s.tx(ctx, func(q *db.Queries) error {
		if _, err := q.DeleteAIProfile(ctx, id); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "ai.profile.delete", EntityType: "ai_profile", EntityID: &id,
			Changes: map[string]any{"name": cur.Name}})
	})
}

// profileAudit lists changed settings; the prompt is summarised by length.
func profileAudit(a, b Profile) map[string]any {
	ch := map[string]any{}
	set := func(k string, x, y any) {
		xb, _ := json.Marshal(x)
		yb, _ := json.Marshal(y)
		if string(xb) != string(yb) {
			ch[k] = []any{x, y}
		}
	}
	set("name", a.Name, b.Name)
	set("phone_number_id", a.PhoneNumberID, b.PhoneNumberID)
	set("auto_reply", a.AutoReply, b.AutoReply)
	set("handoff", a.Handoff, b.Handoff)
	set("data_collection", a.DataCollection, b.DataCollection)
	set("allowed_actions", a.AllowedActions, b.AllowedActions)
	set("disclosure_mode", a.DisclosureMode, b.DisclosureMode)
	set("status", a.Status, b.Status)
	set("lookups", a.Lookups, b.Lookups)
	set("reply_pace", a.ReplyPace, b.ReplyPace)
	set("handoff_options", a.HandoffOptions, b.HandoffOptions)
	set("read_files", a.ReadsFiles(), b.ReadsFiles())
	if a.SystemPrompt != b.SystemPrompt {
		ch["system_prompt_chars"] = []any{len([]rune(a.SystemPrompt)), len([]rune(b.SystemPrompt))}
	}
	return ch
}

// TestResult is the answer of the profile test console.
type TestResult struct {
	Result
	Reply        *Reply
	Instructions string
	Lookups      []LookupUse
}

// TestProfile runs a sample conversation through a profile exactly as a
// live AI turn would (instructions, reply schema, lookups), recorded with
// purpose "test". Lookups answer with sample data and nothing is sent to
// any customer.
func (s *Service) TestProfile(ctx context.Context, id uuid.UUID, msgs []Message, lang Language) (TestResult, error) {
	return s.TestProfileWith(ctx, id, msgs, lang, nil)
}

// TestProfileWith is TestProfile with these lookup groups instead of the
// profile's own (nil = the profile's).
func (s *Service) TestProfileWith(ctx context.Context, id uuid.UUID, msgs []Message, lang Language, groups []string) (TestResult, error) {
	p, err := s.GetProfile(ctx, id)
	if err != nil {
		return TestResult{}, err
	}
	if groups != nil {
		p.Lookups = groups
	}
	st, err := s.Settings(ctx)
	if err != nil {
		return TestResult{}, err
	}
	instr := Instructions(p, st, lang)
	res, uses, err := s.GenerateWithLookups(ctx, Call{Purpose: PurposeTest, ProfileID: &p.ID, Request: Request{System: instr, Messages: msgs,
		Output: &OutputSchema{Name: ReplySchemaName, Schema: SchemaFor(p)}, MaxTokens: 2048}},
		Lookups{Groups: p.Lookups, Sample: true, Scope: LookupScope{ProfileID: p.ID, Language: lang}})
	out := TestResult{Result: res, Instructions: instr, Lookups: uses}
	if err != nil {
		return out, err
	}
	if len(res.Structured) > 0 {
		if r, err := DecodeReply(res.Structured); err == nil {
			out.Reply = &r
		}
	}
	return out, nil
}
