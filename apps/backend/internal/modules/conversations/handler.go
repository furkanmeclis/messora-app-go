package conversations

import (
	"encoding/json"
	"errors"
	"log/slog"
	"mime"
	"net/http"
	"path"
	"slices"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/linkpreview"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Most conversations one request may name (the same as in the spec).
const (
	maxListIDs = 100
	maxBulkIDs = 500
)

// Handler serves the inbox operations.
type Handler struct {
	svc *Service
	log *slog.Logger
	now func() time.Time
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler {
	return &Handler{svc: svc, log: log, now: time.Now}
}

func (h *Handler) fail(w http.ResponseWriter, r *http.Request, err error) {
	httpx.WriteError(w, r, err, h.log)
}

// conversationToAPI is c as the API shows it; in Departments mode with the
// department, routing and the caller's access.
func conversationToAPI(c db.ListConversationsRow, now time.Time, v Viewer, a Access) api.Conversation {
	open, expires := windowExpiry(c.LastInboundAt, now)
	out := api.Conversation{Id: c.ID, Status: api.ConversationStatus(c.Status), UnreadCount: c.UnreadCount,
		Contact: api.ConversationContact{Id: c.ContactID, Phone: c.PhoneE164, WaUserId: &c.WaUserID, WaUsername: &c.WaUsername, Name: c.ContactName, ProfileName: c.ProfileName,
			OptedOut: c.OptedOutAt != nil, AiDisabled: c.ContactAiDisabled},
		PhoneNumber:   api.ConversationPhoneNumber{Id: c.PhoneNumberID, AccountId: c.PhoneAccountID, DisplayPhoneNumber: c.DisplayPhoneNumber, VerifiedName: c.VerifiedName, Disconnected: &c.PhoneDisconnected},
		LastMessageAt: c.LastMessageAt, LastInboundAt: c.LastInboundAt, WaitingSince: waitingSince(c), WindowOpen: open, WindowExpiresAt: expires,
		ClosedAt: c.ClosedAt, CreatedAt: c.CreatedAt, OwnerType: api.ConversationOwnerType(c.OwnerType), AiMode: api.ConversationAIMode(c.AiMode),
		AiStatus: api.ConversationAiStatus(c.AiStatus), AiStatusDetail: c.AiStatusDetail, AiProfileId: c.AiProfileID, PendingHandoffId: c.PendingHandoffID,
		Overdue: &c.Overdue}
	noReply := c.NoReplyAt != nil && c.Status == "open"
	out.NoReplyNeeded = &noReply
	if c.AssigneeID != nil {
		out.Assignee = &api.UserRef{Id: *c.AssigneeID, Name: deref(c.AssigneeName)}
	}
	if c.LastDirection != nil {
		out.LastMessage = &api.ConversationLastMessage{Direction: api.ConversationLastMessageDirection(*c.LastDirection),
			Type: deref(c.LastType), Body: preview(deref(c.LastBody)), Status: deref(c.LastStatus),
			Source: c.LastSource, SentBy: c.LastSentBy, UnsupportedKind: nonEmpty(c.LastUnsupportedKind)}
		if c.LastAuthorID != nil && c.LastAuthorName != nil && writtenByPerson(*c.LastDirection, deref(c.LastSource), c.LastSentBy) {
			out.LastMessage.Author = &api.UserRef{Id: *c.LastAuthorID, Name: *c.LastAuthorName}
		}
	}
	if v.DeptMode {
		if c.DepartmentID != nil {
			out.Department = &api.DepartmentRef{Id: *c.DepartmentID, Name: deref(c.DepartmentName), Code: deref(c.DepartmentCode)}
		}
		st := api.ConversationRoutingState(c.RoutingState)
		out.RoutingState = &st
		if c.RoutingReason != nil {
			r := api.ConversationRoutingReason(*c.RoutingReason)
			out.RoutingReason = &r
		}
		acc := api.ConversationAccess(a.String())
		out.Access = &acc
	}
	return out
}

// rowAccess is v's access to a listed row: a row the rule alone does not
// open was listed through a read-only grant.
func rowAccess(v Viewer, c db.ListConversationsRow) Access {
	if a := v.Access(db.Conversation{ID: c.ID, AssigneeID: c.AssigneeID, DepartmentID: c.DepartmentID, RoutingState: c.RoutingState}, false); a != AccessNone {
		return a
	}
	return AccessReadOnly
}

func nonEmpty(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// preview shortens a message body for the list.
func preview(s string) string {
	s = strings.Join(strings.Fields(s), " ")
	if r := []rune(s); len(r) > 140 {
		return string(r[:139]) + "…"
	}
	return s
}

// messageToAPI converts a message of the history; reactions are the ones
// to m, reaction what m reacts to (reaction messages).
func messageToAPI(m db.Message, files []db.MediaFile, rebuilt *messaging.TemplateSnapshot,
	reactions []api.MessageReaction, reaction *api.ReactionDetails) api.InboxMessage {
	if reactions == nil {
		reactions = []api.MessageReaction{}
	}
	out := api.InboxMessage{Reactions: reactions, Reaction: reaction, Id: m.ID, Direction: api.InboxMessageDirection(m.Direction), Type: m.Type, Body: m.Body,
		Status: api.InboxMessageStatus(m.Status), Wamid: m.Wamid, ReplyToWamid: m.ReplyToWamid, Source: api.InboxMessageSource(m.Source),
		ErrorCode: m.ErrorCode, ErrorTitle: m.ErrorTitle, OccurredAt: m.OccurredAt, SentAt: m.SentAt, DeliveredAt: m.DeliveredAt,
		ReadAt: m.ReadAt, FailedAt: m.FailedAt, CreatedAt: m.CreatedAt, FailureClass: (*api.FailureClass)(m.FailureClass),
		SentBy: (*api.InboxMessageSentBy)(m.SentBy), AiUsageId: m.AiUsageID,
		EditedAt: m.EditedAt, RevokedAt: m.RevokedAt}
	if messaging.OnPhoneOnly(m) {
		p := api.ViewInApp
		out.Placeholder = &p
	}
	out.UnsupportedKind = nonEmpty(messaging.UnsupportedKind(m))
	if m.ConnectionID != nil && m.SenderKind != nil {
		out.ConnectionAuthor = &api.MessageAuthor{System: api.MessageAuthorSystemClickfix, Kind: api.MessageAuthorKind(*m.SenderKind), Id: m.SenderID, Name: deref(m.SenderName)}
	}
	snap := messaging.ParseTemplateSnapshot(m.TemplateSnapshot)
	if snap == nil {
		snap = rebuilt
	}
	if snap != nil {
		// A template's files are its header and card media, shown inside
		// the template.
		out.Template = templateToAPI(*snap, files)
		return out
	}
	if len(files) > 0 {
		f := files[len(files)-1]
		out.Media = &api.InboxMedia{Id: f.ID, MimeType: f.MimeType, Filename: f.Filename, SizeBytes: f.SizeBytes,
			Status: api.InboxMediaStatus(f.Status)}
		if f.MessageID == nil { // assetFile
			yes := true
			out.Media.LibraryAsset = &yes
		}
	}
	return out
}

func linkPreviewToAPI(m db.Message, p db.LinkPreview) *api.LinkPreview {
	link, _ := messaging.LinkOf(m)
	out := &api.LinkPreview{Url: link, Title: p.Title, Description: p.Description, SiteName: p.SiteName}
	if p.ImageKey != nil {
		out.Image = &api.LinkPreviewImage{Id: p.ID, Width: int(p.ImageWidth), Height: int(p.ImageHeight)}
	}
	return out
}

// templateToAPI converts a snapshot (the shapes match field for field) and
// points its media at Messora's copies.
func templateToAPI(s messaging.TemplateSnapshot, files []db.MediaFile) *api.TemplateSnapshot {
	link := func(md *messaging.SnapshotMedia) {
		if md == nil || md.ID == "" {
			return
		}
		for _, f := range files {
			if f.MetaMediaID != nil && *f.MetaMediaID == md.ID && f.Status != "failed" {
				id := f.ID
				md.FileID = &id
				if md.MimeType == "" {
					md.MimeType = f.MimeType
				}
				return
			}
		}
	}
	if s.Header != nil {
		h := *s.Header
		if h.Media != nil {
			md := *h.Media
			link(&md)
			h.Media = &md
		}
		s.Header = &h
	}
	cards := make([]messaging.SnapshotCard, len(s.Cards))
	for i, c := range s.Cards {
		if c.Header != nil && c.Header.Media != nil {
			h, md := *c.Header, *c.Header.Media
			link(&md)
			h.Media = &md
			c.Header = &h
		}
		cards[i] = c
	}
	s.Cards = cards
	raw, err := json.Marshal(s)
	if err != nil {
		return nil
	}
	var out api.TemplateSnapshot
	if json.Unmarshal(raw, &out) != nil {
		return nil
	}
	return &out
}

func parseCursor(c *string) (*uuid.UUID, error) {
	if c == nil {
		return nil, nil
	}
	id, err := uuid.Parse(*c)
	if err != nil {
		return nil, apperr.Validation("cursor", "Invalid cursor")
	}
	return &id, nil
}

func limitOf(l *int) int {
	if l == nil {
		return 50
	}
	return *l
}

// ListConversations implements api.ServerInterface.
func (h *Handler) ListConversations(w http.ResponseWriter, r *http.Request, p api.ListConversationsParams) {
	f := Filter{PhoneNumberID: p.PhoneNumberId, ContactID: p.ContactId, UnreadOnly: p.Unread != nil && *p.Unread}
	if p.Status != nil {
		st := string(*p.Status)
		f.Status = &st
	}
	if p.Assignee != nil {
		f.Assignee = *p.Assignee
	}
	if p.Q != nil {
		f.Query = *p.Q
	}
	if p.Ai != nil {
		f.AI = string(*p.Ai)
	}
	if p.Window != nil {
		f.Window = string(*p.Window)
		f.Now = h.now()
	}
	f.DepartmentID = p.DepartmentId
	f.Waiting = p.Waiting != nil && *p.Waiting
	f.Overdue = p.Overdue != nil && *p.Overdue
	f.AutoReplies = isTrue(p.AutoReplies)
	f.Routing = p.Routing != nil && *p.Routing
	if p.Ids != nil {
		if len(*p.Ids) > maxListIDs {
			h.fail(w, r, apperr.Validation("ids", "Ask for at most 100 conversations at once."))
			return
		}
		f.IDs = *p.Ids
	}
	cursor, err := parseCursor(p.Cursor)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	limit := limitOf(p.Limit)
	rows, v, err := h.svc.List(r.Context(), principal.From(r.Context()), f, cursor, limit+1)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	next := ""
	if len(rows) > limit {
		rows = rows[:limit]
		next = rows[limit-1].ID.String()
	}
	now := h.now()
	out := make([]api.Conversation, len(rows))
	for i, c := range rows {
		out[i] = conversationToAPI(c, now, v, rowAccess(v, c))
	}
	httpx.JSONPage(w, r, http.StatusOK, out, next)
}

// CountUnreadConversations implements api.ServerInterface.
func (h *Handler) CountUnreadConversations(w http.ResponseWriter, r *http.Request) {
	n, handedOver, v, err := h.svc.Counts(r.Context(), principal.From(r.Context()))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.UnreadConversations{Unread: int(n), WaitingHuman: int(handedOver), DepartmentIds: v.SQLDepartments()})
}

// CountInboxTabs implements api.ServerInterface.
func (h *Handler) CountInboxTabs(w http.ResponseWriter, r *http.Request) {
	n, err := h.svc.TabCounts(r.Context(), principal.From(r.Context()))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.InboxCounts{All: n.All, Mine: n.Mine, Unassigned: n.Unassigned})
}

// ListConversationAssignees implements api.ServerInterface.
func (h *Handler) ListConversationAssignees(w http.ResponseWriter, r *http.Request, p api.ListConversationAssigneesParams) {
	rows, err := h.svc.Assignees(r.Context(), p.IncludeInactive != nil && *p.IncludeInactive)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.ConversationAssignee, len(rows))
	for i, u := range rows {
		out[i] = api.ConversationAssignee{Id: u.ID, Name: u.Name, Status: api.MemberStatusValue(u.Status), Open: u.OpenCount, Waiting: u.WaitingCount,
			Overdue: u.OverdueCount, Tickets: u.TicketCount, OverdueTickets: u.OverdueTicketCount, Active: u.Active}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func (h *Handler) writeConversation(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	ctx := r.Context()
	c, a, err := h.svc.Get(ctx, principal.From(ctx), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	mode, err := h.svc.DepartmentsMode(ctx)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := conversationToAPI(c, h.now(), Viewer{DeptMode: mode}, a)
	if h.svc.autoReplies != nil {
		on, err := h.svc.autoReplies(ctx, c.PhoneNumberID)
		if err != nil {
			h.fail(w, r, err)
			return
		}
		out.AutoReplyRecognition = &on
	}
	auto, err := messaging.AutomaticRepliesOf(ctx, h.svc.q, c.ContactID, c.PhoneNumberID)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	if auto.Linked {
		out.AutomaticReplies = &api.ConversationAutomaticReplies{Paused: auto.Paused, AiReplies: api.ConversationAutomaticRepliesAiReplies(auto.AI),
			Automations: api.ConversationAutomaticRepliesAutomations(auto.Automations)}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// writeAssigned answers an assignment: who hands a conversation over may
// not see it any more, which is no error of the assignment.
func (h *Handler) writeAssigned(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	ctx := r.Context()
	c, a, err := h.svc.Get(ctx, principal.From(ctx), id)
	if errors.Is(err, errNotFound) {
		c, err = h.svc.row(ctx, id)
	}
	if err != nil {
		h.fail(w, r, err)
		return
	}
	mode, err := h.svc.DepartmentsMode(ctx)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, conversationToAPI(c, h.now(), Viewer{DeptMode: mode}, a))
}

// GetConversation implements api.ServerInterface.
func (h *Handler) GetConversation(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	h.writeConversation(w, r, id)
}

// ListConversationMessages implements api.ServerInterface.
func (h *Handler) ListConversationMessages(w http.ResponseWriter, r *http.Request, id api.ConversationId, p api.ListConversationMessagesParams) {
	cursor, err := parseCursor(p.Cursor)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	limit := limitOf(p.Limit)
	rows, extras, err := h.svc.Messages(r.Context(), principal.From(r.Context()), id, cursor, limit+1)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	next := ""
	if len(rows) > limit {
		rows = rows[:limit]
		next = rows[limit-1].ID.String()
	}
	out := make([]api.InboxMessage, len(rows))
	for i, m := range rows {
		var rebuilt *messaging.TemplateSnapshot
		if t, ok := extras.Templates[m.ID]; ok {
			rebuilt = &t
		}
		var reactions []api.MessageReaction
		if m.Wamid != nil {
			reactions = extras.Reactions[*m.Wamid]
		}
		// The history lists a reaction only when its target is not stored.
		out[i] = messageToAPI(m, extras.Media[m.ID], rebuilt, reactions, messaging.UnresolvedReactionDetails(m))
		if p, ok := extras.Links[m.ID]; ok {
			out[i].LinkPreview = linkPreviewToAPI(m, p)
		}
		if a, ok := extras.Authors[m.ID]; ok {
			out[i].Author = &a
		}
		if slices.Contains(extras.CampaignTests, m.ID) {
			test := true
			out[i].CampaignTest = &test
		}
		out[i].AutoReply = extras.AutoReplies[m.ID]
	}
	httpx.JSONPage(w, r, http.StatusOK, out, next)
}

// ReplyToConversation implements api.ServerInterface.
func (h *Handler) ReplyToConversation(w http.ResponseWriter, r *http.Request, id api.ConversationId, _ api.ReplyToConversationParams) {
	var req api.ReplyRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	in, params, err := replyInput(req)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	if in.Sender, err = messaging.SenderFrom(principal.From(r.Context()), req.Sender); err != nil {
		h.fail(w, r, err)
		return
	}
	m, err := h.svc.Reply(r.Context(), principal.From(r.Context()), id, in, params)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	reaction, err := h.svc.ReactionDetails(r.Context(), m)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusAccepted, messageToAPI(m, nil, nil, nil, reaction))
}

// replyInput maps the request onto messaging's input; validation of the
// content itself is messaging's.
func replyInput(req api.ReplyRequest) (messaging.SendInput, *campaigns.Params, error) {
	in := messaging.SendInput{Type: string(req.Type), IncludeUnknownConsent: req.IncludeUnknownConsent != nil && *req.IncludeUnknownConsent}
	var params *campaigns.Params
	in.Seen = req.IfLastMessageId
	if req.ReplyTo != nil {
		in.ReplyTo = *req.ReplyTo
	}
	if t := req.Text; t != nil {
		// Unless the caller says otherwise, the customer sees the preview of
		// the same links the thread shows one for (never of signed ones).
		_, preview := linkpreview.First(t.Body)
		if t.PreviewUrl != nil {
			preview = *t.PreviewUrl
		}
		in.Text = &whatsapp.Text{Body: t.Body, PreviewURL: preview}
	}
	if t := req.Template; t != nil {
		in.Template = &whatsapp.Template{Name: t.Name, Language: whatsapp.TemplateLanguage{Code: t.Language}}
		if t.Components != nil {
			raw, _ := json.Marshal(*t.Components)
			if err := json.Unmarshal(raw, &in.Template.Components); err != nil {
				return in, nil, apperr.Validation("template.components", "Components do not match Meta's format.")
			}
		}
		if t.Params != nil {
			raw, _ := json.Marshal(*t.Params)
			params = &campaigns.Params{}
			if err := json.Unmarshal(raw, params); err != nil {
				return in, nil, apperr.Validation("template.params", "The template parameters are malformed.")
			}
		}
	}
	if m := req.Media; m != nil {
		in.Media = &whatsapp.Media{ID: deref(m.Id), Link: deref(m.Link), Caption: deref(m.Caption), Filename: deref(m.Filename)}
		if m.AssetId != nil {
			in.Media.AssetID = m.AssetId.String()
		}
	}
	if x := req.Reaction; x != nil {
		// The message's id here; Service.Reply resolves it to its wamid.
		in.Reaction = &whatsapp.Reaction{MessageID: x.MessageId.String(), Emoji: x.Emoji}
	}
	return in, params, nil
}

// AssignConversation implements api.ServerInterface.
func (h *Handler) AssignConversation(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	var req api.AssignConversationRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	if err := h.svc.Assign(r.Context(), principal.From(r.Context()), id, req.AssigneeId); err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeAssigned(w, r, id)
}

// HandOverConversations implements api.ServerInterface.
func (h *Handler) HandOverConversations(w http.ResponseWriter, r *http.Request) {
	var req api.HandOverConversationsRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	n, err := h.svc.HandOver(r.Context(), principal.From(r.Context()), HandOverInput{From: req.FromUserId, To: string(req.To),
		User: req.AssigneeId, Department: req.DepartmentId})
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.HandOverConversationsResult{Moved: n})
}

// MarkConversationsRead implements api.ServerInterface.
func (h *Handler) MarkConversationsRead(w http.ResponseWriter, r *http.Request) {
	var req api.MarkConversationsReadRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	in := BulkReadInput{DryRun: isTrue(req.DryRun), AsOf: req.AsOf}
	if req.ConversationIds != nil {
		in.IDs = *req.ConversationIds
	}
	if len(in.IDs) > maxBulkIDs {
		h.fail(w, r, apperr.Validation("conversation_ids", "Choose at most 500 conversations at once."))
		return
	}
	if f := req.Filter; f != nil {
		in.Filter = h.filterOf(f)
	}
	n, asOf, err := h.svc.MarkManyRead(r.Context(), principal.From(r.Context()), in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.MarkConversationsReadResult{Count: n, AsOf: asOf})
}

// filterOf is the filter of a bulk action's body.
func (h *Handler) filterOf(f *api.ConversationFilter) *Filter {
	return &Filter{Status: (*string)(f.Status), Assignee: deref(f.Assignee), UnreadOnly: isTrue(f.Unread), Waiting: isTrue(f.Waiting), Overdue: isTrue(f.Overdue),
		PhoneNumberID: f.PhoneNumberId, ContactID: f.ContactId, Query: deref(f.Q), AI: deref((*string)(f.Ai)), Window: deref((*string)(f.Window)),
		Now: h.now(), DepartmentID: f.DepartmentId, Routing: isTrue(f.Routing), AutoReplies: isTrue(f.AutoReplies)}
}

func isTrue(b *bool) bool { return b != nil && *b }

// MarkConversationsNoReplyNeeded implements api.ServerInterface.
func (h *Handler) MarkConversationsNoReplyNeeded(w http.ResponseWriter, r *http.Request) {
	var req api.MarkNoReplyNeededRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	in := BulkNoReplyInput{DryRun: isTrue(req.DryRun), AsOf: req.AsOf, HandedOver: isTrue(req.IncludeHandedOver)}
	if req.ConversationIds != nil {
		in.IDs = *req.ConversationIds
	}
	if len(in.IDs) > maxBulkIDs {
		h.fail(w, r, apperr.Validation("conversation_ids", "Choose at most 500 conversations at once."))
		return
	}
	if req.Filter != nil {
		in.Filter = h.filterOf(req.Filter)
	}
	res, err := h.svc.MarkManyNoReply(r.Context(), principal.From(r.Context()), in)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.MarkNoReplyNeededResult{Marked: res.Marked, Skipped: res.Skipped, HandedOver: res.HandedOver,
		AsOf: res.AsOf, BatchId: res.Batch})
}

// UndoConversationsNoReplyNeeded implements api.ServerInterface.
func (h *Handler) UndoConversationsNoReplyNeeded(w http.ResponseWriter, r *http.Request, id api.NoReplyBatchId) {
	restored, skipped, err := h.svc.UndoManyNoReply(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.UndoNoReplyNeededResult{Restored: restored, Skipped: skipped})
}

// SetNoReplyNeeded implements api.ServerInterface.
func (h *Handler) SetNoReplyNeeded(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	var req api.NoReplyNeededRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	if err := h.svc.SetNoReplyNeeded(r.Context(), principal.From(r.Context()), id, req.NoReplyNeeded); err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeConversation(w, r, id)
}

func (h *Handler) setStatus(w http.ResponseWriter, r *http.Request, id uuid.UUID, status string) {
	if err := h.svc.SetStatus(r.Context(), principal.From(r.Context()), id, status); err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeConversation(w, r, id)
}

// CloseConversation implements api.ServerInterface.
func (h *Handler) CloseConversation(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	h.setStatus(w, r, id, "closed")
}

// ReopenConversation implements api.ServerInterface.
func (h *Handler) ReopenConversation(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	h.setStatus(w, r, id, "open")
}

// SetAutomaticReplies implements api.ServerInterface.
func (h *Handler) SetAutomaticReplies(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	var req api.AutomaticRepliesRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	if err := h.svc.SetAutomaticReplies(r.Context(), principal.From(r.Context()), id, req.Paused); err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeConversation(w, r, id)
}

// MarkConversationRead implements api.ServerInterface.
func (h *Handler) MarkConversationRead(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	if err := h.svc.MarkRead(r.Context(), principal.From(r.Context()), id); err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeConversation(w, r, id)
}

// TypeInConversation implements api.ServerInterface. The indicator is
// fire-and-forget: a failure at WhatsApp never reaches the agent.
func (h *Handler) TypeInConversation(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	if err := h.svc.Typing(r.Context(), principal.From(r.Context()), id); err != nil {
		var ae *apperr.Error
		if !errors.As(err, &ae) {
			h.log.ErrorContext(r.Context(), "typing indicator", "conversation_id", id, "err", err)
			w.WriteHeader(http.StatusNoContent)
			return
		}
		h.fail(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ListConversationEvents implements api.ServerInterface.
func (h *Handler) ListConversationEvents(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	rows, err := h.svc.Events(r.Context(), principal.From(r.Context()), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.ConversationEvent, len(rows))
	for i, e := range rows {
		out[i] = api.ConversationEvent{Id: e.ID, Kind: api.ConversationEventKind(e.Kind), ActorType: api.ConversationEventActorType(e.ActorType),
			ActorName: e.ActorName, CreatedAt: e.CreatedAt}
		if e.AssigneeID != nil {
			out[i].Assignee = &api.UserRef{Id: *e.AssigneeID, Name: deref(e.AssigneeName)}
		}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// DownloadConversationMedia implements api.ServerInterface.
func (h *Handler) DownloadConversationMedia(w http.ResponseWriter, r *http.Request, id api.ConversationId, mediaID api.MediaId, p api.DownloadConversationMediaParams) {
	f, key, err := h.svc.OpenMedia(r.Context(), principal.From(r.Context()), id, mediaID)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	ctype, disp := mediaHeaders(f.MimeType, f.Filename, f.ID)
	// Local files are served here with Content-Length and range support
	// (audio and video seeking); S3 objects redirect to a short-lived
	// presigned URL carrying the same type and disposition.
	o := storage.ServeOptions{ContentType: ctype, ContentDisposition: disp}
	switch {
	case !strings.HasPrefix(disp, "inline"):
		o.CacheControl = storage.CacheNone
		err = storage.Serve(w, r, h.svc.MediaStore().Store(), key, o)
	case p.Preview != nil && *p.Preview:
		err = h.svc.previews.Serve(w, r, key, f.MimeType, o)
	default:
		o.CacheControl, o.ETag = storage.CacheImmutable, storage.KeyETag(key, "")
		err = storage.Serve(w, r, h.svc.MediaStore().Store(), key, o)
	}
	if errors.Is(err, storage.ErrNotFound) {
		h.svc.MediaMissing(r.Context(), mediaID)
		h.fail(w, r, apperr.NotFound("Media not found."))
		return
	}
	if err != nil {
		h.fail(w, r, err)
	}
}

// inlineTypes are rendered by browsers without running code; everything
// else (SVG, HTML, PDF, office files …) is downloaded.
var inlineTypes = map[string]bool{
	"image/jpeg": true, "image/png": true, "image/webp": true, "image/gif": true,
	"video/mp4": true, "video/3gpp": true,
	"audio/ogg": true, "audio/mpeg": true, "audio/aac": true, "audio/mp4": true, "audio/amr": true, "audio/opus": true,
}

var extensions = map[string]string{
	"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif", "video/mp4": ".mp4",
	"video/3gpp": ".3gp", "audio/ogg": ".ogg", "audio/mpeg": ".mp3", "audio/aac": ".aac", "audio/mp4": ".m4a",
	"audio/amr": ".amr", "application/pdf": ".pdf", "text/plain": ".txt",
}

// mediaHeaders returns a safe Content-Type and Content-Disposition for a
// stored file. Meta's MIME type is only trusted after parsing.
func mediaHeaders(mimeType, filename string, id uuid.UUID) (contentType, disposition string) {
	mt, params, err := mime.ParseMediaType(mimeType)
	contentType = "application/octet-stream"
	if err == nil && strings.Count(mt, "/") == 1 {
		// Only well-formed parameters such as codecs survive.
		keep := map[string]string{}
		for k, v := range params {
			if k == "codecs" || k == "charset" {
				keep[k] = v
			}
		}
		if ct := mime.FormatMediaType(mt, keep); ct != "" {
			contentType = ct
		}
	} else {
		mt = ""
	}
	kind := "attachment"
	if inlineTypes[mt] {
		kind = "inline"
	}
	name := cleanFilename(filename)
	if name == "" {
		name = "media-" + id.String() + extensions[mt]
	}
	disposition = mime.FormatMediaType(kind, map[string]string{"filename": name})
	if disposition == "" {
		disposition = kind
	}
	return contentType, disposition
}

// cleanFilename keeps the base name without control characters, quotes or
// separators, at most 200 characters.
func cleanFilename(s string) string {
	s = path.Base(strings.ReplaceAll(s, `\`, "/"))
	if s == "." || s == "/" || s == ".." {
		return ""
	}
	s = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || r == '"' || r == '/' || r == '\\' {
			return -1
		}
		return r
	}, s)
	s = strings.TrimSpace(s)
	if r := []rune(s); len(r) > 200 {
		s = string(r[:200])
	}
	return s
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

// RouteConversation implements api.ServerInterface.
func (h *Handler) RouteConversation(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	var req api.ClassifierAnswer
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	ctx := r.Context()
	c, err := h.svc.Route(ctx, id, req.Department, deref(req.Assignee), deref(req.Note))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	mode, err := h.svc.DepartmentsMode(ctx)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	var out api.RouteConversationResponse
	out.Data.Conversation = conversationToAPI(c, h.now(), Viewer{DeptMode: mode}, AccessFull)
	out.Data.RoutingReason = api.RouteConversationResponseDataRoutingReasonExternal
	httpx.JSON(w, r, http.StatusOK, out.Data)
}

// TransferConversation implements api.ServerInterface.
func (h *Handler) TransferConversation(w http.ResponseWriter, r *http.Request, id api.ConversationId, _ api.TransferConversationParams) {
	var req api.TransferConversationInput
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	ctx := r.Context()
	t, c, a, err := h.svc.Transfer(ctx, principal.From(ctx), id, req.DepartmentId, req.AssigneeId, deref(req.Note))
	if err != nil {
		h.fail(w, r, err)
		return
	}
	var out api.TransferConversationResponse
	out.Data.Transfer = t
	out.Data.Conversation = conversationToAPI(c, h.now(), Viewer{DeptMode: true}, a)
	httpx.JSON(w, r, http.StatusOK, out.Data)
}

// TakeConversation implements api.ServerInterface.
func (h *Handler) TakeConversation(w http.ResponseWriter, r *http.Request, id api.ConversationId) {
	ctx := r.Context()
	c, a, err := h.svc.Take(ctx, principal.From(ctx), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.JSON(w, r, http.StatusOK, conversationToAPI(c, h.now(), Viewer{DeptMode: true}, a))
}
