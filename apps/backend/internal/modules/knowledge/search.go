package knowledge

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge/find"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// LookupGroup is the key of the search tool (ai_profiles.lookups).
const LookupGroup = "knowledge"

const (
	maxHits = 5
	// maxHitBytes bounds the texts of one answer, well below what a lookup
	// may return.
	maxHitBytes = 11_000
	// weakest is the part of the best score a passage needs.
	weakest = 0.3
	// indexBatch is how many documents one tick gives their passages.
	indexBatch = 200
)

const (
	noteFound = "These passages may or may not answer the question. Use only what they say. If they do not answer it, search once more with other words " +
		"or say that you do not know this, or hand over; never fill the gap yourself. Put the ref of every passage you used into \"sources\". " +
		"Never tell the customer about passages, refs, files or source names."
	noteNothing = "Nothing in the knowledge base matches. Search once more with other words, or answer from the company's instructions if they cover it; " +
		"otherwise say that you do not know this, or hand over. Do not invent an answer."
)

// index builds the passages of a document again.
func index(ctx context.Context, q *db.Queries, source, doc uuid.UUID, title, content string) error {
	if err := q.DeleteKnowledgePassages(ctx, doc); err != nil {
		return err
	}
	for i, p := range find.Split(content) {
		if err := q.InsertKnowledgePassage(ctx, db.InsertKnowledgePassageParams{SourceID: source, DocumentID: doc, Position: int64(i),
			Heading: p.Heading, Content: p.Text, Words: p.Words(title)}); err != nil {
			return err
		}
	}
	return q.SetKnowledgeWordsVersion(ctx, db.SetKnowledgeWordsVersionParams{ID: doc, Version: find.Version})
}

// indexMissing gives passages to texts that have none of this version.
func (s *Service) indexMissing(ctx context.Context) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		docs, err := q.KnowledgeDocumentsWithoutWords(ctx, db.KnowledgeDocumentsWithoutWordsParams{Version: find.Version, Lim: indexBatch})
		if err != nil {
			return err
		}
		for _, d := range docs {
			if err := index(ctx, q, d.SourceID, d.ID, d.Title, d.Content); err != nil {
				return err
			}
		}
		return nil
	})
}

// Hit is a passage that a search found.
type Hit struct {
	db.GetKnowledgePassagesRow
	Score float64
}

// Ref is the passage's short name for the model.
func (h Hit) Ref() string { return ref(h.ID) }

func ref(id uuid.UUID) string {
	s := id.String()
	return "k" + s[len(s)-8:]
}

// Search finds the passages that fit a question best. words are search
// words in the content's language; sources nil = all.
func (s *Service) Search(ctx context.Context, question, words string, sources []uuid.UUID) ([]Hit, error) {
	query, weight := find.Weigh(question, words)
	if len(query) == 0 {
		return nil, nil
	}
	var out []Hit
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		c, err := q.KnowledgeCorpus(ctx, sources)
		if err != nil || c.Passages == 0 {
			return err
		}
		rows, err := q.MatchKnowledgePassages(ctx, db.MatchKnowledgePassagesParams{Query: query, Sources: sources})
		if err != nil {
			return err
		}
		out, err = best(ctx, q, rows, find.Corpus{Passages: int(c.Passages), MeanWords: c.MeanWords}, weight)
		return err
	})
	return out, err
}

func best(ctx context.Context, q *db.Queries, rows []db.MatchKnowledgePassagesRow, corpus find.Corpus, weight []float64) ([]Hit, error) {
	corpus.With = make([]int, len(weight))
	for _, r := range rows {
		for i, n := range r.Found {
			if n > 0 {
				corpus.With[i]++
			}
		}
	}
	type scored struct {
		id    uuid.UUID
		score float64
	}
	all := make([]scored, len(rows))
	for i, r := range rows {
		all[i] = scored{r.ID, corpus.Score(r.Found, weight, int(r.WordCount))}
	}
	slices.SortFunc(all, func(a, b scored) int {
		return cmp.Or(cmp.Compare(b.score, a.score), strings.Compare(a.id.String(), b.id.String()))
	})
	all = all[:min(len(all), maxHits)]
	ids := make([]uuid.UUID, len(all))
	for i, x := range all {
		ids[i] = x.id
	}
	texts, err := q.GetKnowledgePassages(ctx, ids)
	if err != nil {
		return nil, err
	}
	var out []Hit
	size := 0
	for _, x := range all {
		i := slices.IndexFunc(texts, func(t db.GetKnowledgePassagesRow) bool { return t.ID == x.id })
		if i < 0 || x.score < weakest*all[0].score {
			continue
		}
		if size += len(texts[i].Content); size > maxHitBytes && len(out) > 0 {
			break
		}
		out = append(out, Hit{texts[i], x.score})
	}
	return out, nil
}

// Lookups is the search as a read-only tool of the AI (docs/AI.md
// "Lookups"). It reads nothing about a person, so the test console uses
// the real one.
func (s *Service) Lookups() ai.LookupGroup {
	text := func(desc string, n int) map[string]any {
		return map[string]any{"type": "string", "description": desc, "minLength": 1, "maxLength": n}
	}
	return ai.LookupGroup{Key: LookupGroup, Cites: true,
		Rules: "- search_knowledge searches the business's own content: website, documents, questions with answers. Use it for every question about the business, " +
			"its products, services, prices, conditions or opening hours that the company's instructions do not answer completely.\n" +
			"- Answer such questions only from what the company's instructions or a found passage says. When neither does, say honestly that you do not know it, " +
			"or hand over; do not use general knowledge for facts about this business.",
		Available: func(ctx context.Context) (bool, error) {
			if ok, err := s.Active(ctx); err != nil || !ok {
				return false, err
			}
			return s.q.HasKnowledgePassages(ctx)
		},
		Tools: []ai.LookupTool{{Name: "search_knowledge",
			Description: "Searches the business's own content for passages that answer a question. Search one question at a time.",
			Parameters: map[string]any{"type": "object", "additionalProperties": false, "required": []any{"question", "words"}, "properties": map[string]any{
				"question": text("The customer's question, complete on its own, without names, phone numbers or other personal data", 500),
				"words": text("8 to 15 search words that a page answering it would contain, with synonyms: first in the language of the company's instructions, "+
					"then in Turkish and in English", 400),
			}},
			Run: s.lookup, Sample: s.lookup}},
	}
}

type hitView struct {
	Ref     string `json:"ref"`
	Title   string `json:"title"`
	Heading string `json:"heading,omitempty"`
	Text    string `json:"text"`
}

func (s *Service) lookup(ctx context.Context, scope ai.LookupScope, args json.RawMessage) (ai.LookupAnswer, error) {
	var in struct{ Question, Words string }
	if err := json.Unmarshal(args, &in); err != nil {
		return ai.LookupAnswer{}, err
	}
	sources, err := s.q.GetKnowledgeProfileSources(ctx, scope.ProfileID)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return ai.LookupAnswer{}, err
	}
	hits, err := s.Search(ctx, in.Question, in.Words, sources)
	if err != nil {
		return ai.LookupAnswer{}, err
	}
	if len(hits) == 0 {
		return ai.LookupAnswer{Status: ai.LookupNotFound, Note: noteNothing}, nil
	}
	out := ai.LookupAnswer{Status: ai.LookupFound, Count: len(hits), Note: noteFound}
	views := make([]hitView, len(hits))
	for i, h := range hits {
		views[i] = hitView{Ref: h.Ref(), Title: h.Title, Heading: h.Heading, Text: h.Content}
		out.Refs = append(out.Refs, ai.LookupRef{Ref: h.Ref(), ID: h.ID})
	}
	out.Data = map[string]any{"passages": views}
	return out, nil
}

// Cite keeps which passages an AI answer used (conversations.Citer).
func (s *Service) Cite(ctx context.Context, q *db.Queries, conversation, usage uuid.UUID, passages []uuid.UUID) error {
	return q.InsertKnowledgeCitations(ctx, db.InsertKnowledgeCitationsParams{AiUsageID: usage, ConversationID: conversation, Passages: passages})
}

// Profile is what an AI profile uses of the knowledge base.
type Profile struct {
	ID      uuid.UUID
	Name    string
	Active  bool
	Enabled bool
	// Sources is nil when the profile uses all of them.
	Sources []uuid.UUID
}

// Profiles lists the AI profiles and what they use.
func (s *Service) Profiles(ctx context.Context) ([]Profile, error) {
	rows, err := s.q.ListKnowledgeProfiles(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]Profile, len(rows))
	for i, r := range rows {
		var groups []string
		_ = json.Unmarshal(r.Lookups, &groups)
		out[i] = Profile{ID: r.ID, Name: r.Name, Active: r.Status == "active", Enabled: slices.Contains(groups, LookupGroup), Sources: r.SourceIds}
	}
	return out, nil
}

// SetProfile chooses what a profile uses; sources nil = all.
func (s *Service) SetProfile(ctx context.Context, id uuid.UUID, enabled bool, sources []uuid.UUID) error {
	if sources != nil {
		known, err := s.List(ctx)
		if err != nil {
			return err
		}
		slices.SortFunc(sources, func(a, b uuid.UUID) int { return strings.Compare(a.String(), b.String()) })
		sources = slices.Compact(sources)
		for _, x := range sources {
			if !slices.ContainsFunc(known, func(k db.ListKnowledgeSourcesRow) bool { return k.KnowledgeSource.ID == x }) {
				return invalid("source_ids", "unknown_source", "One of the sources does not exist.")
			}
		}
		if enabled && len(sources) == 0 {
			return invalid("source_ids", "no_source", "Choose at least one source.")
		}
	}
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		n, err := q.SwitchKnowledgeProfile(ctx, db.SwitchKnowledgeProfileParams{ID: id, Enabled: enabled})
		if err != nil {
			return err
		}
		if n == 0 {
			return apperr.NotFound("AI profile not found.")
		}
		if sources == nil {
			err = q.ClearKnowledgeProfileSources(ctx, id)
		} else {
			err = q.SetKnowledgeProfileSources(ctx, db.SetKnowledgeProfileSourcesParams{ProfileID: id, SourceIds: sources})
		}
		if err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "knowledge.profile_update", EntityType: "ai_profile", EntityID: &id,
			Changes: map[string]any{"enabled": enabled, "all_sources": sources == nil, "sources": len(sources)}})
	})
}

// Asker answers a question as an AI profile would (ai.Service).
type Asker interface {
	TestProfileWith(ctx context.Context, id uuid.UUID, msgs []ai.Message, lang ai.Language, groups []string) (ai.TestResult, error)
}

// UseAI connects the AI that tried questions go to; call it before use.
func (s *Service) UseAI(a Asker) { s.ai = a }

// Answer is a tried question: the AI's answer and the passages it was given.
type Answer struct {
	ai.TestResult
	Hits []db.GetKnowledgePassagesRow
	Used map[uuid.UUID]bool
}

// Ask tries a question with a profile. It sends nothing to a customer and
// costs AI credits like the profile's test console.
func (s *Service) Ask(ctx context.Context, profile uuid.UUID, question string) (Answer, error) {
	question = strings.TrimSpace(question)
	if question == "" || runes(question) > 1000 {
		return Answer{}, invalid("question", "question", "Write a question of at most 1,000 characters.")
	}
	lang := ai.LangEN
	if strings.HasPrefix(consent.WorkspaceLocale(ctx, s.q), "tr") {
		lang = ai.LangTR
	}
	res, err := s.ai.TestProfileWith(ctx, profile, []ai.Message{{Role: ai.RoleUser, Text: question}}, lang, []string{LookupGroup})
	if err != nil {
		return Answer{}, err
	}
	out := Answer{TestResult: res, Used: map[uuid.UUID]bool{}}
	var ids []uuid.UUID
	for _, u := range res.Lookups {
		for _, r := range u.Refs {
			if !slices.Contains(ids, r.ID) {
				ids = append(ids, r.ID)
			}
		}
	}
	if res.Reply != nil {
		for _, id := range ai.Cited(*res.Reply, res.Lookups) {
			out.Used[id] = true
		}
	}
	rows, err := s.q.GetKnowledgePassages(ctx, ids)
	if err != nil {
		return out, err
	}
	slices.SortFunc(rows, func(a, b db.GetKnowledgePassagesRow) int { return slices.Index(ids, a.ID) - slices.Index(ids, b.ID) })
	out.Hits = rows
	return out, nil
}
