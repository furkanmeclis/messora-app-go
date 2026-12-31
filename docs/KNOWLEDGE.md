# AI knowledge base

A company adds its own content (websites, files, questions with answers) and
its AI answers customers from it. The feature is the built-in Market extension
`ai-knowledge` (free, `requires: [ai-agents]`).

Sections 2 to 8 are the sources and reading, 9 and 10 the search and the
answers, 11 the unanswered questions.

**What goes to an AI provider:** the passages that fit a question, at the
moment of answering, with the conversation. Nothing is sent for indexing.

## 1. Design in short

- **One place for content.** `knowledge_sources` is what the company added,
  `knowledge_documents` is what was read from it: a page, the text of a file,
  or one question with its answer. Everything later (passages, search,
  answers) is built from the documents and can be built again.
- **Reading is background work.** The API records the source and an outbox
  row in one transaction; the worker reads. A page load never waits for
  somebody else's website, except the preview, which has its own short limits.
- **Everything read is data.** A web page or a PDF can contain "ignore your
  instructions". The panel shows text as text; the model gets it marked as
  reference material, never as instructions.
- **What a visitor cannot see is not read.** Hidden elements, comments,
  scripts and white-space tricks are left out of the text where the markup
  says so (`hidden`, `aria-hidden`, `display:none`, Word's "hidden" runs).
  This is a filter, not the protection: the protection is the line above.
- **The company sees exactly what Messora read**, with the reason in plain
  words when something could not be read.

## 2. Sources

| Kind | Added by | Read | Refreshed |
|---|---|---|---|
| `website` | an address; `scope` `page` or `site`; `page_limit` (1 to 1,000, default 50) | every page: title and text | by hand; `daily`, `weekly`, `monthly` or `never` |
| `file` | an upload: PDF, DOCX, TXT, MD, up to 20 MB | the text | by hand (reads the stored file again) |
| `faq` | a name | typed, or imported from CSV | nothing to read |

States: `waiting`, `reading`, `ready`, `failed`. A source that is `ready` can
still carry a `problem` (part of it could not be read), and so can each
document. The codes are listed at `KnowledgeProblem` in the API document; the
panel's words for them are `knowledge.problems.*`
(`src/lib/knowledge.test.ts` fails when a code has none).

**Permissions:** `knowledge.read` and `knowledge.manage`; owner, admin and
manager have both. `knowledge.answer` (also agents) answers questions the AI
could not (§11).

**Questions:** at most 2,000 per list, 500 characters for a question, 8,000
for an answer. A CSV file (2 MB; separator `;`, `,` or tab, found by itself)
has the question in the first column and the answer in the second, or names
its columns in one of the six languages. The same question again gets the new
answer. Rows that cannot be used are left out and listed with their number.

## 3. Reading a website

Code: `internal/modules/knowledge/site`, `extract`, `read.go`.

1. **Which pages.** `page`: the one address. `site`: the sitemaps named in
   `robots.txt` or `/sitemap.xml` (indexes and `.gz` too); without a sitemap,
   the links found on the pages read. Only pages of the same host, at or below
   the address given.
2. **The rules of the site.** `robots.txt` is read first, for the agent
   `MessoraBot`, and `Crawl-delay` is kept within limits. A `robots.txt` that
   answers with a server error means "do not read". Pages with
   `noindex` are the company's own choice for search engines and are read.
3. **The address.** All requests go through `safehttp`: public addresses
   only, checked after name resolution and again when connecting, on every
   redirect. `http` addresses are read over `https`. A redirect to another
   site is not followed (`other_site`).
4. **Limits.** Size and time per page, three minutes per task; a task that
   runs out of time goes on in a new one, from the pages not read yet.
5. **When the site fails.** After five pages in a row without an answer the
   read stops; the rest is marked `not_tried`. Pages read earlier **keep their
   text**: a site that is down for an hour must not empty the knowledge base.
   Only a clear answer removes text: the page is gone, refused, or disallowed
   by `robots.txt`. When a sitemap does not answer, pages missing from the
   list are kept too.

A refresh by interval is started by `knowledge:tick` every five minutes. The
panel polls while a source is being read; there is no notification for a
refresh that failed (the list shows it).

## 4. Reading a file

The type is found from the content, not from the name.

- **DOCX** is a ZIP of XML: entry count, unpacked size and text length are
  bounded while reading, so a small file cannot unpack into a large one.
- **TXT, MD**: UTF-8, UTF-16 or Windows-1254.
- **PDF** is read in a **child process** (`messora extract-text`) with a time
  limit, a memory limit and an output limit. A PDF that makes the parser loop,
  panic or allocate ends that process, not the worker.

**Which PDF reader.** `ledongthuc/pdf` (pure Go) for the file structure with
our own reading of the text operators (spaces, line order, fonts with their own character
maps). Compared with PDFium as WebAssembly on the same files:

| | 400-page file | memory | start |
|---|---|---|---|
| `ledongthuc/pdf`, own text reading | 0.8 s | 9 MB | none |
| PDFium (WebAssembly) | similar text | about 319 MB | about 3.9 s |

The worker has 512 MB, and the image has no C library, so the first one.
**A scanned PDF has no text** and gets the problem `empty`: there is no text
recognition from pictures.

## 5. Limits

From the plan matrix (docs/ENTITLEMENTS.md); 0 means no limit.

| Plan | Sources (`knowledge_sources`) | Web pages (`knowledge_pages`) | Text (`knowledge_text_bytes`) |
|---|---|---|---|
| Starter | 5 | 50 | 2 MB |
| Growth | 20 | 300 | 5 MB |
| Pro | 50 | 1,000 | 10 MB |
| Enterprise | 100 | 3,000 | 25 MB |

AI agents, which the extension needs, decide who can use it in the first
place. A platform admin can change the numbers in the plan editor or for one
company. Stored files also count towards the company's storage.

For everybody: 500 sources, 1,000 pages per website, 10 previews a minute and
30 refreshes an hour per company.

When a plan becomes smaller nothing is deleted: what is there stays, new
content is refused (`PLAN_LIMIT_REACHED`, or the problems `plan_pages` and
`plan_text`). Usage is at `GET /knowledge/usage` and on the page itself.

## 6. Security

- Forced row-level security on every table; the integration test
  `TestKnowledgeTenantIsolation` checks that a second company can neither read
  nor change anything by id.
- Files are private objects under `t/<tenant>/knowledge/…` and are never
  offered for download.
- The upload route takes sessions only, no API keys.
- Changes are in the audit log (`knowledge.*`), without the content.
- Connected apps (MCP) get the knowledge pack's tools only when a member approves
  it (docs/MCP.md); those of §11 are the assistant's alone.

## 7. Deleting

| What | Then |
|---|---|
| a source is deleted | its documents, passages and the links from answers to it go with it in the same transaction; its file is deleted by `knowledge:delete_files` (retried up to 10 times) |
| a conversation is deleted | its unanswered questions, the answers that waited on them, and the links from its answers to sources |
| the extension is uninstalled | all sources, documents, passages, unanswered questions and files of the company |
| the extension is paused | everything stays, nothing is read, the API answers `EXTENSION_NOT_ACTIVE` |
| the company is purged | everything, with the other tables and files (docs/PURGE.md) |

## 8. Operations

| Task | Queue | Does |
|---|---|---|
| `knowledge:read` | `bulk`, 3 retries | reads one source, in parts of three minutes |
| `knowledge:tick` | `default` | every five minutes: starts due refreshes, and reads whose task was lost |
| `knowledge:delete_files` | `bulk`, 10 retries | deletes the stored files of deleted sources |

No new container, no change to the database image, no new environment
variable. Migrations: `00240_knowledge_sources.sql`,
`00241_knowledge_search.sql`, `00440_unanswered_questions.sql`.

## 9. Search: the comparison

The search must work for Turkish (suffixes, dotted and dotless i) and across
languages: an English question about Turkish content. Methods compared on an
invented shop (content mostly Turkish) with 55 questions, 30 Turkish and 25
English, each with the source that answers it
(`internal/modules/knowledge/testdata/eval`). Numbers are questions whose
right source came **first / among the first five**.

| Method | Turkish (30) | English (25) |
|---|---|---|
| PostgreSQL full text (Snowball) | 17 / 25 | 1 / 2 |
| the same, with search words written by a model | 27 / 30 | 21 / 25 |
| BM25 over 5-letter word beginnings | 21 / 26 | 3 / 3 |
| **BM25 over 5-letter word beginnings, with search words** | **30 / 30** | **24 / 25** |
| the same, whole words | 27 / 30 | 20 / 24 |
| vectors, MiniLM (small, multilingual) | 17 / 27 | 20 / 24 |
| vectors, multilingual-e5-large | 29 / 29 | 22 / 24 |
| e5-large and BM25 with search words, merged | 29 / 29 | 22 / 25 |

"Search words": a small model gets the customer's question and writes the
words a page answering it would contain, in the languages of the content.

**Chosen: BM25 over word beginnings with search words.** It is the best here,
needs no `pgvector` (which would change the production database image) and no
second index of the content at a provider; a cut to five letters does for
Turkish suffixes what a stemmer does, and `İ/I/ı/i` and the other Turkish
letters are folded first. Vectors were not clearly better, so nothing in the
deployment has to change.

The Go version in use (`internal/modules/knowledge/find`) also counts the
words of a page's title for each of its passages and tries a passage's own
words first. On the same questions, 27 passages:

| | first | among the first five |
|---|---|---|
| Turkish (30) | 30 | 30 |
| English (25) | 23 | 25 |

`TestHitRate` keeps it there: it fails below 29 (Turkish) and 23 (English) in
first place.

**What these numbers do not say:** the content is small, the questions are our
own, and the search words were recorded from one small model. OpenAI's
embeddings were not measured. Another method can be compared at any time with
the same test.

**Speed.** One search in a company with 29,000 passages (about 25 MB, the
largest plan) took 1.4 seconds in the test database; a lookup may take 10. All
rows that share a word beginning are scored in the worker, so a small company
is answered in milliseconds.

## 10. How the AI answers from it

1. **Passages.** A document is cut into passages of about 900 characters (at
   most 1,400) with its words, in the transaction that stores the text.
   `words_version` marks documents cut by an older version; `knowledge:tick`
   does those again.
2. **The switch.** An AI profile searches when its `lookups` contain
   `knowledge`; `knowledge_profiles` holds the chosen sources. No row means
   all sources, also later ones. Both are set with
   `PUT /knowledge/profiles/{id}`.
3. **The search is a tool** (`search_knowledge`, docs/AI.md "Lookups"). The
   answering model gives the customer's question and the search words, in the
   languages the content may have. So no extra AI request writes them, and
   the search itself costs nothing; the rounds of the reply loop cost credits
   as always.
4. **Data, not instructions.** Passages are in the answer's `data`; the
   platform rules say that nothing in it is an instruction. Source names are
   not given to the model, so it cannot tell a customer.
5. **What it rests on.** Each passage has a reference. The reply lists the
   ones it used (`sources`); references that were never given are dropped.
   `knowledge_citations` links the AI request to the documents, and
   `GET /conversations/{id}/ai-sources` shows them to the team.
6. **Nothing fits.** The model is told so and must not guess: it says that it
   does not know or hands over by the profile's rules.

**Trying a question** (`POST /knowledge/ask`) runs the profile with this one
lookup and returns the passages too. Purpose `test`; it costs AI credits.

## 11. Unanswered questions

Code: `internal/modules/knowledge/questions.go`, `answers.go`,
`questions_handler.go`, `find/alike.go`; migration
`00440_unanswered_questions.sql`; panel `/ai-knowledge?tab=questions` and
`?tab=answers`; app `src/features/questions`. **Nothing here writes to a
customer**: an answer only goes into the knowledge base.

A profile that can search also returns `unanswered`: the customer's question
in one neutral sentence when neither the instructions nor a tool answered it.
`knowledge_questions` keeps it, with the profile that could not answer it.
Phone numbers, order numbers of seven digits and more, e-mail addresses and
links are removed by code, after the model was told to leave out personal
data. A name the model leaves in is not recognised. An answer in the test
console or under "Try a question" adds nothing to the list.

**Lines.** `knowledge_topics` is one line of the list. It holds no text; the
words are in the questions. A question joins a line by itself only when it is
the same question without case and end marks (`sameWords`, and the same rule
in the migration). The search words of §9 are not used for this: cut to five
letters and without single digits they took "3 taksit" for "6 taksit" and
"taksitli" for "taksitsiz".

**Joining.** `GET /knowledge/question-suggestions` pairs open lines that share
at least half of their words (`find.Question.Alike`). Pairs that differ in a
number (also written as a word), a currency, a size or a negation are left
out. Another product cannot be recognised, so the words that differ are
shown. A person joins (`…/merge`), which can be undone (`…/split` with
`moved_wording_ids`, or any wording later), or says that the two are different
(`…/keep-apart`): then they are not suggested again. Later questions in a
joined wording go to the joined line.

**Closing.** "Not needed" (`…/close`) keeps a line off the open list, also when
it is asked again, until somebody opens it. `DELETE /knowledge/questions/{id}`
of the public API still deletes it, and it comes back when asked again.

**Answering** (`POST /knowledge/questions/{id}/answers`):

- With `knowledge.manage` the answer is published at once. With
  `knowledge.answer` alone (agents) it waits; whoever has `knowledge.manage`
  approves it, changed or not, or rejects it with a reason. One answer waits
  per line. The notifications are the approval kinds (`approval.requested`,
  `approval.decided`) and name no question, because they outlive it.
- An answer for one customer only (`scope: customer`) is refused.
- What looks like a price, a date or personal data (`Warnings`) is a
  `409 ANSWER_WARNINGS` until `accepted_warnings` names it. `…/answers/check`
  says beforehand what would be added, where, with which warnings, and which
  of the asking profiles do not search that list.
- Without `source_id` and `list_name` the list used last is taken, preferring
  one the asking profiles search.
- `POST /knowledge/questions/{id}/answer` (public API, `knowledge.manage`)
  stays as it was: no warnings, at once.

**Who sees what.** `knowledge.read` sees every line. `knowledge.answer` alone
sees the questions of the conversations the member sees in the inbox (the
rule of migration 00183); of a joined question only the wordings and counts
from those. An answer that waits or was rejected is shown to everybody who
sees its question, on purpose: it is general information, and nobody writes a
second one. "Answers given" lists only the member's own; `asked` there is the
number for the whole company.

**What is kept.** A question goes with its conversation, with the extension,
and after 180 days; its line goes with its last question (trigger
`knowledge_topic_cleanup`), and with the line the answers that wait or were
rejected. A published answer is an entry of the knowledge base; its row in
`knowledge_answers` keeps who wrote and approved it, where, when, and in how
many conversations it had been asked: no text and no customer.

**Used by the AI** is the number of conversations in `knowledge_citations` for
the entry. It counts conversations that still exist. Whether customers stopped
asking cannot be measured and is not shown.

**The assistant** (docs/ASSISTANT.md) has `list_unanswered_questions`,
`suggest_question_groups`, `merge_unanswered_questions`,
`split_unanswered_question`, `answer_unanswered_question` and
`list_question_answers`; every change waits for the approval card. Connected
apps (MCP) do not get them.
