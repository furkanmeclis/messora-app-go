package registry

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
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
	// APIKey: the connection gets a key of the public API of its own.
	APIKey *APIKey `json:"api_key"`
}

// APIKey is the key of Messora's public API a connection gets: made when it
// connects, revoked when it is removed.
type APIKey struct {
	Scopes []string `json:"scopes"`
}

// ScopeCampaignsStart is the scope no connection's key ever has: a person
// in Messora starts every campaign. The registry, the host and the database
// (api_keys_connection_scopes_check) each refuse it.
const ScopeCampaignsStart = "campaigns.start"

// ErrStartScope refuses a connection key with ScopeCampaignsStart.
var ErrStartScope = errors.New("a connection's key can never have the scope " + ScopeCampaignsStart)

// Check refuses scopes a connection's key can never have.
func (k APIKey) Check() error {
	if len(k.Scopes) == 0 {
		return errors.New("a connection's key needs scopes")
	}
	if slices.ContainsFunc(k.Scopes, func(s string) bool { return strings.EqualFold(strings.TrimSpace(s), ScopeCampaignsStart) }) {
		return ErrStartScope
	}
	return nil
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
	// ClientID is a fixed, public client id (authorization_code with PKCE;
	// there is no client secret).
	ClientID string `json:"client_id"`
	// PKCE: an S256 code challenge goes with the authorization.
	PKCE bool `json:"pkce"`
	// WorkspaceParam names the parameter carrying the workspace's address.
	WorkspaceParam string `json:"workspace_param"`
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
	Type     string   `json:"type"` // text | textarea | select | number | toggle | datetime
	Label    string   `json:"label"`
	Help     string   `json:"help"`
	Required bool     `json:"required"`
	Default  string   `json:"default"`
	Options  []Option `json:"options"`
	// OptionsFrom names the option source (contributes.option_sources) a
	// select reads its choices from: the connection's, not the manifest's.
	OptionsFrom string `json:"options_from"`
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

// OptionSource is a list of choices the runtime reads from the third party.
type OptionSource struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

// People says that the third party has people (sales representatives) that
// are matched to members.
type People struct {
	Label string `json:"label"`
	Help  string `json:"help"`
}

// Card is the contact's record beside the conversation.
type Card struct {
	ID     string      `json:"id"`
	Label  string      `json:"label"`
	Fields []CardField `json:"fields"`
	// Actions are automation_actions a member can run from the card;
	// Create is the one that makes the record when there is none.
	Actions []string `json:"actions"`
	Create  string   `json:"create"`
}

// CardField is a value the runtime stores for the card.
type CardField struct {
	Key   string `json:"key"`
	Label string `json:"label"`
	Type  string `json:"type"` // text | badge | datetime | money | note | number
	// AI: the AI may read it for the conversation's own contact.
	AI bool `json:"ai"`
}

// UnmarshalJSON reads a field, or only its name.
func (f *CardField) UnmarshalJSON(b []byte) error {
	var name string
	if json.Unmarshal(b, &name) == nil {
		*f = CardField{Key: name}
		return nil
	}
	type plain CardField
	return json.Unmarshal(b, (*plain)(f))
}

// shown reports whether every field has a label: only then does the panel
// show the card (a manifest of a planned integration names fields only).
func (c Card) shown() bool {
	return !slices.ContainsFunc(c.Fields, func(f CardField) bool { return f.Label == "" })
}

// Manifest permissions the registry checks against what is declared.
const (
	PermAPIKeysIssue = "api_keys.issue"
	PermContactsRead = "contacts.read"
)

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
		// OptionSources, People and Cards: docs/EXTENSIONS.md §13.8.
		OptionSources []OptionSource `json:"option_sources"`
		People        *People        `json:"people"`
		Cards         []Card         `json:"contact_cards"`
	} `json:"contributes"`
}

// Card returns the extension's contact card, nil without one that is shown.
func (c Contributions) Card() *Card {
	if len(c.Contributes.Cards) == 0 || !c.Contributes.Cards[0].shown() {
		return nil
	}
	return &c.Contributes.Cards[0]
}

// OptionSource reports whether id is a declared option source.
func (c Contributions) OptionSource(id string) bool {
	return slices.ContainsFunc(c.Contributes.OptionSources, func(o OptionSource) bool { return o.ID == id })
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
				case "text", "textarea", "number", "toggle", "datetime":
				case "select":
					if pa.OptionsFrom != "" {
						if !c.OptionSource(pa.OptionsFrom) || len(pa.Options) > 0 {
							return fmt.Errorf("contributes.%s.%s: select param %q reads its options from %q, which must be an option source (and lists none itself)", set.name, p.ID, pa.Key, pa.OptionsFrom)
						}
						break
					}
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
	if err := checkTools(c); err != nil {
		return err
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
			if o := conn.OAuth; (o.ClientID != "" || o.PKCE || o.WorkspaceParam != "") && o.Flow != FlowAuthorizationCode {
				return fmt.Errorf("connection.oauth: client_id, pkce and workspace_param belong to the flow authorization_code")
			} else if o.ClientID != "" && (!o.PKCE || o.ClientIDEnv != "") {
				return fmt.Errorf("connection.oauth: a fixed client_id is public: it needs pkce and no client_id_env")
			}
		}
	}
	return nil
}

// checkTools checks the option sources, the people, the contact card and the
// connection's key.
func checkTools(c Contributions) error {
	ids := map[string]bool{}
	for _, o := range c.Contributes.OptionSources {
		if !pointIDRe.MatchString(o.ID) || ids[o.ID] {
			return fmt.Errorf("contributes.option_sources: id %q is not unique or not [a-z][a-z0-9_]", o.ID)
		}
		ids[o.ID] = true
	}
	if (len(ids) > 0 || c.Contributes.People != nil || c.Card() != nil) && c.Connection == nil {
		return fmt.Errorf("contributes: option_sources, people and contact_cards need a connection")
	}
	if card := c.Card(); card != nil {
		if !slices.Contains(c.Permissions, PermContactsRead) {
			return fmt.Errorf("contributes.contact_cards needs the permission %s", PermContactsRead)
		}
		keys := map[string]bool{}
		for _, f := range card.Fields {
			if !paramKeyRe.MatchString(f.Key) || keys[f.Key] {
				return fmt.Errorf("contributes.contact_cards.%s: field %q is not unique or not [a-z][a-z0-9_]", card.ID, f.Key)
			}
			keys[f.Key] = true
		}
		for _, a := range append(slices.Clone(card.Actions), card.Create) {
			if _, ok := c.Action(a); a != "" && !ok {
				return fmt.Errorf("contributes.contact_cards.%s: %q is not one of automation_actions", card.ID, a)
			}
		}
	}
	key := c.Connection != nil && c.Connection.APIKey != nil
	if key != slices.Contains(c.Permissions, PermAPIKeysIssue) {
		return fmt.Errorf("connection.api_key and the permission %s belong together", PermAPIKeysIssue)
	}
	if key {
		if err := c.Connection.APIKey.Check(); err != nil {
			return fmt.Errorf("connection.api_key: %w", err)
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
	for _, o := range c.Contributes.OptionSources {
		add(o.Label)
	}
	if p := c.Contributes.People; p != nil {
		add(p.Label, p.Help)
	}
	if card := c.Card(); card != nil {
		add(card.Label)
		for _, f := range card.Fields {
			add(f.Label)
		}
	}
	return keys
}
