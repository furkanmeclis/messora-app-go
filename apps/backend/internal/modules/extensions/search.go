package extensions

import (
	"context"
	"slices"
	"sync"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/extensions/registry"
)

// SearchItem is an extension of the market as the search matches it.
type SearchItem struct {
	Key string
	// Name and Summary in the caller's language, then in English.
	Name, Summary               string
	EnglishName, EnglishSummary string
	Categories                  []string
	Installed                   bool
}

// itemText is a version's name and summary in one language.
type itemText struct{ name, summary string }

// textKey names a published version. Versions do not change; the hash
// guards against one that did.
type textKey struct{ key, version, hash string }

// cachedVersion is what the search keeps of a live version: its texts by
// language, and its kind and requires (the assistant leaves out a content
// pack whose requirements are not active).
type cachedVersion struct {
	texts    map[string]itemText
	kind     string
	requires []string
}

// textCache keeps the texts of the live versions, by language: reading and
// decoding the whole catalogue at every keystroke is slow. It holds nothing
// that decides who sees an extension by itself. A version that does not
// decode is kept as nil. It never holds more than the live versions: every
// reload replaces it.
type textCache struct {
	mu sync.Mutex
	m  map[textKey]*cachedVersion
}

// liveTexts returns the texts of rows, reading the catalogue when one is
// missing.
func (s *Service) liveTexts(ctx context.Context, rows []db.ListLiveExtensionKeysRow) (map[textKey]*cachedVersion, error) {
	s.texts.mu.Lock()
	m := s.texts.m
	s.texts.mu.Unlock()
	if !slices.ContainsFunc(rows, func(r db.ListLiveExtensionKeysRow) bool {
		_, ok := m[textKey{r.Key, r.Version, r.ContentHash}]
		return !ok
	}) {
		return m, nil
	}
	full, err := s.q.ListLiveExtensionVersions(ctx)
	if err != nil {
		return nil, err
	}
	// A new map: searches that run now still read the old one.
	fresh := make(map[textKey]*cachedVersion, len(full))
	for _, row := range full {
		k := textKey{row.Key, row.Version, row.ContentHash}
		if t, ok := m[k]; ok {
			fresh[k] = t
			continue
		}
		v, err := decode(row)
		if err != nil {
			s.log.ErrorContext(ctx, "extensions: a stored version does not decode", "key", row.Key, "version", row.Version, "err", err)
			fresh[k] = nil
			continue
		}
		t := make(map[string]itemText, len(registry.Languages))
		for _, l := range registry.Languages {
			t[l] = itemText{v.text(l, v.manifest.Name), v.text(l, v.manifest.Summary)}
		}
		fresh[k] = &cachedVersion{texts: t, kind: row.Kind, requires: v.manifest.Requires}
	}
	s.texts.mu.Lock()
	s.texts.m = fresh
	s.texts.mu.Unlock()
	return fresh, nil
}

// ForSearch is the market of List with the texts the search matches, in
// the same order. Who sees what (state, rollout, platform switches) and
// what is installed is read every time; the texts come from memory. An
// extension the plan does not offer is listed, as in the market; the
// in-panel assistant does not find a content pack whose requirements are
// not all active (owner's answer O-1), as in List.
func (s *Service) ForSearch(ctx context.Context, l string) ([]SearchItem, error) {
	l = lang(l)
	rows, err := s.q.ListLiveExtensionKeys(ctx)
	if err != nil {
		return nil, err
	}
	g, err := s.gate(ctx, s.q)
	if err != nil {
		return nil, err
	}
	installations, err := s.q.ListExtensionInstallations(ctx)
	if err != nil {
		return nil, err
	}
	installed := map[string]bool{}
	for _, r := range installations {
		installed[r.ExtensionKey] = true
	}
	texts, err := s.liveTexts(ctx, rows)
	if err != nil {
		return nil, err
	}
	assistant := forAssistant(ctx)
	var ws workspace
	if assistant {
		// The plan only (no upgrade hint); a failed read hides the packs
		// that require anything.
		if ws, err = s.workspaceOf(ctx, s.q, false); err != nil {
			s.log.ErrorContext(ctx, "extensions: the plan could not be read for the assistant's search", "err", err)
			ws = workspace{known: true, fallback: true}
		}
	}
	out := make([]SearchItem, 0, len(rows))
	for _, r := range rows {
		if len(out) > 0 && out[len(out)-1].Key == r.Key {
			continue // newest first per key
		}
		c := texts[textKey{r.Key, r.Version, r.ContentHash}]
		if c == nil || !g.shows(ctx, r.Key) || assistant && ws.hidesFromAssistant(c.kind, c.requires) {
			continue
		}
		t := c.texts
		out = append(out, SearchItem{Key: r.Key, Name: t[l].name, Summary: t[l].summary, EnglishName: t[registry.Fallback].name,
			EnglishSummary: t[registry.Fallback].summary, Categories: r.Categories, Installed: installed[r.Key]})
	}
	slices.SortStableFunc(out, func(a, b SearchItem) int {
		return marketOrder(g.settings[a.Key].Featured, g.settings[b.Key].Featured, a.Name, b.Name)
	})
	return out, nil
}
