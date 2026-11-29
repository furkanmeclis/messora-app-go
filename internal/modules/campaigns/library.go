package campaigns

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Library is the media library as campaigns, automations and offers use
// it (library.Service): files chosen by asset_id are checked when saved,
// and what each campaign, automation or offer uses is recorded so the
// library shows it and warns before a delete.
type Library interface {
	// CheckUse checks that the user sees the file and WhatsApp accepts it
	// as use (image, video, document).
	CheckUse(ctx context.Context, id uuid.UUID, use string) (db.MediaAsset, error)
	// SyncUses replaces what ref uses.
	SyncUses(ctx context.Context, kind string, ref uuid.UUID, label string, ids []uuid.UUID) error
}

// SetLibrary installs the library (nil: asset_id is refused).
func (s *Service) SetLibrary(l Library) { s.lib = l }

// MediaUse is one library file of params and what it fills.
type MediaUse struct {
	Field string
	ID    uuid.UUID
	Use   string
}

// LibraryMedia lists the library files of params (header and cards);
// malformed ids are left to CheckHeaderMedia.
func LibraryMedia(p Params) []MediaUse {
	var out []MediaUse
	add := func(field string, hm *HeaderMedia) {
		if hm == nil || hm.AssetID == "" {
			return
		}
		if id, err := uuid.Parse(hm.AssetID); err == nil {
			out = append(out, MediaUse{Field: field, ID: id, Use: hm.Type})
		}
	}
	add("template_params.header_media", p.HeaderMedia)
	for k, c := range p.Cards {
		add(fmt.Sprintf("template_params.cards.%d.header_media", k), c.HeaderMedia)
	}
	return out
}

// IDs are the files' ids.
func IDs(us []MediaUse) []uuid.UUID {
	out := make([]uuid.UUID, len(us))
	for i, u := range us {
		out[i] = u.ID
	}
	return out
}

// CheckLibraryMedia checks every library file of params.
func CheckLibraryMedia(ctx context.Context, l Library, p Params) error {
	for _, u := range LibraryMedia(p) {
		if l == nil {
			return apperr.Validation(u.Field+".asset_id", "The media library is not available.")
		}
		if _, err := l.CheckUse(ctx, u.ID, u.Use); err != nil {
			if e, ok := apperr.As(err); ok && e.Status == 422 {
				return apperr.Validation(u.Field+".asset_id", e.Message)
			}
			return err
		}
	}
	return nil
}

// syncUses records the campaign's library files (logged, never fatal: the
// record only feeds the library's "where used").
func (s *Service) syncUses(ctx context.Context, c db.Campaign) {
	if s.lib == nil {
		return
	}
	var p Params
	_ = json.Unmarshal(c.TemplateParams, &p)
	if err := s.lib.SyncUses(ctx, "campaign", c.ID, c.Name, IDs(LibraryMedia(p))); err != nil {
		s.log.WarnContext(ctx, "campaign library uses", "campaign_id", c.ID, "err", err)
	}
}
