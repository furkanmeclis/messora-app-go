package assistant

import (
	"context"
	"encoding/json"
	"slices"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/apiguard"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Record names a record a call waiting for approval points at, so the card
// says "Ayşe Yılmaz" beside an id.
type Record struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// maxRecords bounds the lookups behind one approval card.
const maxRecords = 10

// recordReader reads a record's name with a tool of the catalogue: by id
// (Arg), or from a list.
type recordReader struct {
	Tool, Arg string
	// Names are the fields to call it by, the first that is not empty; Also
	// is told in brackets (two contacts may share a name).
	Names []string
	Also  string
	// Whole keeps a text as it is: the member decides on every word of it.
	Whole bool
}

// recordReaders are keyed by the argument that holds the id, without its
// "id" ending and case ("contactId" and "contact_id" are both "contact").
var recordReaders = map[string]recordReader{
	"contact":           {"get_contact", "contactId", []string{"name", "profile_name", "phone"}, "phone", false},
	"conversation":      {"get_conversation", "conversationId", []string{"contact.name", "contact.profile_name", "contact.phone"}, "contact.phone", false},
	"campaign":          {"get_campaign", "campaignId", []string{"name"}, "", false},
	"group":             {"list_groups", "", []string{"name"}, "", false},
	"segment":           {"get_segment", "segmentId", []string{"name"}, "", false},
	"tag":               {"list_tags", "", []string{"name"}, "", false},
	"quickreply":        {"list_quick_replies", "", []string{"title", "shortcut"}, "", false},
	"template":          {"get_template", "templateId", []string{"name"}, "", false},
	"draft":             {"get_template_draft", "draftId", []string{"name"}, "", false},
	"offer":             {"get_offer", "offerId", []string{"title"}, "", false},
	"label":             {"list_campaign_labels", "", []string{"name"}, "", false},
	"automation":        {"get_automation", "automationId", []string{"name"}, "", false},
	"endpoint":          {"get_webhook_endpoint", "endpointId", []string{"url"}, "", false},
	"profile":           {"get_ai_profile", "profileId", []string{"name"}, "", false},
	"aiprofile":         {"get_ai_profile", "profileId", []string{"name"}, "", false},
	"department":        {"get_department", "departmentId", []string{"name"}, "", false},
	"replydepartment":   {"get_department", "departmentId", []string{"name"}, "", false},
	"phonenumber":       {"list_phone_numbers", "", []string{"display_phone_number", "verified_name"}, "", false},
	"mediaasset":        {"get_media_asset", "assetId", []string{"name"}, "", false},
	"imageasset":        {"get_media_asset", "assetId", []string{"name"}, "", false},
	"ticket":            {"get_ticket", "ticketId", []string{"subject"}, "", false},
	"asset":             {"get_media_asset", "assetId", []string{"name"}, "", false},
	"account":           {"list_whatsapp_accounts", "", []string{"name"}, "", false},
	"approval":          {"get_approval_request", "approvalId", []string{"summary"}, "", false},
	"campaignlabel":     {"list_campaign_labels", "", []string{"name"}, "", false},
	"templatetag":       {"list_template_tags", "", []string{"name"}, "", false},
	"source":            {"get_knowledge_source", "sourceId", []string{"name"}, "", false},
	"document":          {"get_knowledge_document", "documentId", []string{"title"}, "", false},
	"question":          {"list_unanswered_questions", "", []string{"question"}, "", false},
	"store":             {"get_store", "storeId", []string{"name"}, "", false},
	"aidraft":           {"list_conversation_ai_drafts", "", []string{"body"}, "", true},
	"colleague":         {"find_colleagues", "", []string{"name"}, "role_name", false},
	"colleaguequestion": {"list_colleague_questions", "", []string{"question"}, "", false},
	"routine":           {"list_routines", "", []string{"title", "kind"}, "", false},
	"supportticket":     {"get_support_ticket", "ticketId", []string{"subject"}, "", false},
}

func recordKey(arg string) string {
	k := strings.ToLower(strings.ReplaceAll(arg, "_", ""))
	return strings.TrimSuffix(strings.TrimSuffix(k, "s"), "id")
}

type recordRef struct{ key, id string }

// memberKeys are the arguments that name a member of the workspace.
var memberKeys = []string{"assignee", "user", "fromuser", "assignto"}

// recordRefs are the ids among a call's arguments, with what they name.
func recordRefs(tool *mcp.Tool, args map[string]any) []recordRef {
	var out []recordRef
	var walk func(key string, v any)
	walk = func(key string, v any) {
		switch x := v.(type) {
		case string:
			if _, err := uuid.Parse(x); err != nil || len(x) != 36 {
				return
			}
			ref := recordRef{recordKey(key), x}
			switch {
			case key == "ids": // the bulk contact operations
				ref.key = "contact"
			case ref.key == "ticket" && tool.Category == "support":
				ref.key = "supportticket"
			case ref.key == "draft" && strings.HasSuffix(tool.Name, "_ai_draft"):
				ref.key = "aidraft"
			case ref.key == "tag" && tool.Category == "templates":
				ref.key = "templatetag"
			case ref.key == "samplecontact":
				ref.key = "contact"
			}
			if !slices.Contains(out, ref) {
				out = append(out, ref)
			}
		case []any:
			for _, e := range x {
				k := key
				if tool.Name == "assign_campaign_labels" && (key == "add" || key == "remove") {
					k = "label_id"
				}
				walk(k, e)
			}
		case map[string]any:
			keys := make([]string, 0, len(x))
			for k := range x {
				keys = append(keys, k)
			}
			slices.Sort(keys)
			for _, k := range keys {
				walk(k, x[k])
			}
		}
	}
	// The operation's target first.
	for _, k := range tool.PathParams() {
		walk(k, args[k])
	}
	walk("", args)
	return out
}

// records reads the names behind a call's ids as the member, with the
// member's own read tools: what their role may not read stays an id.
func (s *Service) records(ctx context.Context, sess *session, tool *mcp.Tool, part *Part) []Record {
	var args map[string]any
	_ = json.Unmarshal(part.Args, &args)
	d := *sess.p
	d.Assistant = &principal.Assistant{ThreadID: sess.thread.ID}
	ctx = apiguard.WithDelegate(principal.With(ctx, &d), &d)
	lists := map[string][]any{}
	var out []Record
	left := maxRecords
	for _, ref := range recordRefs(tool, args) {
		if slices.Contains(memberKeys, ref.key) {
			if name := s.hooks.member(ctx, ref.id); name != "" {
				out = append(out, Record{ref.id, clip(name, maxLabelRunes)})
			}
			continue
		}
		r, ok := recordReaders[ref.key]
		read := sess.byName[r.Tool]
		if !ok || read == nil || !read.ReadOnly() {
			continue
		}
		// A record inside another one is read there.
		in := map[string]any{}
		for _, p := range read.PathParams() {
			if v, ok := args[p]; ok {
				in[p] = v
			}
		}
		var item any
		if r.Arg != "" {
			if left == 0 {
				continue
			}
			left--
			in[r.Arg] = ref.id
			item = s.read(ctx, read, in)
		} else {
			items, done := lists[r.Tool]
			if !done && left > 0 {
				left--
				items, _ = s.read(ctx, read, in).([]any)
				lists[r.Tool] = items
			}
			for _, x := range items {
				if id, _ := lookup(x, "id"); id == ref.id {
					item = x
				}
			}
		}
		if r.Whole {
			if v, _ := lookup(item, r.Names[0]); v != nil {
				if text, ok := v.(string); ok && text != "" {
					out = append(out, Record{ref.id, text})
				}
			}
			continue
		}
		for _, f := range r.Names {
			if name, _ := word(row{value: item}, f); name != "" {
				name = clip(name, maxLabelRunes)
				if also, _ := word(row{value: item}, r.Also); also != "" && also != name {
					name += " (" + also + ")"
				}
				out = append(out, Record{ref.id, name})
				break
			}
		}
	}
	return out
}

// read is the data of a read tool's answer (nil when it failed).
func (s *Service) read(ctx context.Context, tool *mcp.Tool, args map[string]any) any {
	out := s.o.Tools.Invoke(ctx, tool, args)
	if out.IsError {
		return nil
	}
	var v struct {
		Data any `json:"data"`
	}
	if json.Unmarshal([]byte(out.Text), &v) != nil {
		return nil
	}
	return v.Data
}

// memberName is the name of a member of the workspace ("" when unknown).
func (s *Service) memberName(ctx context.Context, id string) string {
	rows, err := s.q.ListUsersWithRole(ctx)
	if err != nil {
		return ""
	}
	for _, u := range rows {
		if u.ID.String() == id {
			return u.Name
		}
	}
	return ""
}
