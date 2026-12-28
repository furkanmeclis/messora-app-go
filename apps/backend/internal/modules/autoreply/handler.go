package autoreply

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves /settings/auto-replies and the correction of a message.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func (h *Handler) fail(w http.ResponseWriter, r *http.Request, err error) {
	httpx.WriteError(w, r, err, h.log)
}

// view is the settings of the workspace or a number as the API shows them.
func (s *Service) view(ctx context.Context, phone *uuid.UUID) (api.AutoReplies, error) {
	all, err := Load(ctx, s.q)
	if err != nil {
		return api.AutoReplies{}, err
	}
	st, own := all.Workspace, false
	if phone != nil {
		if err := knownNumber(ctx, s.q, *phone); err != nil {
			return api.AutoReplies{}, err
		}
		_, own = all.Numbers[*phone]
		st = all.For(*phone)
	}
	used, err := s.q.AutoReplyAIUsed(ctx, monthOf(s.now()))
	if err != nil {
		return api.AutoReplies{}, err
	}
	if t := st.Effects.TagID; t != nil {
		// A deleted tag is no effect any more.
		if _, err := s.q.GetTag(ctx, *t); errors.Is(err, pgx.ErrNoRows) {
			st.Effects.TagID = nil
		} else if err != nil {
			return api.AutoReplies{}, err
		}
	}
	d := st.Detection
	out := api.AutoReplies{Mode: api.AutoReplyMode(st.Mode), Overridden: own, OverriddenNumbers: []uuid.UUID{}, AiUsed: used,
		AiAvailable: s.opts.AI != nil && s.opts.AI.Enabled(ctx),
		Effects: api.AutoReplyEffects{Unread: st.Effects.Unread, Notifications: st.Effects.Notifications, Campaign: st.Effects.Campaign,
			Automation: st.Effects.Automation, TagId: st.Effects.TagID},
		Ai: api.AutoReplyAI{Enabled: st.AI.Enabled, MonthlyLimit: st.AI.MonthlyLimit}}
	out.Detection.Timing.Enabled, out.Detection.Timing.MinSeconds, out.Detection.Timing.MaxSeconds = d.Timing.Enabled, d.Timing.MinSeconds, d.Timing.MaxSeconds
	out.Detection.Phrases.Enabled, out.Detection.Phrases.List = d.Phrases.Enabled, d.Phrases.List()
	out.Detection.Repeated, out.Detection.NotRead, out.Detection.MinSignals = d.Repeated, d.NotRead, d.MinSignals
	for id := range all.Numbers {
		out.OverriddenNumbers = append(out.OverriddenNumbers, id)
	}
	for _, l := range PhraseLanguages {
		out.DefaultPhrases = append(out.DefaultPhrases, struct {
			Language string   `json:"language"`
			Phrases  []string `json:"phrases"`
		}{l, DefaultPhrases[l]})
	}
	return out, nil
}

func knownNumber(ctx context.Context, q *db.Queries, id uuid.UUID) error {
	_, err := q.GetPhoneNumber(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("Phone number not found.")
	}
	return err
}

func fromAPI(in api.AutoReplySettings, ai AI) Settings {
	d := in.Detection
	st := Settings{Mode: string(in.Mode), AI: ai, Effects: Effects{Unread: in.Effects.Unread, Notifications: in.Effects.Notifications,
		Campaign: in.Effects.Campaign, Automation: in.Effects.Automation, TagID: in.Effects.TagId},
		Detection: Detection{Timing: Timing{Enabled: d.Timing.Enabled, MinSeconds: d.Timing.MinSeconds, MaxSeconds: d.Timing.MaxSeconds},
			Phrases: PhrasesOf(d.Phrases.Enabled, d.Phrases.List), Repeated: d.Repeated, NotRead: d.NotRead, MinSignals: d.MinSignals}}
	if in.Ai != nil {
		st.AI = AI{Enabled: in.Ai.Enabled, MonthlyLimit: in.Ai.MonthlyLimit}
	}
	return st
}

// change stores settings (nil: a number follows the workspace again) with
// their audit entry.
func (s *Service) change(ctx context.Context, phone *uuid.UUID, in *api.AutoReplySettings) error {
	actor := principal.From(ctx)
	err := s.inTx(ctx, func(ctx context.Context, _ pgx.Tx, q *db.Queries) error {
		all, err := Load(ctx, q)
		if err != nil {
			return err
		}
		before := all.Workspace
		entry := audit.Entry{Action: "settings.auto_replies_update", EntityType: "settings"}
		if phone != nil {
			if err := knownNumber(ctx, q, *phone); err != nil {
				return err
			}
			before = all.For(*phone)
			entry.EntityType, entry.EntityID = "phone_number", phone
		}
		after := all.Workspace
		if in == nil {
			if err := q.DeleteSetting(ctx, keyOf(phone)); err != nil {
				return err
			}
		} else {
			if phone != nil {
				in.Ai = nil
			}
			after = fromAPI(*in, all.Workspace.AI)
			if t := after.Effects.TagID; t != nil {
				if _, err := q.GetTag(ctx, *t); errors.Is(err, pgx.ErrNoRows) {
					return apperr.Validation("effects.tag_id", "Unknown tag.")
				} else if err != nil {
					return err
				}
			}
			if err := store(ctx, q, phone, after, &actor.ID); err != nil {
				return err
			}
		}
		entry.Changes = map[string]any{"before": before, "after": after}
		if in == nil {
			entry.Changes["follows_workspace"] = true
		}
		return audit.Record(ctx, q, entry)
	})
	if err == nil {
		s.cache.Invalidate(ctx)
	}
	return err
}

func (h *Handler) show(w http.ResponseWriter, r *http.Request, phone *uuid.UUID) {
	out, err := h.svc.view(r.Context(), phone)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// GetAutoReplySettings implements api.ServerInterface.
func (h *Handler) GetAutoReplySettings(w http.ResponseWriter, r *http.Request, p api.GetAutoReplySettingsParams) {
	h.show(w, r, p.PhoneNumberId)
}

// UpdateAutoReplySettings implements api.ServerInterface.
func (h *Handler) UpdateAutoReplySettings(w http.ResponseWriter, r *http.Request, p api.UpdateAutoReplySettingsParams) {
	var req api.AutoReplySettings
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	if err := h.svc.change(r.Context(), p.PhoneNumberId, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	h.show(w, r, p.PhoneNumberId)
}

// ResetAutoReplySettings implements api.ServerInterface.
func (h *Handler) ResetAutoReplySettings(w http.ResponseWriter, r *http.Request, p api.ResetAutoReplySettingsParams) {
	if err := h.svc.change(r.Context(), &p.PhoneNumberId, nil); err != nil {
		h.fail(w, r, err)
		return
	}
	h.show(w, r, &p.PhoneNumberId)
}

// PreviewAutoReplies implements api.ServerInterface.
func (h *Handler) PreviewAutoReplies(w http.ResponseWriter, r *http.Request, p api.PreviewAutoRepliesParams) {
	var req api.AutoReplySettings
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	ctx := r.Context()
	if p.PhoneNumberId != nil {
		if err := knownNumber(ctx, h.svc.q, *p.PhoneNumberId); err != nil {
			h.fail(w, r, err)
			return
		}
	}
	// The AI is not asked: its settings are not needed to be right.
	req.Ai = nil
	res, err := h.svc.Preview(ctx, fromAPI(req, Defaults().AI), p.PhoneNumberId)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	reads := principal.From(ctx).Has("conversations.read_all")
	out := api.AutoReplyPreview{CheckedCount: res.Checked, MarkedCount: res.Marked, UndecidedCount: res.Undecided, Truncated: res.Truncated}
	out.Items = make([]struct {
		ContactId      uuid.UUID             `json:"contact_id"`
		ContactName    *string               `json:"contact_name,omitempty"`
		ConversationId *uuid.UUID            `json:"conversation_id,omitempty"`
		DelaySeconds   *int64                `json:"delay_seconds,omitempty"`
		MessageId      uuid.UUID             `json:"message_id"`
		OccurredAt     time.Time             `json:"occurred_at"`
		Phrase         *string               `json:"phrase,omitempty"`
		Signals        []api.AutoReplySignal `json:"signals"`
		Text           *string               `json:"text,omitempty"`
	}, len(res.Items))
	for i, it := range res.Items {
		o := &out.Items[i]
		o.MessageId, o.ContactId, o.OccurredAt, o.Phrase, o.DelaySeconds = it.Message.ID, it.Message.ContactID, it.Message.OccurredAt, it.Reading.Phrase, it.Reading.Delay
		for _, sig := range it.Reading.Signals {
			o.Signals = append(o.Signals, api.AutoReplySignal(sig))
		}
		if !reads {
			continue
		}
		if c, err := h.svc.q.GetConversationByThread(ctx, db.GetConversationByThreadParams{ContactID: it.Message.ContactID, PhoneNumberID: it.Message.PhoneNumberID}); err == nil {
			o.ConversationId = &c.ID
		}
		if c, err := h.svc.q.GetContact(ctx, it.Message.ContactID); err == nil {
			name := messaging.ContactLabel(ctx, h.svc.q, c)
			o.ContactName = &name
		}
		text := it.Message.Body
		if t := []rune(text); len(t) > 300 {
			text = string(t[:299]) + "…"
		}
		o.Text = &text
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// RecountAutoReplies implements api.ServerInterface.
func (h *Handler) RecountAutoReplies(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	res, err := h.svc.RecountCampaigns(ctx)
	if err == nil {
		err = audit.Record(ctx, h.svc.q, audit.Entry{Action: "settings.auto_replies_recount", EntityType: "settings",
			Changes: map[string]any{"checked": res.Checked, "changed": res.Changed}})
	}
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := api.AutoReplyRecount{CheckedCount: res.Checked, ChangedCount: res.Changed, Remaining: res.Remaining}
	out.Unreliable = make([]struct {
		Id   uuid.UUID `json:"id"`
		Name string    `json:"name"`
	}, len(res.Unreliable))
	for i, c := range res.Unreliable {
		out.Unreliable[i].Id, out.Unreliable[i].Name = c.CampaignID, c.Name
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// SetMessageAutoReply implements api.ServerInterface.
func (h *Handler) SetMessageAutoReply(w http.ResponseWriter, r *http.Request, conversation api.ConversationId, message uuid.UUID) {
	var req api.SetMessageAutoReplyRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	k, err := h.svc.Correct(r.Context(), principal.From(r.Context()), conversation, message, req.Automatic)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, messaging.AutoReplyToAPI(k))
}
