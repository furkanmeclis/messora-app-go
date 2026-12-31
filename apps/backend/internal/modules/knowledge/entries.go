package knowledge

import (
	"bytes"
	"context"
	"encoding/csv"
	"errors"
	"io"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/extract"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Limits of a question with its answer and of a list.
const (
	maxQuestion = 500
	maxAnswer   = 8000
	maxEntries  = 2000
	maxCSV      = 2 << 20
	maxErrors   = 20
)

func cleanEntry(question, answer string) (q, a string, problem string) {
	q, a = strings.Join(strings.Fields(extract.Clean(question)), " "), extract.Clean(answer)
	switch {
	case q == "":
		problem = "no_question"
	case a == "":
		problem = "no_answer"
	case runes(q) > maxQuestion:
		problem = "question_too_long"
	case runes(a) > maxAnswer:
		problem = "answer_too_long"
	}
	return q, a, problem
}

func entryError(problem string) error {
	field := "question"
	if strings.Contains(problem, "answer") {
		field = "answer"
	}
	return invalid(field, problem, map[string]string{"no_question": "A question is required.", "no_answer": "An answer is required.",
		"question_too_long": "A question has at most 500 characters.", "answer_too_long": "An answer has at most 8,000 characters."}[problem])
}

// list locks the source and checks that it is a list of questions.
func (s *Service) lockList(ctx context.Context, q *db.Queries, id uuid.UUID) (db.KnowledgeSource, error) {
	src, err := q.LockKnowledgeSource(ctx, id)
	if err != nil {
		return src, notFound(err, "Source")
	}
	if src.Kind != FAQ {
		return src, apperr.Validation("source", "Only a list of questions has entries.")
	}
	return src, nil
}

func (s *Service) needText(ctx context.Context, q *db.Queries, old, n int64) error {
	plan, err := s.plan(ctx)
	if err != nil {
		return err
	}
	ok, err := s.textRoom(ctx, q, plan, old, n)
	if err != nil {
		return err
	}
	if !ok {
		u, err := q.KnowledgeUsage(ctx)
		if err != nil {
			return err
		}
		return entitlements.ErrLimitAt(entitlements.KnowledgeText, plan.Count(entitlements.KnowledgeText), u.TextBytes)
	}
	return nil
}

// AddEntry adds a question with its answer to a list.
func (s *Service) AddEntry(ctx context.Context, id uuid.UUID, question, answer string) (db.KnowledgeDocument, error) {
	var out db.KnowledgeDocument
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) (err error) {
		out, err = s.addEntry(ctx, q, id, question, answer)
		return err
	})
	return out, err
}

func (s *Service) addEntry(ctx context.Context, q *db.Queries, id uuid.UUID, question, answer string) (db.KnowledgeDocument, error) {
	var out db.KnowledgeDocument
	question, answer, problem := cleanEntry(question, answer)
	if problem != "" {
		return out, entryError(problem)
	}
	src, err := s.lockList(ctx, q, id)
	if err != nil {
		return out, err
	}
	st, err := q.KnowledgeDocumentStats(ctx, id)
	if err != nil {
		return out, err
	}
	if st.Documents >= maxEntries {
		return out, invalid("source", "list_full", "A list has at most 2,000 questions; start another one.")
	}
	if err := s.needText(ctx, q, 0, int64(len(question)+len(answer))); err != nil {
		return out, err
	}
	if out, err = q.InsertKnowledgeDocument(ctx, db.InsertKnowledgeDocumentParams{SourceID: id, Position: st.LastPosition + 1, Title: question,
		Content: answer, ContentHash: hash(question, answer)}); err != nil {
		return out, err
	}
	if err := index(ctx, q, id, out.ID, question, answer); err != nil {
		return out, err
	}
	if err := q.TouchKnowledgeSource(ctx, id); err != nil {
		return out, err
	}
	return out, record(ctx, q, "knowledge.entry_create", src, nil)
}

// UpdateEntry changes a question or its answer.
func (s *Service) UpdateEntry(ctx context.Context, id, entry uuid.UUID, question, answer string) (db.KnowledgeDocument, error) {
	question, answer, problem := cleanEntry(question, answer)
	if problem != "" {
		return db.KnowledgeDocument{}, entryError(problem)
	}
	var out db.KnowledgeDocument
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		src, err := s.lockList(ctx, q, id)
		if err != nil {
			return err
		}
		old, err := q.GetKnowledgeDocument(ctx, entry)
		if err != nil || old.SourceID != id {
			if err == nil {
				err = pgx.ErrNoRows
			}
			return notFound(err, "Entry")
		}
		if err := s.needText(ctx, q, deref(old.TextBytes), int64(len(question)+len(answer))); err != nil {
			return err
		}
		if out, err = q.UpdateKnowledgeEntry(ctx, db.UpdateKnowledgeEntryParams{ID: entry, SourceID: id, Title: question, Content: answer,
			ContentHash: hash(question, answer)}); err != nil {
			return err
		}
		if err := index(ctx, q, id, entry, question, answer); err != nil {
			return err
		}
		if err := q.TouchKnowledgeSource(ctx, id); err != nil {
			return err
		}
		return record(ctx, q, "knowledge.entry_update", src, nil)
	})
	return out, err
}

// DeleteEntry deletes a question with its answer.
func (s *Service) DeleteEntry(ctx context.Context, id, entry uuid.UUID) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		src, err := s.lockList(ctx, q, id)
		if err != nil {
			return err
		}
		n, err := q.DeleteKnowledgeEntry(ctx, db.DeleteKnowledgeEntryParams{ID: entry, SourceID: id})
		if err != nil {
			return err
		}
		if n == 0 {
			return apperr.NotFound("Entry not found")
		}
		if err := q.TouchKnowledgeSource(ctx, id); err != nil {
			return err
		}
		return record(ctx, q, "knowledge.entry_delete", src, nil)
	})
}

// ── CSV ────────────────────────────────────────────────────────────────────

// RowError is a row of a CSV file that was left out.
type RowError struct {
	Row  int
	Code string
}

type entry struct {
	row              int
	question, answer string
}

// ImportResult is what an import did.
type ImportResult struct {
	Added, Updated, Unchanged, Skipped int
	Errors                             []RowError
}

func (r *ImportResult) skip(row int, code string) {
	r.Skipped++
	if len(r.Errors) < maxErrors {
		r.Errors = append(r.Errors, RowError{row, code})
	}
}

var (
	questionNames = map[string]bool{"question": true, "questions": true, "soru": true, "sorular": true, "frage": true, "fragen": true, "domanda": true,
		"domande": true, "pregunta": true, "preguntas": true, "q": true}
	answerNames = map[string]bool{"answer": true, "answers": true, "cevap": true, "cevaplar": true, "yanıt": true, "yanit": true, "antwort": true,
		"antworten": true, "réponse": true, "reponse": true, "réponses": true, "risposta": true, "risposte": true, "respuesta": true, "respuestas": true, "a": true} //nolint:misspell // French "réponse" without its accent
)

// parseCSV reads the rows of a file: the separator is the one its first
// line has most of; a first line with column names tells the columns.
func parseCSV(b []byte) ([]entry, error) {
	text := extract.Decode(b)
	line, _, _ := strings.Cut(strings.TrimSpace(text), "\n")
	sep, most := ',', 0
	for _, c := range []rune{',', ';', '\t'} {
		if n := strings.Count(line, string(c)); n > most {
			sep, most = c, n
		}
	}
	if most == 0 {
		return nil, invalid("file", "csv_columns", "The file needs two columns: the question and the answer.")
	}
	r := csv.NewReader(strings.NewReader(text))
	r.Comma, r.FieldsPerRecord, r.LazyQuotes = sep, -1, true
	qc, ac := 0, 1
	var out []entry
	for first := true; ; first = false {
		rec, err := r.Read()
		if errors.Is(err, io.EOF) {
			return out, nil
		}
		if err != nil {
			return nil, invalid("file", "csv_type", "The file is not a readable CSV file.")
		}
		row, _ := r.FieldPos(0)
		if first {
			q, a := -1, -1
			for i, f := range rec {
				switch f = strings.ToLower(strings.TrimSpace(f)); {
				case questionNames[f]:
					q = i
				case answerNames[f]:
					a = i
				}
			}
			if q >= 0 && a >= 0 {
				qc, ac = q, a
				continue
			}
		}
		at := func(i int) string {
			if i < len(rec) {
				return rec[i]
			}
			return ""
		}
		if strings.TrimSpace(strings.Join(rec, "")) != "" {
			out = append(out, entry{row, at(qc), at(ac)})
		}
	}
}

// same is how two questions are compared: without case, spaces and the
// marks at the end.
func same(q string) string {
	return strings.TrimRight(strings.ToLower(strings.NewReplacer("İ", "i", "I", "ı").Replace(strings.Join(strings.Fields(q), " "))), "?!. ")
}

// Import adds the questions of a CSV file to a list; one that is there
// already gets the file's answer.
func (s *Service) Import(ctx context.Context, id uuid.UUID, body io.Reader) (ImportResult, error) {
	b, err := io.ReadAll(io.LimitReader(body, maxCSV+1))
	if err != nil {
		return ImportResult{}, err
	}
	if len(b) > maxCSV {
		return ImportResult{}, invalid("file", "too_big", "The file is larger than 2 MB.")
	}
	if len(b) == 0 || bytes.HasPrefix(b, []byte("PK\x03\x04")) || bytes.IndexByte(b[:min(len(b), 4096)], 0) > 1 && !bytes.HasPrefix(b, []byte{0xff, 0xfe}) &&
		!bytes.HasPrefix(b, []byte{0xfe, 0xff}) {
		return ImportResult{}, invalid("file", "csv_type", "This is not a CSV file. Save the sheet as CSV first.")
	}
	rows, err := parseCSV(b)
	if err != nil {
		return ImportResult{}, err
	}
	plan, err := s.plan(ctx)
	if err != nil {
		return ImportResult{}, err
	}
	var out ImportResult
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		out = ImportResult{}
		src, err := s.lockList(ctx, q, id)
		if err != nil {
			return err
		}
		if err := q.LockTenantPlanCounter(ctx, string(entitlements.KnowledgeText)); err != nil {
			return err
		}
		usage, err := q.KnowledgeUsage(ctx)
		if err != nil {
			return err
		}
		st, err := q.KnowledgeDocumentStats(ctx, id)
		if err != nil {
			return err
		}
		list, err := q.ListKnowledgeQuestions(ctx, id)
		if err != nil {
			return err
		}
		known := map[string]uuid.UUID{}
		for _, k := range list {
			known[same(k.Title)] = k.ID
		}
		count, pos, used := st.Documents, st.LastPosition, usage.TextBytes
		fits := func(n int64) bool {
			return !plan.Limited(entitlements.KnowledgeText) || used+n <= plan.Count(entitlements.KnowledgeText)
		}
		for _, r := range rows {
			question, answer, problem := cleanEntry(r.question, r.answer)
			if problem != "" {
				out.skip(r.row, problem)
				continue
			}
			size, h := int64(len(question)+len(answer)), hash(question, answer)
			if old, ok := known[same(question)]; ok {
				d, err := q.GetKnowledgeDocument(ctx, old)
				if err != nil {
					return err
				}
				if d.Content == answer {
					out.Unchanged++
					continue
				}
				if size -= deref(d.TextBytes); size > 0 && !fits(size) {
					out.skip(r.row, problemPlanText)
					continue
				}
				if _, err := q.UpdateKnowledgeEntry(ctx, db.UpdateKnowledgeEntryParams{ID: old, SourceID: id, Title: question, Content: answer, ContentHash: h}); err != nil {
					return err
				}
				if err := index(ctx, q, id, old, question, answer); err != nil {
					return err
				}
				used += size
				out.Updated++
				continue
			}
			if count >= maxEntries {
				out.skip(r.row, "too_many_rows")
				continue
			}
			if !fits(size) {
				out.skip(r.row, problemPlanText)
				continue
			}
			pos++
			d, err := q.InsertKnowledgeDocument(ctx, db.InsertKnowledgeDocumentParams{SourceID: id, Position: pos, Title: question, Content: answer, ContentHash: h})
			if err != nil {
				return err
			}
			if err := index(ctx, q, id, d.ID, question, answer); err != nil {
				return err
			}
			known[same(question)] = d.ID
			count++
			used += size
			out.Added++
		}
		if err := q.TouchKnowledgeSource(ctx, id); err != nil {
			return err
		}
		return record(ctx, q, "knowledge.import", src, map[string]any{"added": out.Added, "updated": out.Updated, "skipped": out.Skipped})
	})
	return out, err
}
