package contacts

import (
	"bufio"
	"bytes"
	"context"
	"encoding/csv"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"golang.org/x/text/encoding/charmap"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/fold"
)

// TypeImport is the worker task that runs an import.
const TypeImport = "contacts:import"

// Import limits.
const (
	MaxImportBytes = 50 << 20
	importBatch    = 500
	maxColumns     = 200
	maxCellLen     = 2000
)

// ImportStore keeps uploaded files (converted to CSV) and error reports in
// the private object store. Keys are tenant-scoped:
// t/<tenant>/imports/… and t/<tenant>/import-errors/…; keys written before
// (imports/uploads/<hex>.csv under MEDIA_DIR) still open with the local
// driver.
type ImportStore struct {
	st      storage.Store
	scratch string
}

// Open opens a stored file of the context's tenant.
func (s *ImportStore) Open(ctx context.Context, key string) (io.ReadCloser, error) {
	if err := storage.CheckTenantKey(storage.TenantKey(ctx), key); err != nil {
		return nil, err
	}
	rc, _, err := s.st.Get(ctx, key)
	return rc, err
}

func (s *ImportStore) remove(ctx context.Context, key string) {
	if storage.CheckTenantKey(storage.TenantKey(ctx), key) == nil {
		_ = s.st.Delete(context.WithoutCancel(ctx), key)
	}
}

// tmpDir is a writable scratch directory on the data volume.
func (s *ImportStore) tmpDir() string {
	d := filepath.Join(s.scratch, "imports")
	_ = os.MkdirAll(d, 0o750)
	return d
}

// putFile stores a local file under key.
func (s *ImportStore) putFile(ctx context.Context, key, path string) error {
	f, err := os.Open(path) //nolint:gosec // a scratch file Messora created
	if err != nil {
		return err
	}
	defer func() { _ = f.Close() }()
	st, err := f.Stat()
	if err != nil {
		return err
	}
	return s.st.Put(ctx, key, f, st.Size(), "text/csv; charset=utf-8", storage.PutOptions{})
}

func newKey(ctx context.Context, kind string) (string, error) {
	return storage.Key(storage.TenantKey(ctx), kind, "csv")
}

// turkishToUTF8 rewrites a file in the Windows encoding of Turkish Excel
// ("CSV (comma separated)") as UTF-8. A UTF-8 file with a few faulty rows
// stays as it is: those rows are reported.
func turkishToUTF8(path string) error {
	src, err := os.Open(path) //nolint:gosec // the service's own scratch file
	if err != nil {
		return err
	}
	defer func() { _ = src.Close() }()
	good, bad := 0, 0
	br := bufio.NewReader(src)
	for {
		r, n, err := br.ReadRune()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return err
		}
		switch {
		case r == 0:
			return nil // not text in either encoding
		case r == utf8.RuneError && n == 1:
			bad++
		case n > 1:
			good++
		}
	}
	if bad <= good {
		return nil
	}
	if _, err := src.Seek(0, io.SeekStart); err != nil {
		return err
	}
	out, err := os.Create(path + ".utf8") //nolint:gosec // beside the scratch file
	if err != nil {
		return err
	}
	defer func() { _ = os.Remove(out.Name()) }()
	_, err = io.Copy(out, charmap.Windows1254.NewDecoder().Reader(src))
	if cerr := out.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		return err
	}
	return os.Rename(out.Name(), path)
}

// newCSVReader detects the delimiter (comma, semicolon or tab, as exported
// by spreadsheet programs in different locales) and skips a UTF-8 BOM.
func newCSVReader(r io.Reader) (*csv.Reader, error) {
	br := bufio.NewReaderSize(r, 64<<10)
	if b, _ := br.Peek(3); bytes.Equal(b, []byte{0xEF, 0xBB, 0xBF}) {
		_, _ = br.Discard(3)
	}
	head, _ := br.Peek(8 << 10)
	line := head
	if i := bytes.IndexByte(head, '\n'); i >= 0 {
		line = head[:i]
	}
	delim := ','
	best := bytes.Count(line, []byte{','})
	for _, d := range []rune{';', '\t'} {
		if n := bytes.Count(line, []byte(string(d))); n > best {
			delim, best = d, n
		}
	}
	cr := csv.NewReader(br)
	cr.Comma = delim
	cr.FieldsPerRecord = -1 // tolerate ragged rows; validated per row
	cr.ReuseRecord = true
	cr.LazyQuotes = true
	return cr, nil
}

// Upload stores a CSV file and returns the import with detected headers
// and a preview. The body is streamed to disk, never held in memory.
func (s *Service) Upload(ctx context.Context, filename string, body io.Reader, actor *uuid.UUID) (db.ContactImport, error) {
	filename = filepath.Base(strings.TrimSpace(filename))
	lower := strings.ToLower(filename)
	isXLSX := strings.HasSuffix(lower, ".xlsx")
	if !isXLSX && !strings.HasSuffix(lower, ".csv") && !strings.HasSuffix(lower, ".txt") {
		return db.ContactImport{}, apperr.Validation("filename", "Upload a CSV (.csv) or Excel (.xlsx) file.")
	}
	key, err := newKey(ctx, "imports")
	if err != nil {
		return db.ContactImport{}, err
	}
	// The upload lands in a scratch file first: workbooks are converted
	// and the CSV is scanned locally, then the CSV goes to the store.
	f, err := os.CreateTemp(s.imp.tmpDir(), "upload-*")
	if err != nil {
		return db.ContactImport{}, err
	}
	src := f.Name()
	defer func() { _ = os.Remove(src) }()
	limit := s.maxImport(ctx)
	tooLarge := fmt.Sprintf("The file is larger than %d MB; split it into smaller files.", limit>>20)
	size, err := io.Copy(f, io.LimitReader(body, limit+1))
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err == nil && size > limit {
		err = apperr.Validation("file", tooLarge)
	}
	var mbe interface{ MaxBytes() int64 }
	if errors.As(err, &mbe) || (err != nil && strings.Contains(err.Error(), "request body too large")) {
		err = apperr.Validation("file", tooLarge)
	}
	if err == nil && size == 0 {
		err = apperr.Validation("file", "The file is empty.")
	}
	csvPath := src
	if err == nil && isXLSX {
		// Imports always run on CSV; workbooks are converted once here.
		csvPath = src + ".csv"
		defer func() { _ = os.Remove(csvPath) }()
		err = s.imp.convertXLSX(src, csvPath)
	} else if err == nil {
		err = turkishToUTF8(src)
	}
	if err != nil {
		return db.ContactImport{}, err
	}

	headers, preview, rows, err := s.scanFile(csvPath)
	if err != nil {
		return db.ContactImport{}, err
	}
	// The stored file counts against the plan's storage.
	if err := s.checkStorage(ctx, size); err != nil {
		return db.ContactImport{}, err
	}
	if err := s.imp.putFile(ctx, key, csvPath); err != nil {
		return db.ContactImport{}, err
	}
	hj, _ := json.Marshal(headers)
	pj, _ := json.Marshal(preview)
	var imp db.ContactImport
	err = s.tx(ctx, func(q *db.Queries) error {
		imp, err = q.InsertContactImport(ctx, db.InsertContactImportParams{Filename: filename, StorageKey: key, SizeBytes: size,
			Headers: hj, Preview: pj, TotalRows: rows, CreatedBy: actor})
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "contact.import_upload", EntityType: "contact_import", EntityID: &imp.ID,
			Changes: map[string]any{"filename": filename, "rows": rows}})
	})
	if err != nil {
		s.imp.remove(ctx, key)
	}
	return imp, err
}

// scanFile reads the header, the first rows and the row count.
func (s *Service) scanFile(path string) (headers []string, preview [][]string, rows int64, err error) {
	f, err := os.Open(path) //nolint:gosec // a scratch file Messora created
	if err != nil {
		return nil, nil, 0, err
	}
	defer func() { _ = f.Close() }()
	return scan(f)
}

// scan reads the header, the first rows and the row count.
func scan(r io.Reader) (headers []string, preview [][]string, rows int64, err error) {
	cr, _ := newCSVReader(r)
	rec, err := cr.Read()
	if err != nil {
		return nil, nil, 0, apperr.Validation("file", "Could not read a header row from the file.")
	}
	if len(rec) > maxColumns {
		return nil, nil, 0, apperr.Validation("file", fmt.Sprintf("The file has more than %d columns.", maxColumns))
	}
	seen := map[string]bool{}
	for _, h := range rec {
		h = strings.TrimSpace(h)
		if !utf8.ValidString(h) {
			return nil, nil, 0, apperr.Validation("file", "The file is not UTF-8 encoded; save it as \"CSV UTF-8\".")
		}
		if h == "" || seen[strings.ToLower(h)] {
			return nil, nil, 0, apperr.Validation("file", "Every column needs a unique, non-empty header.")
		}
		seen[strings.ToLower(h)] = true
		headers = append(headers, h)
	}
	for {
		rec, err := cr.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, nil, 0, apperr.Validation("file", fmt.Sprintf("The file is not valid CSV near row %d.", rows+2))
		}
		if isBlank(rec) {
			continue
		}
		rows++
		if len(preview) < 5 {
			preview = append(preview, append([]string(nil), rec...))
		}
	}
	if rows == 0 {
		return nil, nil, 0, apperr.Validation("file", "The file has a header but no rows.")
	}
	return headers, preview, rows, nil
}

func isBlank(rec []string) bool {
	for _, v := range rec {
		if strings.TrimSpace(v) != "" {
			return false
		}
	}
	return true
}

// ImportOptions configure a run.
type ImportOptions struct {
	Mapping         map[string]string // contact field → header
	DuplicatePolicy string            // skip | update
	AddTags         []string
	GroupID         *uuid.UUID
}

var mappable = map[string]bool{"phone": true, "name": true, "email": true, "var1": true, "var2": true, "var3": true,
	"var4": true, "var5": true, "tags": true, "consent": true}

// ready is an uploaded import whose mapping o fits the file.
func (s *Service) ready(ctx context.Context, id uuid.UUID, o ImportOptions) (db.ContactImport, error) {
	imp, err := s.q.GetContactImport(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return imp, apperr.NotFound("Import not found.")
	}
	if err != nil {
		return imp, err
	}
	if imp.Status != "uploaded" {
		return imp, apperr.Conflict("IMPORT_STARTED", "This import was already started.")
	}
	var headers []string
	_ = json.Unmarshal(imp.Headers, &headers)
	known := map[string]bool{}
	for _, h := range headers {
		known[h] = true
	}
	if o.Mapping["phone"] == "" {
		return imp, apperr.Validation("mapping.phone", "Choose the column that holds phone numbers.")
	}
	for field, col := range o.Mapping {
		isAttr := strings.HasPrefix(field, "attr:") && len(field) > 5 && len(field) <= 65
		if !mappable[field] && !isAttr {
			return imp, apperr.Validation("mapping", fmt.Sprintf("Unknown contact field %q.", field))
		}
		if !known[col] {
			return imp, apperr.Validation("mapping", fmt.Sprintf("Column %q is not in the file.", col))
		}
	}
	return imp, nil
}

// ImportCheck is what an import would do.
type ImportCheck struct {
	New, Existing, Duplicates, Faulty int64
	Examples                          []ImportFault
	// Different counts the existing contacts with another name than the file.
	Different int64
	// Stored and Repeated are the rows behind Existing and Duplicates, at
	// most maxCheckRows each; Stored has those with another name first.
	Stored   []ImportStored
	Repeated []ImportRepeated
}

const maxCheckRows = 100

// ImportStored is a row whose number a contact already has.
type ImportStored struct {
	Line        int64
	Phone, Name string
	ContactID   uuid.UUID
	StoredName  string
	Different   bool
}

// ImportRepeated is a row whose number an earlier row (First) has.
type ImportRepeated struct {
	Line, First int64
	Phone, Name string
}

// ImportFault is a row that cannot be imported.
type ImportFault struct {
	Line   int64
	Reason string
}

// Check reads the whole file with the mapping of o and counts what an
// import would do, without changing anything. Like Run it holds one batch
// of rows, and the numbers seen as integers with their line. The faults are explained in
// the language of member.
func (s *Service) Check(ctx context.Context, id uuid.UUID, o ImportOptions, member *uuid.UUID) (ImportCheck, error) {
	out := ImportCheck{Examples: []ImportFault{}}
	imp, err := s.ready(ctx, id, o)
	if err != nil {
		return out, err
	}
	country, err := s.q.GetTenantCountry(ctx)
	if err != nil {
		return out, err
	}
	f, err := s.imp.Open(ctx, imp.StorageKey)
	if errors.Is(err, storage.ErrNotFound) || errors.Is(err, storage.ErrInvalidKey) {
		return out, apperr.NotFound("The uploaded file is missing.")
	}
	if err != nil {
		return out, err
	}
	defer func() { _ = f.Close() }()
	cr, _ := newCSVReader(f)
	headers, err := cr.Read()
	if err != nil {
		return out, err
	}
	idx := columns(headers, o.Mapping)
	lang, _ := s.member(ctx, member)
	seen := seenPhones{}
	batch := make([]importRow, 0, importBatch)
	var same []ImportStored // under the name the file has
	flush := func() error {
		known, err := storedNames(ctx, s.q, batch)
		if err != nil {
			return err
		}
		for _, r := range batch {
			c, ok := known[r.phone]
			if !ok {
				out.New++
				continue
			}
			out.Existing++
			row := ImportStored{Line: r.line, Phone: r.phone, Name: r.name, ContactID: c.ID, StoredName: c.Name,
				Different: r.name != "" && c.Name != "" && !fold.Equal(r.name, c.Name)}
			switch {
			case !row.Different && len(same) < maxCheckRows:
				same = append(same, row)
			case row.Different && len(out.Stored) < maxCheckRows:
				out.Stored = append(out.Stored, row)
			}
			if row.Different {
				out.Different++
			}
		}
		batch = batch[:0]
		return nil
	}
	for {
		rec, err := cr.Read()
		if errors.Is(err, io.EOF) {
			err := flush()
			out.Stored = append(out.Stored, same[:min(len(same), maxCheckRows-len(out.Stored))]...)
			return out, err
		}
		if err != nil {
			return out, err
		}
		if isBlank(rec) {
			continue
		}
		row, reason := parseRow(rec, idx, country)
		if reason.key != "" {
			out.Faulty++
			if len(out.Examples) < 5 {
				out.Examples = append(out.Examples, ImportFault{Line: lineOf(cr), Reason: reason.text(lang)})
			}
			continue
		}
		row.line = lineOf(cr)
		if first := seen.add(row.phone, row.line); first != 0 {
			out.Duplicates++
			if len(out.Repeated) < maxCheckRows {
				out.Repeated = append(out.Repeated, ImportRepeated{Line: row.line, First: first, Phone: row.phone, Name: row.name})
			}
			continue
		}
		if batch = append(batch, row); len(batch) == importBatch {
			if err := flush(); err != nil {
				return out, err
			}
		}
	}
}

// seenPhones are the numbers of a file read so far, with their line.
type seenPhones map[uint64]int64

// add notes a number; first is the earlier line that has it, or 0.
func (s seenPhones) add(phone string, line int64) (first int64) {
	n, _ := strconv.ParseUint(phone[1:], 10, 64) // at most 15 digits
	if first = s[n]; first == 0 {
		s[n] = line
	}
	return first
}

// storedNames are the contacts that have the numbers of rows, by number.
func storedNames(ctx context.Context, q *db.Queries, rows []importRow) (map[string]db.ContactNamesByPhoneRow, error) {
	out := map[string]db.ContactNamesByPhoneRow{}
	if len(rows) == 0 {
		return out, nil
	}
	phones := make([]string, len(rows))
	for i, r := range rows {
		phones[i] = r.phone
	}
	found, err := q.ContactNamesByPhone(ctx, phones)
	for _, c := range found {
		out[c.PhoneE164] = c
	}
	return out, err
}

// columns are the positions of the mapped columns by contact field.
func columns(headers []string, mapping map[string]string) map[string]int {
	col := map[string]int{}
	for i, h := range headers {
		col[strings.TrimSpace(h)] = i
	}
	idx := map[string]int{}
	for field, h := range mapping {
		idx[field] = col[h]
	}
	return idx
}

// lineOf is the line of the file the record just read starts on.
func lineOf(cr *csv.Reader) int64 {
	line, _ := cr.FieldPos(0)
	return int64(line)
}

// Start validates the mapping and queues the import.
func (s *Service) Start(ctx context.Context, id uuid.UUID, o ImportOptions) (db.ContactImport, error) {
	imp, err := s.ready(ctx, id, o)
	if err != nil {
		return imp, err
	}
	if o.DuplicatePolicy == "" {
		o.DuplicatePolicy = "skip"
	}
	for _, t := range o.AddTags {
		if strings.TrimSpace(t) == "" || len([]rune(t)) > 60 {
			return imp, apperr.Validation("add_tags", "Tags are 1–60 characters.")
		}
	}
	mj, _ := json.Marshal(o.Mapping)
	err = s.txx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		if o.GroupID != nil {
			if _, err := q.GetContactGroup(ctx, *o.GroupID); errors.Is(err, pgx.ErrNoRows) {
				return apperr.Validation("group_id", "Unknown group.")
			} else if err != nil {
				return err
			}
		}
		imp, err = q.QueueContactImport(ctx, db.QueueContactImportParams{ID: id, Mapping: mj, DuplicatePolicy: o.DuplicatePolicy,
			AddTags: nonNilSlice(o.AddTags), GroupID: o.GroupID})
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.Conflict("IMPORT_STARTED", "This import was already started.")
		}
		if err != nil {
			return err
		}
		_, err = outbox.Write(ctx, tx, outbox.TaskTopic(TypeImport), map[string]string{"import_id": id.String()}, 0)
		return err
	})
	return imp, err
}

// Cancel stops a queued or running import.
func (s *Service) Cancel(ctx context.Context, id uuid.UUID) (db.ContactImport, error) {
	imp, err := s.q.RequestImportCancel(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		cur, gerr := s.q.GetContactImport(ctx, id)
		if errors.Is(gerr, pgx.ErrNoRows) {
			return cur, apperr.NotFound("Import not found.")
		}
		return cur, apperr.Conflict("IMPORT_FINISHED", "This import has already finished.")
	}
	return imp, err
}

type rowError struct {
	line   int64
	reason rowReason
	rec    []string
}

type counters struct {
	processed, created, updated, skipped, failed int64
	// limited counts the rows refused by the contact quota (this run).
	limited int64
}

// Run executes an import. It is resumable: rows are processed in batches
// with absolute progress counters, and a restarted run skips rows already
// counted. Memory use is bounded by the batch size.
func (s *Service) Run(ctx context.Context, id uuid.UUID) error {
	imp, err := s.q.StartContactImport(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil // cancelled, finished or unknown
	}
	if err != nil {
		return err
	}
	var mapping map[string]string
	_ = json.Unmarshal(imp.Mapping, &mapping)
	var headers []string
	_ = json.Unmarshal(imp.Headers, &headers)

	f, err := s.imp.Open(ctx, imp.StorageKey)
	if errors.Is(err, storage.ErrNotFound) || errors.Is(err, storage.ErrInvalidKey) {
		return s.finish(ctx, id, "failed", nil, "The uploaded file is missing.")
	}
	if err != nil {
		return err // the store is unreachable: retried
	}
	defer func() { _ = f.Close() }()
	cr, _ := newCSVReader(f)
	if _, err := cr.Read(); err != nil { // header
		return s.finish(ctx, id, "failed", nil, "Could not read the file header.")
	}
	idx := columns(headers, mapping)
	country, err := s.q.GetTenantCountry(ctx)
	if err != nil {
		return err
	}
	rep := s.newImportReport(ctx, imp, headers, cr.Comma)

	c := counters{processed: imp.ProcessedRows, created: imp.CreatedCount, updated: imp.UpdatedCount,
		skipped: imp.SkippedCount, failed: imp.FailedCount}
	resumeFrom := imp.ProcessedRows
	var batch []importRow
	var dataRow int64
	seen := seenPhones{}

	flush := func() (bool, error) {
		if err := s.applyBatch(ctx, imp, batch, &c, rep); err != nil {
			return false, err
		}
		batch = batch[:0]
		cancel, err := s.q.ProgressContactImport(ctx, db.ProgressContactImportParams{ID: id, ProcessedRows: c.processed,
			CreatedCount: c.created, UpdatedCount: c.updated, SkippedCount: c.skipped, FailedCount: c.failed})
		return cancel, err
	}

	for {
		rec, err := cr.Read()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return s.finish(ctx, id, "failed", rep, fmt.Sprintf("The file is not valid CSV near line %d.", errorLine(err)))
		}
		if isBlank(rec) {
			continue
		}
		dataRow++
		row, reason := parseRow(rec, idx, country)
		row.line = lineOf(cr)
		if reason.key == "" {
			row.first = seen.add(row.phone, row.line)
		}
		if dataRow <= resumeFrom {
			continue // processed by an earlier, interrupted run
		}
		if reason.key != "" {
			c.processed++
			c.failed++
			if len(rep.rows) < maxReportRows {
				rep.rows = append(rep.rows, rowError{line: row.line, reason: reason, rec: append([]string(nil), rec...)})
			}
		} else {
			row.rec = append([]string(nil), rec...)
			batch = append(batch, row)
		}
		if len(batch) >= importBatch {
			cancel, err := flush()
			if err != nil {
				return err
			}
			if cancel {
				return s.finish(ctx, id, "cancelled", rep, "")
			}
		}
		if ctx.Err() != nil {
			// Shutting down: progress is saved, the task will resume.
			if _, err := flush(); err != nil {
				return err
			}
			return ctx.Err()
		}
	}
	cancel, err := flush()
	if err != nil {
		return err
	}
	if cancel {
		return s.finish(ctx, id, "cancelled", rep, "")
	}
	msg := ""
	if c.limited > 0 {
		msg = fmt.Sprintf("The plan's contact limit is reached: %d rows that would add new contacts were not imported (see the error report). "+
			"Deleted contacts still count until the billing period ends; choose a larger contact tier to import more.", c.limited)
	}
	return s.finish(ctx, id, "completed", rep, msg)
}

// errorLine is the line a CSV error is on.
func errorLine(err error) int {
	var pe *csv.ParseError
	if errors.As(err, &pe) {
		return pe.Line
	}
	return 0
}

type importRow struct {
	phone string
	name  string
	email string
	vars  [5]string
	tags  []string
	attrs map[string]string
	// consent is the marketing consent of the consent column ("" = no word).
	consent consent.Status
	line    int64
	first   int64 // an earlier line with the same number, or 0
	rec     []string
}

func cell(rec []string, i int, ok bool) string {
	if !ok || i >= len(rec) {
		return ""
	}
	v := strings.TrimSpace(rec[i])
	// Exports and error reports write "'" before what a spreadsheet would
	// run as a formula (safeCSV).
	if len(v) > 1 && v[0] == '\'' && strings.IndexByte("=+-@", v[1]) >= 0 {
		v = v[1:]
	}
	return v
}

// parseRow reads a row; a reason says why it cannot be imported.
func parseRow(rec []string, idx map[string]int, country string) (importRow, rowReason) {
	get := func(f string) string { i, ok := idx[f]; return cell(rec, i, ok) }
	var r importRow
	for _, v := range rec {
		if len(v) > maxCellLen {
			return r, rowReason{key: reasonCell}
		}
		if !utf8.ValidString(v) {
			return r, rowReason{key: reasonUTF8}
		}
	}
	raw := get("phone")
	if raw == "" {
		return r, rowReason{key: reasonPhoneMissing}
	}
	phone, ok := LocalPhone(raw, country)
	if !ok {
		return r, rowReason{key: reasonPhone}
	}
	r.phone = phone
	r.name = get("name")
	if len([]rune(r.name)) > 200 {
		return r, rowReason{key: reasonName}
	}
	r.email = get("email")
	if r.email != "" {
		if err := validateFields(&Fields{Email: &r.email}); err != nil {
			return r, rowReason{key: reasonEmail}
		}
	}
	for i := range r.vars {
		r.vars[i] = get(fmt.Sprintf("var%d", i+1))
		if len([]rune(r.vars[i])) > 500 {
			return r, rowReason{reasonVar, []any{i + 1}}
		}
	}
	if t := get("tags"); t != "" {
		for _, p := range strings.FieldsFunc(t, func(r rune) bool { return r == ';' || r == ',' || r == '|' }) {
			if p = strings.TrimSpace(p); p != "" {
				if len([]rune(p)) > 60 {
					return r, rowReason{key: reasonTag}
				}
				r.tags = append(r.tags, p)
			}
		}
	}
	if v := get("consent"); v != "" {
		if r.consent, ok = consentWord(v); !ok {
			return r, rowReason{key: reasonConsent}
		}
	}
	for f := range idx {
		if name, ok := strings.CutPrefix(f, "attr:"); ok {
			if v := get(f); v != "" {
				if r.attrs == nil {
					r.attrs = map[string]string{}
				}
				r.attrs[name] = v
			}
		}
	}
	return r, rowReason{}
}

// consentWords are the answers of a consent column in the panel's languages.
var consentWords = map[string]consent.Status{}

func init() {
	for _, w := range strings.Fields("evet var izinli onaylı e yes y true 1 x ja j wahr oui o vrai sì si sí s vero verdadero opted_in subscribed") {
		consentWords[w] = consent.OptedIn
	}
	for _, w := range strings.Fields("hayır hayir yok izinsiz h no n false 0 - nein falsch non faux falso opted_out unsubscribed") {
		consentWords[w] = consent.OptedOut
	}
}

func consentWord(v string) (consent.Status, bool) {
	v = strings.TrimSpace(v)
	if st, ok := consentWords[strings.ToLower(v)]; ok {
		return st, true
	}
	st, ok := consentWords[strings.ToLowerSpecial(unicode.TurkishCase, v)]
	return st, ok
}

// importConsent records a row's marketing consent. A refusal always counts;
// a yes in a file never overrules a refusal the person made themself.
func importConsent(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID, st consent.Status, imp db.ContactImport) error {
	if st == consent.OptedIn {
		c, err := q.LockContact(ctx, id)
		if err != nil {
			return err
		}
		now := consent.StateOf(c).Marketing.Status
		if (now == consent.OptedOut || now == consent.OptOutRequested) && !consent.OnlyImported(c, consent.CatMarketing) {
			return nil
		}
	}
	_, err := consent.Apply(ctx, tx, q, consent.Change{ContactID: id, Categories: []string{consent.CatMarketing}, Status: st,
		Source: consent.SourceImport, Reason: imp.Filename, ActorID: imp.CreatedBy})
	return err
}

const upsertSQL = `
INSERT INTO contacts (phone_e164, name, email, var1, var2, var3, var4, var5, attributes, source, import_id)
VALUES ($1, $2, nullif($3, '')::citext, nullif($4, ''), nullif($5, ''), nullif($6, ''), nullif($7, ''), nullif($8, ''), $9, 'import', $11)
ON CONFLICT (tenant_id, phone_e164) WHERE phone_e164 IS NOT NULL DO UPDATE SET
    name       = coalesce(nullif(excluded.name, ''), contacts.name),
    email      = coalesce(excluded.email, contacts.email),
    var1       = coalesce(excluded.var1, contacts.var1),
    var2       = coalesce(excluded.var2, contacts.var2),
    var3       = coalesce(excluded.var3, contacts.var3),
    var4       = coalesce(excluded.var4, contacts.var4),
    var5       = coalesce(excluded.var5, contacts.var5),
    attributes = contacts.attributes || excluded.attributes,
    counted    = true,
    updated_at = now()
WHERE $10::boolean OR contacts.id = ANY ($12::uuid[])
RETURNING id, (xmax = 0) AS inserted`

// applyBatch upserts one batch in a single transaction.
func (s *Service) applyBatch(ctx context.Context, imp db.ContactImport, rows []importRow, c *counters, rep *importReport) error {
	if len(rows) == 0 {
		return nil
	}
	update := imp.DuplicatePolicy == "update"
	return s.txx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		// A plan that caps contacts refuses the new contacts past its
		// limit (existing ones are still updated).
		var err error
		if rows, err = s.withinContactLimit(ctx, tx, q, rows, update, c, rep); err != nil || len(rows) == 0 {
			return err
		}
		// A number in the trash is that contact again: for the import it is a
		// new one, whatever it does with contacts that exist.
		phones := make([]string, len(rows))
		for i, r := range rows {
			phones[i] = r.phone
		}
		restored, err := RestoreByPhone(ctx, q, phones...)
		if err != nil {
			return err
		}
		b := &pgx.Batch{}
		for _, r := range rows {
			attrs, _ := json.Marshal(nonNil(r.attrs))
			b.Queue(upsertSQL, r.phone, r.name, r.email, r.vars[0], r.vars[1], r.vars[2], r.vars[3], r.vars[4], attrs, update, imp.ID, restored)
		}
		res := tx.SendBatch(ctx, b)
		ids := make([]uuid.UUID, len(rows))
		for i := range rows {
			var inserted bool
			err := res.QueryRow().Scan(&ids[i], &inserted)
			switch {
			case errors.Is(err, pgx.ErrNoRows):
				c.skipped++
			case err != nil:
				_ = res.Close()
				return err
			case inserted, slices.Contains(restored, ids[i]):
				c.created++
			default:
				c.updated++
			}
			c.processed++
		}
		if err := res.Close(); err != nil {
			return err
		}
		var left []importRow // skipped
		for i, r := range rows {
			if ids[i] == uuid.Nil {
				left = append(left, r)
			}
		}
		known, err := storedNames(ctx, q, left)
		if err != nil {
			return err
		}
		for _, r := range left {
			switch name := known[r.phone].Name; {
			case r.first != 0:
				rep.skip(r, rowReason{reasonRepeated, []any{r.first}})
			case name != "":
				rep.skip(r, rowReason{reasonStored, []any{name}})
			default:
				rep.skip(r, rowReason{key: reasonStoredNoName})
			}
		}
		tagIDs := map[string]uuid.UUID{}
		tagFor := func(name string) (uuid.UUID, error) {
			k := strings.ToLower(name)
			if id, ok := tagIDs[k]; ok {
				return id, nil
			}
			t, err := q.UpsertTag(ctx, db.UpsertTagParams{Name: name, Color: "gray"})
			tagIDs[k] = t.ID
			return t.ID, err
		}
		var members []uuid.UUID
		for i, r := range rows {
			if ids[i] == uuid.Nil {
				continue // skipped duplicate: left untouched
			}
			for _, t := range append(append([]string(nil), imp.AddTags...), r.tags...) {
				tid, err := tagFor(t)
				if err != nil {
					return err
				}
				if err := q.AddContactTag(ctx, db.AddContactTagParams{ContactID: ids[i], TagID: tid}); err != nil {
					return err
				}
			}
			if r.consent != "" {
				if err := importConsent(ctx, tx, q, ids[i], r.consent, imp); err != nil {
					return err
				}
			}
			members = append(members, ids[i])
		}
		if imp.GroupID != nil && len(members) > 0 {
			if _, err := q.AddGroupMembers(ctx, db.AddGroupMembersParams{GroupID: *imp.GroupID, ContactIds: members}); err != nil {
				return err
			}
		}
		return nil
	})
}

func (s *Service) finish(ctx context.Context, id uuid.UUID, status string, rep *importReport, msg string) error {
	var faulty, skipped *string
	if rep != nil {
		var err error
		if faulty, err = s.writeReport(ctx, rep, rep.rows, 1); err != nil {
			return err
		}
		if skipped, err = s.writeReport(ctx, rep, rep.skipped, 2); err != nil {
			return err
		}
	}
	var last *string
	if msg != "" {
		last = &msg
	}
	bg := context.WithoutCancel(ctx)
	tx, err := s.pool.Begin(bg)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(bg) }()
	q := s.q.WithTx(tx)
	if err := q.FinishContactImport(bg, db.FinishContactImportParams{ID: id, Status: status, ErrorReportKey: faulty, SkippedReportKey: skipped, LastError: last}); err != nil {
		return err
	}
	// Whoever started the import hears that it ended (not a cancel: they
	// did that themself).
	if status != "cancelled" {
		imp, err := q.GetContactImport(bg, id)
		if err != nil {
			return err
		}
		if imp.CreatedBy != nil {
			if err := notify.Send(bg, tx, notify.Event{Kind: notify.ImportFinished, Users: notify.Users(imp.CreatedBy),
				Link: "/contacts/import/" + id.String(), Key: "import:" + id.String(), Data: map[string]string{"import_id": id.String()},
				Params: map[string]string{"file": imp.Filename, "created": fmt.Sprint(imp.CreatedCount),
					"updated": fmt.Sprint(imp.UpdatedCount), "skipped": fmt.Sprint(imp.SkippedCount), "failed": fmt.Sprint(imp.FailedCount)}}); err != nil {
				return err
			}
		}
	}
	return tx.Commit(bg)
}

func nonNilSlice(s []string) []string {
	if s == nil {
		return []string{}
	}
	return s
}

// withinContactLimit drops (as failed rows) the rows that would create a
// contact past the plan's contact quota: the period's unique contacts,
// deleted ones included (docs/ENTITLEMENTS.md "Contact tiers and quota").
// Rows updating an existing contact always pass, unless it is one only
// imported from a phone: the company's own list counts it (update), and a
// list that leaves existing contacts alone does not touch it. The batch's transaction
// (tx, which commits the rows that passed) queues plan.limit_approaching
// and, when a row was refused, plan.limit_reached.
func (s *Service) withinContactLimit(ctx context.Context, tx pgx.Tx, q *db.Queries, rows []importRow, update bool, c *counters, rep *importReport) ([]importRow, error) {
	plan, err := entitlements.For(ctx, s.plans)
	if err != nil || !plan.Limited(entitlements.Contacts) {
		return rows, err
	}
	phones := make([]string, len(rows))
	for i, r := range rows {
		phones[i] = r.phone
	}
	res, err := entitlements.ReserveContacts(ctx, q, s.plans, phones, time.Now())
	if err != nil {
		return nil, err
	}
	existing, err := q.ExistingContactPhones(ctx, db.ExistingContactPhonesParams{Phones: phones, CountedOnly: update})
	if err != nil {
		return nil, err
	}
	known := make(map[string]bool, len(existing))
	for _, p := range existing {
		known[p] = true
	}
	out := rows[:0]
	refused := false
	for _, r := range rows {
		if !known[r.phone] {
			if !res.Take(r.phone) {
				refused = true
				rep.rows = append(rep.rows, rowError{line: r.line, reason: rowReason{reasonLimit, []any{res.Used, res.Limit}}, rec: r.rec})
				c.failed++
				c.processed++
				c.limited++
				continue
			}
			known[r.phone] = true
		}
		out = append(out, r)
	}
	u := notify.Usage{Resource: notify.LimitContacts, Used: res.Used, Limit: res.Limit, Period: res.Period.Start, Reached: refused}
	if err := notify.PlanLimit(ctx, tx, u); err != nil {
		return nil, err
	}
	return out, nil
}

// checkStorage refuses a file of size bytes that would take the tenant
// past its plan's storage (409 PLAN_LIMIT_REACHED, resource storage_bytes).
func (s *Service) checkStorage(ctx context.Context, size int64) error {
	plan, err := entitlements.For(ctx, s.plans)
	if err != nil || !plan.Limited(entitlements.Storage) {
		return err
	}
	used, err := s.q.StorageBytesUsed(ctx)
	if err != nil {
		return err
	}
	// No transaction is open here: the notification has its own.
	if err := plan.AllowStorage(used, size, time.Now()); err != nil {
		s.limits.ReportRefusal(ctx, err)
		return err
	}
	s.limits.Report(ctx, notify.Usage{Resource: notify.LimitStorage, Used: used + size, Limit: plan.StorageBytes, Period: notify.MonthPeriod(time.Now())})
	return nil
}
