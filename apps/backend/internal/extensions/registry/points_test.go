package registry

import (
	"strings"
	"testing"
)

func TestContributions(t *testing.T) {
	c, err := ParseContributions([]byte(`{
		"connection": {"auth": "oauth2", "multiple": true, "address_field": "store_url", "manual": true,
			"fields": [{"key": "store_url", "type": "url", "label": "f.url"}, {"key": "consumer_key", "type": "secret", "label": "f.key"}],
			"oauth": {"flow": "wc_auth", "authorize_url": "{store_url}/wc-auth/v1/authorize", "fields": ["store_url"]}},
		"contributes": {
			"automation_triggers": [{"id": "order_status_changed", "label": "t.status",
				"params": [{"key": "status", "type": "select", "label": "p.status", "options": [{"value": "completed", "label": "o.completed"}]}],
				"variables": [{"key": "order_number", "label": "v.number"}]}],
			"automation_actions": [{"id": "add_note", "label": "a.note", "params": ["text"]}]}}`))
	if err != nil {
		t.Fatal(err)
	}
	if err := checkPoints(c); err != nil {
		t.Fatal(err)
	}
	tr, ok := c.Trigger("order_status_changed")
	if !ok || tr.Params[0].Type != "select" || tr.Variables[0].Key != "order_number" {
		t.Fatalf("trigger %+v", tr)
	}
	a, ok := c.Action("add_note")
	if !ok || a.Params[0].Key != "text" || a.Params[0].Type != "text" || a.Params[0].MaxLen() != 500 {
		t.Fatalf("shorthand param %+v", a.Params)
	}
	if _, ok := c.Action("nope"); ok {
		t.Fatal("unknown action found")
	}
	keys := strings.Join(c.localeKeys(), " ")
	// Point labels are checked with the rest of the manifest; these are the params' own.
	for _, k := range []string{"p.status", "o.completed", "v.number"} {
		if !strings.Contains(keys, k) {
			t.Errorf("locale key %s missing from %s", k, keys)
		}
	}

	broken := map[string]func(*Contributions){
		"duplicate action": func(c *Contributions) {
			c.Contributes.Actions = append(c.Contributes.Actions, c.Contributes.Actions[0])
		},
		"select no options":   func(c *Contributions) { c.Contributes.Triggers[0].Params[0].Options = nil },
		"unknown param type":  func(c *Contributions) { c.Contributes.Actions[0].Params[0].Type = "date" },
		"bad address field":   func(c *Contributions) { c.Connection.AddressField = "url" },
		"oauth without flow":  func(c *Contributions) { c.Connection.OAuth.Flow = "" },
		"oauth unknown field": func(c *Contributions) { c.Connection.OAuth.Fields = []string{"nope"} },
	}
	for name, change := range broken {
		cc := c
		cc.Contributes.Actions = append([]Point(nil), c.Contributes.Actions...)
		cc.Contributes.Actions[0].Params = append([]Param(nil), c.Contributes.Actions[0].Params...)
		cc.Contributes.Triggers = append([]Point(nil), c.Contributes.Triggers...)
		cc.Contributes.Triggers[0].Params = append([]Param(nil), c.Contributes.Triggers[0].Params...)
		conn := *c.Connection
		oauth := *conn.OAuth
		conn.OAuth = &oauth
		cc.Connection = &conn
		change(&cc)
		if checkPoints(cc) == nil {
			t.Errorf("%s accepted", name)
		}
	}
	if err := checkPoints(c); err != nil {
		t.Fatalf("the original changed: %v", err)
	}
}
