package search

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/meilisearch/meilisearch-go"
)

// fakeEngine answers multi-searches like Meilisearch: one missing index
// refuses the whole request. calls counts the searches.
func fakeEngine(t *testing.T, missing ...Kind) (e *Engine, calls *atomic.Int64) {
	t.Helper()
	calls = &atomic.Int64{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path != "/multi-search" {
			http.NotFound(w, r)
			return
		}
		calls.Add(1)
		var body struct {
			Queries []struct {
				IndexUID string `json:"indexUid"`
			} `json:"queries"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Error(err)
		}
		results := []map[string]any{}
		for _, q := range body.Queries {
			if slices.Contains(missing, Kind(strings.TrimPrefix(q.IndexUID, "t_"))) {
				w.WriteHeader(http.StatusBadRequest)
				_ = json.NewEncoder(w).Encode(map[string]any{"message": "Index not found.", "code": "index_not_found", "type": "invalid_request"})
				return
			}
			results = append(results, map[string]any{"indexUid": q.IndexUID, "hits": []any{}})
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"results": results})
	}))
	t.Cleanup(srv.Close)
	return NewEngine(EngineOptions{URL: srv.URL, IndexPrefix: "t_"}), calls
}

func TestEngineSearchRemembersRefusedIndexes(t *testing.T) {
	three := []Kind{KindContacts, KindGroups, KindTags}
	ask := func(e *Engine, kinds []Kind) (answered, missing []Kind, err error) {
		res, missing, err := e.search(t.Context(), kinds, func(k Kind) *meilisearch.SearchRequest {
			return &meilisearch.SearchRequest{IndexUID: e.Index(k), Query: "x"}
		})
		for _, r := range res {
			answered = append(answered, r.kind)
		}
		return answered, missing, err
	}

	t.Run("every index", func(t *testing.T) {
		e, calls := fakeEngine(t, three...)
		for range 3 {
			if got, _, err := ask(e, three); err == nil {
				t.Fatalf("an empty success: %v", got)
			}
		}
		if n := calls.Load(); n != 4 {
			t.Fatalf("%d calls for three searches, want 4: the request and one per kind, once", n)
		}
	})
	t.Run("the only one asked for", func(t *testing.T) {
		e, calls := fakeEngine(t, KindContacts)
		for range 3 {
			if _, _, err := ask(e, []Kind{KindContacts}); err == nil {
				t.Fatal("an empty success")
			}
		}
		if n := calls.Load(); n != 1 {
			t.Fatalf("%d calls for three searches, want 1", n)
		}
	})
	t.Run("one of them", func(t *testing.T) {
		e, calls := fakeEngine(t, KindContacts)
		for range 3 {
			got, missing, err := ask(e, three)
			if err != nil || !slices.Equal(got, []Kind{KindGroups, KindTags}) || !slices.Equal(missing, []Kind{KindContacts}) {
				t.Fatalf("answered %v, missing %v, %v", got, missing, err)
			}
		}
		if n := calls.Load(); n != 6 {
			t.Fatalf("%d calls for three searches, want 6: 1 + 3, then one each", n)
		}
	})
}
