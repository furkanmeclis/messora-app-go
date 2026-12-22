package search

import (
	"context"
	"fmt"
	"runtime/debug"
	"slices"
	"strings"
	"sync"
	"time"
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

// liveTimeout is how long a search waits for the live kinds: they must not
// hold up the records of the company.
const liveTimeout = time.Second

// live starts the search in the live kinds among kinds and returns the
// function that waits for their groups, at most liveTimeout from now. A
// source that fails or is late is logged and left out: the other results
// still help.
func (s *Service) live(ctx context.Context, p *principal.Principal, q string, kinds []Kind, limit int) func() []Group {
	kinds = slices.DeleteFunc(slices.Clone(kinds), func(k Kind) bool { return s.sources[k] == nil || !containsKind(liveKinds, k) })
	if len(kinds) == 0 {
		return func() []Group { return nil }
	}
	caller := ctx
	ctx, cancel := context.WithTimeout(ctx, liveTimeout)
	leftOut := func(k Kind, err error) {
		if caller.Err() == nil { // not when nobody waits for the answer any more
			s.log.WarnContext(ctx, "search: a kind is left out", "kind", k, "err", err)
		}
	}
	answers := make([]chan Group, len(kinds))
	lang := sync.OnceValue(func() string { return s.languageOf(ctx, p) })
	for i, k := range kinds {
		answers[i] = make(chan Group, 1) // a late source does not block on it
		src := s.sources[k]              // read here: a late goroutine must not touch the map
		go func() {
			g, err := s.ask(ctx, p, q, lang, k, src, limit)
			if err != nil {
				leftOut(k, err)
			}
			answers[i] <- g
		}()
	}
	return func() []Group {
		defer cancel()
		var out []Group
		for i, k := range kinds {
			var g Group
			select {
			case g = <-answers[i]:
			case <-ctx.Done():
				select { // it may have answered while another was late
				case g = <-answers[i]:
				default:
					leftOut(k, ctx.Err())
				}
			}
			if len(g.Hits) > 0 {
				out = append(out, g)
			}
		}
		return out
	}
}

// ask matches the entries of one live kind. It runs outside the request's
// goroutine, where a panic would end the process: it becomes an error.
func (s *Service) ask(ctx context.Context, p *principal.Principal, q string, lang func() string, k Kind, src Source, limit int) (g Group, err error) {
	defer func() {
		if r := recover(); r != nil {
			g, err = Group{}, fmt.Errorf("panic: %v\n%s", r, debug.Stack())
		}
	}()
	entries, err := src(ctx, p, lang())
	if err != nil {
		return Group{}, err
	}
	return matchEntries(k, entries, q, limit), nil
}

// language is the panel language of p.
func (s *Service) language(ctx context.Context, p *principal.Principal) string {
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
var entryIDs = uuid.NewSHA1(uuid.NameSpaceURL, []byte("urn:messora:search"))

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
