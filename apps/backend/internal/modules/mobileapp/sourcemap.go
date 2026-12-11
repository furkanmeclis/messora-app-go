package mobileapp

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"sort"
)

// SourceMap is a parsed source map (version 3): enough to look generated
// positions up. Metro's and Hermes's maps (the composed map EAS uploads)
// are plain maps; Hermes puts every function on line 1 and uses the
// bytecode offset as the column, which the lookup handles like any other
// column. Index maps (sections) are refused.
type SourceMap struct {
	Sources  []string
	Names    []string
	mappings string
}

type rawMap struct {
	Version    int               `json:"version"`
	Sources    []string          `json:"sources"`
	SourceRoot string            `json:"sourceRoot"`
	Names      []string          `json:"names"`
	Mappings   string            `json:"mappings"`
	Sections   []json.RawMessage `json:"sections"`
}

// ErrBadSourceMap is a document that is not a usable source map.
var ErrBadSourceMap = errors.New("mobileapp: not a source map (version 3, with mappings)")

// ParseSourceMap reads a source map.
func ParseSourceMap(r io.Reader) (*SourceMap, error) {
	var m rawMap
	if err := json.NewDecoder(r).Decode(&m); err != nil {
		return nil, fmt.Errorf("%w: %w", ErrBadSourceMap, err)
	}
	if m.Version != 3 || len(m.Sections) > 0 || m.Mappings == "" || len(m.Sources) == 0 {
		return nil, ErrBadSourceMap
	}
	src := m.Sources
	if m.SourceRoot != "" {
		src = make([]string, len(m.Sources))
		for i, s := range m.Sources {
			src[i] = m.SourceRoot + s
		}
	}
	return &SourceMap{Sources: src, Names: m.Names, mappings: m.Mappings}, nil
}

// Size is roughly the memory the map holds (the cache's budget).
func (m *SourceMap) Size() int {
	n := len(m.mappings)
	for _, s := range m.Sources {
		n += len(s) + 16
	}
	for _, s := range m.Names {
		n += len(s) + 16
	}
	return n
}

// Position is a place in a generated file: zero-based line and column.
type Position struct{ Line, Column int }

// Original is where a generated position came from (zero-based line and
// column; Name may be empty). OK is false when nothing maps there.
type Original struct {
	Source       string
	Line, Column int
	Name         string
	OK           bool
}

var b64 = func() [256]int8 {
	var t [256]int8
	for i := range t {
		t[i] = -1
	}
	for i, c := range "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/" {
		t[c] = int8(i) //nolint:gosec // 0..63
	}
	return t
}()

// segment is one decoded mapping with absolute values; src < 0: an
// unmapped segment.
type segment struct {
	line, col, src, srcLine, srcCol, name int
}

// LookupAll maps each position to its origin: the last segment of the
// same generated line at or before its column. One pass over the mappings
// serves every position (the maps are large; nothing is kept decoded).
func (m *SourceMap) LookupAll(pos []Position) ([]Original, error) {
	out := make([]Original, len(pos))
	if len(pos) == 0 {
		return out, nil
	}
	order := make([]int, len(pos))
	for i := range order {
		order[i] = i
	}
	sort.Slice(order, func(a, b int) bool {
		pa, pb := pos[order[a]], pos[order[b]]
		if pa.Line != pb.Line {
			return pa.Line < pb.Line
		}
		return pa.Column < pb.Column
	})
	next := 0
	var last segment
	haveLast := false
	settle := func(upTo segment, final bool) {
		for next < len(order) {
			p := pos[order[next]]
			if !final && (p.Line > upTo.line || p.Line == upTo.line && p.Column >= upTo.col) {
				return
			}
			if haveLast && last.line == p.Line && last.src >= 0 {
				o := Original{Source: m.source(last.src), Line: last.srcLine, Column: last.srcCol, OK: true}
				if last.name >= 0 && last.name < len(m.Names) {
					o.Name = m.Names[last.name]
				}
				out[order[next]] = o
			}
			next++
		}
	}
	err := m.each(func(s segment) bool {
		settle(s, false)
		last, haveLast = s, true
		return next < len(order)
	})
	if err != nil {
		return nil, err
	}
	settle(segment{}, true)
	return out, nil
}

func (m *SourceMap) source(i int) string {
	if i < 0 || i >= len(m.Sources) {
		return ""
	}
	return m.Sources[i]
}

// each decodes the mappings in order and calls fn for every segment until
// it returns false.
func (m *SourceMap) each(fn func(segment) bool) error {
	s := m.mappings
	line, col, src, srcLine, srcCol, name := 0, 0, 0, 0, 0, 0
	var fields [5]int
	i := 0
	for i < len(s) {
		switch s[i] {
		case ';':
			line++
			col = 0
			i++
			continue
		case ',':
			i++
			continue
		}
		n := 0
		for i < len(s) && s[i] != ',' && s[i] != ';' {
			if n == 5 {
				return fmt.Errorf("%w: segment with more than 5 fields", ErrBadSourceMap)
			}
			v, w, err := vlq(s[i:])
			if err != nil {
				return err
			}
			fields[n] = v
			n++
			i += w
		}
		if n != 1 && n != 4 && n != 5 {
			return fmt.Errorf("%w: segment with %d fields", ErrBadSourceMap, n)
		}
		col += fields[0]
		seg := segment{line: line, col: col, src: -1, name: -1}
		if n >= 4 {
			src += fields[1]
			srcLine += fields[2]
			srcCol += fields[3]
			seg.src, seg.srcLine, seg.srcCol = src, srcLine, srcCol
			if n == 5 {
				name += fields[4]
				seg.name = name
			}
		}
		if !fn(seg) {
			return nil
		}
	}
	return nil
}

// vlq decodes one base64 VLQ value and returns it with the bytes it used.
func vlq(s string) (int, int, error) {
	result, shift := 0, 0
	for i := 0; i < len(s) && i < 7; i++ {
		d := b64[s[i]]
		if d < 0 {
			return 0, 0, fmt.Errorf("%w: bad character in mappings", ErrBadSourceMap)
		}
		result += int(d&31) << shift
		if d&32 == 0 {
			if result&1 == 1 {
				return -(result >> 1), i + 1, nil
			}
			return result >> 1, i + 1, nil
		}
		shift += 5
	}
	return 0, 0, fmt.Errorf("%w: truncated value in mappings", ErrBadSourceMap)
}
