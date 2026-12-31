//go:build integration

package app

import (
	"context"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// ask lets customer n ask a question the AI cannot answer.
func (h *harness) ask(e aiEnv, n int, id, question string) {
	h.t.Helper()
	e.script.answer(aiReply("Bunu bilmiyorum.", 0.9, "question", map[string]any{"sources": []any{}, "unanswered": question}))
	h.inbound(fmt.Sprintf("9055599900%02d", n), id, question, time.Now())
	h.drain()
}

func questionOf(t *testing.T, list []any, text string) map[string]any {
	t.Helper()
	for _, x := range list {
		if q := x.(map[string]any); q["question"] == text {
			return q
		}
	}
	t.Fatalf("no question %q in %v", text, list)
	return nil
}

// TestQuestionGroups: only a person joins questions, and can take them apart
// again; closing, opening, filters, and what deleting conversations leaves.
func TestQuestionGroups(t *testing.T) {
	h := newHarness(t)
	e := h.setupAI(nil)
	h.kbList(e.owner, "Kargo", "Kargo ücreti ne kadar?", "Ücretsiz")
	h.kb(e.owner, "PUT", "/profiles/"+e.profileID, map[string]any{"enabled": true, "all_sources": true}, 204, "")
	list := func(query string) []any { return h.kb(e.owner, "GET", "/questions"+query, nil, 200, "").list() }

	texts := []string{"3 taksit yapılıyor mu?", "6 taksit yapılıyor mu?", "Taksitli ödeme olur mu?", "Taksitsiz ödeme olur mu?",
		"Mavi elbise stokta kaldı mı?", "Kırmızı elbise stokta kaldı mı?", "Kapıda ödeme yapılıyor mu?", "Kapıda ödeme yapabiliyor muyum?"}
	for i, q := range texts {
		h.ask(e, i, fmt.Sprintf("wamid.G%d", i), q)
	}
	h.ask(e, 20, "wamid.G20", "kapıda ödeme yapılıyor mu")
	qs := list("")
	if len(qs) != len(texts) {
		t.Fatalf("%d lines, want %d: %v", len(qs), len(texts), qs)
	}
	top := qs[0].(map[string]any)
	if top["asked"] != float64(2) || top["wordings"] != float64(1) || top["profiles"].([]any)[0].(map[string]any)["id"] != e.profileID {
		t.Errorf("first = %v", top)
	}

	// Suggested: the two on cash on delivery and, for a person to refuse, the
	// two dresses. Never those that differ in a number or a negation.
	pairs := func() []any {
		h.t.Helper()
		return h.kb(e.owner, "GET", "/question-suggestions", nil, 200, "").list()
	}
	got := pairs()
	if len(got) != 2 {
		t.Fatalf("suggestions = %v", got)
	}
	first, dresses := got[0].(map[string]any), got[1].(map[string]any)
	if !strings.HasPrefix(first["first"].(map[string]any)["question"].(string), "kapıda") || len(dresses["only_first"].([]any)) != 1 {
		t.Errorf("suggestions = %v", got)
	}
	id := func(x any) string { return x.(map[string]any)["id"].(string) }
	h.kb(e.owner, "POST", "/questions/"+id(dresses["first"])+"/keep-apart", map[string]any{"question_id": id(dresses["second"])}, 204, "")
	if len(pairs()) != 1 {
		t.Error("the dresses are suggested again")
	}

	a, b := id(first["first"]), id(first["second"])
	h.kb(e.owner, "POST", "/questions/"+a+"/merge", map[string]any{"question_id": a}, 422, "")
	m := h.kb(e.owner, "POST", "/questions/"+a+"/merge", map[string]any{"question_id": b}, 200, "").data()
	if q := m["question"].(map[string]any); q["asked"] != float64(3) || q["wordings"] != float64(2) {
		t.Errorf("joined = %v", q)
	}
	if len(list("")) != len(texts)-1 || len(pairs()) != 0 {
		t.Error("the two are still two")
	}
	// A wording that was joined goes to the joined question from now on.
	h.ask(e, 21, "wamid.G21", "Kapıda ödeme yapabiliyor muyum")
	d := h.kb(e.owner, "GET", "/questions/"+a, nil, 200, "").data()
	if d["question"].(map[string]any)["asked"] != float64(4) || len(d["wordings"].([]any)) != 2 {
		t.Errorf("after one more = %v", d)
	}

	// Undone.
	h.kb(e.owner, "POST", "/questions/"+a+"/split", map[string]any{"wording_ids": []string{h.questionID(e, "Mavi elbise stokta kaldı mı?")}}, 422, "")
	h.kb(e.owner, "POST", "/questions/"+a+"/split", map[string]any{"wording_ids": []any{id(d["wordings"].([]any)[0]), id(d["wordings"].([]any)[1])}}, 422, "")
	s := h.kb(e.owner, "POST", "/questions/"+a+"/split", map[string]any{"wording_ids": m["moved_wording_ids"]}, 200, "").data()
	if s["question"].(map[string]any)["asked"] != float64(2) || len(list("")) != len(texts) || len(pairs()) != 0 {
		t.Errorf("taken apart = %v", s)
	}

	// Closed: off the list, also when it is asked again.
	h.kb(e.owner, "POST", "/questions/"+a+"/close", nil, 204, "")
	h.ask(e, 22, "wamid.G22", "Kapıda ödeme yapılıyor mu?")
	if len(list("")) != len(texts)-1 || len(list("?status=closed")) != 1 || len(list("?status=all")) != len(texts) {
		t.Error("closing")
	}
	h.kb(e.owner, "POST", "/questions/"+a+"/merge", map[string]any{"question_id": b}, 409, "QUESTION_CLOSED")
	h.kb(e.owner, "POST", "/questions/"+a+"/reopen", nil, 204, "")
	if len(list("?q=taksit")) != 4 || len(list("?profile_id="+e.profileID)) != len(texts) || len(list("?profile_id="+a)) != 0 {
		t.Error("filters")
	}

	// Another company.
	o := h.tenant("other")
	installBuiltins(t, h.owner, o.tenantID)
	h.svc.planDB.Invalidate(o.tenantID)
	tok := o.ownerSession("other@example.com", "Other Owner")
	for _, c := range [][2]string{{"GET", ""}, {"POST", "/close"}, {"POST", "/reopen"}} {
		o.kb(tok, c[0], "/questions/"+a+c[1], nil, 404, "")
	}
	o.kb(tok, "POST", "/questions/"+a+"/merge", map[string]any{"question_id": b}, 404, "")
	o.kb(tok, "POST", "/questions/"+a+"/split", map[string]any{"wording_ids": []string{a}}, 404, "")
	o.kb(tok, "POST", "/questions/"+a+"/answers", map[string]any{"question": "x", "answer": "y", "scope": "general"}, 404, "")
	if len(o.kb(tok, "GET", "/questions?status=all", nil, 200, "").body["data"].([]any)) != 0 {
		t.Error("another company sees questions")
	}

	// Conversations in the trash do not count; after 180 days, and with
	// their conversations, the questions and their lines are gone.
	h.ownerExec(`UPDATE knowledge_questions SET asked_at = now() - interval '181 days' WHERE question LIKE '%taksit%' OR question LIKE 'Taksit%'`)
	if err := h.svc.knowledge.Tick(tenant.WithID(context.Background(), h.tenantID)); err != nil {
		t.Fatal(err)
	}
	if len(list("?status=all")) != 4 || h.count(`SELECT count(*) FROM knowledge_topics`) != 4 {
		t.Error("questions stay longer than 180 days")
	}
	if _, err := h.pool.Exec(h.ctx(), `DELETE FROM conversations`); err != nil {
		t.Fatal(err)
	}
	if n := h.count(`SELECT count(*) FROM knowledge_questions`) + h.count(`SELECT count(*) FROM knowledge_topics`) +
		h.count(`SELECT count(*) FROM knowledge_topics_apart`); n != 0 {
		t.Errorf("%d rows are left without a conversation", n)
	}
}

func (h *harness) questionID(e aiEnv, text string) string {
	h.t.Helper()
	return questionOf(h.t, h.kb(e.owner, "GET", "/questions?status=all", nil, 200, "").list(), text)["id"].(string)
}

// TestQuestionAnswers: who manages the knowledge base answers at once,
// everybody else after an approval; the AI then answers with it and the use
// is counted.
func TestQuestionAnswers(t *testing.T) {
	h := newHarness(t)
	e := h.setupAI(nil)
	h.kbList(e.owner, "Kargo", "Kargo ücreti ne kadar?", "Ücretsiz")
	h.kb(e.owner, "PUT", "/profiles/"+e.profileID, map[string]any{"enabled": true, "all_sources": true}, 204, "")
	agent, _ := h.invite(e.owner, "agent@example.com", "agent")
	second, _ := h.invite(e.owner, "second@example.com", "agent")
	entries := func() int { return h.count(`SELECT count(*) FROM knowledge_documents`) }

	h.ask(e, 1, "wamid.P1", "Hediye paketi yapıyor musunuz?")
	h.ask(e, 2, "wamid.P2", "Mağazanız nerede?")
	gift, shop := h.questionID(e, "Hediye paketi yapıyor musunuz?"), h.questionID(e, "Mağazanız nerede?")

	// An agent: the list and the answers, not the rest of the base.
	h.kb(agent, "GET", "/sources", nil, 403, "")
	h.kb(agent, "POST", "/questions/"+gift+"/close", nil, 403, "")
	h.kb(agent, "POST", "/questions/"+gift+"/answer", map[string]any{"list_name": "SSS", "question": "x", "answer": "y"}, 403, "")
	seen := func(token string) int {
		return len(h.kb(token, "GET", "/questions", nil, 200, "").body["data"].([]any))
	}
	before := seen(agent)
	h.ownerExec(`UPDATE conversations SET assignee_id = $1 WHERE id = (SELECT conversation_id FROM knowledge_questions WHERE id = $2)`,
		h.userID("second@example.com"), shop)
	if seen(agent) != before-1 || seen(second) != before || seen(e.owner) != 2 {
		t.Errorf("a colleague's conversation: %d, %d of %d", seen(agent), seen(second), before)
	}
	h.kb(agent, "GET", "/questions/"+shop, nil, 404, "")

	in := func(answer string, more ...any) map[string]any {
		m := map[string]any{"question": "Hediye paketi yapıyor musunuz?", "answer": answer, "scope": "general"}
		for i := 0; i+1 < len(more); i += 2 {
			m[more[i].(string)] = more[i+1]
		}
		return m
	}
	path := "/questions/" + gift + "/answers"
	c := h.kb(agent, "POST", path+"/check", map[string]any{"question": " Hediye  paketi? ", "answer": "Evet, 20 TL."}, 200, "").data()
	if c["question"] != "Hediye paketi?" || c["needs_approval"] != true || fmt.Sprint(c["warnings"]) != "[price]" || c["list_name"] != "Kargo" ||
		len(c["unused_by"].([]any)) != 0 {
		t.Errorf("check = %v", c)
	}
	h.kb(agent, "POST", path, in("Size özel indirim yaptık.", "scope", "customer"), 422, "")
	h.kb(agent, "POST", path, in("Evet, 20 TL."), 409, "ANSWER_WARNINGS")
	h.kb(agent, "POST", path, in("Evet, 20 TL.", "accepted_warnings", []string{"price"}), 201, "")
	w := h.kb(agent, "POST", path, in("Evet, ücretsiz."), 201, "").data() // the writer changes it
	h.kb(second, "POST", path, in("Hayır."), 409, "ANSWER_WAITING")
	if w["status"] != "pending" || w["via"] != "panel" || entries() != 1 {
		t.Errorf("an answer without approval: %v, %d entries", w, entries())
	}
	waiting := h.kb(e.owner, "GET", "/questions?status=waiting", nil, 200, "").list()
	if len(waiting) != 1 || waiting[0].(map[string]any)["answer"].(map[string]any)["answer"] != "Evet, ücretsiz." {
		t.Errorf("waiting = %v", waiting)
	}
	h.kb(e.owner, "POST", "/questions/"+gift+"/close", nil, 409, "ANSWER_WAITING")
	h.kb(agent, "POST", "/answers/"+w["id"].(string)+"/approve", map[string]any{}, 403, "")
	h.kb(second, "DELETE", "/answers/"+w["id"].(string), nil, 404, "")
	if n := len(h.kb(second, "GET", "/answers", nil, 200, "").body["data"].([]any)); n != 0 {
		t.Errorf("a colleague sees %d answers of others", n)
	}

	// Refused, written again, withdrawn, written again, approved.
	h.kb(e.owner, "POST", "/answers/"+w["id"].(string)+"/reject", map[string]any{"reason": "Daha açık yazın."}, 200, "")
	h.kb(e.owner, "POST", "/answers/"+w["id"].(string)+"/approve", map[string]any{}, 409, "ANSWER_DECIDED")
	mine := h.kb(agent, "GET", "/answers", nil, 200, "").list()
	if r := mine[0].(map[string]any); r["status"] != "rejected" || r["reason"] != "Daha açık yazın." || r["question_id"] != gift {
		t.Errorf("rejected = %v", r)
	}
	w = h.kb(agent, "POST", path, in("Evet."), 201, "").data()
	h.kb(agent, "DELETE", "/answers/"+w["id"].(string), nil, 204, "")
	w = h.kb(agent, "POST", path, in("Evet, ücretsiz."), 201, "").data()
	o := h.tenant("other")
	installBuiltins(t, h.owner, o.tenantID)
	h.svc.planDB.Invalidate(o.tenantID)
	tok := o.ownerSession("other@example.com", "Other Owner")
	o.kb(tok, "POST", "/answers/"+w["id"].(string)+"/approve", map[string]any{}, 404, "")
	if len(o.kb(tok, "GET", "/answers", nil, 200, "").body["data"].([]any)) != 0 {
		t.Error("another company sees answers")
	}
	done := h.kb(e.owner, "POST", "/answers/"+w["id"].(string)+"/approve", map[string]any{"answer": "Evet, hediye paketi ücretsiz."}, 200, "").data()
	if done["status"] != "published" || done["answer"] != "Evet, hediye paketi ücretsiz." || done["asked"] != float64(1) || done["used"] != float64(0) ||
		done["written_by"].(map[string]any)["id"] != h.userID("agent@example.com").String() || done["decided_by"] == nil ||
		done["source"].(map[string]any)["name"] != "Kargo" || entries() != 2 {
		t.Errorf("approved = %v", done)
	}
	if h.count(`SELECT count(*) FROM knowledge_answers WHERE question <> '' OR answer <> '' OR topic_id IS NOT NULL`) != 0 {
		t.Error("the words are kept twice")
	}

	// The AI finds it, and the use is counted once per conversation.
	var seenByAI string
	e.script.answer(answerFrom("hediye paketi", "hediye paketi", "Evet, ücretsiz.", &seenByAI))
	h.inbound("905559990031", "wamid.P3", "hediye paketi var mı", time.Now())
	h.drain()
	h.inbound("905559990031", "wamid.P4", "hediye paketi demiştim", time.Now())
	h.drain()
	if !strings.Contains(seenByAI, "hediye paketi ücretsiz") {
		t.Errorf("the AI was given %q", seenByAI)
	}
	if a := h.kb(e.owner, "GET", "/answers?status=published", nil, 200, "").list(); len(a) != 1 || a[0].(map[string]any)["used"] != float64(1) {
		t.Errorf("used = %v", a)
	}

	// Who manages the base needs nobody.
	d := h.kb(e.owner, "POST", "/questions/"+shop+"/answers", map[string]any{"question": "Mağazanız nerede?", "answer": "Merkezde.", "scope": "general",
		"list_name": "Mağaza"}, 201, "").data()
	if d["status"] != "published" || d["source"].(map[string]any)["name"] != "Mağaza" || len(h.kb(e.owner, "GET", "/questions", nil, 200, "").body["data"].([]any)) != 0 {
		t.Errorf("answered = %v", d)
	}

	// An answer that waits goes with the conversation of its question.
	h.ask(e, 40, "wamid.P5", "Pazar günü açık mısınız?")
	sunday := h.questionID(e, "Pazar günü açık mısınız?")
	h.kb(agent, "POST", "/questions/"+sunday+"/answers", map[string]any{"question": "Pazar günü açık mısınız?", "answer": "Hayır.", "scope": "general"}, 201, "")
	if _, err := h.pool.Exec(h.ctx(), `DELETE FROM conversations WHERE id = (SELECT conversation_id FROM knowledge_questions WHERE id = $1)`, sunday); err != nil {
		t.Fatal(err)
	}
	if h.count(`SELECT count(*) FROM knowledge_answers WHERE status = 'pending'`) != 0 || h.count(`SELECT count(*) FROM knowledge_answers`) != 2 {
		t.Error("answers after the conversation is deleted")
	}
}

// TestJoinedQuestionShowsOnlyOnesOwnWordings: joining questions of two
// agents' conversations shows neither agent the other's.
func TestJoinedQuestionShowsOnlyOnesOwnWordings(t *testing.T) {
	h := newHarness(t)
	e := h.setupAI(nil)
	h.kbList(e.owner, "Kargo", "Kargo ücreti ne kadar?", "Ücretsiz")
	h.kb(e.owner, "PUT", "/profiles/"+e.profileID, map[string]any{"enabled": true, "all_sources": true}, 204, "")
	first, _ := h.invite(e.owner, "first@example.com", "agent")
	second, _ := h.invite(e.owner, "second@example.com", "agent")
	texts := map[string]string{first: "Kapıda ödeme yapılıyor mu?", second: "Kapıda ödeme yapabiliyor muyum?"}
	h.ask(e, 1, "wamid.V1", texts[first])
	h.ask(e, 2, "wamid.V2", texts[second])
	for token, email := range map[string]string{first: "first@example.com", second: "second@example.com"} {
		h.ownerExec(`UPDATE conversations SET assignee_id = $1 WHERE id = (SELECT conversation_id FROM knowledge_questions WHERE question = $2)`,
			h.userID(email), texts[token])
	}
	a, b := h.questionID(e, texts[first]), h.questionID(e, texts[second])
	m := h.kb(e.owner, "POST", "/questions/"+a+"/merge", map[string]any{"question_id": b}, 200, "").data()
	if n := len(m["moved_wording_ids"].([]any)); n != 1 {
		t.Errorf("%d wordings moved", n)
	}
	h.kb(second, "POST", "/questions/"+b+"/answers", map[string]any{"question": "Kapıda ödeme var mı?", "answer": "Evet.", "scope": "general"}, 201, "")
	for token, own := range map[string]string{first: a, second: b} {
		for _, id := range []string{a, b} {
			d := h.kb(token, "GET", "/questions/"+id, nil, 200, "").data()
			q, words := d["question"].(map[string]any), d["wordings"].([]any)
			if q["id"] != own || q["question"] != texts[token] || q["asked"] != float64(1) || q["wordings"] != float64(1) ||
				q["answer"].(map[string]any)["question_id"] != own ||
				len(words) != 1 || words[0].(map[string]any)["question"] != texts[token] || words[0].(map[string]any)["asked"] != float64(1) {
				t.Errorf("an agent sees %v", d)
			}
		}
	}
	d := h.kb(e.owner, "GET", "/questions/"+a, nil, 200, "").data()
	if d["question"].(map[string]any)["asked"] != float64(2) || len(d["wordings"].([]any)) != 2 {
		t.Errorf("the owner sees %v", d)
	}
}
