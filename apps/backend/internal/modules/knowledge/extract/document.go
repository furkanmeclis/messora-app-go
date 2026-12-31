package extract

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/csv"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"strings"
	"unicode/utf8"

	"github.com/ledongthuc/pdf"
	"github.com/xuri/excelize/v2"
)

// Reading a file for a question about it (the assistant, a customer's
// message): unlike Text, a Document keeps where everything stands, so that
// an answer can name the page or the row it is based on.

// Content types only a Document is read from.
const (
	XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
	CSV  = "text/csv"
)

// Units of a document: what its items are counted in.
const (
	UnitPage      = "page"
	UnitRow       = "row"
	UnitParagraph = "paragraph"
)

// Limits of a document.
const (
	// MaxDocText is how many bytes of text are read.
	MaxDocText = 1 << 20
	// MaxDocPages and MaxDocRows are how many pages and rows are read.
	MaxDocPages = 300
	MaxDocRows  = 20_000
	// maxDocColumns is how many cells of a row are read.
	maxDocColumns = 60
	maxCell       = 2000
	// maxItem splits a long page or paragraph.
	maxItem = 4000
	// maxSheetXML bounds the unpacked size of a workbook, which is held in
	// memory: the child has no scratch space.
	maxSheetXML = 64 << 20
)

// Item is a piece of a document with its place.
type Item struct {
	Page      int      `json:"page,omitempty"`
	Paragraph int      `json:"paragraph,omitempty"`
	Sheet     string   `json:"sheet,omitempty"`
	Row       int      `json:"row,omitempty"`
	Text      string   `json:"text,omitempty"`
	Cells     []string `json:"cells,omitempty"`
}

// Document is what was read of a file.
type Document struct {
	Title string `json:"title,omitempty"`
	Unit  string `json:"unit"`
	Items []Item `json:"items"`
	// Read and Total count pages, rows or paragraphs; Total is 0 when the
	// file does not tell how many it has.
	Read  int `json:"read"`
	Total int `json:"total,omitempty"`
	// Truncated: a limit ended the reading early.
	Truncated bool `json:"truncated,omitempty"`
}

// IsPicture reports whether mime is one of the pictures DetectDocument
// tells: JPEG, PNG and WebP. They are not read here.
func IsPicture(mime string) bool { return strings.HasPrefix(mime, "image/") }

// Code is err as a word for the API ("" when the file is not the reason).
func Code(err error) string { return codeOf(err) }

// DetectDocument is Detect with workbooks, CSV files and pictures.
func DetectDocument(f io.ReaderAt, size int64, name string) (string, error) {
	head := make([]byte, 512)
	n, err := f.ReadAt(head, 0)
	if err != nil && !errors.Is(err, io.EOF) {
		return "", err
	}
	if t := http.DetectContentType(head[:n]); t == "image/jpeg" || t == "image/png" || t == "image/webp" {
		return t, nil
	}
	mime, err := Detect(f, size, name)
	if errors.Is(err, ErrType) {
		// Office wraps a file with a password in its old container format.
		if bytes.HasPrefix(head, []byte("\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1")) {
			if l := strings.ToLower(name); strings.HasSuffix(l, ".xlsx") || strings.HasSuffix(l, ".docx") {
				return "", ErrPassword
			}
			return "", ErrType
		}
		if z, zerr := zip.NewReader(f, size); zerr == nil {
			for _, e := range z.File {
				if e.Name == "xl/workbook.xml" {
					return XLSX, nil
				}
			}
		}
	}
	if err == nil && mime == Plain && strings.HasSuffix(strings.ToLower(name), ".csv") {
		return CSV, nil
	}
	return mime, err
}

// RunDocument reads f, a file of type mime, as Run does: in the child
// process, with its limits.
func RunDocument(ctx context.Context, f *os.File, mime string) (Document, error) {
	var d Document
	// JSON may write a character as six bytes; every item has its own fields.
	err := child(ctx, f, mime, documentMode, 6*MaxDocText+MaxDocRows*maxDocColumns*3+MaxDocRows*200, func(b []byte) (string, error) {
		var r documentResult
		err := json.Unmarshal(b, &r)
		d = r.Document
		return r.Error, err
	})
	if err != nil {
		return Document{}, err
	}
	return d, nil
}

type documentResult struct {
	Document Document `json:"document"`
	Error    string   `json:"error,omitempty"`
}

// document reads f as type mime.
func document(f *os.File, size int64, mime string) (d Document, err error) {
	switch mime {
	case PDF:
		d, err = pdfDocument(f, size)
	case XLSX:
		d, err = sheetDocument(f, size)
	case CSV:
		d, err = csvDocument(f, size)
	case DOCX, Plain, Markdown:
		t, terr := file(f, size, mime)
		if terr != nil {
			return Document{}, terr
		}
		d = paragraphs(t)
	default:
		return Document{}, ErrType
	}
	if err != nil {
		return Document{}, err
	}
	if len(d.Items) == 0 {
		return Document{}, ErrEmpty
	}
	return d, nil
}

// room counts the text of a document against MaxDocText.
type room struct{ used int }

func (r *room) take(n int) bool {
	if r.used+n > MaxDocText {
		return false
	}
	r.used += n
	return true
}

func paragraphs(t Text) Document {
	d := Document{Title: t.Title, Unit: UnitParagraph, Truncated: t.Truncated}
	var r room
	for p := range strings.SplitSeq(t.Body, "\n\n") {
		if p = strings.TrimSpace(p); p == "" {
			continue
		}
		d.Total++
		if d.Truncated && !t.Truncated {
			continue
		}
		if whole := len(p); !r.take(whole) {
			p = cut(p, MaxDocText-r.used)
			r.used = MaxDocText
			d.Truncated = true
			if p == "" {
				continue
			}
		}
		d.Read++
		for _, s := range split(p, maxItem) {
			d.Items = append(d.Items, Item{Paragraph: d.Read, Text: s})
		}
	}
	if t.Truncated {
		d.Total = 0
	}
	return d
}

// split cuts s into pieces of at most n bytes, at spaces where there are.
func split(s string, n int) []string {
	var out []string
	for len(s) > n {
		piece := cut(s, n)
		if i := strings.LastIndexAny(piece, " \n"); i > n/2 {
			piece = piece[:i]
		}
		out = append(out, strings.TrimSpace(piece))
		s = strings.TrimSpace(s[len(piece):])
	}
	if s != "" {
		out = append(out, s)
	}
	return out
}

func pdfDocument(f io.ReaderAt, size int64) (d Document, err error) {
	defer func() {
		if recover() != nil {
			d, err = Document{}, ErrBroken
		}
	}()
	r, err := pdf.NewReader(f, size)
	if err != nil {
		if strings.Contains(err.Error(), "password") || strings.Contains(err.Error(), "encrypt") {
			return Document{}, ErrPassword
		}
		return Document{}, ErrBroken
	}
	d = Document{Unit: UnitPage, Total: r.NumPage()}
	if info := r.Trailer().Key("Info"); !info.IsNull() {
		d.Title = CleanTitle(info.Key("Title").Text())
	}
	var used room
	for i := 1; i <= min(d.Total, MaxDocPages); i++ {
		var w builder
		readPage(r, i, &w)
		text := Clean(w.b.String())
		if !used.take(len(text)) {
			break
		}
		d.Read = i
		for _, s := range split(text, maxItem) {
			d.Items = append(d.Items, Item{Page: i, Text: s})
		}
	}
	d.Truncated = d.Read < d.Total
	return d, nil
}

func cells(row []string) (out []string, size int) {
	last := -1
	for i, c := range row[:min(len(row), maxDocColumns)] {
		c = cut(strings.Join(strings.Fields(Clean(c)), " "), maxCell)
		if c != "" {
			last = i
		}
		size += len(c)
		out = append(out, c)
	}
	return out[:last+1], size
}

// add keeps a row; more is false once a limit is reached. Empty rows are
// left out: the row's number tells.
func (d *Document) add(r *room, sheet string, row int, values []string) (more bool) {
	c, n := cells(values)
	if len(c) == 0 {
		return true
	}
	if d.Read >= MaxDocRows || !r.take(n) {
		d.Truncated = true
		return false
	}
	d.Truncated = d.Truncated || len(values) > maxDocColumns
	d.Read++
	d.Items = append(d.Items, Item{Sheet: sheet, Row: row, Cells: c})
	return true
}

// sheetDocument reads the shown sheets of a workbook as people see the
// cells. Formulas are not worked out: the value saved with them is read.
func sheetDocument(f io.ReadSeeker, size int64) (d Document, err error) {
	defer func() {
		if recover() != nil {
			d, err = Document{}, ErrBroken
		}
	}()
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return Document{}, err
	}
	book, err := excelize.OpenReader(io.LimitReader(f, size), excelize.Options{UnzipSizeLimit: maxSheetXML, UnzipXMLSizeLimit: maxSheetXML})
	switch {
	case errors.Is(err, excelize.ErrWorkbookPassword):
		return Document{}, ErrPassword
	case err != nil && strings.Contains(err.Error(), "unzip size exceeds"):
		return Document{}, ErrTooBig
	case err != nil:
		return Document{}, ErrBroken
	}
	defer func() { _ = book.Close() }()
	d = Document{Unit: UnitRow}
	if p, err := book.GetDocProps(); err == nil && p != nil {
		d.Title = CleanTitle(p.Title)
	}
	var used room
	for _, name := range book.GetSheetList() {
		if shown, err := book.GetSheetVisible(name); err != nil || !shown {
			continue // a chart sheet, or one its author hid
		}
		rows, err := book.Rows(name)
		if err != nil {
			continue
		}
		more := true
		for n := 1; more && rows.Next(); n++ {
			values, err := rows.Columns()
			if err != nil {
				break
			}
			more = d.add(&used, name, n, values)
		}
		_ = rows.Close()
		if !more {
			break
		}
	}
	if !d.Truncated {
		d.Total = d.Read
	}
	return d, nil
}

func csvDocument(f io.Reader, size int64) (Document, error) {
	b, err := io.ReadAll(io.LimitReader(f, 4*MaxDocText))
	if err != nil {
		return Document{}, err
	}
	d := Document{Unit: UnitRow, Truncated: int64(len(b)) < size}
	text := Decode(b)
	r := csv.NewReader(strings.NewReader(text))
	r.Comma, r.FieldsPerRecord, r.LazyQuotes = Separator(text), -1, true
	var used room
	for {
		rec, err := r.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			if d.Read == 0 {
				return Document{}, ErrBroken
			}
			d.Truncated = true
			break
		}
		line, _ := r.FieldPos(0)
		if !d.add(&used, "", line, rec) {
			break
		}
	}
	if !d.Truncated {
		d.Total = d.Read
	}
	return d, nil
}

// Separator is the character a CSV text's first line is divided by.
func Separator(text string) rune {
	line, _, _ := strings.Cut(strings.TrimSpace(text), "\n")
	sep, most := ',', 0
	for _, c := range []rune{',', ';', '\t'} {
		if n := strings.Count(line, string(c)); n > most {
			sep, most = c, n
		}
	}
	return sep
}

// Runes is the length of the item's text in characters.
func (i Item) Runes() int {
	n := utf8.RuneCountInString(i.Text)
	for _, c := range i.Cells {
		n += utf8.RuneCountInString(c) + 3
	}
	return n
}
