// Package quickreplies keeps the team's quick replies: saved answers the
// whole workspace types with "/" in the inbox composer, on the panel and in
// the mobile app. Agents read them (quick_replies.read); owners, admins and
// managers write them (quick_replies.manage). Bodies may hold
// {{contact.name}} and {{agent.name}}, which clients fill in (see Render)
// before sending.
package quickreplies

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

const (
	maxShortcut = 32
	maxTitle    = 120
	maxBody     = 4096
)

// placeholder is any {{…}} of a text; only variable ones are filled in.
var placeholder = regexp.MustCompile(`\{\{[^{}]*\}\}`)

var variable = regexp.MustCompile(`\{\{\s*(contact|agent)\.name\s*\}\}`)

// Render fills {{contact.name}} and {{agent.name}} of body. A missing name
// renders as nothing and the result is trimmed, so "Merhaba {{contact.name}}"
// without a name is "Merhaba". Other {{…}} text is left alone.
func Render(body, contactName, agentName string) string {
	out := variable.ReplaceAllStringFunc(body, func(m string) string {
		if strings.Contains(m, "contact") {
			return strings.TrimSpace(contactName)
		}
		return strings.TrimSpace(agentName)
	})
	return strings.TrimSpace(out)
}

// NormalizeShortcut is the stored form of a shortcut: no leading "/",
// lower case, blanks as "-", only letters, digits, "-" and "_".
func NormalizeShortcut(s string) string {
	s = strings.ToLower(strings.TrimLeft(strings.TrimSpace(s), "/"))
	var b strings.Builder
	for _, r := range s {
		switch {
		case unicode.IsSpace(r):
			b.WriteByte('-')
		case unicode.IsLetter(r) || unicode.IsDigit(r) || r == '_' || r == '-':
			b.WriteRune(r)
		}
	}
	out := b.String()
	if utf8.RuneCountInString(out) > maxShortcut {
		out = string([]rune(out)[:maxShortcut])
	}
	return out
}

// Service manages quick replies.
type Service struct {
	pool *pgxpool.Pool
}

// New returns the service.
func New(pool *pgxpool.Pool) *Service { return &Service{pool: pool} }

// Fields are a quick reply's values.
type Fields struct {
	Shortcut     string
	Title        string
	Body         string
	MediaAssetID *uuid.UUID
}

// Patch changes some fields; nil keeps the value. ClearMedia removes the
// attachment.
type Patch struct {
	Shortcut, Title, Body *string
	MediaAssetID          *uuid.UUID
	ClearMedia            bool
}

func (s *Service) tx(ctx context.Context, fn func(*db.Queries) error) error {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := fn(db.New(tx)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func checkBody(body string) error {
	if strings.TrimSpace(body) == "" || utf8.RuneCountInString(body) > maxBody {
		return apperr.Validation("body", "The reply text is required (at most 4096 characters).")
	}
	// Anything else would reach the customer as it is typed.
	for _, p := range placeholder.FindAllString(body, -1) {
		if !variable.MatchString(p) {
			return apperr.Validation("body", "Only {{contact.name}} and {{agent.name}} can be used as placeholders.")
		}
	}
	return nil
}

func checkTitle(title string) error {
	if title == "" || utf8.RuneCountInString(title) > maxTitle {
		return apperr.Validation("title", "The title is at most 120 characters.")
	}
	return nil
}

func normalized(shortcut string) (string, error) {
	sc := NormalizeShortcut(shortcut)
	if sc == "" {
		return "", apperr.Validation("shortcut", "The shortcut needs at least one letter or digit (at most 32 characters).")
	}
	return sc, nil
}

// mapErr turns the database's answers into API errors.
func mapErr(err error) error {
	var pe *pgconn.PgError
	if errors.As(err, &pe) {
		switch {
		case pe.Code == "23505" && pe.ConstraintName == "quick_replies_shortcut_key":
			return apperr.Conflict("QUICK_REPLY_SHORTCUT_TAKEN", "Another quick reply already uses this shortcut.")
		case pe.Code == "23503":
			return apperr.Validation("media_asset_id", "Unknown library file.")
		}
	}
	return err
}

// List returns the workspace's quick replies, by shortcut.
func (s *Service) List(ctx context.Context) ([]db.QuickReply, error) {
	return db.New(s.pool).ListQuickReplies(ctx)
}

// Get returns one quick reply.
func (s *Service) Get(ctx context.Context, id uuid.UUID) (db.QuickReply, error) {
	q, err := db.New(s.pool).GetQuickReply(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return q, apperr.NotFound("Quick reply not found.")
	}
	return q, err
}

// Create adds a quick reply; the title defaults to the shortcut.
func (s *Service) Create(ctx context.Context, f Fields, actor *uuid.UUID) (db.QuickReply, error) {
	sc, err := normalized(f.Shortcut)
	if err != nil {
		return db.QuickReply{}, err
	}
	title := strings.TrimSpace(f.Title)
	if title == "" {
		title = sc
	}
	if err := checkTitle(title); err != nil {
		return db.QuickReply{}, err
	}
	if err := checkBody(f.Body); err != nil {
		return db.QuickReply{}, err
	}
	var out db.QuickReply
	err = s.tx(ctx, func(q *db.Queries) error {
		var err error
		out, err = q.InsertQuickReply(ctx, db.InsertQuickReplyParams{Shortcut: sc, Title: title, Body: f.Body,
			MediaAssetID: f.MediaAssetID, CreatedBy: actor})
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "quick_reply.create", EntityType: "quick_reply", EntityID: &out.ID,
			Changes: map[string]any{"shortcut": out.Shortcut}})
	})
	return out, mapErr(err)
}

// Update changes a quick reply.
func (s *Service) Update(ctx context.Context, id uuid.UUID, p Patch) (db.QuickReply, error) {
	var out db.QuickReply
	err := s.tx(ctx, func(q *db.Queries) error {
		cur, err := q.GetQuickReply(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Quick reply not found.")
		}
		if err != nil {
			return err
		}
		params := db.UpdateQuickReplyParams{ID: id, Shortcut: cur.Shortcut, Title: cur.Title, Body: cur.Body, MediaAssetID: cur.MediaAssetID}
		changes := map[string]any{}
		if p.Shortcut != nil {
			if params.Shortcut, err = normalized(*p.Shortcut); err != nil {
				return err
			}
			changes["shortcut"] = params.Shortcut
		}
		if p.Title != nil {
			if params.Title = strings.TrimSpace(*p.Title); params.Title == "" {
				params.Title = params.Shortcut
			}
			if err := checkTitle(params.Title); err != nil {
				return err
			}
			changes["title"] = params.Title
		}
		if p.Body != nil {
			if err := checkBody(*p.Body); err != nil {
				return err
			}
			params.Body = *p.Body
			changes["body"] = true
		}
		switch {
		case p.ClearMedia:
			params.MediaAssetID = nil
			changes["media_asset_id"] = nil
		case p.MediaAssetID != nil:
			params.MediaAssetID = p.MediaAssetID
			changes["media_asset_id"] = p.MediaAssetID.String()
		}
		if out, err = q.UpdateQuickReply(ctx, params); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "quick_reply.update", EntityType: "quick_reply", EntityID: &id, Changes: changes})
	})
	return out, mapErr(err)
}

// Delete removes a quick reply.
func (s *Service) Delete(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(q *db.Queries) error {
		cur, err := q.GetQuickReply(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Quick reply not found.")
		}
		if err != nil {
			return err
		}
		if _, err := q.DeleteQuickReply(ctx, id); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "quick_reply.delete", EntityType: "quick_reply", EntityID: &id,
			Changes: map[string]any{"shortcut": cur.Shortcut}})
	})
}
