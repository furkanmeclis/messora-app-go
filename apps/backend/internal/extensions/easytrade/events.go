package easytrade

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

// Event types (§4) that do more than start an automation.
const (
	evCreated        = "customer.created"
	evAgain          = "customer.registered_again"
	evRepresentative = "customer.representative_changed"
	evConsent        = "customer.consent_changed"
	evQuotationSent  = "quotation.sent"
	evAccepted       = "quotation.accepted"
	evRejected       = "quotation.rejected"
	evSale           = "sale.created"
	evRevoked        = "connection.revoked"
)

// events are the contract's events and the trigger each one starts.
var events = map[string]string{
	evCreated:                "customer_created",
	evAgain:                  "customer_created",
	"customer.updated":       "customer_updated",
	evRepresentative:         "representative_changed",
	evConsent:                "consent_changed",
	"meeting.stage_changed":  "stage_changed",
	"meeting.result_changed": "meeting_result",
	"call.outcome_recorded":  "call_outcome",
	"appointment.created":    "appointment_created",
	"appointment.cancelled":  "appointment_cancelled",
	"appointment.upcoming":   "appointment_upcoming",
	evQuotationSent:          "quotation_sent",
	evAccepted:               "quotation_accepted",
	evRejected:               "quotation_rejected",
	evSale:                   "sale_created",
	"instalment.due":         "instalment_due",
	"task.due":               "task_due",
	evRevoked:                "",
}

// triggerWaiting starts when a sent quotation is still open after days.
const (
	triggerWaiting = "quotation_waiting"
	taskWaiting    = "quotation_waiting"
)

var waitingDays = []int{1, 3, 7}

type event struct {
	ID         string    `json:"id"`
	Type       string    `json:"type"`
	OccurredAt time.Time `json:"occurred_at"`
	Origin     string    `json:"origin"`
	Bulk       bool      `json:"bulk"`
	Data       struct {
		Customer               *customer  `json:"customer"`
		Changed                []string   `json:"changed"`
		PreviousRepresentative *person    `json:"previous_representative"`
		Stage                  *choice    `json:"stage"`
		PreviousStage          *choice    `json:"previous_stage"`
		Result                 *choice    `json:"result"`
		Outcome                *choice    `json:"outcome"`
		AppointmentAt          *time.Time `json:"appointment_at"`
		PreviousAppointmentAt  *time.Time `json:"previous_appointment_at"`
		Lead                   string     `json:"lead"`
		Quotation              *quotation `json:"quotation"`
		Sale                   *sale      `json:"sale"`
		Instalment             *struct {
			ID       string `json:"id"`
			Amount   amount `json:"amount"`
			Currency string `json:"currency"`
			DueOn    string `json:"due_on"`
		} `json:"instalment"`
		Timing string `json:"timing"`
		Task   *struct {
			ID       string          `json:"id"`
			Title    string          `json:"title"`
			DueAt    *time.Time      `json:"due_at"`
			Assignee json.RawMessage `json:"assignee"`
		} `json:"task"`
	} `json:"data"`
}

// UnmarshalJSON reads a choice as {value,label} or as the bare value.
func (c *choice) UnmarshalJSON(b []byte) error {
	var s string
	if json.Unmarshal(b, &s) == nil {
		*c = choice{Value: s}
		return nil
	}
	type obj choice
	return json.Unmarshal(b, (*obj)(c))
}

// quiet events change the copy and start nothing: what Messora itself did
// (origin messora) and bulk imports.
func (e event) quiet() bool { return e.Bulk || e.Origin == "messora" }

// stamp is the customer's updated_at that was last seen, so a late event
// never puts an older state over a newer one.
type stamp struct {
	UpdatedAt time.Time `json:"updated_at"`
}

const recordCustomer = "customer"

// Process implements sdk.Runtime.
func (r *Runtime) Process(ctx context.Context, c *sdk.Conn, h sdk.Host, d sdk.Delivery) error {
	var e event
	if err := json.Unmarshal(d.Payload, &e); err != nil {
		return sdk.Errorf(sdk.CodeInvalid, true, "the event cannot be read")
	}
	if e.Type == evRevoked {
		return h.Revoked(ctx)
	}
	cust := e.Data.Customer
	if cust == nil || cust.ID == "" {
		return sdk.Errorf(sdk.CodeInvalid, true, "the event names no customer")
	}
	contact, created, err := r.contactOf(ctx, c, h, *cust, !e.quiet())
	if err != nil || contact == uuid.Nil {
		return err
	}
	if err := r.copyEvent(ctx, c, h, contact, e); err != nil {
		return err
	}
	if cust.Marketing == "denied" && c.Settings.Bool(settingOptOut) && (e.Type == evConsent || created) {
		if err := h.OptOut(ctx, contact, "EasyTrade CRM"); err != nil {
			return err
		}
	}
	if e.quiet() {
		return nil
	}
	data := e.values(c.Workspace.Location)
	if err := h.Emit(ctx, sdk.Event{Event: events[e.Type], Key: e.ID, ContactID: contact, Data: data}); err != nil {
		return err
	}
	if e.Type != evQuotationSent || e.Data.Quotation == nil {
		return nil
	}
	for _, days := range waitingDays {
		if err := h.Schedule(ctx, taskWaiting, map[string]string{"customer_id": cust.ID, "contact_id": contact.String(),
			"quotation_id": e.Data.Quotation.ID, "days": strconv.Itoa(days)}, time.Duration(days)*24*time.Hour); err != nil {
			return err
		}
	}
	return nil
}

// contactOf is the contact of a customer: the linked one, the one the CRM
// names, the one with the phone number, else a new one (create, and the
// setting). A customer whose number changed is another contact.
func (r *Runtime) contactOf(ctx context.Context, c *sdk.Conn, h sdk.Host, cust customer, create bool) (id uuid.UUID, created bool, err error) {
	same := func(id uuid.UUID) (bool, error) {
		if id == uuid.Nil {
			return false, nil
		}
		got, err := h.ReadContact(ctx, id)
		if sdk.CodeOf(err) == sdk.CodeInvalid {
			return false, nil // deleted, or not a contact of this workspace
		}
		return err == nil && (cust.Phone == "" || got.Phone == cust.Phone), err
	}
	if id, err = h.LinkedTo(ctx, cust.ID); err != nil {
		return uuid.Nil, false, err
	}
	if ok, err := same(id); err != nil || ok {
		return id, false, err
	}
	if named, perr := uuid.Parse(cust.MessoraContactID); perr == nil {
		if ok, err := same(named); err != nil || ok {
			return named, false, err
		}
	}
	if cust.Phone == "" {
		return uuid.Nil, false, nil // no number Messora could write to (§3)
	}
	in := sdk.ContactInput{Phone: cust.Phone, Name: cust.Name, Email: cust.Email}
	if id, err = h.FindContact(ctx, in); err != nil || id != uuid.Nil {
		return id, false, err
	}
	if !create || !c.Settings.Bool(settingCreate) {
		return uuid.Nil, false, nil
	}
	id, created, err = h.Contact(ctx, in)
	return id, created, err
}

// copyEvent brings the stored copy, the contact's fields and the link in
// the CRM up to date with an event.
func (r *Runtime) copyEvent(ctx context.Context, c *sdk.Conn, h sdk.Host, contact uuid.UUID, e event) error {
	cust := *e.Data.Customer
	old, _, err := h.Linked(ctx, contact)
	if err != nil {
		return err
	}
	if old.ID != "" && old.ID != cust.ID && cust.MessoraContactID != contact.String() {
		// Another customer with the same number: the CRM's matching rule
		// decides whose card the contact shows.
		if !e.Bulk {
			if err := r.RefreshContact(ctx, c, h, contact); err != nil && !retry(err) {
				return err
			}
		}
		return nil
	}
	if newer, err := r.newer(ctx, h, cust); err != nil || !newer {
		return err
	}
	card := map[string]sdk.CardValue{}
	if old.ID == cust.ID && old.Card != nil {
		card = old.Card
	}
	cust.fill(card)
	switch q := e.Data.Quotation; {
	case e.Type == evQuotationSent && q != nil:
		sent := *q
		if sent.SentAt == nil {
			sent.SentAt = &e.OccurredAt
		}
		put(card, cardQuotation, sent.card())
	case (e.Type == evAccepted || e.Type == evRejected) && q != nil && card[cardQuotation].Label == q.Number:
		delete(card, cardQuotation)
	case e.Type == evSale && e.Data.Sale != nil:
		s := *e.Data.Sale
		if s.At == nil {
			s.At = &e.OccurredAt
		}
		put(card, cardSale, s.card())
	}
	rec := cust.record(card, old.ID == cust.ID && old.Ambiguous)
	rec.Reassign = e.Type == evRepresentative && !e.quiet()
	if err := h.Link(ctx, contact, rec); err != nil {
		return err
	}
	if err := copyFields(ctx, c, h, contact, cust); err != nil {
		return err
	}
	if cust.MessoraContactID == "" && !e.Bulk && !rec.Ambiguous {
		linkBack(ctx, c, cust.ID, contact)
	}
	return nil
}

// newer reports whether cust is at least as new as what was last seen, and
// remembers it.
func (r *Runtime) newer(ctx context.Context, h sdk.Host, cust customer) (bool, error) {
	if cust.UpdatedAt == nil {
		return true, nil
	}
	var seen stamp
	if ok, err := h.Record(ctx, recordCustomer, cust.ID, &seen); err != nil || (ok && seen.UpdatedAt.After(*cust.UpdatedAt)) {
		return false, err
	}
	return true, h.SetRecord(ctx, recordCustomer, cust.ID, stamp{UpdatedAt: *cust.UpdatedAt})
}

// copyFields copies the customer's name, address and mapped fields to the
// contact (setting update_contacts).
func copyFields(ctx context.Context, c *sdk.Conn, h sdk.Host, contact uuid.UUID, cust customer) error {
	if !c.Settings.Bool(settingUpdate) {
		return nil
	}
	up := sdk.ContactUpdate{Name: cust.Name, Email: cust.Email, Fields: map[string]string{}}
	values := cust.fields(c.Workspace.Location)
	for from, to := range c.Settings.Mapping(settingMapping) {
		if v, ok := values[from]; ok {
			up.Fields[to] = v
		}
	}
	return h.UpdateContact(ctx, contact, up)
}

// linkBack tells the CRM which contact a customer is (§2). It is a help for
// the next look-up only: a failure is left to the next event.
func linkBack(ctx context.Context, c *sdk.Conn, customerID string, contact uuid.UUID) {
	if cl, err := api(c); err == nil {
		_ = cl.do(ctx, http.MethodPut, customerPath(customerID, "/link"), map[string]string{"messora_contact_id": contact.String()}, contact, nil)
	}
}

func retry(err error) bool {
	switch sdk.CodeOf(err) {
	case sdk.CodeUnreachable, sdk.CodeRemote, sdk.CodeRateLimited:
		return true
	}
	return false
}

// values are the trigger's variables, those its options are compared with
// among them.
func (e event) values(loc *time.Location) map[string]string {
	d := e.Data.Customer.data()
	set := func(name string, c *choice) {
		if c != nil {
			d[name], d[name+"_label"] = c.value(), c.label()
		}
	}
	switch e.Type {
	case evCreated:
		d["kind"], d["source"] = "new", e.Data.Customer.Source
	case evAgain:
		d["kind"], d["source"] = "again", e.Data.Customer.Source
	case evRepresentative:
		if p := e.Data.PreviousRepresentative; p != nil {
			d["previous_representative"] = p.Name
		}
	case evConsent:
		d["marketing"] = e.Data.Customer.Marketing
	}
	set("stage", e.Data.Stage)
	set("previous_stage", e.Data.PreviousStage)
	set("result", e.Data.Result)
	set("outcome", e.Data.Outcome)
	if e.Data.AppointmentAt != nil {
		moment(d, "appointment", e.Data.AppointmentAt, loc)
	} else if e.Data.PreviousAppointmentAt != nil {
		moment(d, "appointment", e.Data.PreviousAppointmentAt, loc)
	}
	if e.Data.Lead != "" {
		d["lead"] = e.Data.Lead
	}
	if q := e.Data.Quotation; q != nil {
		q.values(d)
	}
	if s := e.Data.Sale; s != nil {
		d["sale_id"], d["sale_total"] = s.ID, s.Total.text(s.Currency)
	}
	if i := e.Data.Instalment; i != nil {
		d["instalment_id"], d["instalment_amount"], d["timing"] = i.ID, i.Amount.text(i.Currency), e.Data.Timing
		d["due_on"] = i.DueOn
		if t, err := time.Parse(time.DateOnly, i.DueOn); err == nil {
			d["due_on"] = t.Format(dateLayout)
		}
	}
	if t := e.Data.Task; t != nil {
		d["task_id"], d["task_title"], d["task_due"] = t.ID, t.Title, dateTime(t.DueAt, loc)
	}
	return d
}

func (q quotation) values(d map[string]string) {
	d["quotation_id"], d["quotation_number"], d["quotation_total"] = q.ID, q.Number, q.Total.text(q.Currency)
}

// Task implements sdk.Runtime: a quotation that is still the open one after
// some days starts quotation_waiting. The CRM is asked, never the copy.
func (r *Runtime) Task(ctx context.Context, c *sdk.Conn, h sdk.Host, name string, data map[string]string) error {
	contact, err := uuid.Parse(data["contact_id"])
	if name != taskWaiting || err != nil {
		return nil
	}
	cl, err := api(c)
	if err != nil {
		return err
	}
	cust, err := cl.customer(ctx, data["customer_id"])
	var refused *apiError
	if errors.As(err, &refused) {
		return nil // deleted, or no longer visible
	}
	if err != nil {
		return err
	}
	q := cust.OpenQuotation
	if q == nil || q.ID != data["quotation_id"] {
		return nil
	}
	d := cust.data()
	q.values(d)
	d["days"] = data["days"]
	return h.Emit(ctx, sdk.Event{Event: triggerWaiting, Key: "waiting:" + q.ID + ":" + data["days"], ContactID: contact, Data: d})
}
