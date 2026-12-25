package contacts

import (
	"encoding/csv"
	"fmt"
	"io"
	"os"
	"time"

	"github.com/xuri/excelize/v2"

	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// xlsxToCSV converts the first worksheet of an .xlsx file into CSV,
// streaming rows so large workbooks do not have to fit in memory. Formulas
// are not evaluated: the cached value Excel saved is used.
func xlsxToCSV(src string, dst io.Writer, tmpDir string) error {
	f, err := excelize.OpenFile(src, excelize.Options{
		TmpDir: tmpDir, // the container's root filesystem is read-only
		// Guard against zip bombs: the sheet XML may not unpack beyond this.
		UnzipSizeLimit:    512 << 20,
		UnzipXMLSizeLimit: 64 << 20,
	})
	if err != nil {
		return apperr.Validation("file", "The file is not a readable Excel workbook (.xlsx).")
	}
	defer func() { _ = f.Close() }()
	sheets := f.GetSheetList()
	if len(sheets) == 0 {
		return apperr.Validation("file", "The workbook has no worksheets.")
	}
	rows, err := f.Rows(sheets[0])
	if err != nil {
		return apperr.Validation("file", "The first worksheet could not be read.")
	}
	defer func() { _ = rows.Close() }()
	w := csv.NewWriter(dst)
	for rows.Next() {
		cols, err := rows.Columns()
		if err != nil {
			return apperr.Validation("file", "The first worksheet could not be read.")
		}
		if len(cols) > maxColumns {
			return apperr.Validation("file", fmt.Sprintf("The file has more than %d columns.", maxColumns))
		}
		if err := w.Write(cols); err != nil {
			return err
		}
	}
	if err := rows.Error(); err != nil {
		return apperr.Validation("file", "The first worksheet could not be read.")
	}
	w.Flush()
	return w.Error()
}

// convertXLSX writes the first worksheet of the workbook at src as CSV to
// dst (both scratch files).
func (s *ImportStore) convertXLSX(src, dst string) error {
	out, err := os.OpenFile(dst, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o640) //nolint:gosec // a scratch path Messora chose
	if err != nil {
		return err
	}
	cerr := xlsxToCSV(src, out, s.tmpDir())
	if err := out.Close(); cerr == nil {
		cerr = err
	}
	return cerr
}

// xlsxWriter streams an export as a workbook.
type xlsxWriter struct {
	f  *excelize.File
	sw *excelize.StreamWriter
	r  int
	// date is the style of a time's cell.
	date int
}

func newXLSXWriter(tmpDir string, people *peopleExport) (*xlsxWriter, error) {
	f := excelize.NewFile(excelize.Options{TmpDir: tmpDir})
	sw, err := f.NewStreamWriter("Sheet1")
	if err != nil {
		return nil, err
	}
	x := &xlsxWriter{f: f, sw: sw}
	if people != nil {
		if x.date, err = f.NewStyle(&excelize.Style{CustomNumFmt: &people.words.cell}); err != nil {
			return nil, err
		}
		if err := sw.SetColWidth(createdColumn+1, createdColumn+1, 18); err != nil {
			return nil, err
		}
	}
	return x, nil
}

func (x *xlsxWriter) Write(row []any) error {
	x.r++
	cells := make([]any, len(row))
	for i, v := range row {
		cells[i] = v // strings stay text: phone numbers must not become numbers
		if t, ok := v.(time.Time); ok {
			cells[i] = excelize.Cell{StyleID: x.date, Value: t}
		}
	}
	cell, _ := excelize.CoordinatesToCellName(1, x.r)
	return x.sw.SetRow(cell, cells)
}

// Flush is a no-op: rows are buffered by the stream writer until Finish.
func (x *xlsxWriter) Flush() error { return nil }

func (x *xlsxWriter) Finish(w io.Writer) error {
	if err := x.sw.Flush(); err != nil {
		return err
	}
	_, err := x.f.WriteTo(w)
	_ = x.f.Close()
	return err
}
