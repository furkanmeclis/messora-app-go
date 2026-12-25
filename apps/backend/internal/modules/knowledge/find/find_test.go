package find

import (
	"encoding/json"
	"os"
	"slices"
	"sort"
	"strings"
	"testing"
	"unicode/utf8"
)

func TestWords(t *testing.T) {
	for _, pair := range [][2]string{
		{"İADE", "iade"}, {"IŞIK", "ışık"}, {"siparişlerinizin", "siparisim"}, {"KARGOYA", "kargosu"}, {"değişim", "degisim"}, {"i\u0307ade", "İade"},
	} {
		if a, b := Words(pair[0]), Words(pair[1]); !slices.Equal(a, b) {
			t.Errorf("%q = %v, %q = %v", pair[0], a, pair[1], b)
		}
	}
	if w := Words("Bu bir ve the of"); len(w) != 0 {
		t.Errorf("common words stay: %v", w)
	}
}

func TestSplit(t *testing.T) {
	p := Split("Giriş.\n\n## Kargo\n\nİki gün.\n\nÜcretsiz.\n\n## İade\nOn dört gün.")
	want := []Passage{{"", "Giriş."}, {"Kargo", "İki gün.\n\nÜcretsiz."}, {"İade", "On dört gün."}}
	if !slices.Equal(p, want) {
		t.Errorf("got %+v", p)
	}
	long := strings.Repeat("Çok uzun bir cümle. ", 1000) + strings.Repeat("ş", 5000)
	total := 0
	for _, x := range Split(long) {
		n := utf8.RuneCountInString(x.Text)
		if n > maxPassage || !utf8.ValidString(x.Text) {
			t.Errorf("a passage of %d characters", n)
		}
		total += strings.Count(x.Text, "ş")
	}
	if total != 5000 {
		t.Errorf("letters were lost: %d", total)
	}
	if len(Split("  \n\n ")) != 0 {
		t.Error("an empty text has passages")
	}
}

// TestHitRate measures the search on an invented shop: 55 questions with
// the source that answers each (docs/KNOWLEDGE.md §9).
func TestHitRate(t *testing.T) {
	read := func(name string, v any) {
		b, err := os.ReadFile("../testdata/eval/" + name)
		if err != nil {
			t.Fatal(err)
		}
		if err := json.Unmarshal(b, v); err != nil {
			t.Fatal(err)
		}
	}
	var sources []struct{ Key, Title, Text string }
	var questions []struct {
		ID, Lang, Question string
		Want               []string
	}
	added := map[string]string{}
	read("sources.json", &sources)
	read("questions.json", &questions)
	read("words.json", &added)
	type doc struct {
		key   string
		words []string
	}
	var docs []doc
	c := Corpus{}
	for _, s := range sources {
		for _, p := range Split(s.Text) {
			d := doc{s.Key, p.Words(s.Title)}
			docs = append(docs, d)
			c.MeanWords += float64(len(d.words))
		}
	}
	c.Passages = len(docs)
	c.MeanWords /= float64(len(docs))
	first, five, n := map[string]int{}, map[string]int{}, map[string]int{}
	for _, q := range questions {
		if len(q.Want) == 0 {
			continue
		}
		query, weight := Weigh(q.Question, added[q.ID])
		c.With = make([]int, len(query))
		found := make([][]int64, len(docs))
		for i, d := range docs {
			found[i] = make([]int64, len(query))
			for _, w := range d.words {
				if j, ok := slices.BinarySearch(query, w); ok {
					found[i][j]++
				}
			}
			for j, k := range found[i] {
				if k > 0 {
					c.With[j]++
				}
			}
		}
		type hit struct {
			key   string
			score float64
		}
		var hits []hit
		for i, d := range docs {
			if s := c.Score(found[i], weight, len(d.words)); s > 0 {
				hits = append(hits, hit{d.key, s})
			}
		}
		sort.SliceStable(hits, func(i, j int) bool { return hits[i].score > hits[j].score })
		n[q.Lang]++
		at := slices.IndexFunc(hits, func(h hit) bool { return slices.Contains(q.Want, h.key) })
		if at == 0 {
			first[q.Lang]++
		}
		if at >= 0 && at < 5 {
			five[q.Lang]++
		} else {
			t.Logf("missed: %s %q", q.ID, q.Question)
		}
	}
	t.Logf("%d passages; first: %v, among five: %v, of %v", len(docs), first, five, n)
	for lang, least := range map[string]int{"tr": 29, "en": 23} {
		if five[lang] < least || n[lang] < 25 {
			t.Errorf("%s: %d of %d among the first five, want at least %d", lang, five[lang], n[lang], least)
		}
	}
}
