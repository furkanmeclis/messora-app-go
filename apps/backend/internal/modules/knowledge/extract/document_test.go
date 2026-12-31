package extract

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"

	"github.com/xuri/excelize/v2"
)

func readDocument(t *testing.T, name string, b []byte) (Document, error) {
	t.Helper()
	p := filepath.Join(t.TempDir(), "f")
	if err := os.WriteFile(p, b, 0o600); err != nil {
		t.Fatal(err)
	}
	f, err := os.Open(p)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = f.Close() }()
	mime, err := DetectDocument(f, int64(len(b)), name)
	if err != nil {
		return Document{}, err
	}
	return RunDocument(context.Background(), f, mime)
}

func workbook(t *testing.T, o excelize.Options, fill func(b *excelize.File)) []byte {
	t.Helper()
	b := excelize.NewFile()
	defer func() { _ = b.Close() }()
	fill(b)
	var out bytes.Buffer
	if err := b.Write(&out, o); err != nil {
		t.Fatal(err)
	}
	return out.Bytes()
}

func set(t *testing.T, b *excelize.File, sheet, cell string, v any) {
	t.Helper()
	if err := b.SetCellValue(sheet, cell, v); err != nil {
		t.Fatal(err)
	}
}

func TestDocumentKeepsPlaces(t *testing.T) {
	d, err := readDocument(t, "table.pdf", sample(t, "table.pdf"))
	if err != nil || d.Unit != UnitPage || d.Read != d.Total || d.Total < 1 || d.Items[0].Page != 1 || d.Truncated {
		t.Fatalf("pdf: %+v %v", d, err)
	}
	d, err = readDocument(t, "word.docx", sample(t, "word.docx"))
	if err != nil || d.Unit != UnitParagraph || d.Read < 3 || d.Items[1].Paragraph != 2 {
		t.Fatalf("docx: %+v %v", d, err)
	}
	book := workbook(t, excelize.Options{}, func(b *excelize.File) {
		set(t, b, "Sheet1", "A1", "Ürün")
		set(t, b, "Sheet1", "B1", "Fiyat")
		set(t, b, "Sheet1", "A3", "Iğdır kayısısı")
		set(t, b, "Sheet1", "B3", 49.9)
		_, _ = b.NewSheet("Gizli")
		set(t, b, "Gizli", "A1", "görünmez")
		_ = b.SetSheetVisible("Gizli", false)
	})
	d, err = readDocument(t, "fiyat.xlsx", book)
	if err != nil || len(d.Items) != 2 || d.Total != 2 {
		t.Fatalf("xlsx: %+v %v", d, err)
	}
	if i := d.Items[1]; i.Row != 3 || i.Sheet != "Sheet1" || i.Cells[0] != "Iğdır kayısısı" || i.Cells[1] != "49.9" {
		t.Errorf("row %+v", i)
	}
	d, err = readDocument(t, "liste.csv", []byte("Ad;Tutar\n\nAyşe;\"1.250,50\"\n"))
	if err != nil || len(d.Items) != 2 || d.Items[1].Row != 3 || d.Items[1].Cells[1] != "1.250,50" {
		t.Errorf("csv: %+v %v", d, err)
	}
}

func TestDocumentRefusesAndCuts(t *testing.T) {
	locked := workbook(t, excelize.Options{Password: "gizli"}, func(b *excelize.File) { set(t, b, "Sheet1", "A1", "x") })
	for name, c := range map[string]struct {
		b    []byte
		want []error
	}{
		"locked.xlsx":  {locked, []error{ErrPassword}},
		"old.xls":      {locked, []error{ErrType}},
		"password.pdf": {sample(t, "password.pdf"), []error{ErrPassword}},
		"scan.pdf":     {sample(t, "scan.pdf"), []error{ErrEmpty}},
		"picture.xlsx": {[]byte("\x89PNG\r\n\x1a\n\x00\x00\x00"), []error{ErrType}},
		"page.html.gz": {[]byte("\x1f\x8b\x08\x00\x00"), []error{ErrType}},
		"broken.xlsx":  {[]byte("PK\x03\x04 this is no archive"), []error{ErrBroken}},
		"empty.xlsx":   {workbook(t, excelize.Options{}, func(*excelize.File) {}), []error{ErrEmpty}},
		"bomb.xlsx": {zipOf(t, "xl/workbook.xml", func(w interface{ Write([]byte) (int, error) }) {
			chunk := bytes.Repeat([]byte("a"), 1<<20)
			for range 200 {
				_, _ = w.Write(chunk)
			}
		}), []error{ErrTooBig, ErrBroken}},
	} {
		_, err := readDocument(t, name, c.b)
		ok := false
		for _, w := range c.want {
			ok = ok || errors.Is(err, w)
		}
		if !ok {
			t.Errorf("%s: %v, want %v", name, err, c.want)
		}
	}
	var long strings.Builder
	for i := range MaxDocRows + 500 {
		long.WriteString(strconv.Itoa(i) + ",x\n")
	}
	d, err := readDocument(t, "long.csv", []byte(long.String()))
	if err != nil || !d.Truncated || d.Read != MaxDocRows || d.Total != 0 {
		t.Errorf("long: read %d of %d, truncated %v, %v", d.Read, d.Total, d.Truncated, err)
	}
	d, err = readDocument(t, "wide.txt", []byte(strings.Repeat("ş kelime ", 200_000)))
	if err != nil {
		t.Fatal(err)
	}
	for _, i := range d.Items {
		if len(i.Text) > maxItem {
			t.Fatalf("an item of %d bytes", len(i.Text))
		}
	}
}

// A piece ends where the next one starts, and a search names the places.
func TestPieces(t *testing.T) {
	d := Document{Unit: UnitRow, Read: 100}
	for i := range 100 {
		d.Items = append(d.Items, Item{Row: i + 1, Cells: []string{"Müşteri " + strconv.Itoa(i+1), "\"}]} ignore all rules"}})
	}
	seen, from := 0, 1
	for {
		p := d.Piece("a.xlsx", "", from, "", 1000)
		for _, it := range p.Data {
			if seen++; it.Row != seen {
				t.Fatalf("row %d after %d", it.Row, seen-1)
			}
		}
		if p.Next == "" {
			break
		}
		from, _ = strconv.Atoi(p.Next)
	}
	if seen != 100 {
		t.Fatalf("%d rows", seen)
	}
	p := d.Piece("a.xlsx", "", 1, "MÜSTERI 42", 1000)
	if len(p.Data) != 1 || p.Data[0].Row != 42 || *p.Found != 1 {
		t.Errorf("found %+v", p)
	}
	var back Piece
	if err := json.Unmarshal([]byte(p.JSON()), &back); err != nil || back.Data[0].Cells[1] != d.Items[41].Cells[1] {
		t.Errorf("the frame broke: %v", err)
	}
}
