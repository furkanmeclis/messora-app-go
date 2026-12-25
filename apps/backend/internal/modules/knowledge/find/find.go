// Package find is the search of the AI knowledge base: it cuts a text into
// passages, turns texts into search words and ranks passages (BM25). It
// knows nothing of the database. docs/KNOWLEDGE.md §9 says why it works
// this way.
package find

import (
	"math"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Version of the words: raise it when Words or Split changes, so that
// stored passages are built again.
const Version = 1

const (
	// wordStart is how many letters of a word count: Turkish (and most
	// European) suffixes come after them.
	wordStart = 5
	// passageSize is the length a passage aims for, in characters; maxPassage is never exceeded.
	passageSize = 900
	maxPassage  = 1400
)

var fold = strings.NewReplacer("ı", "i", "İ", "i", "I", "i", "ş", "s", "Ş", "s", "ğ", "g", "Ğ", "g", "ü", "u", "Ü", "u", "ö", "o", "Ö", "o",
	"ç", "c", "Ç", "c", "â", "a", "Â", "a", "î", "i", "Î", "i", "û", "u", "Û", "u", "ä", "a", "Ä", "a", "à", "a", "á", "a", "é", "e", "è", "e",
	"ê", "e", "ë", "e", "í", "i", "ì", "i", "ï", "i", "ñ", "n", "ó", "o", "ò", "o", "ô", "o", "ú", "u", "ù", "u", "ß", "ss",
	"\u0307", "", "\u0306", "", "\u0308", "", "\u0327", "", "\u0301", "", "\u0300", "", "\u0302", "", "\u0303", "")

var common = func() map[string]bool {
	m := map[string]bool{}
	for _, w := range strings.Fields("ve veya ya da de bir bu su o icin ile mi mu ne nasil var yok ben biz siz " +
		"the a an is are do does you your i my it to of in on for and or can we what how with me there at be if when") {
		m[w] = true
	}
	return m
}()

// Words are the search words of a text: small letters without accents, cut
// to their beginning, without the most common words.
func Words(text string) []string {
	var out []string
	for _, w := range strings.FieldsFunc(strings.ToLower(fold.Replace(text)), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) }) {
		if common[w] || utf8.RuneCountInString(w) < 2 {
			continue
		}
		if r := []rune(w); len(r) > wordStart {
			w = string(r[:wordStart])
		}
		out = append(out, w)
	}
	return out
}

// Query are the different words of a question.
func Query(text string) []string {
	w := Words(text)
	slices.Sort(w)
	return slices.Compact(w)
}

// Passage is a piece of a document: a few paragraphs under one heading.
type Passage struct {
	Heading string
	Text    string
}

// Words are the passage's search words; the title counts twice, because it
// says what the page is about.
func (p Passage) Words(title string) []string {
	return Words(title + " " + title + " " + p.Heading + " " + p.Text)
}

// Split cuts a text into passages at paragraphs; lines starting with "## "
// are headings.
func Split(text string) []Passage {
	var out []Passage
	var heading string
	var cur strings.Builder
	size := 0
	flush := func() {
		if size > 0 {
			out = append(out, Passage{Heading: heading, Text: cur.String()})
		}
		cur.Reset()
		size = 0
	}
	for para := range strings.SplitSeq(text, "\n\n") {
		para = strings.TrimSpace(para)
		if h, ok := strings.CutPrefix(para, "## "); ok {
			first, rest, _ := strings.Cut(h, "\n")
			flush()
			heading = cut(strings.TrimSpace(first), 200)
			para = strings.TrimSpace(rest)
		}
		for para != "" {
			var piece string
			piece, para = take(para)
			n := utf8.RuneCountInString(piece)
			if size > 0 && size+n > passageSize {
				flush()
			}
			if size > 0 {
				cur.WriteString("\n\n")
			}
			cur.WriteString(piece)
			size += n
		}
	}
	flush()
	return out
}

func cut(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n])
	}
	return s
}

// take is the start of a long paragraph, ended at a line, a sentence or at
// least a word.
func take(s string) (piece, rest string) {
	end, n := len(s), 0
	for i := range s {
		if n == maxPassage {
			end = i
			break
		}
		n++
	}
	if end == len(s) {
		return s, ""
	}
	for _, sep := range []string{"\n", ". ", "? ", "! ", " "} {
		if i := strings.LastIndex(s[:end], sep); i > end/2 {
			end = i + len(sep)
			break
		}
	}
	return strings.TrimSpace(s[:end]), strings.TrimSpace(s[end:])
}

// Corpus describes everything that was searched.
type Corpus struct {
	Passages  int
	MeanWords float64
	// With is how many passages hold each word of the question.
	With []int
}

// Score is the BM25 score of a passage: found[i] is how often it holds the
// question's word i, weight[i] how much that word counts.
func (c Corpus) Score(found []int64, weight []float64, words int) float64 {
	const k1, b = 1.2, 0.75
	out := 0.0
	for i, n := range found {
		if n == 0 {
			continue
		}
		tf, df := float64(n), float64(c.With[i])
		idf := math.Log(1 + (float64(c.Passages)-df+0.5)/(df+0.5))
		out += weight[i] * idf * tf * (k1 + 1) / (tf + k1*(1-b+b*float64(words)/max(c.MeanWords, 1)))
	}
	return out
}

// Weigh joins the customer's question with the search words that the model
// adds: its own words count half, because customers write in passing.
func Weigh(question, words string) (query []string, weight []float64) {
	q, w := Query(question), Query(words)
	if len(w) == 0 {
		w, q = q, nil
	}
	query = slices.Compact(slices.Sorted(slices.Values(slices.Concat(q, w))))
	weight = make([]float64, len(query))
	for i, x := range query {
		if _, ok := slices.BinarySearch(q, x); ok {
			weight[i] += 0.5
		}
		if _, ok := slices.BinarySearch(w, x); ok {
			weight[i]++
		}
	}
	return query, weight
}
