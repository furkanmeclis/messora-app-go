package googleapi

import (
	"context"
	"encoding/json"
	"net/http"
	"net/url"
)

// Tag Manager API v2. Google allows it about 25 requests in 100 seconds
// and 10,000 a day per project: callers cache.

// Container is a Tag Manager container.
type Container struct {
	Name          string `json:"name"`
	PublicID      string `json:"publicId"`
	TagManagerURL string `json:"tagManagerUrl"`
}

// Workspace is a draft of a container.
type Workspace struct {
	WorkspaceID string `json:"workspaceId"`
	Name        string `json:"name"`
	Fingerprint string `json:"fingerprint"`
}

// VersionHeader is a published or saved version.
type VersionHeader struct {
	ContainerVersionID string `json:"containerVersionId"`
	Name               string `json:"name"`
}

// Parameter is a setting of a tag, trigger or variable.
type Parameter struct {
	Type  string      `json:"type"`
	Key   string      `json:"key,omitempty"`
	Value string      `json:"value,omitempty"`
	List  []Parameter `json:"list,omitempty"`
	Map   []Parameter `json:"map,omitempty"`
}

// ConsentSetting is a tag's additional consent check.
type ConsentSetting struct {
	ConsentStatus string     `json:"consentStatus"`
	ConsentType   *Parameter `json:"consentType,omitempty"`
}

// Tag is a tag of a workspace.
type Tag struct {
	TagID           string          `json:"tagId,omitempty"`
	Name            string          `json:"name"`
	Type            string          `json:"type"`
	Paused          bool            `json:"paused,omitempty"`
	Notes           string          `json:"notes,omitempty"`
	Parameter       []Parameter     `json:"parameter,omitempty"`
	FiringTriggerID []string        `json:"firingTriggerId,omitempty"`
	TagFiringOption string          `json:"tagFiringOption,omitempty"`
	ConsentSettings *ConsentSetting `json:"consentSettings,omitempty"`
	Fingerprint     string          `json:"fingerprint,omitempty"`
	TagManagerURL   string          `json:"tagManagerUrl,omitempty"`
}

// Condition is a filter of a trigger.
type Condition struct {
	Type      string      `json:"type"`
	Parameter []Parameter `json:"parameter"`
}

// Trigger is a trigger of a workspace.
type Trigger struct {
	TriggerID         string      `json:"triggerId,omitempty"`
	Name              string      `json:"name"`
	Type              string      `json:"type"`
	CustomEventFilter []Condition `json:"customEventFilter,omitempty"`
	Filter            []Condition `json:"filter,omitempty"`
	Notes             string      `json:"notes,omitempty"`
	Fingerprint       string      `json:"fingerprint,omitempty"`
	TagManagerURL     string      `json:"tagManagerUrl,omitempty"`
}

// Variable is a user-defined or built-in variable (built-in ones have no
// ID).
type Variable struct {
	VariableID    string `json:"variableId,omitempty"`
	Name          string `json:"name"`
	Type          string `json:"type"`
	Fingerprint   string `json:"fingerprint,omitempty"`
	TagManagerURL string `json:"tagManagerUrl,omitempty"`
}

// Entity is one changed item of a workspace.
type Entity struct {
	ChangeStatus string    `json:"changeStatus"` // added, updated, deleted, none
	Tag          *Tag      `json:"tag"`
	Trigger      *Trigger  `json:"trigger"`
	Variable     *Variable `json:"variable"`
	Folder       *struct {
		Name        string `json:"name"`
		Fingerprint string `json:"fingerprint"`
	} `json:"folder"`
	BuiltInVariable *Variable `json:"builtInVariable"`
	CustomTemplate  *struct {
		Name        string `json:"name"`
		Fingerprint string `json:"fingerprint"`
	} `json:"customTemplate"`
}

// WorkspaceStatus is what a workspace would publish.
type WorkspaceStatus struct {
	WorkspaceChange []Entity `json:"workspaceChange"`
	MergeConflict   []struct {
		EntityInWorkspace *Entity `json:"entityInWorkspace"`
	} `json:"mergeConflict"`
}

// GTM addresses one container.
type GTM struct {
	c    *Client
	base string
}

// TagManager returns the calls of one container.
func (c *Client) TagManager(account, container string) *GTM {
	return &GTM{c: c, base: c.ep.TagManager + "/accounts/" + esc(account) + "/containers/" + esc(container)}
}

func (g *GTM) get(ctx context.Context, path string, out any) error {
	return g.c.call(ctx, scopesTags, http.MethodGet, g.base+path, nil, out)
}

func (g *GTM) post(ctx context.Context, path string, in, out any) error {
	return g.c.call(ctx, scopesTags, http.MethodPost, g.base+path, in, out)
}

// Container reads the container.
func (g *GTM) Container(ctx context.Context) (Container, error) {
	var out Container
	err := g.get(ctx, "", &out)
	return out, err
}

// Workspaces lists the workspaces.
func (g *GTM) Workspaces(ctx context.Context) ([]Workspace, error) {
	var out struct {
		Workspace []Workspace `json:"workspace"`
	}
	err := g.get(ctx, "/workspaces", &out)
	return out.Workspace, err
}

// LiveVersion is the published version; a container never published has
// none (KindNotFound).
func (g *GTM) LiveVersion(ctx context.Context) (VersionHeader, error) {
	var out VersionHeader
	err := g.get(ctx, "/versions:live", &out)
	return out, err
}

// pages collects a paged list.
func pages[T any](ctx context.Context, g *GTM, path, field string) ([]T, error) {
	var all []T
	token := ""
	for range 20 {
		p := path
		if token != "" {
			p += "?pageToken=" + url.QueryEscape(token)
		}
		var out map[string]json.RawMessage
		if err := g.get(ctx, p, &out); err != nil {
			return nil, err
		}
		var items []T
		if raw, ok := out[field]; ok {
			if err := json.Unmarshal(raw, &items); err != nil {
				return nil, &Error{Kind: KindUnavailable, Status: http.StatusOK, Message: "Tag Manager's answer could not be read.", err: err}
			}
		}
		all = append(all, items...)
		token = ""
		if raw, ok := out["nextPageToken"]; ok {
			_ = json.Unmarshal(raw, &token)
		}
		if token == "" {
			break
		}
	}
	return all, nil
}

func ws(id string) string { return "/workspaces/" + esc(id) }

// Tags lists a workspace's tags.
func (g *GTM) Tags(ctx context.Context, workspace string) ([]Tag, error) {
	return pages[Tag](ctx, g, ws(workspace)+"/tags", "tag")
}

// Triggers lists a workspace's triggers (not the built-in ones).
func (g *GTM) Triggers(ctx context.Context, workspace string) ([]Trigger, error) {
	return pages[Trigger](ctx, g, ws(workspace)+"/triggers", "trigger")
}

// Variables lists a workspace's own variables.
func (g *GTM) Variables(ctx context.Context, workspace string) ([]Variable, error) {
	return pages[Variable](ctx, g, ws(workspace)+"/variables", "variable")
}

// BuiltInVariables lists the built-in variables that are switched on.
func (g *GTM) BuiltInVariables(ctx context.Context, workspace string) ([]Variable, error) {
	return pages[Variable](ctx, g, ws(workspace)+"/built_in_variables", "builtInVariable")
}

// Status lists a workspace's unpublished changes and conflicts.
func (g *GTM) Status(ctx context.Context, workspace string) (WorkspaceStatus, error) {
	var out WorkspaceStatus
	err := g.get(ctx, ws(workspace)+"/status", &out)
	return out, err
}

// CreateTag adds a tag to a workspace.
func (g *GTM) CreateTag(ctx context.Context, workspace string, t Tag) (Tag, error) {
	var out Tag
	err := g.post(ctx, ws(workspace)+"/tags", t, &out)
	return out, err
}

// CreateTrigger adds a trigger to a workspace.
func (g *GTM) CreateTrigger(ctx context.Context, workspace string, t Trigger) (Trigger, error) {
	var out Trigger
	err := g.post(ctx, ws(workspace)+"/triggers", t, &out)
	return out, err
}

// DeleteTrigger removes a trigger from a workspace.
func (g *GTM) DeleteTrigger(ctx context.Context, workspace, id string) error {
	return g.c.call(ctx, scopesTags, http.MethodDelete, g.base+ws(workspace)+"/triggers/"+esc(id), nil, nil)
}

// CreatedVersion is the answer of CreateVersion.
type CreatedVersion struct {
	Version       *VersionHeader `json:"containerVersion"`
	CompilerError bool           `json:"compilerError"`
}

// CreateVersion turns a workspace into a version. Google removes the
// workspace (the default one comes back with another ID).
func (g *GTM) CreateVersion(ctx context.Context, workspace, name, notes string) (CreatedVersion, error) {
	var out CreatedVersion
	err := g.post(ctx, ws(workspace)+":create_version", map[string]string{"name": name, "notes": notes}, &out)
	return out, err
}

// Publish makes a version live.
func (g *GTM) Publish(ctx context.Context, version string) error {
	return g.post(ctx, "/versions/"+esc(version)+":publish", nil, nil)
}
