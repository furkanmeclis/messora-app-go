package library

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
)

// The library file behind a template's media header and cards: chosen
// already wherever the template is sent (docs/LIBRARY.md).

// retryTemplateFile is when a file that could not be found is looked for
// again.
const retryTemplateFile = 24 * time.Hour

// KeepSample implements channels.SampleFiles: a template is the whole
// team's, so is its example.
func (s *Service) KeepSample(ctx context.Context, filename, mimeType string, body io.Reader) (uuid.UUID, error) {
	a, _, err := s.Upload(ctx, UploadInput{Filename: filename, ContentType: mimeType, Visibility: Team, Internal: true}, body)
	return a.ID, err
}

// RememberSample implements channels.SampleFiles.
func (s *Service) RememberSample(ctx context.Context, handle string, asset uuid.UUID) {
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if err := q.DeleteOldTemplateSampleFiles(ctx); err != nil {
			return err
		}
		return q.PutTemplateSampleFile(ctx, db.PutTemplateSampleFileParams{HandleHash: channels.SampleHash(handle), AssetID: asset})
	})
	if err != nil {
		s.log.WarnContext(ctx, "library file of a template example not remembered", "asset_id", asset, "error", err)
	}
}

type fileKey struct {
	name, language string
	slot           int16
}

// FillTemplateFiles finds the library files of an account's synced
// templates that have none: the file of the last campaign with the
// template, else a copy of the example Meta serves. A file changed on Meta
// is copied again; one deleted from the library is not brought back.
func (s *Service) FillTemplateFiles(ctx context.Context, account uuid.UUID) error {
	templates, err := s.q.TemplatesForMedia(ctx, &account)
	if err != nil {
		return err
	}
	stored, err := s.q.AccountTemplateFiles(ctx, account)
	if err != nil {
		return err
	}
	known := make(map[fileKey]db.TemplateFile, len(stored))
	for _, f := range stored {
		known[fileKey{f.TemplateName, f.Language, f.Slot}] = f
	}
	full := false
	for _, t := range templates {
		var campaign map[int16]uuid.UUID
		for _, m := range channels.MediaSlots(t.Components) {
			if !m.Address() {
				continue // Meta has not answered with an address yet
			}
			path := addressPath(m.Example)
			f, ok := known[fileKey{t.Name, t.Language, m.Slot}]
			moved := ok && f.MetaPath != "" && f.MetaPath != path
			changed := moved && t.MetaUpdatedAt != nil && t.MetaUpdatedAt.After(f.CheckedAt)
			switch {
			case ok && f.Source == channels.FileUnknown:
				if !moved && s.now().Sub(f.CheckedAt) < retryTemplateFile {
					continue
				}
			case ok && !changed:
				if f.MetaPath != path {
					if err := s.q.SetTemplateFilePath(ctx, db.SetTemplateFilePathParams{AccountID: account, TemplateName: t.Name,
						Language: t.Language, Slot: m.Slot, MetaPath: path}); err != nil {
						return err
					}
				}
				continue
			}
			p := db.PutTemplateFileParams{AccountID: account, TemplateName: t.Name, Language: t.Language, Slot: m.Slot,
				Source: channels.FileUnknown, MetaPath: path}
			if !changed {
				if campaign == nil {
					if campaign, err = s.campaignFiles(ctx, account, t.Name, t.Language); err != nil {
						return err
					}
				}
				if id, ok := campaign[m.Slot]; ok {
					if a, err := s.q.GetMediaAssetAny(ctx, id); err == nil && a.Kind == m.Kind {
						p.AssetID, p.Source = &id, channels.FileFromCampaign
					} else if err != nil && !errors.Is(err, pgx.ErrNoRows) {
						return err
					}
				}
			}
			if p.AssetID == nil {
				if full {
					continue
				}
				a, err := s.copyTemplateFile(ctx, m, t.Name+"_"+t.Language)
				switch {
				case err == nil:
					p.AssetID, p.Source = &a, channels.FileFromMeta
				case storageFull(err):
					full = true
				default:
					s.log.WarnContext(ctx, "template file not copied to the library", "template_id", t.ID, "error", logger.SafeErr(err))
				}
			}
			if err := s.q.PutTemplateFile(ctx, p); err != nil {
				return err
			}
		}
	}
	return ctx.Err()
}

func (s *Service) copyTemplateFile(ctx context.Context, m channels.MediaSlot, name string) (uuid.UUID, error) {
	a, _, err := s.saveTemplateFile(ctx, m.Example, name, m.Kind, UploadInput{Visibility: Team, Internal: true})
	return a.ID, err
}

// campaignFiles are the library files of the last campaign with the
// template, by slot.
func (s *Service) campaignFiles(ctx context.Context, account uuid.UUID, name, language string) (map[int16]uuid.UUID, error) {
	out := map[int16]uuid.UUID{}
	raw, err := s.q.LastCampaignParams(ctx, db.LastCampaignParamsParams{AccountID: account, TemplateName: name, Language: language})
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	if err != nil {
		return nil, err
	}
	var p campaigns.Params
	if json.Unmarshal(raw, &p) != nil {
		return out, nil
	}
	add := func(slot int, h *campaigns.HeaderMedia) {
		if h == nil || slot > 20 {
			return
		}
		if id, err := uuid.Parse(h.AssetID); err == nil {
			out[int16(slot)] = id //nolint:gosec // G115: at most 20
		}
	}
	add(0, p.HeaderMedia)
	for i, c := range p.Cards {
		add(i+1, c.HeaderMedia)
	}
	return out, nil
}

// addressPath is an address without its signature, which changes with
// every read.
func addressPath(address string) string {
	u, err := url.Parse(address)
	if err != nil {
		return strings.SplitN(address, "?", 2)[0]
	}
	return u.Path
}
