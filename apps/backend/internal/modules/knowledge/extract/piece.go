package extract

import (
	"encoding/json"
	"strconv"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/shared/fold"
)

// maxFound is how many places a search in a document names.
const maxFound = 40

// Piece is a part of a document as a model reads it. It is given as JSON,
// so that nothing written in the document can end its frame.
type Piece struct {
	File      string `json:"file"`
	ID        string `json:"id,omitempty"`
	Title     string `json:"title,omitempty"`
	Unit      string `json:"unit"`
	Read      int    `json:"read"`
	Total     int    `json:"total,omitempty"`
	Truncated bool   `json:"only_the_beginning_was_read,omitempty"`
	Data      []Item `json:"data"`
	// Found counts the items a search matched.
	Found *int `json:"found,omitempty"`
	// Next is the item to go on from ("" at the end).
	Next string `json:"next_cursor,omitempty"`
}

// Piece is the document from item from (1 is the first) on, about limit
// characters of it; with find only the items that hold its words.
func (d Document) Piece(name, id string, from int, find string, limit int) Piece {
	p := Piece{File: name, ID: id, Title: d.Title, Unit: d.Unit, Read: d.Read, Total: d.Total, Truncated: d.Truncated, Data: []Item{}}
	words := strings.Fields(fold.Text(find))
	found := 0
	for i, it := range d.Items {
		if len(words) > 0 {
			if !holds(it, words) {
				continue
			}
			found++
		}
		if i+1 < from || p.Next != "" {
			continue
		}
		n := it.Runes() + 30 // with its place
		if len(p.Data) > 0 && (n > limit || len(words) > 0 && len(p.Data) == maxFound) {
			p.Next = strconv.Itoa(i + 1)
			continue
		}
		limit -= n
		p.Data = append(p.Data, it)
	}
	if len(words) > 0 {
		p.Found = &found
	}
	return p
}

// JSON is the piece as text.
func (p Piece) JSON() string {
	b, _ := json.Marshal(p)
	return string(b)
}

func holds(it Item, words []string) bool {
	text := fold.Text(it.Text + " " + strings.Join(it.Cells, " "))
	for _, w := range words {
		if !strings.Contains(text, w) {
			return false
		}
	}
	return true
}
