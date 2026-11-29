package messaging

import (
	"context"
	"slices"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Assets is the media library as the sender sees it (docs/LIBRARY.md):
// media that names a library file (whatsapp.Media.AssetID) is checked when
// queued and replaced by a Meta media id of the sending number right
// before it goes to Meta.
type Assets interface {
	// CheckUse checks that the file exists, the user sees it and WhatsApp
	// accepts it as use (image, video, audio, document).
	CheckUse(ctx context.Context, assetID uuid.UUID, use string) error
	// MetaMediaID is a Meta media id of the file for the number.
	MetaMediaID(ctx context.Context, assetID, phoneNumberID uuid.UUID, use string) (string, error)
	// ForgetMetaMedia drops a cached id Meta refused.
	ForgetMetaMedia(ctx context.Context, assetID, phoneNumberID uuid.UUID)
	// MarkUsed counts one use of the file.
	MarkUsed(ctx context.Context, assetID uuid.UUID)
}

// SetAssets installs the library.
func (s *Service) SetAssets(a Assets) { s.assets = a }

// refs counts how a media names its file.
func refs(m *whatsapp.Media) int {
	n := 0
	for _, v := range []string{m.ID, m.Link, m.AssetID} {
		if v != "" {
			n++
		}
	}
	return n
}

// assetRef is one library media of a message and what it is used as.
type assetRef struct {
	media *whatsapp.Media
	use   string
}

// assetRefs lists the library media of a message: its own media and the
// header media of a template and its carousel cards.
func assetRefs(m *whatsapp.Message) []assetRef {
	var out []assetRef
	add := func(md *whatsapp.Media, use string) {
		if md != nil && md.AssetID != "" {
			out = append(out, assetRef{md, use})
		}
	}
	add(m.Image, "image")
	add(m.Video, "video")
	add(m.Audio, "audio")
	add(m.Document, "document")
	if m.Sticker != nil && m.Sticker.AssetID != "" {
		out = append(out, assetRef{m.Sticker, "sticker"})
	}
	var walk func(cs []whatsapp.TemplateComponent)
	walk = func(cs []whatsapp.TemplateComponent) {
		for i := range cs {
			for j := range cs[i].Parameters {
				p := &cs[i].Parameters[j]
				add(p.Image, "image")
				add(p.Video, "video")
				add(p.Document, "document")
			}
			for k := range cs[i].Cards {
				walk(cs[i].Cards[k].Components)
			}
		}
	}
	if m.Template != nil {
		walk(m.Template.Components)
	}
	return out
}

// checkAssets checks every library media of a message being queued and
// returns their ids.
func (s *Service) checkAssets(ctx context.Context, m *whatsapp.Message) ([]uuid.UUID, error) {
	var ids []uuid.UUID
	for _, r := range assetRefs(m) {
		if s.assets == nil {
			return nil, apperr.Validation("media.asset_id", "The media library is not available.")
		}
		if r.use == "sticker" {
			return nil, apperr.Validation("media.asset_id", "Stickers cannot come from the library.")
		}
		id, err := uuid.Parse(r.media.AssetID)
		if err != nil {
			return nil, apperr.Validation("media.asset_id", "media.asset_id is a library file id.")
		}
		if err := s.assets.CheckUse(ctx, id, r.use); err != nil {
			return nil, err
		}
		if !slices.Contains(ids, id) {
			ids = append(ids, id)
		}
	}
	return ids, nil
}

// resolveAssets replaces library media by Meta media ids of the number and
// returns the files used.
func (s *Service) resolveAssets(ctx context.Context, phoneNumberID uuid.UUID, m *whatsapp.Message) ([]uuid.UUID, error) {
	var ids []uuid.UUID
	for _, r := range assetRefs(m) {
		if s.assets == nil {
			return nil, apperr.Validation("media.asset_id", "The media library is not available.")
		}
		id, err := uuid.Parse(r.media.AssetID)
		if err != nil {
			return nil, apperr.Validation("media.asset_id", "media.asset_id is a library file id.")
		}
		mid, err := s.assets.MetaMediaID(ctx, id, phoneNumberID, r.use)
		if err != nil {
			return nil, err
		}
		r.media.ID, r.media.AssetID, r.media.Link = mid, "", ""
		if !slices.Contains(ids, id) {
			ids = append(ids, id)
		}
	}
	return ids, nil
}

// mediaRefused: Meta's errors of a media id it cannot use (131053 media
// upload error, 131052 media download error).
func mediaRefused(code int) bool { return code == 131053 || code == 131052 }
