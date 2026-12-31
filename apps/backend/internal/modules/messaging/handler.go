package messaging

import (
	"encoding/json"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Handler serves the message operations.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func (h *Handler) toAPI(r *http.Request, m db.Message) (api.Message, error) {
	c, err := h.svc.q.GetContact(r.Context(), m.ContactID)
	if err != nil {
		return api.Message{}, err
	}
	ids, err := h.svc.q.ContactWhatsAppIDs(r.Context(), []uuid.UUID{c.ID})
	if err != nil {
		return api.Message{}, err
	}
	var wa db.ContactWhatsAppIDsRow
	if len(ids) == 1 {
		wa = ids[0]
	}
	reactions, err := ReactionsOf(r.Context(), h.svc.q, m)
	if err != nil {
		return api.Message{}, err
	}
	reaction, err := ReactionDetails(r.Context(), h.svc.q, m)
	if err != nil {
		return api.Message{}, err
	}
	auto, err := AutoReplies(r.Context(), h.svc.q, []db.Message{m})
	if err != nil {
		return api.Message{}, err
	}
	return api.Message{AutoReply: auto[m.ID], Reactions: reactions, Reaction: reaction, Id: m.ID, PhoneNumberId: m.PhoneNumberID, ContactId: m.ContactID, To: c.Phone(), WaUserId: &wa.WaUserID, WaUsername: &wa.WaUsername,
		Direction: api.MessageDirection(m.Direction), Wamid: m.Wamid, Type: m.Type, Body: m.Body,
		Status: api.MessageStatus(m.Status), ErrorCode: m.ErrorCode, ErrorTitle: m.ErrorTitle, SentAt: m.SentAt,
		DeliveredAt: m.DeliveredAt, ReadAt: m.ReadAt, FailedAt: m.FailedAt, CreatedAt: m.CreatedAt,
		PricingCategory: m.PricingCategory, PricingType: m.PricingType, CostAmount: numericString(m.CostAmount),
		CostCurrency: m.CostCurrency, FailureClass: (*api.FailureClass)(m.FailureClass), NextAttemptAt: m.NextAttemptAt}, nil
}

// numericString renders a numeric as a plain decimal ("0.0436"), nil for NULL.
func numericString(n pgtype.Numeric) *string {
	if !n.Valid {
		return nil
	}
	f, err := n.Float64Value()
	if err != nil || !f.Valid {
		return nil
	}
	s := strconv.FormatFloat(f.Float64, 'f', -1, 64)
	return &s
}

// SendMessage implements api.ServerInterface.
func (h *Handler) SendMessage(w http.ResponseWriter, r *http.Request, _ api.SendMessageParams) {
	var req api.SendMessageRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if (req.To == nil) == (req.ContactId == nil) {
		httpx.WriteError(w, r, apperr.Validation("to", "Name the recipient with either to (a phone number) or contact_id."), h.log)
		return
	}
	p := principal.From(r.Context())
	if err := h.svc.checkOpen(r.Context(), p, req.PhoneNumberId, req.ContactId); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	in := SendInput{PhoneNumberID: req.PhoneNumberId, To: deref(req.To), ContactID: req.ContactId, Type: string(req.Type), Source: "api"}
	var err error
	if in.Sender, err = SenderFrom(p, req.Sender); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	if p.Kind == principal.KindUser {
		in.Source, in.CreatedBy = "panel", &p.ID
	} else {
		in.CreatedBy = &p.ID
	}
	in.IncludeUnknownConsent = p.InPerson() || (req.IncludeUnknownConsent != nil && *req.IncludeUnknownConsent)
	if req.ReplyTo != nil {
		in.ReplyTo = *req.ReplyTo
	}
	if t := req.Text; t != nil {
		in.Text = &whatsapp.Text{Body: t.Body, PreviewURL: t.PreviewUrl != nil && *t.PreviewUrl}
	}
	if t := req.Template; t != nil {
		in.Template = &whatsapp.Template{Name: t.Name, Language: whatsapp.TemplateLanguage{Code: t.Language}}
		if t.Components != nil {
			raw, _ := json.Marshal(*t.Components)
			if err := json.Unmarshal(raw, &in.Template.Components); err != nil {
				httpx.WriteError(w, r, validation("template.components", "Components do not match Meta's format."), h.log)
				return
			}
		}
		if t.Params != nil {
			raw, _ := json.Marshal(*t.Params)
			if err := h.svc.fillTemplate(r.Context(), &in, raw); err != nil {
				httpx.WriteError(w, r, err, h.log)
				return
			}
		}
	}
	if m := req.Media; m != nil {
		in.Media = &whatsapp.Media{ID: deref(m.Id), Link: deref(m.Link), Caption: deref(m.Caption), Filename: deref(m.Filename)}
		if m.AssetId != nil {
			in.Media.AssetID = m.AssetId.String()
		}
	}
	if l := req.Location; l != nil {
		in.Location = &whatsapp.Location{Latitude: l.Latitude, Longitude: l.Longitude, Name: deref(l.Name), Address: deref(l.Address)}
	}
	if x := req.Reaction; x != nil {
		in.Reaction = &whatsapp.Reaction{MessageID: x.MessageId, Emoji: x.Emoji}
	}
	if req.Interactive != nil {
		in.Interactive, _ = json.Marshal(*req.Interactive)
	}
	m, err := h.svc.Queue(r.Context(), in)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out, err := h.toAPI(r, m)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusAccepted, out)
}

// GetMessage implements api.ServerInterface.
func (h *Handler) GetMessage(w http.ResponseWriter, r *http.Request, id api.MessageId) {
	m, err := h.svc.Get(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out, err := h.toAPI(r, m)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UploadMedia implements api.ServerInterface; the body is the file.
func (h *Handler) UploadMedia(w http.ResponseWriter, r *http.Request, p api.UploadMediaParams) {
	if err := h.svc.checkOpen(r.Context(), principal.From(r.Context()), p.PhoneNumberId, nil); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	m, err := h.svc.Upload(r.Context(), p.PhoneNumberId, p.Filename, r.Header.Get("Content-Type"), r.ContentLength, r.Body)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, api.UploadedMedia{Id: m.ID, MimeType: m.MimeType, Filename: m.Filename, Size: m.Size, ExpiresAt: m.ExpiresAt})
}
