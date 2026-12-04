package google

import (
	"context"
	"net/http"
	"slices"
	"sort"
	"strings"

	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/googleapi"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// ── Tag Manager ────────────────────────────────────────────────────────────

// Triggers every container has; the API does not list them.
const (
	triggerAllPages       = "2147479553"
	triggerConsentInit    = "2147479572"
	triggerInitialization = "2147479573"
)

var builtInTriggers = map[string]string{
	triggerAllPages:       "All Pages",
	triggerConsentInit:    "Consent Initialization - All Pages",
	triggerInitialization: "Initialization - All Pages",
}

// draft is a workspace as Tag Manager answers it.
type draft struct {
	workspaces []googleapi.Workspace
	id         string
	tags       []googleapi.Tag
	triggers   []googleapi.Trigger
	variables  []googleapi.Variable
	builtIn    []googleapi.Variable
	status     googleapi.WorkspaceStatus
	container  googleapi.Container
	live       *googleapi.VersionHeader
	view       api.PlatformGoogleTags
}

func (s *Service) loadDraft(ctx context.Context, g *googleapi.GTM, workspace string) (draft, error) {
	var d draft
	// Tag Manager allows few requests: three at a time, never repeated
	// while the answer is fresh.
	eg, ectx := errgroup.WithContext(ctx)
	eg.Go(func() (err error) { d.container, err = g.Container(ectx); return err })
	eg.Go(func() error {
		v, err := g.LiveVersion(ectx)
		if googleapi.IsKind(err, googleapi.KindNotFound) {
			return nil // nothing published yet
		}
		d.live = &v
		return err
	})
	eg.Go(func() (err error) { d.workspaces, err = g.Workspaces(ectx); return err })
	if err := eg.Wait(); err != nil {
		return d, err
	}
	for _, w := range d.workspaces {
		if w.WorkspaceID == workspace {
			d.id = workspace
		}
	}
	if d.id == "" {
		// The workspace is gone (publishing removes it) or none was asked
		// for: the first one, which Google keeps as the default.
		if len(d.workspaces) == 0 {
			return d, &googleapi.Error{Kind: googleapi.KindNotFound, Status: http.StatusNotFound, Message: "The container has no workspace."}
		}
		d.id = d.workspaces[0].WorkspaceID
	}
	eg, ectx = errgroup.WithContext(ctx)
	eg.SetLimit(3)
	eg.Go(func() (err error) { d.tags, err = g.Tags(ectx, d.id); return err })
	eg.Go(func() (err error) { d.triggers, err = g.Triggers(ectx, d.id); return err })
	eg.Go(func() (err error) { d.variables, err = g.Variables(ectx, d.id); return err })
	eg.Go(func() (err error) { d.builtIn, err = g.BuiltInVariables(ectx, d.id); return err })
	eg.Go(func() (err error) { d.status, err = g.Status(ectx, d.id); return err })
	if err := eg.Wait(); err != nil {
		return d, err
	}
	d.view = s.tagsView(d)
	return d, nil
}

func (s *Service) tagsView(d draft) api.PlatformGoogleTags {
	out := api.PlatformGoogleTags{WorkspaceId: d.id, Tags: []api.PlatformGoogleTag{}, Triggers: []api.PlatformGoogleTagItem{},
		Variables: []api.PlatformGoogleTagItem{}, Conflicts: len(d.status.MergeConflict), FetchedAt: s.now().UTC()}
	out.Container.Name, out.Container.PublicId, out.Container.Url = d.container.Name, d.container.PublicID, d.container.TagManagerURL
	if d.live != nil {
		out.LiveVersion = &struct {
			Id   string `json:"id"`
			Name string `json:"name"`
		}{d.live.ContainerVersionID, d.live.Name}
	}
	for _, w := range d.workspaces {
		out.Workspaces = append(out.Workspaces, struct {
			Id   string `json:"id"`
			Name string `json:"name"`
		}{w.WorkspaceID, w.Name})
	}
	changes, state := changesOf(d.status)
	out.Changes, out.ChangesHash = changes, changesHash(d.id, d.status)
	of := func(kind, id string) api.PlatformGoogleChangeState {
		if st, ok := state[kind+":"+id]; ok {
			return st
		}
		return api.PlatformGoogleChangeStateNone
	}
	names := map[string]string{}
	for _, t := range d.triggers {
		names[t.TriggerID] = t.Name
		out.Triggers = append(out.Triggers, api.PlatformGoogleTagItem{Name: t.Name, Type: t.Type, Change: of("trigger", t.TriggerID), Url: opt(t.TagManagerURL)})
	}
	for _, t := range d.tags {
		v := api.PlatformGoogleTag{Id: t.TagID, Name: t.Name, Type: t.Type, Paused: t.Paused, Triggers: []string{}, Change: of("tag", t.TagID), Url: opt(t.TagManagerURL)}
		for _, id := range t.FiringTriggerID {
			name := names[id]
			if name == "" {
				name = builtInTriggers[id]
			}
			if name == "" {
				name = id
			}
			v.Triggers = append(v.Triggers, name)
		}
		out.Tags = append(out.Tags, v)
	}
	for _, x := range d.variables {
		out.Variables = append(out.Variables, api.PlatformGoogleTagItem{Name: x.Name, Type: x.Type, Change: of("variable", x.VariableID), Url: opt(x.TagManagerURL)})
	}
	for _, x := range d.builtIn {
		out.Variables = append(out.Variables, api.PlatformGoogleTagItem{Name: x.Name, Type: "built_in", Change: of("variable", "built_in:"+x.Type)})
	}
	return out
}

// item is a changed entity's kind, identity, name and fingerprint.
func item(e googleapi.Entity) (kind api.PlatformGoogleTagChangeKind, id, name, fingerprint string) {
	switch {
	case e.Tag != nil:
		return api.PlatformGoogleTagChangeKindTag, e.Tag.TagID, e.Tag.Name, e.Tag.Fingerprint
	case e.Trigger != nil:
		return api.PlatformGoogleTagChangeKindTrigger, e.Trigger.TriggerID, e.Trigger.Name, e.Trigger.Fingerprint
	case e.Variable != nil:
		return api.PlatformGoogleTagChangeKindVariable, e.Variable.VariableID, e.Variable.Name, e.Variable.Fingerprint
	case e.BuiltInVariable != nil:
		return api.PlatformGoogleTagChangeKindVariable, "built_in:" + e.BuiltInVariable.Type, e.BuiltInVariable.Name, ""
	case e.Folder != nil:
		return api.PlatformGoogleTagChangeKindFolder, "", e.Folder.Name, e.Folder.Fingerprint
	case e.CustomTemplate != nil:
		return api.PlatformGoogleTagChangeKindMisc, "", e.CustomTemplate.Name, e.CustomTemplate.Fingerprint
	}
	return api.PlatformGoogleTagChangeKindMisc, "", "", ""
}

func changesOf(st googleapi.WorkspaceStatus) ([]api.PlatformGoogleTagChange, map[string]api.PlatformGoogleChangeState) {
	list, byID := []api.PlatformGoogleTagChange{}, map[string]api.PlatformGoogleChangeState{}
	for _, e := range st.WorkspaceChange {
		state := api.PlatformGoogleChangeState(e.ChangeStatus)
		if !state.Valid() {
			state = api.PlatformGoogleChangeStateUpdated
		}
		if state == api.PlatformGoogleChangeStateNone {
			continue
		}
		kind, id, name, _ := item(e)
		byID[string(kind)+":"+id] = state
		list = append(list, api.PlatformGoogleTagChange{Kind: kind, Name: name, Change: state})
	}
	return list, byID
}

// changesHash names the exact changes an admin saw.
func changesHash(workspace string, st googleapi.WorkspaceStatus) string {
	lines := make([]string, 0, len(st.WorkspaceChange))
	for _, e := range st.WorkspaceChange {
		kind, id, name, fp := item(e)
		lines = append(lines, strings.Join([]string{string(kind), id, name, e.ChangeStatus, fp}, "\x1f"))
	}
	sort.Strings(lines)
	return hashOf(append([]string{workspace}, lines...))
}

func (s *Service) draft(ctx context.Context, g *googleapi.GTM, c connection, workspace string, refresh bool) (draft, error) {
	return cached(ctx, s, "tags:"+c.gtmAccount.v+"/"+c.gtmContainer.v+"/"+workspace, tagsTTL, refresh, func(ctx context.Context) (draft, error) {
		return s.loadDraft(ctx, g, workspace)
	})
}

// Tags is the container with one workspace.
func (s *Service) Tags(ctx context.Context, workspace string, refresh bool) (api.PlatformGoogleTags, error) {
	cl, c, err := s.connect(ctx, api.TagManager)
	if err != nil {
		return api.PlatformGoogleTags{}, err
	}
	d, err := s.draft(ctx, cl.TagManager(c.gtmAccount.v, c.gtmContainer.v), c, workspace, refresh)
	return d.view, s.checked(ctx, api.TagManager, c, s.fail(ctx, err, c))
}

var errWorkspaceGone = apperr.Conflict("GOOGLE_WORKSPACE_GONE", "This workspace no longer exists. Read the container again.")

// CreateTag adds a pixel from a template to a workspace.
func (s *Service) CreateTag(ctx context.Context, req api.CreatePlatformGoogleTagRequest) (api.PlatformGoogleTagCreated, error) {
	var out api.PlatformGoogleTagCreated
	p, err := buildPixel(req)
	if err != nil {
		return out, err
	}
	cl, c, err := s.connect(ctx, api.TagManager)
	if err != nil {
		return out, err
	}
	g := cl.TagManager(c.gtmAccount.v, c.gtmContainer.v)
	d, err := s.draft(ctx, g, c, req.WorkspaceId, false)
	if err != nil {
		return out, s.fail(ctx, err, c)
	}
	if d.id != req.WorkspaceId {
		return out, errWorkspaceGone
	}
	for _, t := range d.tags {
		if strings.EqualFold(t.Name, p.tag.Name) {
			return out, apperr.Conflict("GOOGLE_TAG_EXISTS", `The workspace already has a tag named "`+t.Name+`".`)
		}
	}
	existing := ""
	if p.event != "" {
		for _, t := range d.triggers {
			if firesOn(t, p.event) {
				existing = t.TriggerID
			}
		}
	}
	for _, t := range d.tags {
		if p.same(t, existing) {
			return out, apperr.Conflict("GOOGLE_TAG_EXISTS", `The tag "`+t.Name+`" already does this.`)
		}
	}
	what := map[string]any{"container": d.container.PublicID, "workspace": req.WorkspaceId, "template": string(req.Template), "pixel_id": p.id, "tag": p.tag.Name}
	if p.event != "" {
		what["event"] = p.event
	}
	err = s.write(ctx, "platform.google_tag_create", what, func(ctx context.Context) (map[string]any, error) {
		res := map[string]any{}
		trigger := existing
		if p.event != "" && trigger == "" {
			t, err := g.CreateTrigger(ctx, req.WorkspaceId, eventTrigger(p.event))
			if err != nil {
				return res, err
			}
			trigger = t.TriggerID
			res["trigger"], out.TriggerName = t.Name, ptr(t.Name)
		}
		if p.event != "" {
			p.tag.FiringTriggerID = []string{trigger}
		}
		t, err := g.CreateTag(ctx, req.WorkspaceId, p.tag)
		if err != nil {
			if out.TriggerName != nil {
				// Not left behind without its tag.
				if derr := g.DeleteTrigger(ctx, req.WorkspaceId, trigger); derr != nil {
					res["trigger_left"] = true
				}
			}
			return res, err
		}
		res["tag_id"], out.TagName = t.TagID, t.Name
		return res, nil
	})
	s.forget("tags:")
	return out, s.fail(ctx, err, c)
}

// Publish turns a workspace's changes into a version and makes it live. The
// admin names the container and the changes they saw.
func (s *Service) Publish(ctx context.Context, req api.PublishPlatformGoogleTagsRequest) (api.PlatformGoogleTagsPublished, error) {
	var out api.PlatformGoogleTagsPublished
	cl, c, err := s.connect(ctx, api.TagManager)
	if err != nil {
		return out, err
	}
	g := cl.TagManager(c.gtmAccount.v, c.gtmContainer.v)
	d, err := s.draft(ctx, g, c, req.WorkspaceId, false)
	if err != nil {
		return out, s.fail(ctx, err, c)
	}
	if d.id != req.WorkspaceId {
		return out, errWorkspaceGone
	}
	if !strings.EqualFold(strings.TrimSpace(req.Confirm), d.container.PublicID) {
		return out, apperr.Validation("confirm", "Type the container's id, "+d.container.PublicID+", to publish.")
	}
	// What is published is what Tag Manager has now, so it is read again.
	st, err := g.Status(ctx, req.WorkspaceId)
	if err != nil {
		return out, s.fail(ctx, err, c)
	}
	changes, _ := changesOf(st)
	switch {
	case changesHash(d.id, st) != req.ChangesHash:
		s.forget("tags:")
		return out, apperr.Conflict("GOOGLE_CHANGES_OUTDATED", "The workspace changed since you opened the page. Check the changes again before publishing.")
	case len(changes) == 0:
		return out, apperr.Conflict("GOOGLE_NOTHING_TO_PUBLISH", "The workspace has no changes to publish.")
	case len(st.MergeConflict) > 0:
		return out, apperr.Conflict("GOOGLE_TAG_CONFLICTS", "The workspace conflicts with a newer version. Solve the conflicts in Tag Manager first.")
	}
	name := strings.TrimSpace(deref(req.Name))
	if name == "" {
		name = "Messora " + s.now().In(istanbul).Format("2006-01-02 15:04")
	}
	list := make([]string, 0, len(changes))
	for _, x := range changes {
		list = append(list, string(x.Change)+" "+string(x.Kind)+": "+x.Name)
	}
	what := map[string]any{"container": d.container.PublicID, "workspace": req.WorkspaceId, "version_name": name, "items": list}
	unpublished := ""
	err = s.write(ctx, "platform.google_tags_publish", what, func(ctx context.Context) (map[string]any, error) {
		v, err := g.CreateVersion(ctx, req.WorkspaceId, name, strings.TrimSpace(deref(req.Notes)))
		if err != nil {
			return nil, err
		}
		if v.CompilerError || v.Version == nil {
			return nil, apperr.Conflict("GOOGLE_COMPILER_ERROR", "Tag Manager could not build the container. Open it there to see which tag is wrong.")
		}
		res := map[string]any{"version": v.Version.ContainerVersionID}
		if err := g.Publish(ctx, v.Version.ContainerVersionID); err != nil {
			unpublished = v.Version.ContainerVersionID
			return res, err
		}
		out = api.PlatformGoogleTagsPublished{VersionId: v.Version.ContainerVersionID, VersionName: v.Version.Name}
		return res, nil
	})
	s.forget("tags:")
	if unpublished != "" {
		s.o.Logger.WarnContext(ctx, "google: version created but not published", "version", unpublished, "err", err)
		return out, apperr.Conflict("GOOGLE_VERSION_NOT_PUBLISHED",
			"Version "+unpublished+" was created but Google did not publish it. Publish it in Tag Manager under Versions.")
	}
	return out, s.fail(ctx, err, c)
}

// firesOn reports whether a trigger is exactly "the event name".
func firesOn(t googleapi.Trigger, event string) bool {
	if t.Type != "customEvent" || len(t.Filter) > 0 || len(t.CustomEventFilter) != 1 || t.CustomEventFilter[0].Type != "equals" {
		return false
	}
	return slices.ContainsFunc(t.CustomEventFilter[0].Parameter, func(p googleapi.Parameter) bool { return p.Key == "arg1" && p.Value == event })
}

func eventTrigger(event string) googleapi.Trigger {
	return googleapi.Trigger{Name: "Event - " + event, Type: "customEvent", CustomEventFilter: []googleapi.Condition{{Type: "equals",
		Parameter: []googleapi.Parameter{{Type: "template", Key: "arg0", Value: "{{_event}}"}, {Type: "template", Key: "arg1", Value: event}}}}}
}

func deref(v *string) string {
	if v == nil {
		return ""
	}
	return *v
}
