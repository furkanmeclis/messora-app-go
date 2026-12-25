package extract

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"errors"
	"io"
	"os"
	"strings"
	"unicode/utf16"
	"unicode/utf8"

	"golang.org/x/text/encoding/charmap"
)

// Content types of the files that are read.
const (
	PDF      = "application/pdf"
	DOCX     = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
	Plain    = "text/plain"
	Markdown = "text/markdown"
)

// Detect returns a file's type from its content; the name only tells
// Markdown from plain text.
func Detect(f io.ReaderAt, size int64, name string) (string, error) {
	head := make([]byte, 4096)
	n, err := f.ReadAt(head, 0)
	if err != nil && !errors.Is(err, io.EOF) {
		return "", err
	}
	head = head[:n]
	// A PDF may start with a few stray bytes.
	if i := bytes.Index(head[:min(n, 1024)], []byte("%PDF-")); i >= 0 {
		return PDF, nil
	}
	if bytes.HasPrefix(head, []byte("PK\x03\x04")) {
		z, err := zip.NewReader(f, size)
		if err != nil {
			return "", ErrBroken
		}
		for _, e := range z.File {
			if e.Name == docxBody {
				return DOCX, nil
			}
		}
		return "", ErrType
	}
	if !textual(head) {
		return "", ErrType
	}
	if l := strings.ToLower(name); strings.HasSuffix(l, ".md") || strings.HasSuffix(l, ".markdown") {
		return Markdown, nil
	}
	return Plain, nil
}

// textual reports whether the first bytes are text in UTF-8, UTF-16 with a
// byte order mark or a one-byte encoding.
func textual(b []byte) bool {
	if len(b) == 0 {
		return false
	}
	if bytes.HasPrefix(b, []byte{0xff, 0xfe}) || bytes.HasPrefix(b, []byte{0xfe, 0xff}) {
		return true
	}
	for _, c := range b {
		if c < 0x20 && c != '\t' && c != '\n' && c != '\r' && c != '\f' {
			return false
		}
	}
	return true
}

// file reads f as type mime.
func file(f *os.File, size int64, mime string) (Text, error) {
	switch mime {
	case PDF:
		return readPDF(f, size)
	case DOCX:
		return readDOCX(f, size)
	case Plain, Markdown:
		b, err := io.ReadAll(io.LimitReader(f, 2*MaxText+4))
		if err != nil {
			return Text{}, err
		}
		var w builder
		w.write(Decode(b))
		w.full = w.full || int64(len(b)) < size
		return finish("", &w)
	}
	return Text{}, ErrType
}

// Decode converts text to UTF-8: UTF-16 by its byte order mark, and what is
// no valid UTF-8 as windows-1254, the old Turkish encoding (it equals
// windows-1252 for the other panel languages).
func Decode(b []byte) string {
	switch {
	case bytes.HasPrefix(b, []byte{0xef, 0xbb, 0xbf}):
		b = b[3:]
	case bytes.HasPrefix(b, []byte{0xff, 0xfe}), bytes.HasPrefix(b, []byte{0xfe, 0xff}):
		big := b[0] == 0xfe
		u := make([]uint16, 0, len(b)/2)
		for i := 2; i+1 < len(b); i += 2 {
			if big {
				u = append(u, uint16(b[i])<<8|uint16(b[i+1]))
			} else {
				u = append(u, uint16(b[i+1])<<8|uint16(b[i]))
			}
		}
		return string(utf16.Decode(u))
	}
	// The end may cut a character in half; that alone is no other encoding.
	if tail := cut(string(b), max(len(b)-utf8.UTFMax, 0)); utf8.ValidString(tail) {
		return strings.ToValidUTF8(string(b), "")
	}
	out, err := charmap.Windows1254.NewDecoder().Bytes(b)
	if err != nil {
		return strings.ToValidUTF8(string(b), "")
	}
	return string(out)
}

const (
	docxBody = "word/document.xml"
	// maxXML is how much unpacked XML of a DOCX is read: a small file can
	// unpack to gigabytes.
	maxXML = 64 << 20
)

// readDOCX streams the document's XML: paragraphs, table cells and
// headings. Deleted text of tracked changes and hidden text are left out.
func readDOCX(f io.ReaderAt, size int64) (Text, error) {
	z, err := zip.NewReader(f, size)
	if err != nil {
		return Text{}, ErrBroken
	}
	var body *zip.File
	for _, e := range z.File {
		if e.Name == docxBody {
			body = e
		}
	}
	if body == nil {
		return Text{}, ErrType
	}
	r, err := body.Open()
	if err != nil {
		return Text{}, ErrBroken
	}
	defer func() { _ = r.Close() }()
	lim := &io.LimitedReader{R: r, N: maxXML}
	d := xml.NewDecoder(lim)
	d.Strict = false
	var w builder
	var para, run strings.Builder
	var title string
	inText, hiddenRun, heading := false, false, false
	table, cells := 0, 0
	for !w.full {
		tok, err := d.Token()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			if lim.N <= 0 {
				w.full = true
				break
			}
			return Text{}, ErrBroken
		}
		switch t := tok.(type) {
		case xml.StartElement:
			switch t.Name.Local {
			case "t":
				inText = true
			case "p":
				para.Reset()
				heading = false
			case "r":
				run.Reset()
				hiddenRun = false
			case "vanish":
				hiddenRun = xmlOn(t)
			case "pStyle":
				v := strings.ToLower(xmlAttr(t, "val"))
				heading = v == "title" || v == "konubal" || strings.HasPrefix(v, "heading") || strings.HasPrefix(v, "balk") || strings.HasPrefix(v, "berschrift") ||
					strings.HasPrefix(v, "titre") || strings.HasPrefix(v, "titolo") || strings.HasPrefix(v, "ttulo")
			case "tab":
				run.WriteByte(' ')
			case "br", "cr":
				run.WriteByte('\n')
			case "tbl":
				table++
				w.write("\n\n")
			case "tr":
				cells = 0
			case "tc":
				if cells > 0 {
					w.write(" | ")
				}
				cells++
			}
		case xml.CharData:
			if inText && run.Len() < MaxText {
				run.Write(t)
			}
		case xml.EndElement:
			switch t.Name.Local {
			case "t":
				inText = false
			case "r":
				if !hiddenRun && para.Len() < MaxText {
					para.WriteString(run.String())
				}
				run.Reset()
			case "p":
				s := strings.TrimSpace(para.String())
				para.Reset()
				switch {
				case s == "":
				case table > 0:
					w.write(strings.ReplaceAll(s, "\n", " ") + " ")
				case heading:
					if title == "" {
						title = s
					}
					w.write("\n\n## " + s + "\n\n")
				default:
					w.write("\n\n" + s)
				}
			case "tr":
				w.write("\n")
			case "tbl":
				table--
				w.write("\n")
			}
		}
	}
	if w.full && !hiddenRun {
		w.full = false // the limit ended the reading inside a paragraph
		w.write("\n\n" + para.String() + run.String())
		w.full = true
	}
	return finish(title, &w)
}

func xmlAttr(t xml.StartElement, name string) string {
	for _, a := range t.Attr {
		if a.Name.Local == name {
			return a.Value
		}
	}
	return ""
}

func xmlOn(t xml.StartElement) bool {
	v := xmlAttr(t, "val")
	return v != "0" && v != "false" && v != "off"
}
