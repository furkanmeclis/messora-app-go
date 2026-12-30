package easytrade

import (
	"encoding/json"
	"strconv"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/extensions/sdk"
)

// choice is a value of the CRM with its text.
type choice struct {
	Value string `json:"value"`
	Label string `json:"label"`
}

func (c *choice) value() string {
	if c == nil {
		return ""
	}
	return c.Value
}

func (c *choice) label() string {
	if c == nil {
		return ""
	}
	if c.Label == "" {
		return c.Value
	}
	return c.Label
}

type person struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Email string `json:"email"`
}

// amount is a sum of money, written as a number or as a string.
type amount string

func (a *amount) UnmarshalJSON(b []byte) error {
	s := strings.Trim(string(b), `"`)
	if s == "null" {
		s = ""
	}
	if s != "" {
		if _, err := strconv.ParseFloat(s, 64); err != nil {
			return err
		}
	}
	*a = amount(s)
	return nil
}

// text is the sum with its currency, as in "12500.00 TRY".
func (a amount) text(currency string) string {
	if a == "" {
		return ""
	}
	return strings.TrimSpace(string(a) + " " + currency)
}

type note struct {
	Text string     `json:"text"`
	At   *time.Time `json:"at"`
}

type quotation struct {
	ID       string     `json:"id"`
	Number   string     `json:"number"`
	Total    amount     `json:"total"`
	Currency string     `json:"currency"`
	SentAt   *time.Time `json:"sent_at"`
}

type sale struct {
	ID       string     `json:"id"`
	Total    amount     `json:"total"`
	Currency string     `json:"currency"`
	At       *time.Time `json:"at"`
}

// customer is the contract's customer object (§3); the card's own fields
// are set only by GET /customers/{id}.
type customer struct {
	ID               string     `json:"id"`
	Name             string     `json:"name"`
	Phone            string     `json:"phone"`
	Email            string     `json:"email"`
	Status           *choice    `json:"status"`
	Source           string     `json:"source"`
	Sector           string     `json:"sector"`
	Representative   *person    `json:"representative"`
	Stage            *choice    `json:"stage"`
	LastCallOutcome  *choice    `json:"last_call_outcome"`
	NextAppointment  *time.Time `json:"next_appointment_at"`
	Marketing        string     `json:"marketing"`
	MessoraContactID string     `json:"messora_contact_id"`
	URL              string     `json:"url"`
	UpdatedAt        *time.Time `json:"updated_at"`

	LastNote      *note      `json:"last_note"`
	OpenQuotation *quotation `json:"open_quotation"`
	LastSale      *sale      `json:"last_sale"`
	OpenTasks     *int       `json:"open_tasks"`
}

// flexText reads a text field that some versions send as {value,label}.
type flexText string

func (f *flexText) UnmarshalJSON(b []byte) error {
	var s string
	if json.Unmarshal(b, &s) == nil {
		*f = flexText(s)
		return nil
	}
	var c choice
	if err := json.Unmarshal(b, &c); err != nil {
		return err
	}
	*f = flexText(c.label())
	return nil
}

// UnmarshalJSON reads source and sector as a text or a {value,label}.
func (c *customer) UnmarshalJSON(b []byte) error {
	type plain customer
	x := struct {
		*plain
		Source flexText `json:"source"`
		Sector flexText `json:"sector"`
	}{plain: (*plain)(c)}
	if err := json.Unmarshal(b, &x); err != nil {
		return err
	}
	c.Source, c.Sector = string(x.Source), string(x.Sector)
	return nil
}

func (c customer) firstName() string {
	first, _, _ := strings.Cut(strings.TrimSpace(c.Name), " ")
	return first
}

func (c customer) representative() person {
	if c.Representative == nil {
		return person{}
	}
	return *c.Representative
}

// Fields of the contact card (extension.yaml, contact_cards).
const (
	cardRepresentative = "representative"
	cardStage          = "stage"
	cardStatus         = "status"
	cardAppointment    = "next_appointment"
	cardNote           = "last_note"
	cardQuotation      = "open_quotation"
	cardSale           = "last_sale"
	cardTasks          = "open_tasks"
)

func put(card map[string]sdk.CardValue, key string, v sdk.CardValue) {
	if v.Value == "" && v.At == nil {
		delete(card, key)
		return
	}
	card[key] = v
}

// fill writes the customer's common fields into card.
func (c customer) fill(card map[string]sdk.CardValue) {
	put(card, cardRepresentative, sdk.CardValue{Value: c.representative().Name})
	put(card, cardStage, sdk.CardValue{Value: c.Stage.value(), Label: c.Stage.label()})
	put(card, cardStatus, sdk.CardValue{Value: c.Status.value(), Label: c.Status.label()})
	put(card, cardAppointment, sdk.CardValue{At: c.NextAppointment})
}

func (q quotation) card() sdk.CardValue {
	return sdk.CardValue{Value: string(q.Total), Currency: q.Currency, Label: q.Number, At: q.SentAt}
}

func (s sale) card() sdk.CardValue {
	return sdk.CardValue{Value: string(s.Total), Currency: s.Currency, At: s.At}
}

// full is the card of GET /customers/{id}.
func (c customer) full() map[string]sdk.CardValue {
	card := map[string]sdk.CardValue{}
	c.fill(card)
	if n := c.LastNote; n != nil {
		put(card, cardNote, sdk.CardValue{Value: n.Text, At: n.At})
	}
	if q := c.OpenQuotation; q != nil {
		put(card, cardQuotation, q.card())
	}
	if s := c.LastSale; s != nil {
		put(card, cardSale, s.card())
	}
	if c.OpenTasks != nil {
		put(card, cardTasks, sdk.CardValue{Value: strconv.Itoa(*c.OpenTasks)})
	}
	return card
}

func (c customer) record(card map[string]sdk.CardValue, ambiguous bool) sdk.ContactRecord {
	return sdk.ContactRecord{ID: c.ID, URL: c.URL, PersonID: c.representative().ID, Ambiguous: ambiguous, Card: card}
}

// fields are the values the setting field_mapping can copy to a contact.
func (c customer) fields(loc *time.Location) map[string]string {
	return map[string]string{
		"customer_id":       c.ID,
		"representative":    c.representative().Name,
		"stage":             c.Stage.label(),
		"status":            c.Status.label(),
		"sector":            c.Sector,
		"source":            c.Source,
		"last_call_outcome": c.LastCallOutcome.label(),
		"next_appointment":  dateTime(c.NextAppointment, loc),
		"url":               c.URL,
	}
}

// data are the values every trigger has.
func (c customer) data() map[string]string {
	return map[string]string{
		"customer_id":    c.ID,
		"customer_name":  c.Name,
		"first_name":     c.firstName(),
		"representative": c.representative().Name,
		"stage":          c.Stage.value(),
		"stage_label":    c.Stage.label(),
		"status":         c.Status.value(),
		"status_label":   c.Status.label(),
		"customer_url":   c.URL,
	}
}

const (
	dateLayout = "02.01.2006"
	timeLayout = "15:04"
)

func dateTime(t *time.Time, loc *time.Location) string {
	if t == nil {
		return ""
	}
	return t.In(loc).Format(dateLayout + " " + timeLayout)
}

// moment writes a time as <name>, <name>_date and <name>_time.
func moment(d map[string]string, name string, t *time.Time, loc *time.Location) {
	d[name] = dateTime(t, loc)
	if t != nil {
		d[name+"_date"], d[name+"_time"] = t.In(loc).Format(dateLayout), t.In(loc).Format(timeLayout)
	}
}

// parseTime reads a time a person or an automation wrote, in the
// workspace's time zone when it names none.
func parseTime(s string, loc *time.Location) (time.Time, bool) {
	s = strings.TrimSpace(s)
	if t, err := time.Parse(time.RFC3339, s); err == nil {
		return t, true
	}
	for _, l := range []string{"2006-01-02T15:04", "2006-01-02 15:04", "02.01.2006 15:04", "2.1.2006 15:04", "02/01/2006 15:04"} {
		if t, err := time.ParseInLocation(l, s, loc); err == nil {
			return t, true
		}
	}
	for _, l := range []string{"2006-01-02", "02.01.2006", "2.1.2006", "02/01/2006"} {
		if t, err := time.ParseInLocation(l, s, loc); err == nil {
			return t.Add(9 * time.Hour), true
		}
	}
	return time.Time{}, false
}
