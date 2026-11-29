package automation

import (
	"context"
	"encoding/json"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/campaigns"
)

// SetLibrary installs the media library: send_template steps may name
// library files as header media (checked when saved, recorded as uses).
func (s *Service) SetLibrary(l campaigns.Library) { s.lib = l }

// libraryMedia lists the library files of the steps' templates.
func libraryMedia(steps []byte) []campaigns.MediaUse {
	var st []Step
	_ = json.Unmarshal(steps, &st)
	var out []campaigns.MediaUse
	var walk func([]Step)
	walk = func(list []Step) {
		for _, s := range list {
			if s.Template != nil {
				out = append(out, campaigns.LibraryMedia(s.Template.Params())...)
			}
			walk(s.Then)
			walk(s.Else)
		}
	}
	walk(st)
	return out
}

// checkLibrary checks the library files of the steps.
func (s *Service) checkLibrary(ctx context.Context, steps []byte) error {
	for _, u := range libraryMedia(steps) {
		p := campaigns.Params{HeaderMedia: &campaigns.HeaderMedia{Type: u.Use, AssetID: u.ID.String()}}
		if err := campaigns.CheckLibraryMedia(ctx, s.lib, p); err != nil {
			return err
		}
	}
	return nil
}

// syncUses records the automation's library files.
func (s *Service) syncUses(ctx context.Context, a db.Automation) {
	if s.lib == nil {
		return
	}
	if err := s.lib.SyncUses(ctx, "automation", a.ID, a.Name, campaigns.IDs(libraryMedia(a.Steps))); err != nil {
		s.log.WarnContext(ctx, "automation library uses", "automation_id", a.ID, "err", err)
	}
}
