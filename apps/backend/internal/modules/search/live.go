package search

import (
	"context"
	"slices"
	"strings"
	"unicode"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Entry is a record of a live kind, in the language of the person who
// searches.
type Entry struct {
	// Key identifies it within its kind.
	Key string
	// URL is the panel page, or an absolute https address outside the panel.
	URL, Title, Subtitle string
	// Also are texts that find the entry but are not shown: another
	// language, a category.
	Also []string
	// Status is shown next to the title (installed), "" for none.
	Status string
}

// Source lists the entries of a live kind that p may see in the tenant of
// ctx, with their texts in lang or, when they lack it, in English.
type Source func(ctx context.Context, p *principal.Principal, lang string) ([]Entry, error)

// SetSource sets where the entries of a live kind come from. Without one
// the kind has no hits.
func (s *Service) SetSource(k Kind, src Source) { s.sources[k] = src }

// live searches the live kinds among kinds. A source that fails is logged
// and left out: the other results still help.
func (s *Service) live(ctx context.Context, p *principal.Principal, q, lang string, kinds []Kind, limit int) []Group {
	var out []Group
	for _, k := range kinds {
		src := s.sources[k]
		if src == nil || !containsKind(liveKinds, k) {
			continue
		}
		entries, err := src(ctx, p, lang)
		if err != nil {
			s.log.WarnContext(ctx, "search: a kind is left out", "kind", k, "err", err)
			continue
		}
		if g := matchEntries(k, entries, q, limit); len(g.Hits) > 0 {
			out = append(out, g)
		}
	}
	return out
}

// language is the panel language of p, read only when kinds holds a live
// kind.
func (s *Service) language(ctx context.Context, p *principal.Principal, kinds []Kind) string {
	if !slices.ContainsFunc(kinds, func(k Kind) bool { return containsKind(liveKinds, k) }) {
		return ""
	}
	var lang string
	// People belong to several companies: their row is read outside the tenant.
	if err := s.pool.QueryRow(tenant.System(ctx), `SELECT locale FROM users WHERE id = $1`, p.ID).Scan(&lang); err != nil {
		s.log.WarnContext(ctx, "search: the person's language", "err", err)
	}
	return lang
}

// tokens are the folded words of s; everything but letters and digits
// separates them.
func tokens(s string) []string {
	return strings.FieldsFunc(Fold(s), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
}

// entryIDs is the namespace of the ids of live hits.
var entryIDs = uuid.NewSHA1(uuid.NameSpaceURL, []byte("https://messora.tech/search"))

// matchEntries finds the entries that hold every word of q, each as the
// start of a word (like quick actions). Entries whose title holds them all
// come first, else the order of entries stays. A live record has no uuid:
// its id is derived from the kind and the key.
func matchEntries(k Kind, entries []Entry, q string, limit int) Group {
	g := Group{Kind: k}
	words := tokens(q)
	if len(words) == 0 {
		return g
	}
	holds := func(hay string) bool {
		for _, w := range words {
			if !containsWordPrefix(hay, w) {
				return false
			}
		}
		return true
	}
	var first, rest []Hit
	for _, e := range entries {
		title := strings.Join(tokens(e.Title), " ")
		inTitle := holds(title)
		if !inTitle && !holds(title+" "+strings.Join(tokens(e.Subtitle+" "+strings.Join(e.Also, " ")), " ")) {
			continue
		}
		marked := strings.Join(words, " ")
		h := Hit{Kind: k, ID: uuid.NewSHA1(entryIDs, []byte(string(k)+":"+e.Key)), Title: e.Title, Subtitle: e.Subtitle, URL: e.URL,
			Status: e.Status, TitleRanges: Highlight(e.Title, marked), SubtitleRanges: Highlight(e.Subtitle, marked)}
		if inTitle {
			first = append(first, h)
		} else {
			rest = append(rest, h)
		}
	}
	hits := slices.Concat(first, rest)
	g.Total = int64(len(hits))
	g.Hits = hits[:min(len(hits), limit)]
	return g
}
