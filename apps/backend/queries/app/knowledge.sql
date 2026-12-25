-- The AI knowledge base (docs/KNOWLEDGE.md). Every query runs in the
-- tenant's context under row-level security.

-- name: InsertKnowledgeSource :one
INSERT INTO knowledge_sources (id, kind, name, status, url, scope, page_limit, refresh_every, file_name, mime_type, storage_key,
    size_bytes, created_by, last_read_at)
VALUES (@id, @kind, @name, @status, sqlc.narg(url), sqlc.narg(scope), sqlc.narg(page_limit), @refresh_every, sqlc.narg(file_name),
    sqlc.narg(mime_type), sqlc.narg(storage_key), @size_bytes, sqlc.narg(created_by), sqlc.narg(last_read_at))
RETURNING *;

-- name: GetKnowledgeSource :one
SELECT * FROM knowledge_sources WHERE id = @id;

-- name: LockKnowledgeSource :one
SELECT * FROM knowledge_sources WHERE id = @id FOR UPDATE;

-- name: ListKnowledgeSources :many
-- Every source with what its documents add up to, newest first.
SELECT sqlc.embed(s),
    count(d.id) FILTER (WHERE d.status = 'ready')::bigint AS ready_count,
    count(d.id) FILTER (WHERE d.problem IS NOT NULL)::bigint AS problem_count,
    count(d.id) FILTER (WHERE d.pending_run IS NOT NULL AND d.pending_run = s.run_id)::bigint AS pending_count,
    count(d.id)::bigint AS document_count,
    coalesce(sum(d.text_bytes), 0)::bigint AS text_bytes
FROM knowledge_sources s
LEFT JOIN knowledge_documents d ON d.tenant_id = s.tenant_id AND d.source_id = s.id
WHERE sqlc.narg(id)::uuid IS NULL OR s.id = sqlc.narg(id)
GROUP BY s.id
ORDER BY s.id DESC;

-- name: UpdateKnowledgeSource :one
UPDATE knowledge_sources SET name = @name, refresh_every = @refresh_every, next_read_at = sqlc.narg(next_read_at),
    page_limit = sqlc.narg(page_limit), updated_at = now()
WHERE id = @id
RETURNING *;

-- name: DeleteKnowledgeSource :one
DELETE FROM knowledge_sources WHERE id = @id RETURNING *;

-- name: DeleteAllKnowledgeSources :many
-- The extension is removed: every source goes, with its documents. Returns
-- the stored files to delete.
DELETE FROM knowledge_sources RETURNING storage_key;

-- name: StartKnowledgeRun :one
-- A new read of the source; one that is going on is replaced.
UPDATE knowledge_sources SET run_id = @run_id, run_listed = false, run_seen_at = now(), next_read_at = NULL,
    status = 'waiting', updated_at = now()
WHERE id = @id
RETURNING *;

-- name: TouchKnowledgeRun :execrows
-- A sign of life of the read; no row when another read replaced it.
UPDATE knowledge_sources SET run_seen_at = now(), status = 'reading' WHERE id = @id AND run_id = @run_id;

-- name: SetKnowledgeRunListed :execrows
UPDATE knowledge_sources SET run_listed = true, run_seen_at = now(), problem = sqlc.narg(problem) WHERE id = @id AND run_id = @run_id;

-- name: FinishKnowledgeRun :execrows
UPDATE knowledge_sources SET run_id = NULL, run_listed = false, run_seen_at = NULL, status = @status, problem = sqlc.narg(problem),
    last_read_at = CASE WHEN @status::text = 'ready' THEN now() ELSE last_read_at END,
    next_read_at = sqlc.narg(next_read_at), updated_at = now()
WHERE id = @id AND run_id = @run_id;

-- name: DueKnowledgeSources :many
-- Websites whose interval has passed.
SELECT id FROM knowledge_sources WHERE next_read_at <= now() AND run_id IS NULL ORDER BY next_read_at LIMIT 20;

-- name: StaleKnowledgeRuns :many
-- Reads without a sign of life: their task was lost.
SELECT id, run_id::uuid AS run_id FROM knowledge_sources
WHERE run_id IS NOT NULL AND run_seen_at < now() - interval '10 minutes' ORDER BY run_seen_at LIMIT 20;

-- name: ListKnowledgePage :exec
-- A page the read found: a new document, or the known one to fetch again.
INSERT INTO knowledge_documents (source_id, position, url, listed_run, pending_run)
VALUES (@source_id, @position, @url::text, @run_id::uuid, @run_id::uuid)
ON CONFLICT (source_id, md5(url)) WHERE url IS NOT NULL
DO UPDATE SET position = excluded.position, listed_run = excluded.listed_run, pending_run = excluded.pending_run;

-- name: NextKnowledgePage :one
SELECT * FROM knowledge_documents WHERE source_id = @source_id AND pending_run = @run_id::uuid ORDER BY position, id LIMIT 1;

-- name: SaveKnowledgeDocument :exec
UPDATE knowledge_documents SET title = @title, content = @content, content_hash = @content_hash, status = 'ready',
    problem = sqlc.narg(problem), pending_run = NULL, read_at = now(),
    updated_at = CASE WHEN content_hash = @content_hash THEN updated_at ELSE now() END
WHERE id = @id;

-- name: FailKnowledgeDocument :exec
-- The page could not be read: an earlier text stays unless forget.
UPDATE knowledge_documents SET problem = @problem::text, pending_run = NULL,
    title = CASE WHEN @forget::boolean THEN '' ELSE title END,
    content = CASE WHEN @forget::boolean THEN '' ELSE content END,
    content_hash = CASE WHEN @forget::boolean THEN '' ELSE content_hash END,
    status = CASE WHEN @forget::boolean OR content = '' THEN 'failed' ELSE 'ready' END
WHERE id = @id;

-- name: AbandonKnowledgePages :execrows
-- The site stopped answering: what was not fetched yet is not tried.
UPDATE knowledge_documents SET pending_run = NULL, problem = 'not_tried',
    status = CASE WHEN content = '' THEN 'failed' ELSE 'ready' END
WHERE source_id = @source_id AND pending_run IS NOT NULL;

-- name: DeleteUnlistedKnowledgePages :execrows
-- Pages the finished read did not find on the site any more.
DELETE FROM knowledge_documents WHERE source_id = @source_id AND listed_run IS DISTINCT FROM @run_id::uuid;

-- name: InsertKnowledgeDocument :one
INSERT INTO knowledge_documents (source_id, position, title, content, content_hash, status, read_at)
VALUES (@source_id, @position, @title, @content, @content_hash, 'ready', now())
RETURNING *;

-- name: DeleteKnowledgeDocuments :exec
DELETE FROM knowledge_documents WHERE source_id = @source_id;

-- name: GetKnowledgeDocument :one
SELECT * FROM knowledge_documents WHERE id = @id;

-- name: ListKnowledgeDocuments :many
-- A page of a source's documents: only the start of the text.
SELECT id, source_id, position, url, title, left(content, 300)::text AS excerpt, text_bytes, status, problem, read_at, updated_at,
    (pending_run IS NOT NULL)::boolean AS pending
FROM knowledge_documents
WHERE source_id = @source_id
  AND (@q::text = '' OR title ILIKE '%' || @q || '%' OR url ILIKE '%' || @q || '%' OR content ILIKE '%' || @q || '%')
  AND (NOT @problems::boolean OR problem IS NOT NULL)
  AND (sqlc.narg(after_position)::bigint IS NULL OR (position, id) > (sqlc.narg(after_position), sqlc.narg(after_id)::uuid))
ORDER BY position, id
LIMIT @lim;

-- name: ListKnowledgeQuestions :many
SELECT id, title FROM knowledge_documents WHERE source_id = @source_id;

-- name: UpdateKnowledgeEntry :one
UPDATE knowledge_documents SET title = @title, content = @content, content_hash = @content_hash, updated_at = now(), read_at = now()
WHERE id = @id AND source_id = @source_id
RETURNING *;

-- name: DeleteKnowledgeEntry :execrows
DELETE FROM knowledge_documents WHERE id = @id AND source_id = @source_id;

-- name: TouchKnowledgeSource :exec
UPDATE knowledge_sources SET last_read_at = now(), updated_at = now() WHERE id = @id;

-- name: KnowledgeDocumentStats :one
SELECT count(*) AS documents, count(*) FILTER (WHERE status = 'ready')::bigint AS ready,
    coalesce(max(position), 0)::bigint AS last_position,
    (coalesce((array_agg(problem ORDER BY position) FILTER (WHERE problem IS NOT NULL))[1], ''))::text AS first_problem
FROM knowledge_documents WHERE source_id = @source_id;

-- name: KnowledgeUsage :one
-- What counts toward the plan: sources, website pages and bytes of text.
SELECT (SELECT count(*) FROM knowledge_sources) AS sources,
    (SELECT count(*) FROM knowledge_documents WHERE url IS NOT NULL) AS pages,
    (SELECT coalesce(sum(text_bytes), 0) FROM knowledge_documents)::bigint AS text_bytes;

-- name: KnowledgePagesOfOthers :one
SELECT count(*) FROM knowledge_documents WHERE url IS NOT NULL AND source_id <> @source_id;

-- name: DeleteKnowledgePassages :exec
DELETE FROM knowledge_passages WHERE document_id = @document_id;

-- name: InsertKnowledgePassage :exec
INSERT INTO knowledge_passages (source_id, document_id, position, heading, content, words)
VALUES (@source_id, @document_id, @position, @heading, @content, @words::text[]);

-- name: SetKnowledgeWordsVersion :exec
UPDATE knowledge_documents SET words_version = @version WHERE id = @id;

-- name: KnowledgeDocumentsWithoutWords :many
-- Texts whose passages were built by an older version, or never.
SELECT * FROM knowledge_documents WHERE words_version <> @version AND content <> '' ORDER BY id LIMIT @lim FOR UPDATE SKIP LOCKED;

-- name: HasKnowledgePassages :one
SELECT EXISTS (SELECT 1 FROM knowledge_passages);

-- name: KnowledgeCorpus :one
-- What a search looks through; sources NULL = all of them.
SELECT count(*) AS passages, coalesce(avg(word_count), 0)::float8 AS mean_words
FROM knowledge_passages WHERE (sqlc.narg(sources)::uuid[] IS NULL OR source_id = ANY (sqlc.narg(sources)::uuid[]));

-- name: MatchKnowledgePassages :many
-- Passages with at least one word of the question, and how often each word
-- occurs, in the question's order.
SELECT id, word_count::bigint AS word_count,
    ARRAY(SELECT cardinality(array_positions(p.words, u.w)) FROM unnest(@query::text[]) WITH ORDINALITY AS u (w, o) ORDER BY u.o)::bigint[] AS found
FROM knowledge_passages p
WHERE (sqlc.narg(sources)::uuid[] IS NULL OR p.source_id = ANY (sqlc.narg(sources)::uuid[])) AND p.words && @query::text[];

-- name: GetKnowledgePassages :many
SELECT p.id, p.source_id, p.document_id, p.heading, p.content, d.title, d.url, s.name AS source_name, s.kind AS source_kind
FROM knowledge_passages p JOIN knowledge_documents d ON d.id = p.document_id JOIN knowledge_sources s ON s.id = p.source_id
WHERE p.id = ANY (@ids::uuid[]);

-- name: ListKnowledgeProfiles :many
SELECT a.id, a.name, a.status, a.lookups, k.source_ids
FROM ai_profiles a LEFT JOIN knowledge_profiles k ON k.profile_id = a.id ORDER BY lower(a.name), a.id;

-- name: GetKnowledgeProfileSources :one
SELECT source_ids FROM knowledge_profiles WHERE profile_id = @profile_id;

-- name: SetKnowledgeProfileSources :exec
INSERT INTO knowledge_profiles (profile_id, source_ids) VALUES (@profile_id, @source_ids::uuid[])
ON CONFLICT (profile_id) DO UPDATE SET source_ids = excluded.source_ids, updated_at = now();

-- name: ClearKnowledgeProfileSources :exec
DELETE FROM knowledge_profiles WHERE profile_id = @profile_id;

-- name: SwitchKnowledgeProfile :execrows
-- Switches the search on or off in an AI profile.
UPDATE ai_profiles SET updated_at = now(),
    lookups = (lookups - 'knowledge') || CASE WHEN @enabled::boolean THEN '["knowledge"]'::jsonb ELSE '[]'::jsonb END
WHERE id = @id;

-- name: InsertKnowledgeCitations :exec
INSERT INTO knowledge_citations (ai_usage_id, conversation_id, document_id)
SELECT DISTINCT @ai_usage_id::uuid, @conversation_id::uuid, document_id FROM knowledge_passages WHERE id = ANY (@passages::uuid[])
ON CONFLICT DO NOTHING;

-- name: ListKnowledgeCitations :many
-- The documents the AI's answers in a conversation used.
SELECT c.ai_usage_id, d.id AS document_id, d.title, d.url, s.id AS source_id, s.name AS source_name, s.kind AS source_kind
FROM knowledge_citations c JOIN knowledge_documents d ON d.id = c.document_id JOIN knowledge_sources s ON s.id = d.source_id
WHERE c.conversation_id = @conversation_id ORDER BY c.created_at DESC, d.position, d.id LIMIT 500;

-- name: AddKnowledgeQuestion :exec
INSERT INTO knowledge_questions (conversation_id, question, norm) VALUES (@conversation_id, @question, @norm)
ON CONFLICT (conversation_id, norm) DO UPDATE SET question = excluded.question, asked_at = now();

-- name: ListUnansweredQuestions :many
-- The same question of several conversations is one line, most asked first.
SELECT (array_agg(id ORDER BY asked_at DESC, id DESC))[1]::uuid AS id,
    (array_agg(question ORDER BY asked_at DESC, id DESC))[1]::text AS question,
    (array_agg(conversation_id ORDER BY asked_at DESC, id DESC))[1]::uuid AS conversation_id,
    count(*) AS asked, max(asked_at)::timestamptz AS last_asked_at
FROM knowledge_questions GROUP BY norm ORDER BY count(*) DESC, max(asked_at) DESC LIMIT 200;

-- name: GetKnowledgeQuestion :one
SELECT * FROM knowledge_questions WHERE id = @id;

-- name: DeleteKnowledgeQuestions :exec
DELETE FROM knowledge_questions WHERE norm = @norm;

-- name: DeleteOldKnowledgeQuestions :exec
DELETE FROM knowledge_questions WHERE asked_at < now() - interval '180 days';

-- name: DeleteAllKnowledgeQuestions :exec
DELETE FROM knowledge_questions;
