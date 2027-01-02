// Package conversations is the inbox: one conversation per customer and
// business number, derived from messages (see messaging/conversation.go,
// which keeps it current in the transaction of every message write).
//
// Visibility rules, enforced on every operation (visibility.go, Viewer):
//   - conversations.read_all sees every conversation;
//   - conversations.read alone sees conversations assigned to the caller or
//     to nobody; in Departments mode, those of the caller's departments
//     (read-only after a transfer, with a grant), never while routing runs.
//
// A conversation the caller may not see answers 404, exactly like one that
// does not exist.
package conversations

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/activity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/automation/trigger"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/realtime"
	"github.com/furkanmeclis/messora-app-go/internal/modules/settings"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mediapreview"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Permissions.
const (
	PermRead    = "conversations.read"
	PermReadAll = "conversations.read_all"
	PermAssign  = "conversations.assign"
	PermReply   = "conversations.reply"
)

// Service implements the inbox.
type Service struct {
	pool     *pgxpool.Pool
	q        *db.Queries
	msg      *messaging.Service
	media    *messaging.MediaStore
	scratch  string // of customers' files being read
	previews *mediapreview.Maker
	ai       *ai.Service // nil: no AI reply loop
	citer    Citer       // nil without the knowledge base
	debounce time.Duration
	clock    func() time.Time // of held replies; nil = time.Now
	log      *slog.Logger
	timezone func(ctx context.Context) string // SetTimezone
	// readOnly reports a read-only subscription: the AI
	// does not answer while it is.
	readOnly func(ctx context.Context) bool
	// deptMode reports Departments mode (nil: never).
	deptMode func(ctx context.Context) (bool, error)
	// routeAnswer places by a classifier's answer (nil: not offered).
	routeAnswer RouteAnswer
	// transfer moves a conversation to another department (nil: not
	// offered).
	transfer TransferFunc
	take     TakeFunc
	// handOver moves a conversation to a department in a bulk hand-over.
	handOver HandOverFunc
	// waitingAlerts are the company's waiting times, slaActive whether
	// response targets go before them (SetWaiting).
	waitingAlerts func(ctx context.Context) (settings.WaitingAlerts, error)
	slaActive     func(ctx context.Context) (bool, error)
	noReplyHook   NoReplyHook
	deliverWaits  WaitDelivery // SetWaitDelivery
	autoReplies   func(ctx context.Context, phone uuid.UUID) (bool, error)
	// autoDepts is Departments mode for automation steps (nil: none).
	autoDepts AutomationDepartments
	// deptNotes is departments-notes (nil: none).
	deptNotes DepartmentNotes
	// templateCheck is Departments mode's template rule (nil: none).
	templateCheck TemplateCheck
	// memberPrincipal loads a member's principal (SetMemberPrincipal).
	memberPrincipal func(ctx context.Context, userID uuid.UUID) (*principal.Principal, error)
}

// SetReadOnly installs billing's read-only check.
func (s *Service) SetReadOnly(fn func(ctx context.Context) bool) { s.readOnly = fn }

// New returns the service.
func New(pool *pgxpool.Pool, msg *messaging.Service, media *messaging.MediaStore, log *slog.Logger) *Service {
	s := &Service{pool: pool, q: db.New(pool), msg: msg, media: media, log: log, debounce: DefaultDebounce}
	if media != nil {
		s.previews = mediapreview.New(media.Store(), log)
	}
	return s
}

var errNotFound = apperr.NotFound("Conversation not found.")

// SeesAll reports whether p may read every conversation.
func SeesAll(p *principal.Principal) bool { return p != nil && p.Has(PermReadAll) }

// CanRead is the realtime channel check for users with conversations.read.
func (s *Service) CanRead(ctx context.Context, p *principal.Principal, id uuid.UUID) (bool, error) {
	_, err := s.load(ctx, s.q, p, id, AccessReadOnly)
	if errors.Is(err, errNotFound) {
		return false, nil
	}
	return err == nil, err
}

// ChangedSince lists the conversations in scope that changed at or after
// since and are visible to p, oldest change first (realtime re-sync).
func (s *Service) ChangedSince(ctx context.Context, p *principal.Principal, scope realtime.ConversationScope, since time.Time, limit int) ([]db.Conversation, error) {
	if p == nil {
		return nil, errNotFound
	}
	v, err := s.ViewerFor(ctx, s.q, p)
	if err != nil {
		return nil, err
	}
	return s.q.ListConversationsChangedSince(ctx, db.ListConversationsChangedSinceParams{Since: since, SeeAll: v.SeesAll, ViewerID: p.ID,
		DeptMode: v.DeptMode, MyDepartments: v.SQLDepartments(), OnlyUnassigned: scope.Unassigned, AssigneeID: scope.Assignee, ID: scope.ID,
		DepartmentID: scope.Department, Lim: int32(min(limit, 1000))}) //nolint:gosec // bounded above
}

// Filter narrows a listing.
type Filter struct {
	Status     *string
	Assignee   string // "", "me", "unassigned" or a user ID
	UnreadOnly bool
	// Waiting lists only open conversations waiting for an answer, the
	// longest wait first.
	Waiting bool
	// Overdue lists only open conversations whose customer has waited too
	// long.
	Overdue       bool
	PhoneNumberID *uuid.UUID
	ContactID     *uuid.UUID
	Query         string
	// AI is "", "ai" (the AI owns it) or "waiting_human" (open, handed over
	// and not taken; the longest wait first).
	AI           string
	Window       string    // "", "open", "closing" (open, ends within messaging.WindowClosingThreshold) or "closed"
	Now          time.Time // clock for Window; zero means time.Now()
	DepartmentID *uuid.UUID
	// Routing lists only conversations whose routing runs (read_all).
	Routing bool
	// IDs lists only those of these conversations (nil: any).
	IDs []uuid.UUID
	// AutoReplies lists only waiting conversations (Waiting is implied)
	// whose customer wrote nothing but automatic messages since they wait.
	AutoReplies bool
}

// narrow resolves AutoReplies: it names the conversations.
func (s *Service) narrow(ctx context.Context, f Filter) (Filter, error) {
	if !f.AutoReplies {
		return f, nil
	}
	ids, err := s.q.AutomaticWaitIDs(ctx, f.IDs)
	f.Waiting, f.IDs = true, ids
	return f, err
}

// params turns f into query parameters for p.
func (f Filter) params(p *principal.Principal, v Viewer) (db.ListConversationsParams, error) {
	out := db.ListConversationsParams{SeeAll: v.SeesAll, ViewerID: p.ID, DeptMode: v.DeptMode, MyDepartments: v.SQLDepartments(),
		Status: f.Status, PhoneNumberID: f.PhoneNumberID, ContactID: f.ContactID, OnlyUnread: f.UnreadOnly, OnlyOverdue: f.Overdue, DepartmentID: f.DepartmentID, Ids: f.IDs, Numbers: p.OpenNumbers(),
		OnlyRouting: f.Routing && v.SeesAll,
		// Threads with only campaign messages show where someone looks for them.
		WithCampaignOnly: strings.TrimSpace(f.Query) != "" || f.ContactID != nil || f.Window == "closed"}
	switch f.AI {
	case "":
	case "ai":
		owner := string(OwnerAI)
		out.OwnerType = &owner
	case "waiting_human":
		out.OnlyPendingHandoff = true
	default:
		return out, apperr.Validation("ai", "Use ai or waiting_human.")
	}
	switch f.Window {
	case "":
	case "open", "closing", "closed":
		now := f.Now
		if now.IsZero() {
			now = time.Now()
		}
		w := f.Window
		out.ServiceWindow = &w
		out.WindowFloor = now.Add(-messaging.ServiceWindow)
		out.WindowClosingCeil = out.WindowFloor.Add(messaging.WindowClosingThreshold)
	default:
		return out, apperr.Validation("window", "Use open, closing or closed.")
	}
	switch a := strings.TrimSpace(f.Assignee); a {
	case "":
	case "me":
		out.AssigneeID = &p.ID
	case "unassigned":
		out.OnlyUnassigned = true
	default:
		id, err := uuid.Parse(a)
		if err != nil {
			return out, apperr.Validation("assignee", "Use me, unassigned or a user ID.")
		}
		out.AssigneeID = &id
	}
	if q := strings.TrimSpace(f.Query); q != "" {
		if len([]rune(q)) > 100 {
			return out, apperr.Validation("q", "Search is limited to 100 characters.")
		}
		esc := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(q)
		like := "%" + esc + "%"
		out.Q = &like
		out.PhoneQ = phoneQuery(q)
		// "@ayse" and "ayse" both find the WhatsApp username.
		if u := strings.TrimPrefix(esc, "@"); u != "" {
			out.UsernameQ = "%" + u + "%"
		}
	}
	return out, nil
}

// phoneQuery is the pattern a typed phone number is searched with: numbers
// are written with spaces and a leading 0 ("0532 411 28 78") but stored as
// +905324112878. Nil when q is no part of a number.
func phoneQuery(q string) *string {
	digits := strings.Map(func(r rune) rune {
		if strings.ContainsRune(" +-()./\u00a0", r) {
			return -1
		}
		return r
	}, q)
	digits = strings.TrimLeft(digits, "0")
	if len(digits) < 3 || strings.Trim(digits, "0123456789") != "" {
		return nil
	}
	like := "%" + digits + "%"
	return &like
}

// List returns up to limit conversations visible to p, most recent first,
// after the cursor conversation, and p as their viewer.
func (s *Service) List(ctx context.Context, p *principal.Principal, f Filter, cursor *uuid.UUID, limit int) ([]db.ListConversationsRow, Viewer, error) {
	v, err := s.ViewerFor(ctx, s.q, p)
	if err != nil {
		return nil, v, err
	}
	rows, err := s.list(ctx, p, v, f, cursor, limit)
	return rows, v, err
}

func (s *Service) list(ctx context.Context, p *principal.Principal, v Viewer, f Filter, cursor *uuid.UUID, limit int) ([]db.ListConversationsRow, error) {
	f, err := s.narrow(ctx, f)
	if err != nil {
		return nil, err
	}
	params, err := f.params(p, v)
	if err != nil {
		return nil, err
	}
	if cursor != nil {
		c, err := s.q.GetConversation(ctx, *cursor)
		if errors.Is(err, pgx.ErrNoRows) || (err == nil && !p.Sees(c.PhoneNumberID)) {
			return nil, apperr.Validation("cursor", "Invalid cursor")
		}
		if err != nil {
			return nil, err
		}
		params.BeforeAt, params.BeforeID = &c.LastMessageAt, &c.ID
		if f.Waiting || f.AI == "waiting_human" {
			if c.LastInboundAt != nil {
				params.BeforeAt = c.LastInboundAt
			}
			if c.WaitingSince != nil {
				params.BeforeAt = c.WaitingSince
			}
		}
	}
	params.Lim = int32(min(limit, 201)) //nolint:gosec // bounded above
	if params.LateBefore, params.Sla, err = s.late(ctx); err != nil {
		return nil, err
	}
	if f.Waiting {
		rows, err := s.q.ListWaitingConversations(ctx, db.ListWaitingConversationsParams(params))
		if err != nil {
			return nil, err
		}
		out := make([]db.ListConversationsRow, len(rows))
		for i, r := range rows {
			out[i] = db.ListConversationsRow(r)
		}
		return out, nil
	}
	if f.AI == "waiting_human" {
		rows, err := s.q.ListHandedOverConversations(ctx, db.ListHandedOverConversationsParams(params))
		if err != nil {
			return nil, err
		}
		out := make([]db.ListConversationsRow, len(rows))
		for i, r := range rows {
			out[i] = db.ListConversationsRow(r)
		}
		return out, nil
	}
	return s.q.ListConversations(ctx, params)
}

// UnreadLimit is where Counts stops counting.
const UnreadLimit = 100

// Counts are the open conversations p may read with unread messages, and
// those handed over that nobody has taken (Filter.AI "waiting_human"), each
// up to UnreadLimit; and p as their viewer.
func (s *Service) Counts(ctx context.Context, p *principal.Principal) (unread, handedOver int64, v Viewer, err error) {
	v, err = s.ViewerFor(ctx, s.q, p)
	if err != nil || !v.CanRead {
		return 0, 0, v, err
	}
	params := db.CountUnreadConversationsParams{SeeAll: v.SeesAll, ViewerID: v.UserID, DeptMode: v.DeptMode, MyDepartments: v.SQLDepartments(),
		Lim: UnreadLimit}
	if unread, err = s.q.CountUnreadConversations(ctx, params); err != nil {
		return 0, 0, v, err
	}
	handedOver, err = s.q.CountHandedOverConversations(ctx, db.CountHandedOverConversationsParams(params))
	return unread, handedOver, v, err
}

// tabCountTime is how long TabCounts may take; a number not ready by then is
// left out.
const tabCountTime = time.Second

// TabCounts are the open conversations the inbox's tabs hold for a viewer,
// each up to UnreadLimit; nil: it would have taken too long.
type TabCounts struct{ All, Mine, Unassigned *int }

// TabCounts counts the rows List gives p with status open, and with
// assignee "me" and "unassigned".
func (s *Service) TabCounts(ctx context.Context, p *principal.Principal) (out TabCounts, err error) {
	v, err := s.ViewerFor(ctx, s.q, p)
	if err != nil {
		return out, err
	}
	if !v.CanRead {
		return TabCounts{new(int), new(int), new(int)}, nil
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return out, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	// The plan depends on who asks: a generic one reads every branch's rows.
	if _, err := tx.Exec(ctx, "SET LOCAL plan_cache_mode = force_custom_plan"); err != nil {
		return out, err
	}
	q, deadline := s.q.WithTx(tx), time.Now().Add(tabCountTime)
	tab := func(mine, unassigned bool) (*int, error) {
		params := db.CountInboxTabParams{SeeAll: v.SeesAll, ViewerID: v.UserID, DeptMode: v.DeptMode, MyDepartments: v.SQLDepartments(),
			OnlyUnassigned: unassigned, Numbers: p.OpenNumbers()}
		if mine {
			params.AssigneeID = &v.UserID
		}
		total := 0
		for _, params.Written = range []bool{true, false} {
			left := time.Until(deadline).Milliseconds()
			if total >= UnreadLimit {
				break
			}
			if left <= 0 {
				return nil, nil
			}
			if _, err := tx.Exec(ctx, "SELECT set_config('statement_timeout', $1, true)", strconv.FormatInt(left, 10)); err != nil {
				return nil, err
			}
			params.Lim = int32(UnreadLimit - total) //nolint:gosec // at most UnreadLimit
			n, err := q.CountInboxTab(ctx, params)
			if err != nil {
				return nil, err
			}
			total += int(n)
		}
		return &total, nil
	}
	if out.Mine, err = tab(true, false); err == nil {
		out.Unassigned, err = tab(false, true)
	}
	switch {
	case err != nil:
	case v.SeesAll || v.DeptMode:
		out.All, err = tab(false, false)
	case out.Mine != nil && out.Unassigned != nil:
		// Nothing else is visible to this viewer.
		n := min(*out.Mine+*out.Unassigned, UnreadLimit)
		out.All = &n
	}
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "57014" && ctx.Err() == nil {
		return out, nil
	}
	return out, err
}

// Assignees lists who a conversation can be given to, and their load; with
// inactive also those who can no longer, but still have open conversations.
func (s *Service) Assignees(ctx context.Context, inactive bool) ([]db.ListAssigneesRow, error) {
	before, sla, err := s.late(ctx)
	if err != nil {
		return nil, err
	}
	return s.q.ListAssignees(ctx, db.ListAssigneesParams{LateBefore: before, Sla: sla, IncludeInactive: inactive})
}

// waitingSince is since when the customer waits for an answer: nil when the
// customer has their answer or the conversation is closed.
func waitingSince(c db.ListConversationsRow) *time.Time {
	if c.Status != "open" {
		return nil
	}
	return c.WaitingSince
}

// Get returns a conversation with its contact and number, and p's access
// to it.
func (s *Service) Get(ctx context.Context, p *principal.Principal, id uuid.UUID) (db.ListConversationsRow, Access, error) {
	_, a, err := s.loadAccess(ctx, s.q, p, id, AccessReadOnly)
	if err != nil {
		return db.ListConversationsRow{}, a, err
	}
	r, err := s.row(ctx, id)
	return r, a, err
}

// row reads the conversation without asking who may see it.
func (s *Service) row(ctx context.Context, id uuid.UUID) (db.ListConversationsRow, error) {
	before, sla, err := s.late(ctx)
	if err != nil {
		return db.ListConversationsRow{}, err
	}
	r, err := s.q.GetConversationRow(ctx, db.GetConversationRowParams{ID: id, LateBefore: before, Sla: sla})
	if errors.Is(err, pgx.ErrNoRows) {
		return db.ListConversationsRow{}, errNotFound
	}
	return db.ListConversationsRow(r), err
}

// Messages returns a page of the conversation's history, newest first,
// with the media files of those messages.
func (s *Service) Messages(ctx context.Context, p *principal.Principal, id uuid.UUID, before *uuid.UUID, limit int) ([]db.Message, ThreadExtras, error) {
	c, err := s.load(ctx, s.q, p, id, AccessReadOnly)
	if err != nil {
		return nil, ThreadExtras{}, err
	}
	rows, err := s.q.ListInboxThreadMessages(ctx, db.ListInboxThreadMessagesParams{ContactID: c.ContactID, PhoneNumberID: c.PhoneNumberID,
		BeforeID: before, Lim: int32(min(limit, 201))}) //nolint:gosec // bounded above
	if err != nil {
		return nil, ThreadExtras{}, err
	}
	ids := make([]uuid.UUID, len(rows))
	wamids := make([]string, 0, len(rows))
	for i, m := range rows {
		ids[i] = m.ID
		if m.Wamid != nil && m.Type != "reaction" {
			wamids = append(wamids, *m.Wamid)
		}
	}
	files, err := s.q.ListMediaForMessages(ctx, ids)
	if err != nil {
		return nil, ThreadExtras{}, err
	}
	x := ThreadExtras{Media: make(map[uuid.UUID][]db.MediaFile, len(files))}
	for _, f := range files {
		if f.MessageID != nil {
			x.Media[*f.MessageID] = append(x.Media[*f.MessageID], f)
		}
	}
	if x.Reactions, err = messaging.ReactionsTo(ctx, s.q, wamids); err != nil {
		return nil, ThreadExtras{}, err
	}
	if err := s.sentAssets(ctx, rows, x.Media); err != nil {
		return nil, ThreadExtras{}, err
	}
	if x.Links, err = messaging.LinkPreviews(ctx, s.q, rows); err != nil {
		return nil, ThreadExtras{}, err
	}
	if x.Authors, err = s.authors(ctx, rows); err != nil {
		return nil, ThreadExtras{}, err
	}
	if x.CampaignTests, err = s.q.ListCampaignTestsAmong(ctx, ids); err != nil {
		return nil, ThreadExtras{}, err
	}
	if x.AutoReplies, err = messaging.AutoReplies(ctx, s.q, rows); err != nil {
		return nil, ThreadExtras{}, err
	}
	x.Templates, err = s.rebuildTemplates(ctx, c.PhoneNumberID, rows)
	return rows, x, err
}

// writtenByPerson reports whether a member (or their API key) wrote it.
func writtenByPerson(direction, source string, sentBy *string) bool {
	return direction == "outbound" && (source == "panel" || source == "api") &&
		(sentBy == nil || *sentBy == activity.ActorUser)
}

// authors names the people who wrote messages themselves, by message. What a
// campaign, an automation or the AI wrote has no author, whoever set it up.
func (s *Service) authors(ctx context.Context, rows []db.Message) (map[uuid.UUID]api.UserRef, error) {
	of := map[uuid.UUID]uuid.UUID{}
	var ids []uuid.UUID
	for _, m := range rows {
		if m.CreatedBy == nil || !writtenByPerson(m.Direction, m.Source, m.SentBy) {
			continue
		}
		of[m.ID] = *m.CreatedBy
		if !slices.Contains(ids, *m.CreatedBy) {
			ids = append(ids, *m.CreatedBy)
		}
	}
	out := map[uuid.UUID]api.UserRef{}
	if len(ids) == 0 {
		return out, nil
	}
	people, err := s.q.ListMessageAuthors(ctx, ids)
	if err != nil {
		return nil, err
	}
	for msg, id := range of {
		for _, u := range people {
			if u.ID == id {
				out[msg] = api.UserRef{Id: u.ID, Name: u.Name}
			}
		}
	}
	return out, nil
}

// sentAssets adds the library files messages were sent with (an offer's
// image, a file picked from the library) to their media, with the file's
// own id: OpenMedia serves it. A deleted file leaves the caption.
func (s *Service) sentAssets(ctx context.Context, rows []db.Message, media map[uuid.UUID][]db.MediaFile) error {
	of := map[uuid.UUID]uuid.UUID{}
	var ids []uuid.UUID
	for _, m := range rows {
		if id, ok := messaging.MediaAssetOf(m); ok && len(media[m.ID]) == 0 {
			of[m.ID] = id
			ids = append(ids, id)
		}
	}
	if len(ids) == 0 {
		return nil
	}
	assets, err := s.q.ListMediaAssetsAny(ctx, ids)
	if err != nil {
		return err
	}
	byID := make(map[uuid.UUID]db.MediaAsset, len(assets))
	for _, a := range assets {
		byID[a.ID] = a
	}
	for msg, id := range of {
		if a, ok := byID[id]; ok {
			media[msg] = []db.MediaFile{assetFile(a)}
		}
	}
	return nil
}

// assetFile is a library file as the media of a message.
func assetFile(a db.MediaAsset) db.MediaFile {
	return db.MediaFile{ID: a.ID, MimeType: a.MimeType, Filename: a.Name, SizeBytes: &a.SizeBytes, StorageKey: &a.StorageKey, Status: "stored"}
}

// ThreadExtras is what a page of messages shows besides the rows: each
// message's media files, its reactions (by wamid), the preview of its link,
// the person who wrote it and the rebuilt look of older template messages.
type ThreadExtras struct {
	Media     map[uuid.UUID][]db.MediaFile
	Reactions map[string][]api.MessageReaction
	Templates map[uuid.UUID]messaging.TemplateSnapshot
	Links     map[uuid.UUID]db.LinkPreview
	Authors   map[uuid.UUID]api.UserRef
	// CampaignTests are the messages sent to try a campaign out.
	CampaignTests []uuid.UUID
	// AutoReplies are the decisions about automatic customer messages.
	AutoReplies map[uuid.UUID]*api.MessageAutoReply
}

// rebuildTemplates renders template messages stored without a snapshot
// (queued before snapshots existed) from the template's current definition
// and the parameters kept in the message's payload, best effort.
func (s *Service) rebuildTemplates(ctx context.Context, phoneNumberID uuid.UUID, rows []db.Message) (map[uuid.UUID]messaging.TemplateSnapshot, error) {
	out := map[uuid.UUID]messaging.TemplateSnapshot{}
	var account *uuid.UUID
	defs := map[[2]string]*db.MessageTemplate{}
	for _, m := range rows {
		if m.Type != "template" || len(m.TemplateSnapshot) > 0 {
			continue
		}
		sent := messaging.SentTemplate(m.Payload)
		if sent == nil {
			sent = legacyTemplateName(m.Body)
		}
		if sent == nil {
			continue
		}
		if account == nil {
			pn, err := s.q.GetPhoneNumber(ctx, phoneNumberID)
			if err != nil {
				return nil, err
			}
			account = &pn.AccountID
		}
		key := [2]string{sent.Name, sent.Language.Code}
		def, seen := defs[key]
		if !seen {
			t, err := s.q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: *account, Name: sent.Name, Language: sent.Language.Code})
			switch {
			case err == nil:
				def = &t
			case !errors.Is(err, pgx.ErrNoRows):
				return nil, err
			}
			defs[key] = def
		}
		if def == nil {
			out[m.ID] = messaging.MissingTemplateSnapshot(sent.Name, sent.Language.Code)
			continue
		}
		out[m.ID] = messaging.BuildTemplateSnapshot(*def, sent, messaging.SnapshotReconstructed)
	}
	return out, nil
}

// legacyTemplateName reads the name from an old "[template] name" body
// (the language is unknown).
func legacyTemplateName(body string) *whatsapp.Template {
	name, ok := strings.CutPrefix(body, "[template] ")
	if !ok || strings.TrimSpace(name) == "" {
		return nil
	}
	return &whatsapp.Template{Name: strings.TrimSpace(name)}
}

// Reply queues a message in the conversation, from its number. The window
// and opt-out rules are messaging.Queue's.
//
// With params, a template is filled the way campaigns fill it: the values
// are checked against the template, then placeholders such as
// {{first_name}} are resolved from the conversation's contact.
func (s *Service) Reply(ctx context.Context, p *principal.Principal, id uuid.UUID, in messaging.SendInput, params *campaigns.Params) (db.Message, error) {
	c, err := s.load(ctx, s.q, p, id, AccessFull)
	if err != nil {
		return db.Message{}, err
	}
	ct, err := s.q.GetContact(ctx, c.ContactID)
	if err != nil {
		return db.Message{}, err
	}
	if in.Template != nil && s.templateCheck != nil {
		if err := s.checkTemplate(ctx, p, c, in.Template.Name, in.Template.Language.Code); err != nil {
			return db.Message{}, err
		}
	}
	if err := s.renderParams(ctx, ct, c.PhoneNumberID, &in, params); err != nil {
		return db.Message{}, err
	}
	if in.Type == "reaction" && in.Reaction != nil {
		target, err := s.reactionTarget(ctx, c, in.Reaction.MessageID)
		if err != nil {
			return db.Message{}, err
		}
		in.Reaction.MessageID = target
	}
	in.ContactID, in.PhoneNumberID, in.CreatedBy = &ct.ID, &c.PhoneNumberID, &p.ID
	in.Source, in.SentBy = "api", string(p.Kind)
	in.IncludeUnknownConsent = in.IncludeUnknownConsent || p.InPerson()
	// While the AI asks the team, a colleague may answer from the question's
	// card this very moment: then this message is not sent as a second one.
	if in.Seen == nil && in.Type != "reaction" {
		last, err := s.q.LastMessageIfTeamAsked(ctx, c.ID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return db.Message{}, err
		}
		if err == nil {
			in.Seen = &last
		}
	}
	if p.Kind == principal.KindUser {
		in.Source = "panel"
	}
	m, err := s.msg.Queue(ctx, in)
	if err != nil {
		return m, err
	}
	// A person who answers is responsible from now on, unless somebody is.
	// A reaction is not an answer. The message is on its way whatever
	// happens here.
	switch {
	case in.Type == "reaction":
	case p.Kind == principal.KindUser:
		if err := s.answered(ctx, p, id); err != nil {
			s.log.ErrorContext(ctx, "assign after reply", "conversation_id", id, "err", err)
		}
	default:
		// Another system answered for the team: nobody has to take over what
		// waited for a person.
		if err := s.answeredByAPI(ctx, id); err != nil {
			s.log.ErrorContext(ctx, "end handoff after reply", "conversation_id", id, "err", err)
		}
	}
	return m, nil
}

// reactionTarget resolves the message a reply reacts to (its id) to its
// WhatsApp message id; it must be a sent message of conversation c.
func (s *Service) reactionTarget(ctx context.Context, c db.Conversation, messageID string) (string, error) {
	id, err := uuid.Parse(messageID)
	if err != nil {
		return "", apperr.Validation("reaction.message_id", "The message to react to is required.")
	}
	m, err := s.q.GetMessage(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (m.ContactID != c.ContactID || m.PhoneNumberID != c.PhoneNumberID || m.Type == "reaction")) {
		return "", apperr.Validation("reaction.message_id", "This message is not in the conversation.")
	}
	if err != nil {
		return "", err
	}
	if m.Wamid == nil {
		return "", apperr.Validation("reaction.message_id", "This message has not reached WhatsApp yet; react once it is sent.")
	}
	return *m.Wamid, nil
}

// ReactionDetails is messaging.ReactionDetails with the service's queries.
func (s *Service) ReactionDetails(ctx context.Context, m db.Message) (*api.ReactionDetails, error) {
	return messaging.ReactionDetails(ctx, s.q, m)
}

// change applies fn to a visible conversation in a transaction, records the
// history event and audit entry fn returns, and announces the result.
func (s *Service) change(ctx context.Context, p *principal.Principal, id uuid.UUID,
	fn func(q *db.Queries, c db.Conversation) (db.Conversation, *db.InsertConversationEventParams, *audit.Entry, error)) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := db.New(tx)
	c, err := s.load(ctx, q, p, id, AccessFull)
	if err != nil {
		return err
	}
	updated, ev, entry, err := fn(q, c)
	if err != nil {
		return err
	}
	if ev == nil { // nothing changed
		return tx.Commit(ctx)
	}
	ev.ConversationID, ev.ActorType, ev.ActorID = id, string(p.Kind), &p.ID
	if _, err := q.InsertConversationEvent(ctx, *ev); err != nil {
		return err
	}
	kind, data := ev.Kind, activity.Data{}
	switch ev.Kind {
	case "assigned", "unassigned":
		kind, data = activity.AssigneeChanged, activity.Data{"assignee_id": ev.AssigneeID}
		if ev.AssigneeID != nil {
			if u, err := q.GetAssignableUser(ctx, *ev.AssigneeID); err == nil {
				data["assignee_name"] = u.Name
			}
		}
	}
	if _, err := activity.Record(ctx, tx, q, id, kind, activity.Of(p), data); err != nil {
		return err
	}
	if entry != nil {
		entry.EntityType, entry.EntityID = "conversation", &id
		if err := audit.Record(ctx, q, *entry); err != nil {
			return err
		}
	}
	if err := realtime.PublishConversationChange(ctx, tx, c, updated); err != nil {
		return err
	}
	if err := webhooks.ConversationChanged(ctx, tx, ev.Kind, updated, ev.ActorType, ev.ActorID); err != nil {
		return err
	}
	if ev.Kind == "assigned" {
		if err := notifyAssigned(ctx, tx, q, p, updated); err != nil {
			return err
		}
	}
	if ev.Kind == "closed" {
		if err := s.endTeamQuestion(ctx, tx, q, updated, teamQuestionEnd{status: TeamQuestionCancelled}); err != nil {
			return err
		}
		// Closed by a person or an integration (automations close through
		// their own path and never trigger automations).
		if err := trigger.Emit(ctx, tx, q, trigger.Event{Type: trigger.ConversationClosed, Key: "closed:" + id.String() + ":" + uuid.Must(uuid.NewV7()).String(),
			ContactID: updated.ContactID, ConversationID: &id, PhoneNumberID: &updated.PhoneNumberID}); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// Assign gives the conversation to a user, or to nobody with nil.
func (s *Service) Assign(ctx context.Context, p *principal.Principal, id uuid.UUID, assignee *uuid.UUID) error {
	return s.change(ctx, p, id, func(q *db.Queries, c db.Conversation) (db.Conversation, *db.InsertConversationEventParams, *audit.Entry, error) {
		if sameUser(c.AssigneeID, assignee) {
			return c, nil, nil, nil
		}
		if assignee != nil {
			_, err := q.GetAssignableUser(ctx, *assignee)
			if errors.Is(err, pgx.ErrNoRows) {
				return c, nil, nil, apperr.Validation("assignee_id", "Choose an active user who can read conversations.")
			}
			if err != nil {
				return c, nil, nil, err
			}
		}
		updated, err := q.SetConversationAssignee(ctx, db.SetConversationAssigneeParams{ID: id, AssigneeID: assignee})
		if err != nil {
			return c, nil, nil, err
		}
		if assignee != nil && updated.OwnerType == string(OwnerNone) {
			// Somebody is responsible now: a person owns it.
			if updated, err = q.SetConversationOwnership(ctx, db.SetConversationOwnershipParams{ID: id, OwnerType: string(OwnerHuman),
				AiMode: updated.AiMode, AiProfileID: updated.AiProfileID, AiPausedReason: updated.AiPausedReason,
				PendingHandoffID: updated.PendingHandoffID}); err != nil {
				return c, nil, nil, err
			}
		}
		kind := "assigned"
		if assignee == nil {
			kind = "unassigned"
		}
		return updated, &db.InsertConversationEventParams{Kind: kind, AssigneeID: assignee},
			&audit.Entry{Action: "conversation." + kind, Changes: map[string]any{"assignee_id": []any{c.AssigneeID, assignee}}}, nil
	})
}

// SetStatus closes or reopens the conversation.
func (s *Service) SetStatus(ctx context.Context, p *principal.Principal, id uuid.UUID, status string) error {
	return s.change(ctx, p, id, func(q *db.Queries, c db.Conversation) (db.Conversation, *db.InsertConversationEventParams, *audit.Entry, error) {
		if c.Status == status {
			return c, nil, nil, nil
		}
		updated, err := q.SetConversationStatus(ctx, db.SetConversationStatusParams{ID: id, Status: status})
		if err != nil {
			return c, nil, nil, err
		}
		kind, action := "closed", "conversation.close"
		if status == "open" {
			kind, action = "reopened", "conversation.reopen"
		}
		return updated, &db.InsertConversationEventParams{Kind: kind}, &audit.Entry{Action: action}, nil
	})
}

// MarkRead resets the unread counter. A person reading the conversation
// also reads their notifications about it (new messages, assignment,
// handover, mentions), even when a colleague already reset the counter.
func (s *Service) MarkRead(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := db.New(tx)
	c, a, err := s.loadAccess(ctx, q, p, id, AccessReadOnly)
	if err != nil {
		return err
	}
	changed := false
	// Only who may act on it resets the counter (not a read-only grant).
	if c.UnreadCount > 0 && a == AccessFull {
		updated, err := q.MarkConversationRead(ctx, id)
		if err != nil {
			return err
		}
		if err := realtime.PublishConversation(ctx, tx, updated); err != nil {
			return err
		}
		changed = true
		// A person opening it also reads the customer's messages at
		// WhatsApp (blue ticks); only when something new came in.
		if p != nil && p.Kind == principal.KindUser {
			if err := messaging.ScheduleMarkRead(ctx, tx, id); err != nil {
				return err
			}
		}
	}
	if p != nil && p.Kind == principal.KindUser {
		n, err := notify.ReadConversation(ctx, tx, p.ID, id)
		if err != nil {
			return err
		}
		changed = changed || n > 0
	}
	if !changed {
		return nil
	}
	return tx.Commit(ctx)
}

// Typing tells the customer an agent is writing: only people who may reply
// to the conversation (the route checks the permission) and can see it.
func (s *Service) Typing(ctx context.Context, p *principal.Principal, id uuid.UUID) error {
	if _, err := s.load(ctx, s.q, p, id, AccessFull); err != nil {
		return err
	}
	return s.msg.Typing(ctx, id)
}

// Events returns the conversation's recent history.
func (s *Service) Events(ctx context.Context, p *principal.Principal, id uuid.UUID) ([]db.ListConversationEventsRow, error) {
	if _, err := s.load(ctx, s.q, p, id, AccessReadOnly); err != nil {
		return nil, err
	}
	return s.q.ListConversationEvents(ctx, db.ListConversationEventsParams{ConversationID: id, Lim: 100})
}

// OpenMedia finds a stored media file of a message in the conversation and
// returns its object key (in MediaStore().Store()). mediaID is the id the
// history gave: a message's own file, the library file it was sent with, or
// the picture of a link preview.
func (s *Service) OpenMedia(ctx context.Context, p *principal.Principal, id, mediaID uuid.UUID) (db.MediaFile, string, error) {
	c, err := s.load(ctx, s.q, p, id, AccessReadOnly)
	if err != nil {
		return db.MediaFile{}, "", err
	}
	notFound := apperr.NotFound("Media not found.")
	f, err := s.q.GetMediaFile(ctx, mediaID)
	if errors.Is(err, pgx.ErrNoRows) {
		return s.openOther(ctx, c, mediaID)
	}
	if err == nil && f.MessageID == nil {
		return f, "", notFound
	}
	if err != nil {
		return f, "", err
	}
	m, err := s.q.GetMessage(ctx, *f.MessageID)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && (m.ContactID != c.ContactID || m.PhoneNumberID != c.PhoneNumberID)) {
		return f, "", notFound // a file of another conversation
	}
	if err != nil {
		return f, "", err
	}
	if f.Status != "stored" || f.StorageKey == nil {
		return f, "", apperr.Conflict("MEDIA_NOT_STORED", "The file has not been downloaded from WhatsApp (yet).")
	}
	if err := s.media.Check(ctx, *f.StorageKey); err != nil {
		return f, "", notFound
	}
	return f, *f.StorageKey, nil
}

// openOther is OpenMedia for what is not a file of a message itself.
func (s *Service) openOther(ctx context.Context, c db.Conversation, id uuid.UUID) (db.MediaFile, string, error) {
	notFound := apperr.NotFound("Media not found.")
	f := db.MediaFile{}
	p, err := s.q.GetLinkPreview(ctx, id)
	switch {
	case err == nil && p.ImageKey != nil:
		// A picture of a public web page, scaled by us.
		f = db.MediaFile{ID: p.ID, MimeType: "image/jpeg", StorageKey: p.ImageKey, Status: "stored"}
	case err == nil:
		return f, "", notFound
	case !errors.Is(err, pgx.ErrNoRows):
		return f, "", err
	default:
		ok, err := s.q.ThreadHasMediaAsset(ctx, db.ThreadHasMediaAssetParams{ContactID: c.ContactID, PhoneNumberID: c.PhoneNumberID,
			AssetID: id.String()})
		if err != nil {
			return f, "", err
		}
		if !ok {
			return f, "", notFound
		}
		a, err := s.q.GetMediaAssetAny(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return f, "", notFound
		}
		if err != nil {
			return f, "", err
		}
		f = assetFile(a)
	}
	if err := s.media.Check(ctx, *f.StorageKey); err != nil {
		return f, "", notFound
	}
	return f, *f.StorageKey, nil
}

// TemplateAsset checks that p reads the conversation and that one of its
// template messages was sent with the library file as a header (the
// library serves it then, whoever owns it).
func (s *Service) TemplateAsset(ctx context.Context, p *principal.Principal, id, assetID uuid.UUID) error {
	c, err := s.load(ctx, s.q, p, id, AccessReadOnly)
	if err != nil {
		return err
	}
	ok, err := s.q.ThreadHasTemplateAsset(ctx, db.ThreadHasTemplateAssetParams{ContactID: c.ContactID,
		PhoneNumberID: c.PhoneNumberID, AssetID: assetID.String()})
	if err != nil {
		return err
	}
	if !ok {
		return errNotFound
	}
	return nil
}

// MediaStore returns where conversation media is kept.
func (s *Service) MediaStore() *messaging.MediaStore { return s.media }

// MediaMissing logs a stored file whose object is gone.
func (s *Service) MediaMissing(ctx context.Context, mediaID uuid.UUID) {
	s.log.ErrorContext(ctx, "stored media file is missing from the object store", "media_id", mediaID)
}

func sameUser(a, b *uuid.UUID) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}

// windowExpiry is exported for the handler and tests.
func windowExpiry(lastInbound *time.Time, now time.Time) (open bool, expires *time.Time) {
	return messaging.WindowOpen(lastInbound, now), messaging.WindowExpiresAt(lastInbound)
}

// FillTemplate is the messaging service's TemplateFiller: the first message
// to a contact is filled as a reply in their conversation would be.
func (s *Service) FillTemplate(ctx context.Context, in *messaging.SendInput, raw json.RawMessage) error {
	params := &campaigns.Params{}
	if err := json.Unmarshal(raw, params); err != nil {
		return apperr.Validation("template.params", "The template parameters are malformed.")
	}
	ct, err := s.q.GetContact(ctx, *in.ContactID)
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.NotFound("Contact not found")
	}
	if err != nil {
		return err
	}
	return s.renderParams(ctx, ct, *in.PhoneNumberID, in, params)
}

// renderParams checks a template's params (POST …/messages with
// template.params) against the approved template of the number's account
// and resolves placeholders such as {{first_name}} from the contact.
func (s *Service) renderParams(ctx context.Context, ct db.Contact, phoneNumberID uuid.UUID, in *messaging.SendInput, params *campaigns.Params) error {
	if params == nil {
		return nil
	}
	if in.Template == nil {
		return apperr.Validation("template", "Template parameters need a template.")
	}
	if len(in.Template.Components) > 0 {
		return apperr.Validation("template.params", "Send either params or components, not both.")
	}
	pn, err := s.q.GetPhoneNumber(ctx, phoneNumberID)
	if err != nil {
		return err
	}
	t, err := s.q.FindApprovedTemplate(ctx, db.FindApprovedTemplateParams{AccountID: pn.AccountID, Name: in.Template.Name, Language: in.Template.Language.Code})
	if errors.Is(err, pgx.ErrNoRows) {
		return apperr.Validation("template.name", "This template is not available on the conversation's WhatsApp account.")
	}
	if err != nil {
		return err
	}
	if err := messaging.CheckAddress(ctx, s.q, ct, pn.AccountID, t.Category); err != nil {
		return err
	}
	sh := campaigns.ShapeOf(t.Components, t.ParameterFormat, t.Category)
	if err := campaigns.CheckParams(sh, *params); err != nil {
		return err
	}
	tpl, missing := campaigns.Render(sh, *params, ct, t.Name, t.Language)
	if missing != "" {
		return apperr.Validation("template.params", fmt.Sprintf("{{%s}} is empty for this contact; type a value or add a fallback.", missing))
	}
	in.Template = &tpl
	return nil
}
