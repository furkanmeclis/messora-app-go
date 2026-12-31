//go:build integration

package app

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
)

// reviewed is a workspace with an agent and a manager whose answers may be
// reviewed. review is what the AI says next.
type reviewed struct {
	*harness
	owner, agent, manager       string
	ownerID, agentID, managerID string
	script                      *aiScript
	n                           int
}

func openReviewed(t *testing.T) *reviewed {
	t.Helper()
	h := newHarness(t)
	owner, _ := h.connect()
	v := &reviewed{harness: h, owner: owner, script: h.setupAIOnly(owner)}
	h.svc.reviews.SetAI(h.svc.ai)
	v.agent, v.agentID = h.invite(owner, "agent@example.com", "agent")
	v.manager, v.managerID = h.invite(owner, "manager@example.com", "manager")
	v.ownerID = h.do(call{method: "GET", path: "/api/v1/me", token: owner}).data()["user"].(map[string]any)["id"].(string)
	v.says(nil)
	return v
}

func (v *reviewed) says(changes map[string]any) {
	out := map[string]any{"applicable": true, "topic": "price", "helped": "partly", "helped_reason": "Kargo ücreti yazılmamış.", "tone": "fits",
		"tone_reason": "Açık ve kibar.", "facts": "contradicts", "facts_reason": "Kaynakta başka bir ücret var.", "facts_refs": []string{},
		"suggestion": "Kargo ücretini de yazın."}
	for k, x := range changes {
		out[k] = x
	}
	v.script.answer(func(ai.Request) (ai.Response, error) { return structured(out), nil })
}

func (v *reviewed) platform(on bool) {
	v.t.Helper()
	v.expect(v.adminDo(call{method: "PUT", path: "/answer-reviews", body: map[string]any{"enabled": on, "reason": "Deneme"}}), 200, "")
}

func (v *reviewed) set(token string, on, managers bool) resp {
	return v.do(call{method: "PUT", path: "/api/v1/answer-reviews/settings", token: token, body: map[string]any{"enabled": on, "managers": managers}})
}

func (v *reviewed) on(managers bool) {
	v.t.Helper()
	v.platform(true)
	v.expect(v.set(v.owner, true, managers), 200, "")
}

// exchange is a question of a new customer and the answer of token.
func (v *reviewed) exchange(token string) (conversation string) {
	v.t.Helper()
	v.n++
	from := fmt.Sprintf("9055599800%02d", v.n)
	v.inbound(from, fmt.Sprintf("wamid.AR%d", v.n), "Kargo ücreti ne kadar?", time.Now())
	v.drain()
	conversation = v.conversationOf(from)
	v.reply(token, conversation, "Merhaba, kargomuz hızlıdır.")
	return conversation
}

func (v *reviewed) reply(token, conversation, text string) {
	v.t.Helper()
	v.expect(v.do(call{method: "POST", path: "/api/v1/conversations/" + conversation + "/messages", token: token, body: textBody(text)}), 202, "")
	v.drain()
}

// sweep runs the hourly task as if after had passed.
func (v *reviewed) sweep(after time.Duration) {
	v.t.Helper()
	v.svc.reviews.SetClock(func() time.Time { return time.Now().Add(after) })
	defer v.svc.reviews.SetClock(time.Now)
	if err := v.svc.reviews.Sweep(v.ctx()); err != nil {
		v.t.Fatal(err)
	}
}

func (v *reviewed) get(token, path string) resp {
	v.t.Helper()
	r := v.do(call{method: "GET", path: "/api/v1/answer-reviews" + path, token: token})
	v.expect(r, 200, "")
	return r
}

func (v *reviewed) mine(token string) []any { v.t.Helper(); return v.get(token, "").list() }

func (v *reviewed) seen(token string) {
	v.t.Helper()
	ids := []any{}
	for _, x := range v.mine(token) {
		ids = append(ids, x.(map[string]any)["id"])
	}
	v.expect(v.do(call{method: "POST", path: "/api/v1/answer-reviews/seen", token: token, body: map[string]any{"ids": ids}}), 204, "")
}

func (v *reviewed) act(token, id, what string, body any) resp {
	return v.do(call{method: "POST", path: "/api/v1/answer-reviews/" + id + "/" + what, token: token, body: body})
}

// calls counts the reviews the AI was asked for.
func (v *reviewed) calls() (n int) {
	v.script.mu.Lock()
	defer v.script.mu.Unlock()
	for _, r := range v.script.requests {
		if r.Output != nil && r.Output.Name == ai.AnswerReviewSchemaName {
			n++
		}
	}
	return n
}

func (v *reviewed) told(kind notify.Kind, user string) int {
	v.t.Helper()
	v.tellAll()
	return v.countRows("SELECT count(*) FROM notifications WHERE kind = $1 AND user_id = $2", string(kind), user)
}

// nothing checks that no review was made and the AI was never asked.
func (v *reviewed) nothing(when string) {
	v.t.Helper()
	v.sweep(time.Hour)
	if n := v.count("SELECT count(*) FROM answer_reviews"); n != 0 || v.calls() != 0 || v.count("SELECT count(*) FROM ai_usage WHERE purpose = 'answer_review'") != 0 {
		v.t.Fatalf("%s: %d reviews, %d calls", when, n, v.calls())
	}
}

func TestAnswerReviewsAreOff(t *testing.T) {
	v := openReviewed(t)
	v.exchange(v.agent)
	st := v.get(v.owner, "/state").data()
	if st["available"] != false || st["enabled"] != false || st["managers"] != false || st["retention_days"] != float64(90) {
		t.Fatalf("a new workspace: %v", st)
	}
	v.nothing("both switches off")
	v.expect(v.set(v.owner, true, false), 409, "ANSWER_REVIEWS_UNAVAILABLE")
	v.platform(true)
	v.nothing("only the platform on")
	// Only who changes the settings switches it on, and says so first.
	v.expect(v.set(v.agent, true, false), 403, "")
	v.expect(v.set(v.manager, true, false), 403, "")
	v.expect(v.set(v.owner, false, true), 422, "")
	v.expect(v.set(v.owner, true, false), 200, "")
	v.nothing("the answer is from before")
	for _, id := range []string{v.agentID, v.managerID, v.ownerID} {
		if v.told(notify.AnswerReviewsOn, id) != 1 {
			t.Fatal("somebody was not told")
		}
	}
	v.exchange(v.agent)
	v.platform(false)
	v.nothing("the platform off again")
	v.platform(true)
	v.nothing("written while the platform was off")
	v.exchange(v.agent)
	v.expect(v.set(v.owner, false, false), 200, "")
	v.nothing("the company off again")
	v.expect(v.set(v.owner, true, false), 200, "")
	v.exchange(v.agent)
	v.expect(v.do(call{method: "PUT", path: "/api/v1/ai/settings", token: v.owner, body: aiSettings(false, nil)}), 200, "")
	v.nothing("the company's AI off")
	v.enableAI(v.owner)
	v.sweep(time.Hour)
	if v.calls() != 1 || len(v.mine(v.agent)) != 1 {
		t.Fatalf("on: %d calls, %v", v.calls(), v.mine(v.agent))
	}
	v.sweep(time.Hour)
	if v.calls() != 1 {
		t.Fatal("one answer was reviewed twice")
	}
}

func TestAnswerReviewsInEurope(t *testing.T) {
	v := openReviewed(t)
	v.ownerExec("UPDATE tenants SET country = 'DE' WHERE id = $1", v.tenantID)
	v.platform(true)
	if st := v.get(v.owner, "/state").data(); st["available"] != false || st["needs_permit"] != true {
		t.Fatalf("state: %v", st)
	}
	v.expect(v.set(v.owner, true, false), 409, "ANSWER_REVIEWS_REGION")
	permit := func(on bool) {
		t.Helper()
		r := v.adminDo(call{method: "PUT", path: "/tenants/" + v.tenantID.String() + "/answer-reviews", body: map[string]any{"permitted": on, "reason": "Sözleşme"}})
		v.expect(r, 200, "")
		if r.data()["permitted"] != on || r.data()["permit_needed"] != true {
			t.Fatalf("permit: %s", r.raw)
		}
	}
	v.expect(v.adminDo(call{method: "PUT", path: "/tenants/" + v.tenantID.String() + "/answer-reviews", body: map[string]any{"permitted": true, "reason": " "}}), 422, "")
	permit(true)
	v.expect(v.set(v.owner, true, false), 200, "")
	v.exchange(v.agent)
	permit(false)
	v.nothing("the permit ended")
	if r := v.adminDo(call{method: "GET", path: "/answer-reviews"}); len(r.data()["permits"].([]any)) != 0 || r.data()["enabled"] != true {
		t.Fatalf("platform: %s", r.raw)
	}
	// A company that is on and moves to Europe stops too.
	permit(true)
	v.exchange(v.agent)
	permit(false)
	v.ownerExec("UPDATE tenants SET country = 'TR' WHERE id = $1", v.tenantID)
	v.sweep(time.Hour)
	if v.calls() == 0 {
		t.Fatal("outside Europe no permit is needed")
	}
}

func TestAnswerReviewIsTheMembersOwn(t *testing.T) {
	v := openReviewed(t)
	v.on(false)
	conv := v.exchange(v.agent)
	v.sweep(10 * time.Minute)
	if v.calls() != 0 {
		t.Fatal("the answer had no time to rest")
	}
	v.sweep(time.Hour)
	list := v.mine(v.agent)
	if len(list) != 1 {
		t.Fatalf("the agent's reviews: %v", list)
	}
	r := list[0].(map[string]any)
	id := r["id"].(string)
	// Without a source nothing is said about the facts, whatever the AI says.
	if r["facts"] != "unknown" || r["facts_reason"] != "" || r["helped"] != "partly" || r["helped_reason"] == "" ||
		r["conversation"].(map[string]any)["id"] != conv || r["answer"] != "Merhaba, kargomuz hızlıdır." {
		t.Fatalf("review: %v", r)
	}
	if v.get(v.agent, "/state").data()["unseen"] != float64(1) || len(v.mine(v.manager)) != 0 || len(v.mine(v.owner)) != 0 {
		t.Fatal("whose review is it?")
	}
	// Others find nothing, whatever they try.
	v.expect(v.do(call{method: "GET", path: "/api/v1/answer-reviews/topics", token: v.agent}), 403, "")
	v.expect(v.do(call{method: "GET", path: "/api/v1/answer-reviews/objections", token: v.agent}), 403, "")
	v.expect(v.act(v.manager, id, "objection", map[string]any{"reason": "x"}), 404, "")
	v.expect(v.act(v.manager, id, "decision", map[string]any{"accept": true}), 404, "")
	v.expect(v.act(v.agent, id, "decision", map[string]any{"accept": true}), 403, "")
	if len(v.get(v.manager, "/objections").list()) != 0 || len(v.get(v.manager, "/export").list()) != 0 {
		t.Fatal("the manager reads a private review")
	}
	v.expect(v.do(call{method: "POST", path: "/api/v1/answer-reviews/seen", token: v.manager, body: map[string]any{"ids": []any{id}}}), 204, "")
	if v.count("SELECT count(*) FROM answer_reviews WHERE seen_at IS NOT NULL") != 0 {
		t.Fatal("somebody else read it for the member")
	}
	// Their own copy, and what the usage says.
	if l := v.get(v.agent, "/export").list(); len(l) != 1 || l[0].(map[string]any)["suggestion"] == "" {
		t.Fatalf("export: %v", l)
	}
	if v.count("SELECT count(*) FROM ai_usage WHERE purpose = 'answer_review' AND status = 'ok'") != 1 {
		t.Fatal("the usage is not recorded")
	}
	// A conversation they may not read any more shows no customer.
	v.ownerExec("UPDATE conversations SET assignee_id = $1 WHERE id = $2", v.ownerID, conv)
	if r := v.mine(v.agent)[0].(map[string]any); r["customer_hidden"] != true || r["conversation"] != nil {
		t.Fatalf("hidden: %v", r)
	}
	// The word "score" has no place in anything the API answers.
	for _, raw := range []string{string(v.get(v.agent, "").raw), string(v.get(v.manager, "/topics").raw), string(v.get(v.owner, "/state").raw)} {
		for _, bad := range []string{"score", "rating", "rank", "star", "user_id", "member"} {
			if strings.Contains(raw, `"`+bad) {
				t.Errorf("%q in %s", bad, raw)
			}
		}
	}
}

func TestAnswerReviewObjection(t *testing.T) {
	v := openReviewed(t)
	v.on(false)
	conv := v.exchange(v.agent)
	v.exchange(v.agent)
	v.exchange(v.manager)
	v.sweep(time.Hour)
	mine := v.mine(v.agent)
	if len(mine) != 2 {
		t.Fatalf("reviews: %v", mine)
	}
	kept, removed := mine[0].(map[string]any)["id"].(string), mine[1].(map[string]any)["id"].(string)
	v.expect(v.act(v.agent, kept, "objection", map[string]any{"reason": "  "}), 422, "")
	v.expect(v.act(v.agent, kept, "objection", map[string]any{"reason": "Ücreti telefonda söyledim."}), 200, "")
	v.expect(v.act(v.agent, kept, "objection", map[string]any{"reason": "Bir daha"}), 409, "ANSWER_REVIEW_OBJECTED")
	v.expect(v.act(v.agent, removed, "objection", map[string]any{"reason": "Müşteri bunu sormadı."}), 200, "")
	if v.told(notify.AnswerReviewObjection, v.managerID) == 0 || v.told(notify.AnswerReviewObjection, v.agentID) != 0 {
		t.Fatal("who hears of an objection")
	}
	l := v.get(v.manager, "/objections").list()
	if len(l) != 2 || l[0].(map[string]any)["objection"] != "Ücreti telefonda söyledim." || strings.Contains(string(v.get(v.manager, "/objections").raw), v.agentID) {
		t.Fatalf("objections: %v", l)
	}
	v.expect(v.act(v.manager, kept, "decision", map[string]any{"accept": false}), 422, "")
	v.expect(v.act(v.manager, kept, "decision", map[string]any{"accept": false, "note": "Yazışmada görünmüyor."}), 204, "")
	v.expect(v.act(v.owner, kept, "decision", map[string]any{"accept": true}), 409, "ANSWER_REVIEW_DECIDED")
	v.expect(v.act(v.owner, removed, "decision", map[string]any{"accept": true}), 204, "")
	mine = v.mine(v.agent)
	if len(mine) != 1 || mine[0].(map[string]any)["status"] != "kept" || mine[0].(map[string]any)["decision_note"] != "Yazışmada görünmüyor." {
		t.Fatalf("afterwards: %v", mine)
	}
	if v.told(notify.AnswerReviewDecided, v.agentID) != 2 {
		t.Fatal("the member is not told")
	}
	// An accepted objection leaves no word, and the answer is not looked at again.
	if v.count("SELECT count(*) FROM answer_reviews WHERE status = 'removed' AND topic = 'other' AND objection = '' AND helped_reason = ''") != 1 {
		t.Fatal("something is left of the removed review")
	}
	n := v.calls()
	v.sweep(time.Hour)
	if v.calls() != n {
		t.Fatal("reviewed again")
	}
	// Nobody decides about their own.
	own := v.mine(v.manager)[0].(map[string]any)["id"].(string)
	v.expect(v.act(v.manager, own, "objection", map[string]any{"reason": "Katılmıyorum"}), 200, "")
	if len(v.get(v.manager, "/objections").list()) != 0 {
		t.Fatal("the manager's own objection is in their list")
	}
	v.expect(v.act(v.manager, own, "decision", map[string]any{"accept": true}), 409, "ANSWER_REVIEW_OWN")
	// The audit log has neither the words nor the member's name for it.
	if v.count("SELECT count(*) FROM audit_logs WHERE action LIKE 'answer_review.%' AND (changes::text LIKE '%telefon%' OR changes::text LIKE '%"+v.agentID+"%')") != 0 {
		t.Fatal("the audit log says too much")
	}
	_ = conv
}

func TestAnswerReviewTopics(t *testing.T) {
	v := openReviewed(t)
	v.on(false)
	for range 3 {
		v.exchange(v.agent)
	}
	v.sweep(time.Hour)
	v.seen(v.agent)
	if len(v.get(v.manager, "/topics").list()) != 0 {
		t.Fatal("topics before the second switch")
	}
	v.expect(v.set(v.owner, true, true), 200, "")
	if v.told(notify.AnswerReviewsOn, v.agentID) != 2 {
		t.Fatal("the second switch is not told")
	}
	if len(v.get(v.manager, "/topics").list()) != 0 {
		t.Fatal("answers from before the second switch")
	}
	var convs []string
	for range 3 {
		convs = append(convs, v.exchange(v.agent))
	}
	v.sweep(time.Hour)
	if len(v.get(v.manager, "/topics").list()) != 0 {
		t.Fatal("managers see reviews before their member")
	}
	v.seen(v.agent)
	l := v.get(v.manager, "/topics").list()
	if len(l) != 1 {
		t.Fatalf("topics: %v", l)
	}
	top := l[0].(map[string]any)
	if top["topic"] != "price" || top["issue"] != "incomplete" || top["conversations"] != float64(3) || len(top["examples"].([]any)) != 3 {
		t.Fatalf("topic: %v", top)
	}
	if raw := string(v.get(v.manager, "/topics").raw); strings.Contains(raw, v.agentID) || strings.Contains(raw, "User agent") {
		t.Fatal("a topic names the member")
	}
	// A disputed review does not count until somebody decided.
	id := v.mine(v.agent)[0].(map[string]any)["id"].(string)
	v.expect(v.act(v.agent, id, "objection", map[string]any{"reason": "Yanlış"}), 200, "")
	if len(v.get(v.manager, "/topics").list()) != 0 {
		t.Fatal("a disputed review counts")
	}
	v.expect(v.act(v.manager, id, "decision", map[string]any{"accept": false, "note": "Doğru"}), 204, "")
	if len(v.get(v.manager, "/topics").list()) != 1 {
		t.Fatal("a decided one does not")
	}
	v.expect(v.set(v.owner, true, false), 200, "")
	if len(v.get(v.manager, "/topics").list()) != 0 {
		t.Fatal("topics with the switch off")
	}
	_ = convs
}

// Facts are judged only against the approved knowledge base.
func TestAnswerReviewUsesTheKnowledgeBase(t *testing.T) {
	v := openReviewed(t)
	v.on(false)
	v.kbList(v.owner, "Kargo", "Kargo ücreti ne kadar?", "Kargo ücreti 50 liradır.")
	v.script.answer(func(req ai.Request) (ai.Response, error) {
		var data struct {
			Messages []struct {
				From   string
				Answer bool
			}
			KnowledgeBase []struct{ Ref, Title string } `json:"knowledge_base"`
		}
		if err := json.Unmarshal([]byte(req.Messages[0].Text), &data); err != nil || len(data.KnowledgeBase) == 0 {
			return ai.Response{}, fmt.Errorf("no passages in %s", req.Messages[0].Text)
		}
		if n := len(data.Messages); n != 3 || data.Messages[0].From != "customer" || !data.Messages[1].Answer || !data.Messages[2].Answer {
			return ai.Response{}, fmt.Errorf("messages %v", data.Messages)
		}
		return structured(map[string]any{"applicable": true, "topic": "delivery", "helped": "yes", "helped_reason": "Ücret yazılmış.", "tone": "fits",
			"tone_reason": "Kibar.", "facts": "contradicts", "facts_reason": "Kaynakta 50 lira yazıyor.", "facts_refs": []string{data.KnowledgeBase[0].Ref},
			"suggestion": ""}), nil
	})
	conv := v.exchange(v.agent) // two messages are one answer
	v.reply(v.agent, conv, "Kargo ücreti 80 liradır.")
	v.sweep(time.Hour)
	l := v.mine(v.agent)
	if len(l) != 1 || v.calls() != 1 {
		t.Fatalf("%d reviews, %d calls", len(l), v.calls())
	}
	if r := l[0].(map[string]any); r["facts"] != "contradicts" || len(r["facts_sources"].([]any)) != 1 || r["answer"] != "Kargo ücreti 80 liradır." {
		t.Fatalf("review: %v", r)
	}
}

func TestAnswerReviewsAreDeleted(t *testing.T) {
	v := openReviewed(t)
	v.on(false)
	one, two, three := v.exchange(v.agent), v.exchange(v.agent), v.exchange(v.agent)
	v.exchange(v.manager)
	v.sweep(time.Hour)
	reviews := func() int { return v.count("SELECT count(*) FROM answer_reviews") }
	if reviews() != 4 {
		t.Fatalf("%d reviews", reviews())
	}
	other := v.tenant("reviewother")
	other.ownerSession("owner@reviewother.test", "Other")
	if other.count("SELECT count(*) FROM answer_reviews") != 0 {
		t.Fatal("another workspace reads them")
	}
	// A merge keeps them with the conversation that stays.
	contact := func(conv string) string {
		return v.str("SELECT contact_id::text FROM conversations WHERE id = $1", conv)
	}
	v.mergeContacts(contact(one), contact(two))
	if n := v.countRows("SELECT count(*) FROM answer_reviews WHERE conversation_id = $1", one); n != 2 {
		t.Fatalf("%d reviews after the merge", n)
	}
	// With the customer.
	v.expect(v.do(call{method: "DELETE", path: "/api/v1/contacts/" + contact(three) + "?erase=true", token: v.owner}), 204, "")
	if reviews() != 3 {
		t.Fatalf("%d reviews after the customer went", reviews())
	}
	// With the member, also while everything is off.
	v.platform(false)
	v.ownerExec("UPDATE tenant_memberships SET status = 'disabled' WHERE user_id = $1", v.managerID)
	v.sweep(0)
	if reviews() != 2 {
		t.Fatalf("%d reviews after the manager left", reviews())
	}
	v.sweep(89 * 24 * time.Hour)
	if reviews() != 2 {
		t.Fatal("deleted too early")
	}
	v.sweep(91 * 24 * time.Hour)
	if reviews() != 0 {
		t.Fatal("kept for more than 90 days")
	}
}

// A day has a limit for each member.
func TestAnswerReviewLimit(t *testing.T) {
	v := openReviewed(t)
	v.on(false)
	for range 12 {
		v.exchange(v.agent)
	}
	v.sweep(time.Hour)
	if v.calls() != 10 {
		t.Fatalf("%d calls", v.calls())
	}
	// The AI is busy: nothing is stored, the answer stays for the next time.
	v.exchange(v.manager)
	v.script.answer(func(ai.Request) (ai.Response, error) {
		return ai.Response{}, &ai.Error{Kind: ai.KindRateLimited, Message: "busy"}
	})
	v.sweep(time.Hour)
	if v.count("SELECT count(*) FROM answer_reviews WHERE status = 'pending'") != 0 {
		t.Fatal("a claim is left")
	}
	v.says(map[string]any{"helped_reason": "4/5"})
	v.sweep(time.Hour)
	if len(v.mine(v.manager)) != 0 || v.count("SELECT count(*) FROM answer_reviews WHERE status = 'skipped'") != 1 {
		t.Fatal("a rating was shown")
	}
}
