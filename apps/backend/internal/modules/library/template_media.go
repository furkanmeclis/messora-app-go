package library

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"golang.org/x/sync/errgroup"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/logger"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Template headers in the library: a template synced from Meta names its
// example image by an address on Meta's CDN that expires. The images are
// copied to the team's files, once per content, and linked to the template.

const (
	// templateMediaBudget is how long one request starts downloads; what is
	// left is reported, and the caller asks again.
	templateMediaBudget  = 20 * time.Second
	templateMediaWorkers = 4
	// maxTemplateFile is Meta's 16 MB limit of a header video; a larger
	// document is not copied.
	maxTemplateFile = 16 << 20
)

// metaCDN are the hosts Meta serves template examples from.
var metaCDN = []string{".whatsapp.net", ".fbcdn.net", ".fbsbx.com"}

func metaImages() *safehttp.Client {
	return safehttp.New(safehttp.Options{Timeout: 20 * time.Second, MaxResponseBytes: maxTemplateFile, MaxRedirects: 2,
		Allow: func(u *url.URL) error {
			if p := u.Port(); p != "" && p != "443" {
				return errors.New("unexpected port")
			}
			for _, h := range metaCDN {
				if strings.HasSuffix(strings.ToLower(u.Hostname()), h) {
					return nil
				}
			}
			return errors.New("not a host of Meta's CDN")
		}})
}

// SetTemplateImageClient replaces the client of template images (tests).
func (s *Service) SetTemplateImageClient(c *safehttp.Client) { s.images = c }

// TemplateMedia is what ImportTemplateMedia did, in images.
type TemplateMedia struct {
	Saved    int // new files
	Existing int // content the library already had
	Failed   int // not downloaded or not stored
	// Remaining templates were not reached in time: ask again.
	Remaining int
	// StorageFull: the plan's storage limit stopped the import.
	StorageFull bool
}

// ImportTemplateMedia saves the header images of the synced templates (of
// one account, or of all) as team files in folder. Templates without a
// saved image come first; the others are looked at again, because their
// image may have been replaced at Meta. One broken image stops nothing.
func (s *Service) ImportTemplateMedia(ctx context.Context, account *uuid.UUID, folder string) (TemplateMedia, error) {
	folder, err := cleanFolder(folder)
	if err != nil {
		return TemplateMedia{}, err
	}
	rows, err := s.q.TemplatesForMedia(ctx, account)
	if err != nil {
		return TemplateMedia{}, err
	}
	var saved, existing, failed, remaining atomic.Int64
	var full atomic.Bool
	deadline := s.now().Add(templateMediaBudget)
	var g errgroup.Group
	g.SetLimit(templateMediaWorkers)
	for _, t := range rows {
		urls := headerImages(t.Components)
		if len(urls) == 0 {
			continue
		}
		g.Go(func() error {
			if full.Load() || ctx.Err() != nil || s.now().After(deadline) {
				if !t.Linked {
					remaining.Add(1)
				}
				return nil
			}
			var ids []uuid.UUID
			broken := 0
			for i, u := range urls {
				name := t.Name + "_" + t.Language
				if len(urls) > 1 {
					name = fmt.Sprintf("%s_%d", name, i+1)
				}
				a, had, err := s.saveTemplateFile(ctx, u, name, "image", UploadInput{Visibility: Team, Folder: folder})
				if err != nil {
					broken++
					if storageFull(err) {
						full.Store(true)
						break
					}
					s.log.WarnContext(ctx, "template image not saved to the library", "template_id", t.ID, "error", logger.SafeErr(err))
					continue
				}
				if had {
					existing.Add(1)
				} else {
					saved.Add(1)
				}
				ids = append(ids, a.ID)
			}
			failed.Add(int64(broken))
			if len(ids) == 0 {
				return nil
			}
			if broken > 0 { // keep the links of the images not reached now
				old, err := s.q.MediaAssetIDsOfRef(ctx, db.MediaAssetIDsOfRefParams{RefKind: RefTemplate, RefID: t.ID})
				if err != nil {
					return err
				}
				ids = append(ids, old...)
			}
			return s.SyncUses(ctx, RefTemplate, t.ID, t.Name, ids)
		})
	}
	err = g.Wait()
	return TemplateMedia{Saved: int(saved.Load()), Existing: int(existing.Load()), Failed: int(failed.Load()),
		Remaining: int(remaining.Load()), StorageFull: full.Load()}, err
}

func storageFull(err error) bool {
	var e *apperr.Error
	return errors.As(err, &e) && e.Code == entitlements.CodePlanLimitReached
}

// saveTemplateFile copies the example at address, a file of this kind.
func (s *Service) saveTemplateFile(ctx context.Context, address, name, kind string, in UploadInput) (db.MediaAsset, bool, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return db.MediaAsset{}, false, errors.New("the file address is not valid")
	}
	res, err := s.images.Do(req)
	if err != nil {
		return db.MediaAsset{}, false, err
	}
	if res.StatusCode != http.StatusOK || res.Truncated {
		return db.MediaAsset{}, false, fmt.Errorf("the file was not served (status %d, too large: %v)", res.StatusCode, res.Truncated)
	}
	mime := normMime(http.DetectContentType(res.Body))
	if KindOf(mime) != kind {
		return db.MediaAsset{}, false, errors.New("the address served no " + kind)
	}
	in.Filename, in.ContentType = name+"."+storage.ExtFor(mime), mime
	return s.Upload(ctx, in, bytes.NewReader(res.Body))
}

type templateComponent struct {
	Type    string `json:"type"`
	Format  string `json:"format"`
	Example struct {
		Handle json.RawMessage `json:"header_handle"`
	} `json:"example"`
	Cards []struct {
		Components []templateComponent `json:"components"`
	} `json:"cards"`
}

// headerImages are the addresses of a template's header images, its
// carousel cards' included. An upload handle (a template Meta has not
// answered with an address yet) is none.
func headerImages(components []byte) []string {
	var list []templateComponent
	if json.Unmarshal(components, &list) != nil {
		return nil
	}
	var out []string
	var walk func([]templateComponent)
	walk = func(cs []templateComponent) {
		for _, c := range cs {
			if strings.EqualFold(c.Type, "HEADER") && strings.EqualFold(c.Format, "IMAGE") {
				var handles []string
				if json.Unmarshal(c.Example.Handle, &handles) == nil && len(handles) > 0 &&
					(strings.HasPrefix(handles[0], "https://") || strings.HasPrefix(handles[0], "http://")) {
					out = append(out, handles[0])
				}
			}
			for _, card := range c.Cards {
				walk(card.Components)
			}
		}
	}
	walk(list)
	return out
}
