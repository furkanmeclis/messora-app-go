package channels

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"slices"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// TypeTemplateFiles finds the library files of one account's templates
// (payload {"account_id": …}); it follows every sync.
const TypeTemplateFiles = "library:template_files"

// Where a template's library file is from.
const (
	FileFromSample   = "sample"
	FileFromCampaign = "campaign"
	FileFromMeta     = "meta"
	FileUnknown      = "none"
)

// SampleFiles keeps the files members use as template examples
// (library.Service).
type SampleFiles interface {
	// KeepSample saves a file uploaded as an example to the library.
	KeepSample(ctx context.Context, filename, mimeType string, body io.Reader) (uuid.UUID, error)
	// RememberSample records which library file Meta's handle stands for.
	RememberSample(ctx context.Context, handle string, asset uuid.UUID)
}

// SetSampleFiles installs the library (nil: examples go to Meta only).
func (s *Service) SetSampleFiles(f SampleFiles) { s.sampleFiles = f }

// uploadOwnSample is UploadTemplateSample for a member's own file, which
// also goes to the library. Without room there the example still counts.
func (s *Service) uploadOwnSample(ctx context.Context, account uuid.UUID, filename, mimeType string, body io.Reader) (string, string, int64, error) {
	if s.sampleFiles == nil {
		return s.UploadTemplateSample(ctx, account, filename, mimeType, body)
	}
	var file bytes.Buffer
	handle, mime, size, err := s.UploadTemplateSample(ctx, account, filename, mimeType, io.TeeReader(body, &file))
	if err != nil {
		return handle, mime, size, err
	}
	asset, err := s.sampleFiles.KeepSample(ctx, filename, mimeType, &file)
	if err != nil {
		s.log.WarnContext(ctx, "template example not kept in the library", "error", err)
		return handle, mime, size, nil
	}
	s.sampleFiles.RememberSample(ctx, handle, asset)
	return handle, mime, size, nil
}

// SampleHash is the key an example's handle is remembered under.
func SampleHash(handle string) string {
	sum := sha256.Sum256([]byte(handle))
	return hex.EncodeToString(sum[:])
}

// MediaSlot is a media header of a template: the message's own (0) or a
// carousel card's (1…).
type MediaSlot struct {
	Slot int16
	// Kind is image, video or document.
	Kind string
	// Example is Meta's upload handle, or the address it serves the
	// example at.
	Example string
}

// Address reports whether the example is an address on Meta's CDN.
func (m MediaSlot) Address() bool { return isAddress(m.Example) }

func isAddress(example string) bool {
	return strings.HasPrefix(example, "https://") || strings.HasPrefix(example, "http://")
}

type mediaComponent struct {
	Type    string `json:"type"`
	Format  string `json:"format"`
	Example struct {
		Handle json.RawMessage `json:"header_handle"`
	} `json:"example"`
	Cards []struct {
		Components []mediaComponent `json:"components"`
	} `json:"cards"`
}

// MediaSlots are the media headers of components.
func MediaSlots(components []byte) []MediaSlot {
	var list []mediaComponent
	if json.Unmarshal(components, &list) != nil {
		return nil
	}
	var out []MediaSlot
	header := func(slot int, cs []mediaComponent) {
		for _, c := range cs {
			kind := strings.ToLower(c.Format)
			if !strings.EqualFold(c.Type, "HEADER") || !slices.Contains([]string{"image", "video", "document"}, kind) {
				continue
			}
			var handles []string
			_ = json.Unmarshal(c.Example.Handle, &handles)
			m := MediaSlot{Slot: int16(slot), Kind: kind} //nolint:gosec // G115: at most 20
			if len(handles) > 0 {
				m.Example = handles[0]
			}
			out = append(out, m)
			return
		}
	}
	header(0, list)
	for _, c := range list {
		for i, card := range c.Cards[:min(len(c.Cards), 20)] {
			header(i+1, card.Components)
		}
	}
	return out
}

// rememberFiles records the library files of a submitted template. An
// example that stayed at the address it had in before keeps its file, also
// when its card moved.
func rememberFiles(ctx context.Context, q *db.Queries, t db.MessageTemplate, submitted, before json.RawMessage) error {
	kept := map[string]db.TemplateFile{}
	if before != nil {
		files, err := q.AccountTemplateFiles(ctx, t.AccountID)
		if err != nil {
			return err
		}
		for _, m := range MediaSlots(before) {
			for _, f := range files {
				if f.TemplateName == t.Name && f.Language == t.Language && f.Slot == m.Slot {
					kept[m.Example] = f
				}
			}
		}
	}
	if err := q.DeleteTemplateFiles(ctx, db.DeleteTemplateFilesParams{AccountID: t.AccountID, TemplateName: t.Name, Language: t.Language}); err != nil {
		return err
	}
	for _, m := range MediaSlots(submitted) {
		p := db.PutTemplateFileParams{AccountID: t.AccountID, TemplateName: t.Name, Language: t.Language, Slot: m.Slot, Source: FileUnknown}
		if f, ok := kept[m.Example]; ok && m.Address() {
			p.AssetID, p.Source = f.AssetID, f.Source
		} else if !m.Address() && m.Example != "" {
			asset, err := q.TemplateSampleFile(ctx, SampleHash(m.Example))
			switch {
			case err == nil:
				p.AssetID, p.Source = &asset, FileFromSample
			case !errors.Is(err, pgx.ErrNoRows):
				return err
			}
		}
		if p.Source == FileUnknown {
			continue // looked for after the next sync
		}
		if err := q.PutTemplateFile(ctx, p); err != nil {
			return err
		}
	}
	return nil
}

// queueTemplateFiles looks for the files of the account's templates soon.
func queueTemplateFiles(ctx context.Context, tx outbox.DBTX, account uuid.UUID) error {
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeTemplateFiles), map[string]string{"account_id": account.String()}, 0)
	return err
}

type versionKey struct {
	account        uuid.UUID
	name, language string
}

// templateExtras is what lists add to templates: their library files and
// when they were last used.
type templateExtras struct {
	files map[versionKey][]api.TemplateFile
	used  map[versionKey]time.Time
}

// maxLiveUse is how far back a list itself looks for sends the hourly sync
// has not counted yet.
const maxLiveUse = 30 * 24 * time.Hour

func (s *Service) templateExtras(ctx context.Context, t *db.MessageTemplate) (templateExtras, error) {
	out := templateExtras{files: map[versionKey][]api.TemplateFile{}, used: map[versionKey]time.Time{}}
	p := db.ListTemplateFilesParams{}
	if u := principal.From(ctx); u != nil && u.Kind == principal.KindUser {
		p.Viewer = u.ID
	}
	if t != nil {
		p.AccountID, p.TemplateName = &t.AccountID, &t.Name
	}
	files, err := s.q.ListTemplateFiles(ctx, p)
	if err != nil {
		return out, err
	}
	for _, f := range files {
		k := versionKey{f.AccountID, f.TemplateName, f.Language}
		x := api.TemplateFile{AssetId: f.AssetID, Kind: api.TemplateFileKind(f.Kind), Name: f.Name}
		if f.Slot > 0 {
			card := int(f.Slot) - 1
			x.Card = &card
		}
		out.files[k] = append(out.files[k], x)
	}
	campaigns, err := s.q.TemplateCampaignUse(ctx)
	if err != nil {
		return out, err
	}
	for _, u := range campaigns {
		out.use(versionKey{u.AccountID, u.TemplateName, u.TemplateLanguage}, u.UsedAt)
	}
	counted, err := s.q.TemplateUseCountedAt(ctx)
	if err != nil {
		return out, err
	}
	if oldest := time.Now().Add(-maxLiveUse); counted.Before(oldest) {
		counted = oldest
	}
	messages, err := s.q.TemplateMessageUse(ctx, counted)
	if err != nil {
		return out, err
	}
	for _, u := range messages {
		out.use(versionKey{u.AccountID, u.TemplateName, u.TemplateLanguage}, u.UsedAt)
	}
	return out, nil
}

func (x templateExtras) use(k versionKey, at time.Time) {
	if at.After(x.used[k]) {
		x.used[k] = at
	}
}

// add completes out, the API form of t.
func (x templateExtras) add(t db.MessageTemplate, out *api.Template) {
	k := versionKey{t.AccountID, t.Name, t.Language}
	files := x.files[k]
	if files == nil {
		files = []api.TemplateFile{}
	}
	out.Files = &files
	used := x.used[k]
	if t.LastUsedAt != nil && t.LastUsedAt.After(used) {
		used = *t.LastUsedAt
	}
	if !used.IsZero() {
		out.LastUsedAt = &used
	}
	at := newestAt(t)
	out.NewestAt = &at
}

// newestAt orders templates by age. Meta does not say when a template was
// made: one submitted here has its date; another has the earlier of its
// last change on Meta and when Messora first saw it.
func newestAt(t db.MessageTemplate) time.Time {
	switch {
	case t.SubmittedAt != nil:
		return *t.SubmittedAt
	case t.MetaUpdatedAt != nil && t.MetaUpdatedAt.Before(t.CreatedAt):
		return *t.MetaUpdatedAt
	}
	return t.CreatedAt
}

// countUse stores when the account's templates were last sent outside
// campaigns, from the messages since the last count.
func (s *Service) countUse(ctx context.Context, account uuid.UUID) error {
	last, err := s.q.AccountTemplateUseCountedAt(ctx, account)
	if err != nil {
		return err
	}
	var now, since time.Time
	if err := s.pool.QueryRow(ctx, "SELECT now()").Scan(&now); err != nil {
		return err
	}
	if last != nil { // with slack for transactions that were still open
		since = last.Add(-10 * time.Minute)
	}
	used, err := s.q.TemplateMessageUse(ctx, since)
	if err != nil {
		return err
	}
	return s.tx(ctx, func(q *db.Queries) error {
		for _, u := range used {
			if u.AccountID != account {
				continue
			}
			if err := q.SetTemplateUsed(ctx, db.SetTemplateUsedParams{AccountID: account, Name: u.TemplateName, Language: u.TemplateLanguage,
				UsedAt: &u.UsedAt}); err != nil {
				return err
			}
		}
		return q.SetTemplateUseCounted(ctx, db.SetTemplateUseCountedParams{ID: account, CountedAt: &now})
	})
}
