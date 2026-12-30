package easytrade

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

// Settings (extension.yaml).
const (
	settingCreate  = "create_contacts"
	settingUpdate  = "update_contacts"
	settingOptOut  = "sync_opt_out"
	settingMapping = "field_mapping"
)

// customer reads a customer's card. The contract answers the object itself;
// one wrapped as {customer} is read too.
func (c *client) customer(ctx context.Context, id string) (customer, error) {
	var raw json.RawMessage
	if err := c.get(ctx, customerPath(id, ""), &raw); err != nil {
		return customer{}, err
	}
	var out customer
	err := json.Unmarshal(raw, &out)
	if err == nil && out.ID == "" {
		var wrapped struct {
			Customer customer `json:"customer"`
		}
		err = json.Unmarshal(raw, &wrapped)
		out = wrapped.Customer
	}
	if err != nil || out.ID == "" {
		return customer{}, sdk.Errorf(sdk.CodeRemote, true, "the CRM's customer cannot be read")
	}
	return out, nil
}

func (c *client) lookup(ctx context.Context, by map[string]string) (*customer, bool, error) {
	var out struct {
		Customer  *customer `json:"customer"`
		Ambiguous bool      `json:"ambiguous"`
	}
	err := c.do(ctx, http.MethodPost, "/customers/lookup", by, uuid.New(), &out)
	var refused *apiError
	if errors.As(err, &refused) && refused.status == http.StatusNotFound {
		return nil, false, nil
	}
	return out.Customer, out.Ambiguous, err
}

// find asks the CRM for a contact's customer: by the link, then by phone.
func (c *client) find(ctx context.Context, contact sdk.Contact) (*customer, bool, error) {
	got, ambiguous, err := c.lookup(ctx, map[string]string{"messora_contact_id": contact.ID.String()})
	if err != nil || got != nil || contact.Phone == "" {
		return got, ambiguous, err
	}
	return c.lookup(ctx, map[string]string{"phone": contact.Phone})
}

// RefreshContact implements sdk.Refresher.
func (r *Runtime) RefreshContact(ctx context.Context, c *sdk.Conn, h sdk.Host, id uuid.UUID) error {
	cl, err := api(c)
	if err != nil {
		return err
	}
	contact, err := h.ReadContact(ctx, id)
	if err != nil {
		return err
	}
	found, ambiguous, err := cl.find(ctx, contact)
	if err != nil {
		return plain(err)
	}
	if found == nil {
		return h.Link(ctx, id, sdk.ContactRecord{})
	}
	return r.store(ctx, c, h, cl, id, found.ID, ambiguous)
}

// store reads a customer's card and stores the copy.
func (r *Runtime) store(ctx context.Context, c *sdk.Conn, h sdk.Host, cl *client, contact uuid.UUID, customerID string, ambiguous bool) error {
	cust, err := cl.customer(ctx, customerID)
	if err != nil {
		return plain(err)
	}
	if _, err := r.newer(ctx, h, cust); err != nil {
		return err
	}
	if err := h.Link(ctx, contact, cust.record(cust.full(), ambiguous)); err != nil {
		return err
	}
	if cust.MessoraContactID == "" && !ambiguous {
		linkBack(ctx, c, cust.ID, contact)
	}
	return copyFields(ctx, c, h, contact, cust)
}

// RefreshLists implements sdk.Refresher.
func (*Runtime) RefreshLists(ctx context.Context, c *sdk.Conn, h sdk.Host) error {
	cl, err := api(c)
	if err != nil {
		return err
	}
	type item struct {
		Value    string `json:"value"`
		Label    string `json:"label"`
		Email    string `json:"email"`
		Writable *bool  `json:"writable"`
	}
	var m struct {
		Stages          []item `json:"stages"`
		Results         []item `json:"meeting_results"`
		Outcomes        []item `json:"call_outcomes"`
		Statuses        []item `json:"statuses"`
		Representatives []item `json:"representatives"`
		Sectors         []item `json:"sectors"`
	}
	if err := cl.get(ctx, "/meta", &m); err != nil {
		return plain(err)
	}
	writable := []item{}
	for _, i := range m.Results {
		if i.Writable == nil || *i.Writable {
			writable = append(writable, i)
		}
	}
	for source, items := range map[string][]item{"stages": m.Stages, "meeting_results": m.Results, "writable_results": writable,
		"call_outcomes": m.Outcomes, "statuses": m.Statuses, "representatives": m.Representatives, "sectors": m.Sectors} {
		options := []sdk.Option{}
		for _, i := range items {
			if i.Value == "" {
				continue
			}
			if i.Label == "" {
				i.Label = i.Value
			}
			options = append(options, sdk.Option{Value: i.Value, Label: i.Label})
		}
		if err := h.SetOptions(ctx, source, options); err != nil {
			return err
		}
	}
	people := make([]sdk.Person, 0, len(m.Representatives))
	for _, i := range m.Representatives {
		people = append(people, sdk.Person{ID: i.Value, Name: i.Label, Email: i.Email})
	}
	return h.SetPeople(ctx, people)
}

// errNoCustomer fails a step about a contact the CRM does not have.
var errNoCustomer = sdk.Errorf(sdk.CodeInvalid, true, "the contact is not a customer in the CRM; add the step \"find or create customer\" before this one")

// target is the customer an action is about: the one whose event started
// the run, the linked one, else the CRM's answer.
func target(ctx context.Context, cl *client, h sdk.Host, a sdk.Action) (id string, ambiguous bool, err error) {
	linked, ok, err := h.Linked(ctx, a.ContactID)
	if err != nil {
		return "", false, err
	}
	if id := a.Event["customer_id"]; id != "" {
		return id, ok && linked.ID == id && linked.Ambiguous, nil
	}
	if ok && linked.ID != "" {
		return linked.ID, linked.Ambiguous, nil
	}
	contact, err := h.ReadContact(ctx, a.ContactID)
	if err != nil {
		return "", false, err
	}
	found, ambiguous, err := cl.find(ctx, contact)
	if err != nil || found == nil {
		return "", false, err
	}
	return found.ID, ambiguous, nil
}

// Action implements sdk.Runtime (§2).
func (r *Runtime) Action(ctx context.Context, c *sdk.Conn, h sdk.Host, a sdk.Action) (map[string]any, error) {
	p := map[string]string{}
	for k, v := range a.Params {
		if v = strings.TrimSpace(v); v != "" {
			p[k] = v
		}
	}
	if a.ID == "opt_out" {
		if err := h.OptOut(ctx, a.ContactID, "EasyTrade CRM"); err != nil {
			return nil, err
		}
	}
	cl, err := api(c)
	if err != nil {
		return nil, err
	}
	if a.ID == "find_or_create_customer" {
		res, err := r.findOrCreate(ctx, c, h, cl, a, p)
		return res, plain(err)
	}
	id, ambiguous, err := target(ctx, cl, h, a)
	if err != nil {
		return nil, plain(err)
	}
	if id == "" {
		if a.ID == "opt_out" {
			return map[string]any{"customer": false}, nil // not a customer there: nothing to mark
		}
		return nil, errNoCustomer
	}
	method, path, body, err := request(a.ID, p, c.Workspace.Location, r.now())
	if err != nil {
		return nil, err
	}
	var out map[string]any
	if err := cl.do(ctx, method, customerPath(id, path), body, a.Key, &out); err != nil {
		var refused *apiError
		if errors.As(err, &refused) && refused.code == codeAmbiguous {
			return nil, sdk.Errorf(sdk.CodeInvalid, true, "several customers in the CRM have this phone number; only notes and tasks can be written (%s)", refused.code)
		}
		return nil, plain(err)
	}
	// The card shows the change; when it cannot be read now, the next view
	// reads it.
	_ = r.store(ctx, c, h, cl, a.ContactID, id, ambiguous)
	return map[string]any{"customer_id": id}, nil
}

// request is the call of an action.
func request(action string, p map[string]string, loc *time.Location, now time.Time) (method, path string, body any, err error) {
	at := func(m map[string]any, key string) error {
		if p[key] == "" {
			return nil
		}
		t, ok := parseTime(p[key], loc)
		if !ok {
			return sdk.Errorf(sdk.CodeInvalid, true, "the date cannot be read; write it as 31.12.2026 14:30")
		}
		m[key] = t.UTC().Format(time.RFC3339)
		return nil
	}
	pick := func(m map[string]any, keys ...string) map[string]any {
		for _, k := range keys {
			if p[k] != "" {
				m[k] = p[k]
			}
		}
		return m
	}
	m := map[string]any{}
	switch action {
	case "add_note":
		if p["text"] == "" {
			return "", "", nil, sdk.Errorf(sdk.CodeInvalid, true, "the note is empty")
		}
		return http.MethodPost, "/notes", pick(m, "text"), nil
	case "create_task":
		if p["title"] == "" {
			return "", "", nil, sdk.Errorf(sdk.CodeInvalid, true, "the task has no title")
		}
		pick(m, "title", "description", "assignee_id")
		if err := at(m, "due_at"); err != nil {
			return "", "", nil, err
		}
		return http.MethodPost, "/tasks", m, nil
	case "opt_out":
		return http.MethodPut, "/messaging-consent", map[string]any{"marketing": "denied", "at": now.UTC().Format(time.RFC3339)}, nil
	case "update_info":
		method, path, m = http.MethodPatch, "", pick(m, "name", "email", "sector")
	case "change_status":
		method, path, m = http.MethodPatch, "", pick(m, "status")
	case "change_stage":
		method, path, m = http.MethodPost, "/meetings", pick(m, "stage", "note")
		if m["stage"] == nil {
			m = nil
		}
	case "add_meeting":
		pick(m, "note", "result", "call_outcome")
		if err := errors.Join(at(m, "appointment_at"), at(m, "follow_up_at")); err != nil {
			return "", "", nil, sdk.Errorf(sdk.CodeInvalid, true, "the date cannot be read; write it as 31.12.2026 14:30")
		}
		method, path = http.MethodPost, "/meetings"
	case "request_transfer":
		method, path, m = http.MethodPost, "/transfer-requests", pick(m, "representative_id", "reason")
		if m["representative_id"] == nil {
			m = nil
		}
	default:
		return "", "", nil, sdk.Errorf(sdk.CodeInvalid, true, "unknown action %s", strconv.Quote(action))
	}
	if len(m) == 0 {
		return "", "", nil, sdk.Errorf(sdk.CodeInvalid, true, "nothing to write: every field is empty")
	}
	return method, path, m, nil
}

// findOrCreate is POST /customers: an existing customer is only linked, and
// gets the note as a note.
func (r *Runtime) findOrCreate(ctx context.Context, c *sdk.Conn, h sdk.Host, cl *client, a sdk.Action, p map[string]string) (map[string]any, error) {
	contact, err := h.ReadContact(ctx, a.ContactID)
	if err != nil {
		return nil, err
	}
	if contact.Phone == "" {
		return nil, sdk.Errorf(sdk.CodeInvalid, true, "the contact has no phone number")
	}
	body := map[string]string{"phone": contact.Phone, "source": "messora", "messora_contact_id": contact.ID.String(), "name": contact.Name}
	if contact.Email != "" {
		body["email"] = contact.Email
	}
	for _, k := range []string{"name", "email", "company", "note"} {
		if p[k] != "" {
			body[k] = p[k]
		}
	}
	if body["name"] == "" {
		body["name"] = contact.Phone
	}
	var out struct {
		Customer  *customer `json:"customer"`
		Created   bool      `json:"created"`
		Ambiguous bool      `json:"ambiguous"`
	}
	err = cl.do(ctx, http.MethodPost, "/customers", body, a.Key, &out)
	var refused *apiError
	if errors.As(err, &refused) && refused.code == codeEmailInUse && body["email"] != "" {
		// The address belongs to somebody else there: the customer is
		// created without it.
		delete(body, "email")
		err = cl.do(ctx, http.MethodPost, "/customers", body, a.Key, &out)
	}
	if err != nil {
		return nil, err
	}
	if out.Customer == nil || out.Customer.ID == "" {
		return nil, sdk.Errorf(sdk.CodeRemote, true, "the CRM answered without the customer")
	}
	if !out.Created && body["note"] != "" {
		if err := cl.do(ctx, http.MethodPost, customerPath(out.Customer.ID, "/notes"), map[string]string{"text": body["note"]}, a.Key, nil); err != nil {
			return nil, err
		}
	}
	if err := r.store(ctx, c, h, cl, a.ContactID, out.Customer.ID, out.Ambiguous); err != nil {
		// The customer exists; the copy at hand is enough for the next step.
		if err := h.Link(ctx, a.ContactID, out.Customer.record(out.Customer.full(), out.Ambiguous)); err != nil {
			return nil, err
		}
	}
	return map[string]any{"customer_id": out.Customer.ID, "created": out.Created}, nil
}
