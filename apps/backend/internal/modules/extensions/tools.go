package extensions

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/connect"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// SettingsForm is InstalledSettings with what a form shows of it: help
// texts and a field mapping's source fields.
func (s *Service) SettingsForm(ctx context.Context, key, l string) (api.ExtensionSettingsForm, error) {
	l = lang(l)
	inst, v, err := s.installedVersion(ctx, s.q, key)
	if err != nil {
		return api.ExtensionSettingsForm{}, err
	}
	view, err := v.settingsView(l, storedSettings(inst))
	if err != nil {
		return api.ExtensionSettingsForm{}, err
	}
	var m struct {
		Settings []struct {
			Key          string              `json:"key"`
			Help         string              `json:"help"`
			SourceFields []registry.Variable `json:"source_fields"`
		} `json:"settings"`
	}
	if err := json.Unmarshal(v.row.Manifest, &m); err != nil {
		return api.ExtensionSettingsForm{}, err
	}
	out := api.ExtensionSettingsForm{Key: key, Fields: []api.ExtensionSettingsFormField{}}
	for _, f := range view.Fields {
		x := api.ExtensionSettingsFormField{Key: f.Key, Type: api.ExtensionSettingsFormFieldType(f.Type), Label: f.Label, Options: f.Options,
			Value: f.Value, SourceFields: []api.ExtensionSourceField{}}
		for _, d := range m.Settings {
			if d.Key != f.Key {
				continue
			}
			if d.Help != "" {
				h := v.text(l, d.Help)
				x.Help = &h
			}
			for _, sf := range d.SourceFields {
				x.SourceFields = append(x.SourceFields, api.ExtensionSourceField{Key: sf.Key, Label: v.text(l, sf.Label)})
			}
		}
		out.Fields = append(out.Fields, x)
	}
	return out, nil
}

// People are the third party's people of the extension's connections.
func (s *Service) People(ctx context.Context, key, l string) (api.ExtensionPeople, error) {
	l = lang(l)
	out := api.ExtensionPeople{People: []api.ExtensionPerson{}}
	_, v, err := s.installedVersion(ctx, s.q, key)
	if err != nil {
		return out, err
	}
	pts, err := registry.ParseContributions(v.row.Manifest)
	if err != nil || pts.Contributes.People == nil {
		return out, err
	}
	out.Label, out.Help = v.text(l, pts.Contributes.People.Label), v.text(l, pts.Contributes.People.Help)
	conns, err := s.q.ListExtensionConnections(ctx, key)
	if err != nil {
		return out, err
	}
	for _, c := range conns {
		rows, err := s.q.ListExtensionPeople(ctx, c.ID)
		if err != nil {
			return out, err
		}
		for _, r := range rows {
			p := api.ExtensionPerson{ConnectionId: r.ConnectionID, ExternalId: r.ExternalID, Name: r.Name, Email: r.Email, UserId: r.UserID, Manual: r.Manual}
			if r.UserName != "" {
				p.UserName = &r.UserName
			}
			out.People = append(out.People, p)
		}
	}
	return out, nil
}

// MatchPerson sets the member a person is (user nil: nobody), or goes back
// to the e-mail address.
func (s *Service) MatchPerson(ctx context.Context, key string, req api.UpdateExtensionPersonRequest) error {
	automatic := req.Automatic != nil && *req.Automatic
	return database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		c, err := q.GetExtensionConnection(ctx, req.ConnectionId)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && c.ExtensionKey != key) {
			return apperr.NotFound("Connection not found.")
		}
		if err != nil {
			return err
		}
		if req.UserId != nil && !automatic {
			if _, err := q.GetAssignableUser(ctx, *req.UserId); errors.Is(err, pgx.ErrNoRows) {
				return apperr.Validation("user_id", "Choose an active member who can read conversations.")
			} else if err != nil {
				return err
			}
		}
		p, err := q.SetExtensionPersonUser(ctx, db.SetExtensionPersonUserParams{ConnectionID: c.ID, ExternalID: req.ExternalId,
			Manual: !automatic, UserID: req.UserId})
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Person not found.")
		}
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "extension.person_matched", EntityType: "extension_connection", EntityID: &c.ID,
			Changes: map[string]any{"extension": key, "person": p.ExternalID, "user_id": p.UserID, "manual": p.Manual}})
	})
}

// Log is a page of what the extension's connections received and did.
func (s *Service) Log(ctx context.Context, key, l string, p api.ListExtensionLogParams) (api.ExtensionLog, error) {
	l = lang(l)
	out := api.ExtensionLog{Entries: []api.ExtensionLogEntry{}}
	_, v, err := s.installedVersion(ctx, s.q, key)
	if err != nil {
		return out, err
	}
	pts, err := registry.ParseContributions(v.row.Manifest)
	if err != nil {
		return out, err
	}
	limit := int32(25)
	if p.Limit != nil {
		limit = min(max(*p.Limit, 1), 100)
	}
	q := db.ListExtensionLogParams{ExtensionKey: key, Before: p.Before, Max: limit + 1}
	if p.Status != nil {
		x := string(*p.Status)
		q.Status = &x
	}
	if p.Direction != nil {
		x := string(*p.Direction)
		q.Direction = &x
	}
	rows, err := s.q.ListExtensionLog(ctx, q)
	if err != nil {
		return out, err
	}
	if len(rows) > int(limit) {
		rows = rows[:limit]
		next := rows[len(rows)-1].ID
		out.NextBefore = &next
	}
	for _, r := range rows {
		e := api.ExtensionLogEntry{Id: r.ID, Direction: api.ExtensionLogDirection(r.Direction), ConnectionId: r.ConnectionID,
			Kind: api.ExtensionLogEntryKind(r.Kind), Name: r.Name, Label: r.Name, Source: api.ExtensionLogEntrySource(r.Source),
			Status: api.ExtensionLogStatus(r.Status), Attempts: r.Attempts, Retryable: r.Retryable, CreatedAt: r.CreatedAt, FinishedAt: r.FinishedAt,
			ContactId: r.ContactID}
		if a, ok := pts.Action(r.Name); ok && r.Direction == "out" {
			e.Label = v.text(l, a.Label)
		}
		// An event is called what the trigger it starts is.
		if t, ok := pts.Trigger(strings.ReplaceAll(r.Name, ".", "_")); ok && r.Direction == "in" {
			e.Label = v.text(l, t.Label)
		}
		if r.Status != connect.OperationDone {
			if r.ErrorCode != "" {
				e.ErrorCode = &r.ErrorCode
			}
			if r.Error != "" {
				e.Error = &r.Error
			}
		}
		if r.ContactName != "" {
			e.ContactName = &r.ContactName
		}
		if r.UserName != "" {
			e.UserName = &r.UserName
		}
		out.Entries = append(out.Entries, e)
	}
	return out, nil
}

// Retry queues a failed entry of the log again.
func (s *Service) Retry(ctx context.Context, key string, id uuid.UUID) error {
	return database.InTx(ctx, s.pool, func(tx pgx.Tx) error {
		q := db.New(tx)
		c, err := q.ExtensionLogEntryConnection(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && c.ExtensionKey != key) {
			return apperr.NotFound("Entry not found.")
		}
		if err != nil {
			return err
		}
		topic, task := connect.TypeOperation, any(connect.OperationTask{ConnectionID: c.ID, OperationID: id})
		_, err = q.RetryExtensionOperation(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			topic, task = connect.TypeDelivery, connect.DeliveryTask{ConnectionID: c.ID, DeliveryID: id}
			_, err = q.RetryExtensionDelivery(ctx, id)
		}
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.Conflict("ENTRY_NOT_RETRYABLE", "This entry cannot be tried again.")
		}
		if err != nil {
			return err
		}
		if _, err := outbox.Write(ctx, tx, outbox.TaskTopic(topic), task, 0); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "extension.work_retried", EntityType: "extension_connection", EntityID: &c.ID,
			Changes: map[string]any{"extension": key, "entry": id}})
	})
}

// GetExtensionSettingsForm implements api.ServerInterface.
func (h *Handler) GetExtensionSettingsForm(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, p api.GetExtensionSettingsFormParams) {
	out, err := h.svc.SettingsForm(r.Context(), key, h.langOf(r, p.Lang))
	h.answer(w, r, out, err)
}

func (h *Handler) answer(w http.ResponseWriter, r *http.Request, out any, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// ListExtensionPeople implements api.ServerInterface.
func (h *Handler) ListExtensionPeople(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, p api.ListExtensionPeopleParams) {
	out, err := h.svc.People(r.Context(), key, h.langOf(r, p.Lang))
	h.answer(w, r, out, err)
}

// UpdateExtensionPerson implements api.ServerInterface.
func (h *Handler) UpdateExtensionPerson(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, p api.UpdateExtensionPersonParams) {
	var req api.UpdateExtensionPersonRequest
	err := httpx.Decode(r, &req)
	if err == nil {
		err = h.svc.MatchPerson(r.Context(), key, req)
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out, err := h.svc.People(r.Context(), key, h.langOf(r, p.Lang))
	h.answer(w, r, out, err)
}

// ListExtensionLog implements api.ServerInterface.
func (h *Handler) ListExtensionLog(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, p api.ListExtensionLogParams) {
	out, err := h.svc.Log(r.Context(), key, h.langOf(r, p.Lang), p)
	h.answer(w, r, out, err)
}

// RetryExtensionLogEntry implements api.ServerInterface.
func (h *Handler) RetryExtensionLogEntry(w http.ResponseWriter, r *http.Request, key api.ExtensionKey, id uuid.UUID) {
	if err := h.svc.Retry(r.Context(), key, id); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
