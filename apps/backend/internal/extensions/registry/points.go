package registry

import (
	"bytes"
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
)

// Connection is a manifest's connection section (docs/EXTENSIONS.md §13):
// how a workspace connects an account of the third party. One generic flow
// serves every extension: api_key asks for Fields, oauth2 sends the member
// to the third party (OAuth's flow) and takes the credentials back at the
// single callback; Manual lets an oauth2 extension take the Fields by hand
// too (WooCommerce: the consumer key and secret).
type Connection struct {
	Auth string `json:"auth"`
	// Multiple: a workspace may connect several accounts (stores).
	Multiple bool `json:"multiple"`
	// AddressField is the field holding the account's address (a store's
	// URL): stored as the connection's external_url, one connection per
	// address.
	AddressField string  `json:"address_field"`
	Manual       bool    `json:"manual"`
	Fields       []Field `json:"fields"`
	OAuth        *OAuth  `json:"oauth"`
	Test         string  `json:"test"`
}

// Field is a connection field.
type Field struct {
	Key   string `json:"key"`
	Type  string `json:"type"` // text | url | secret | select | number
	Label string `json:"label"`
	Help  string `json:"help"`
	// Placeholder is shown in an empty field (not a locale key).
	Placeholder string `json:"placeholder"`
	Default     any    `json:"default"`
	Optional    bool   `json:"optional"`
	SelfHosted  bool   `json:"self_hosted"`
}

// OAuth is an oauth2 connection's authorization.
type OAuth struct {
	// Flow: wc_auth (WooCommerce's key approval: the store posts the keys
	// to the callback) or authorization_code (OAuth 2.0; the runtime
	// exchanges the code).
	Flow string `json:"flow"`
	// AuthorizeURL may name fields as {field}, e.g. {store_url}/wc-auth/v1/authorize.
	AuthorizeURL string `json:"authorize_url"`
	// Params are added to the authorization URL as they are.
	Params map[string]string `json:"params"`
	// Fields are asked before the member leaves for the third party.
	Fields []string `json:"fields"`
	Scopes []string `json:"scopes"`
	// ClientIDEnv names the environment variable with the client id
	// (authorization_code).
	ClientIDEnv string `json:"client_id_env"`
}

// OAuth flows.
const (
	FlowWCAuth            = "wc_auth"
	FlowAuthorizationCode = "authorization_code"
)

// Field returns the connection field key.
func (c Connection) Field(key string) (Field, bool) {
	for _, f := range c.Fields {
		if f.Key == key {
			return f, true
		}
	}
	return Field{}, false
}

// Point is an entry of a manifest's contributes (an extension point,
// docs/EXTENSIONS.md §6). Automation triggers and actions declare their
// options (Params) and, for triggers, the values the event carries
// (Variables: {{event:<key>}} in texts, event.data.<key> in conditions).
type Point struct {
	ID          string     `json:"id"`
	Label       string     `json:"label"`
	Help        string     `json:"help"`
	Params      []Param    `json:"params"`
	Variables   []Variable `json:"variables"`
	Description string     `json:"description"`
}

// Param is an option of an automation trigger or action.
type Param struct {
	Key      string   `json:"key"`
	Type     string   `json:"type"` // text | textarea | select | number | toggle
	Label    string   `json:"label"`
	Help     string   `json:"help"`
	Required bool     `json:"required"`
	Default  string   `json:"default"`
	Options  []Option `json:"options"`
	// Placeholders: the value may hold {{…}} placeholders (filled per run).
	Placeholders bool `json:"placeholders"`
	// Max is the longest value (characters; default 500).
	Max int `json:"max"`
}

// Option is a select param's choice.
type Option struct {
	Value string `json:"value"`
	Label string `json:"label"`
}

// Variable is a value an event carries.
type Variable struct {
	Key   string `json:"key"`
	Label string `json:"label"`
}

// UnmarshalJSON accepts a bare key ("stage") for a text param, the
// shorthand of a manifest written before params had types.
func (p *Param) UnmarshalJSON(b []byte) error {
	if b = bytes.TrimSpace(b); len(b) > 0 && b[0] == '"' {
		var key string
		if err := json.Unmarshal(b, &key); err != nil {
			return err
		}
		*p = Param{Key: key, Type: "text"}
		return nil
	}
	type plain Param
	var v plain
	if err := json.Unmarshal(b, &v); err != nil {
		return err
	}
	*p = Param(v)
	if p.Type == "" {
		p.Type = "text"
	}
	return nil
}

// MaxLen is the longest value of the param.
func (p Param) MaxLen() int {
	if p.Max > 0 {
		return p.Max
	}
	return 500
}

// Store says that the extension's connections are online stores that fill
// the common store model (docs/COMMERCE.md).
type Store struct {
	// Resources are what it brings in: products, orders.
	Resources []string `json:"resources"`
	// AILookups lets the AI read the store's data while it answers.
	AILookups bool `json:"ai_lookups"`
}

// PermStoresWrite is the manifest permission to fill the store model.
const PermStoresWrite = "stores.write"

// Contributions are a manifest's automation points (and the connection).
type Contributions struct {
	Permissions []string    `json:"permissions"`
	Connection  *Connection `json:"connection"`
	Contributes struct {
		Triggers []Point `json:"automation_triggers"`
		Actions  []Point `json:"automation_actions"`
		Store    *Store  `json:"store"`
	} `json:"contributes"`
}

// ParseContributions reads the automation points and the connection of a
// manifest (extension.yaml as JSON).
func ParseContributions(manifest json.RawMessage) (Contributions, error) {
	var c Contributions
	if len(manifest) == 0 {
		return c, nil
	}
	err := json.Unmarshal(manifest, &c)
	return c, err
}

// Trigger returns the trigger id.
func (c Contributions) Trigger(id string) (Point, bool) { return find(c.Contributes.Triggers, id) }

// Action returns the action id.
func (c Contributions) Action(id string) (Point, bool) { return find(c.Contributes.Actions, id) }

func find(ps []Point, id string) (Point, bool) {
	for _, p := range ps {
		if p.ID == id {
			return p, true
		}
	}
	return Point{}, false
}

var (
	pointIDRe  = regexp.MustCompile(`^[a-z][a-z0-9_]{0,39}$`)
	paramKeyRe = regexp.MustCompile(`^[a-z][a-z0-9_]{0,39}$`)
)

// checkPoints checks the automation points and the connection of a
// manifest: ids and keys are unique and well-formed, select params have
// options, an oauth2 connection names its flow.
func checkPoints(c Contributions) error {
	for _, set := range []struct {
		name string
		ps   []Point
	}{{"automation_triggers", c.Contributes.Triggers}, {"automation_actions", c.Contributes.Actions}} {
		seen := map[string]bool{}
		for _, p := range set.ps {
			if !pointIDRe.MatchString(p.ID) || seen[p.ID] {
				return fmt.Errorf("contributes.%s: id %q is not unique or not [a-z][a-z0-9_]", set.name, p.ID)
			}
			seen[p.ID] = true
			keys := map[string]bool{}
			for _, pa := range p.Params {
				if !paramKeyRe.MatchString(pa.Key) || keys[pa.Key] {
					return fmt.Errorf("contributes.%s.%s: param %q is not unique or not [a-z][a-z0-9_]", set.name, p.ID, pa.Key)
				}
				keys[pa.Key] = true
				switch pa.Type {
				case "text", "textarea", "number", "toggle":
				case "select":
					if len(pa.Options) == 0 {
						return fmt.Errorf("contributes.%s.%s: select param %q has no options", set.name, p.ID, pa.Key)
					}
				default:
					return fmt.Errorf("contributes.%s.%s: param %q has an unknown type %q", set.name, p.ID, pa.Key, pa.Type)
				}
			}
			vars := map[string]bool{}
			for _, v := range p.Variables {
				if !paramKeyRe.MatchString(v.Key) || vars[v.Key] {
					return fmt.Errorf("contributes.%s.%s: variable %q is not unique or not [a-z][a-z0-9_]", set.name, p.ID, v.Key)
				}
				vars[v.Key] = true
			}
		}
	}
	if (c.Contributes.Store != nil) != slices.Contains(c.Permissions, PermStoresWrite) {
		return fmt.Errorf("contributes.store and the permission %s belong together", PermStoresWrite)
	}
	if c.Contributes.Store != nil && c.Connection == nil {
		return fmt.Errorf("contributes.store: a store needs a connection")
	}
	if conn := c.Connection; conn != nil {
		keys := map[string]bool{}
		for _, f := range conn.Fields {
			if !paramKeyRe.MatchString(f.Key) || keys[f.Key] {
				return fmt.Errorf("connection.fields: key %q is not unique or not [a-z][a-z0-9_]", f.Key)
			}
			keys[f.Key] = true
		}
		if conn.AddressField != "" && !keys[conn.AddressField] {
			return fmt.Errorf("connection.address_field: %q is not a field", conn.AddressField)
		}
		if conn.Auth == "oauth2" {
			if conn.OAuth == nil || (conn.OAuth.Flow != FlowWCAuth && conn.OAuth.Flow != FlowAuthorizationCode) || conn.OAuth.AuthorizeURL == "" {
				return fmt.Errorf("connection.oauth: an oauth2 connection names its flow (wc_auth or authorization_code) and authorize_url")
			}
			for _, f := range conn.OAuth.Fields {
				if !keys[f] {
					return fmt.Errorf("connection.oauth.fields: %q is not a field", f)
				}
			}
		}
	}
	return nil
}

// localeKeys are the locale keys of the automation points.
func (c Contributions) localeKeys() []string {
	var keys []string
	add := func(k ...string) {
		for _, x := range k {
			if x != "" {
				keys = append(keys, x)
			}
		}
	}
	for _, ps := range [][]Point{c.Contributes.Triggers, c.Contributes.Actions} {
		for _, p := range ps {
			add(p.Description)
			for _, pa := range p.Params {
				add(pa.Label, pa.Help)
				for _, o := range pa.Options {
					add(o.Label)
				}
			}
			for _, v := range p.Variables {
				add(v.Label)
			}
		}
	}
	return keys
}
