//go:build integration

package app

import (
	"context"
	"encoding/json"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/routines"
)

// own is a workspace with an owner, a manager and an agent whose Ora works by
// itself; say answers its model calls.
type own struct {
	*harness
	env                aiEnv
	manager, managerID string
	agent, agentID     string
	ownerID            string
	mu                 sync.Mutex
	reqs               []ai.Request
	say                func(req ai.Request) (ai.Response, error)
}

func openOwn(t *testing.T) *own {
	t.Helper()
	h := newHarness(t)
	o := &own{harness: h, env: h.setupAI(nil)}
	o.manager, o.managerID = h.invite(o.env.owner, "derya@example.com", "manager")
	o.agent, o.agentID = h.invite(o.env.owner, "can@example.com", "agent")
	me := h.do(call{method: "GET", path: "/api/v1/me", token: o.env.owner})
	h.expect(me, 200, "")
	o.ownerID = me.data()["user"].(map[string]any)["id"].(string)
	var provider string
	if err := h.owner.QueryRow(h.ctx(), "SELECT id::text FROM platform_ai_providers LIMIT 1").Scan(&provider); err != nil {
		t.Fatal(err)
	}
	h.expect(h.adminDo(call{method: "PATCH", path: "/ai-settings", body: map[string]any{"assistant": map[string]any{"provider_id": provider, "model": "fake-small"}}}), 200, "")
	return o
}

// script lets Ora's model answer with say from now on.
func (o *own) script(say func(req ai.Request) (ai.Response, error)) {
	o.say = say
	o.svc.ai.SetFakeScript(func(_ context.Context, req ai.Request) (ai.Response, error) {
		o.mu.Lock()
		defer o.mu.Unlock()
		o.reqs = append(o.reqs, req)
		return o.say(req)
	})
}

func text(s string) func(ai.Request) (ai.Response, error) {
	return func(ai.Request) (ai.Response, error) {
		return ai.Response{Text: s, StopReason: ai.StopEnd, Usage: ai.Usage{InputTokens: 1000, OutputTokens: 100}}, nil
	}
}

func (o *own) routine(token string, body map[string]any) resp {
	o.t.Helper()
	b := map[string]any{"days": []string{"mon", "tue", "wed", "thu", "fri"}, "time": "10:00"}
	for k, v := range body {
		b[k] = v
	}
	return o.do(call{method: "POST", path: "/api/v1/assistant/routines", token: token, body: b})
}

func (o *own) added(token string, body map[string]any) string {
	o.t.Helper()
	r := o.routine(token, body)
	o.expect(r, 201, "")
	return r.data()["id"].(string)
}

// due makes a routine due so long ago and runs what the tick starts.
func (o *own) due(id string, ago time.Duration) {
	o.t.Helper()
	o.ownerExec("UPDATE assistant_routines SET next_run_at = $2 WHERE id = $1", id, time.Now().Add(-ago))
	o.tick()
}

func (o *own) tick() {
	o.t.Helper()
	if err := o.svc.routines.Tick(o.ctx()); err != nil {
		o.t.Fatal(err)
	}
	o.work()
}

// work does the runs that are queued, each twice: a task may come again.
func (o *own) work() {
	o.t.Helper()
	rows, err := o.pool.Query(o.ctx(), "SELECT id FROM assistant_routine_runs WHERE status = 'queued'")
	if err != nil {
		o.t.Fatal(err)
	}
	var ids []uuid.UUID
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			o.t.Fatal(err)
		}
		ids = append(ids, id)
	}
	rows.Close()
	for _, id := range append(ids, ids...) {
		if err := o.svc.routines.Run(o.ctx(), id); err != nil {
			o.t.Fatal(err)
		}
	}
}

// knowledge gives the AI profile a knowledge base, so that what it cannot
// answer is kept as a question.
func (o *own) knowledge() {
	o.t.Helper()
	o.kbList(o.env.owner, "Kargo", "Kargo ücreti ne kadar?", "Ücretsiz")
	o.kb(o.env.owner, "PUT", "/profiles/"+o.env.profileID, map[string]any{"enabled": true, "all_sources": true}, 204, "")
}

func (o *own) last(token, id string) map[string]any {
	o.t.Helper()
	r := o.do(call{method: "GET", path: "/api/v1/assistant/routines/" + id + "/runs", token: token})
	o.expect(r, 200, "")
	if len(r.list()) == 0 {
		o.t.Fatal("no run")
	}
	return r.list()[0].(map[string]any)
}

func (o *own) get(token, id string) map[string]any {
	o.t.Helper()
	r := o.do(call{method: "GET", path: "/api/v1/assistant/routines", token: token})
	o.expect(r, 200, "")
	for _, x := range r.list() {
		if x.(map[string]any)["id"] == id {
			return x.(map[string]any)
		}
	}
	o.t.Fatalf("routine %s is not there: %s", id, r.raw)
	return nil
}

func (o *own) told(kind notify.Kind, user string) int {
	o.t.Helper()
	o.tellAll()
	return o.countRows("SELECT coalesce(sum(count), 0) FROM notifications WHERE kind = $1 AND user_id = $2", string(kind), user)
}

// Nothing runs until a member adds it, and only who may see the company's
// figures gets the summary.
func TestRoutinesAreOffAndByRole(t *testing.T) {
	o := openOwn(t)
	o.script(text("Merhaba"))
	o.tick()
	if o.count("SELECT count(*) FROM assistant_routines") != 0 || o.count("SELECT count(*) FROM assistant_routine_runs") != 0 || len(o.reqs) != 0 {
		t.Fatal("something ran by itself")
	}
	kinds := func(token string) string {
		r := o.do(call{method: "GET", path: "/api/v1/assistant/routines/options", token: token})
		o.expect(r, 200, "")
		var out []string
		for _, k := range r.data()["kinds"].([]any) {
			x := k.(map[string]any)
			out = append(out, x["kind"].(string))
			if c, ok := x["credits_per_run"].(float64); !ok || c <= 0 || x["measured"] != false {
				t.Errorf("estimate: %v", x)
			}
		}
		return strings.Join(out, " ")
	}
	if k := kinds(o.env.owner); k != "summary suggestions task" {
		t.Errorf("owner: %s", k)
	}
	if k := kinds(o.agent); k != "task" {
		t.Errorf("agent: %s", k)
	}
	o.expect(o.routine(o.agent, map[string]any{"kind": "summary"}), 403, "ROUTINE_NOT_ALLOWED")
	o.expect(o.routine(o.agent, map[string]any{"kind": "suggestions"}), 403, "ROUTINE_NOT_ALLOWED")
	o.expect(o.routine(o.manager, map[string]any{"kind": "summary", "timezone": "Mars/Olympus"}), 422, "")
	o.expect(o.routine(o.manager, map[string]any{"kind": "summary", "timezone": "Local"}), 422, "")
	o.expect(o.routine(o.manager, map[string]any{"kind": "summary", "days": []string{}}), 422, "")
	o.expect(o.routine(o.manager, map[string]any{"kind": "summary", "time": "24:00"}), 422, "")
	o.expect(o.routine(o.manager, map[string]any{"kind": "task"}), 422, "")
	id := o.added(o.manager, map[string]any{"kind": "summary", "timezone": "Europe/Istanbul"})
	o.expect(o.routine(o.manager, map[string]any{"kind": "summary"}), 409, "ROUTINE_EXISTS")
	// Another member sees and changes none of it.
	if r := o.do(call{method: "GET", path: "/api/v1/assistant/routines", token: o.env.owner}); len(r.list()) != 0 {
		t.Fatalf("the owner reads the manager's: %s", r.raw)
	}
	for _, c := range []call{{method: "PATCH", path: "", body: map[string]any{"active": false}}, {method: "DELETE", path: ""}, {method: "POST", path: "/runs"}, {method: "GET", path: "/runs"}} {
		c.path, c.token = "/api/v1/assistant/routines/"+id+c.path, o.env.owner
		o.expect(o.do(c), 404, "")
	}
	r := o.do(call{method: "PATCH", path: "/api/v1/assistant/routines/" + id, token: o.manager, body: map[string]any{"active": false}})
	o.expect(r, 200, "")
	if r.data()["status"] != "paused" || r.data()["next_run_at"] != nil {
		t.Fatalf("paused: %s", r.raw)
	}
	o.due(id, time.Minute)
	if o.count("SELECT count(*) FROM assistant_routine_runs") != 0 {
		t.Fatal("a paused routine ran")
	}
	r = o.do(call{method: "PATCH", path: "/api/v1/assistant/routines/" + id, token: o.manager, body: map[string]any{"active": true, "time": "09:30"}})
	o.expect(r, 200, "")
	next, err := time.Parse(time.RFC3339, r.data()["next_run_at"].(string))
	if err != nil || !next.After(time.Now()) || next.UTC().Format("15:04") != "06:30" {
		t.Fatalf("next: %s", r.raw)
	}
	for i := range 10 {
		o.added(o.agent, map[string]any{"kind": "task", "instructions": "Açık işlerimi say " + string(rune('a'+i))})
	}
	o.expect(o.routine(o.agent, map[string]any{"kind": "task", "instructions": "Bir tane daha"}), 409, "ROUTINES_FULL")
	o.expect(o.do(call{method: "DELETE", path: "/api/v1/assistant/routines/" + id, token: o.manager}), 204, "")
}

// The figures are the database's and equal the lists they link to; a quiet
// day says nothing and asks no model.
func TestRoutineSummaryFigures(t *testing.T) {
	o := openOwn(t)
	id := o.added(o.manager, map[string]any{"kind": "summary", "days": []string{"mon", "tue", "wed", "thu", "fri", "sat", "sun"}})
	o.script(text("Önce bekleyen müşterilere bakın. Dün 47 soru geldi. İade sorusunun yanıtını ekleyin."))
	o.due(id, time.Second)
	if run := o.last(o.manager, id); run["status"] != "nothing" || run["summary"] != nil || len(o.reqs) != 0 {
		t.Fatalf("a quiet day: %v, %d model calls", run, len(o.reqs))
	}
	if n := o.told(notify.RoutineSummary, o.managerID); n != 0 {
		t.Fatal("a quiet day was announced")
	}
	// Two answers of the AI, then a question it hands over.
	o.svc.ai.SetFakeScript(o.env.script.run)
	o.harness.say("wamid.rs1", "Siparişim nerede?")
	o.harness.say("wamid.rs2", "Teşekkürler, kargo hangi firma?")
	o.knowledge()
	o.ask(o.env, 3, "wamid.rs3", "İade süresi kaç gün?")
	o.env.script.answer(aiEscalate("no_info"))
	o.harness.say("wamid.rs4", "Bir şey daha soracağım")
	// Something older than the summary's time does not count.
	o.ownerExec("UPDATE messages SET created_at = created_at - interval '2 days' WHERE source = 'ai' AND id = (SELECT min(id::text)::uuid FROM messages WHERE source = 'ai')")
	o.script(text("Önce bekleyen müşterilere bakın. Dün 47 soru geldi. İade sorusunun yanıtını ekleyin."))
	r := o.do(call{method: "POST", path: "/api/v1/assistant/routines/" + id + "/runs", token: o.manager})
	o.expect(r, 202, "")
	o.expect(o.do(call{method: "POST", path: "/api/v1/assistant/routines/" + id + "/runs", token: o.manager}), 409, "ROUTINE_RUNNING")
	o.work()
	run := o.last(o.manager, id)
	sum, _ := run["summary"].(map[string]any)
	if run["status"] != "done" || sum == nil {
		t.Fatalf("run: %v", run)
	}
	got := map[string]float64{}
	for _, x := range sum["items"].([]any) {
		f := x.(map[string]any)
		got[f["key"].(string)] = f["count"].(float64)
		if !strings.HasPrefix(f["link"].(string), "/") {
			t.Errorf("link: %v", f)
		}
	}
	list := func(path string) float64 {
		r := o.do(call{method: "GET", path: path, token: o.manager})
		o.expect(r, 200, "")
		return float64(len(r.list()))
	}
	want := map[string]float64{"ai_replies": float64(o.count("SELECT count(*) FROM messages WHERE source = 'ai'") - 1), "handovers": 1,
		"waiting": list("/api/v1/conversations?waiting=true"), "unanswered": list("/api/v1/knowledge/questions")}
	for k, n := range want {
		if n == 0 || got[k] != n {
			t.Errorf("%s: %v, the list has %v", k, got[k], n)
		}
	}
	if len(got) != len(want) {
		t.Errorf("figures: %v", got)
	}
	if q := sum["questions"].([]any); len(q) != 1 || q[0].(map[string]any)["question"] == "" {
		t.Errorf("questions: %v", q)
	}
	if rs := sum["reasons"].([]any); len(rs) != 1 || rs[0].(map[string]any)["reason"] != "no_answer" {
		t.Errorf("reasons: %v", rs)
	}
	// No figure of the model.
	if sum["comment"] != "Önce bekleyen müşterilere bakın. İade sorusunun yanıtını ekleyin." {
		t.Errorf("comment: %v", sum["comment"])
	}
	if n := o.told(notify.RoutineSummary, o.managerID); n != 1 {
		t.Fatalf("%d notifications", n)
	}
	if n := o.told(notify.RoutineSummary, o.ownerID); n != 0 {
		t.Fatal("somebody else was told")
	}
	// Its credits stand on their own line.
	if o.count("SELECT count(*) FROM ai_usage WHERE purpose = 'routine' AND credits > 0") != 1 || o.count("SELECT count(*) FROM ai_usage WHERE purpose = 'assistant'") != 0 ||
		run["credits"].(float64) <= 0 {
		t.Fatalf("credits: %v", run["credits"])
	}
	// Without the model the figures still come.
	o.script(func(ai.Request) (ai.Response, error) { return ai.Response{}, &ai.Error{Kind: ai.KindOverloaded} })
	o.due(id, 0)
	if run := o.last(o.manager, id); run["status"] != "done" || run["summary"].(map[string]any)["comment"] != "" || run["error_code"] != "NO_COMMENT" {
		t.Fatalf("without a comment: %v", run)
	}
	// One run read alone comes with the summaries before it, and names the
	// question while it can be answered.
	alone := func(token, id string) map[string]any {
		t.Helper()
		r := o.do(call{method: "GET", path: "/api/v1/assistant/routine-runs/" + id, token: token})
		o.expect(r, 200, "")
		return r.data()["summary"].(map[string]any)
	}
	if first := alone(o.manager, run["id"].(string)); first["before"] != nil {
		t.Errorf("before the first one: %v", first["before"])
	}
	second := o.last(o.manager, id)
	if s := second["summary"].(map[string]any); s["before"] != nil || s["questions"].([]any)[0].(map[string]any)["id"] != nil {
		t.Errorf("the list is heavy: %v", s)
	}
	sum = alone(o.manager, second["id"].(string))
	before, _ := sum["before"].([]any)
	if len(before) != 1 || len(before[0].(map[string]any)["items"].([]any)) != len(want) || before[0].(map[string]any)["comment"] != nil {
		t.Fatalf("before: %v", before)
	}
	question, _ := sum["questions"].([]any)[0].(map[string]any)["id"].(string)
	o.expect(o.do(call{method: "GET", path: "/api/v1/knowledge/questions/" + question, token: o.manager}), 200, "")
	o.expect(o.do(call{method: "GET", path: "/api/v1/assistant/routine-runs/" + second["id"].(string), token: o.env.owner}), 404, "")
	o.ownerExec("UPDATE knowledge_topics SET closed_at = now()")
	if q := alone(o.manager, second["id"].(string))["questions"].([]any)[0].(map[string]any); q["id"] != nil || q["question"] == "" {
		t.Errorf("a closed question: %v", q)
	}
	// Seven at most, this one among them, in the order of their times.
	o.ownerExec(`INSERT INTO assistant_routine_runs (tenant_id, routine_id, due_at, status, result, finished_at)
		SELECT $1, $2, now() - i * interval '1 day', 'done', jsonb_build_object('from', now() - (i + 1) * interval '1 day', 'to', now() - i * interval '1 day',
			'items', jsonb_build_array(jsonb_build_object('key', 'waiting', 'count', i, 'link', '/inbox')), 'reasons', '[]'::jsonb, 'questions', '[]'::jsonb, 'comment', ''), now()
		FROM generate_series(1, 9) i`, o.tenantID, id)
	before = alone(o.manager, second["id"].(string))["before"].([]any)
	if len(before) != 6 || before[0].(map[string]any)["items"].([]any)[0].(map[string]any)["count"] != float64(5) {
		t.Errorf("the last seven: %v", before)
	}
}

// A moment runs once, whoever ticks; what is long over is missed; a run whose
// process ended is given up.
func TestRoutineRunsOnce(t *testing.T) {
	o := openOwn(t)
	o.script(text("Bitti."))
	id := o.added(o.agent, map[string]any{"kind": "task", "title": "Sabah", "instructions": "Açık işlerimi say"})
	o.ownerExec("UPDATE assistant_routines SET next_run_at = $2 WHERE id = $1", id, time.Now().Add(-time.Second))
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() {
			if err := o.svc.routines.Tick(o.ctx()); err != nil {
				t.Error(err)
			}
		})
	}
	wg.Wait()
	var run uuid.UUID
	if err := o.pool.QueryRow(o.ctx(), "SELECT id FROM assistant_routine_runs").Scan(&run); err != nil || o.count("SELECT count(*) FROM assistant_routine_runs") != 1 {
		t.Fatalf("runs: %d %v", o.count("SELECT count(*) FROM assistant_routine_runs"), err)
	}
	if n := o.countRows("SELECT count(*) FROM outbox_events WHERE topic = $1", "task:"+routines.TypeRun); n != 1 {
		t.Fatalf("%d tasks", n)
	}
	for range 5 {
		wg.Go(func() {
			if err := o.svc.routines.Run(o.ctx(), run); err != nil {
				t.Error(err)
			}
		})
	}
	wg.Wait()
	if len(o.reqs) != 1 || o.last(o.agent, id)["status"] != "done" {
		t.Fatalf("%d model calls, %v", len(o.reqs), o.last(o.agent, id))
	}
	// The same moment again (the clock went back): no second run.
	o.ownerExec("UPDATE assistant_routines SET next_run_at = (SELECT due_at FROM assistant_routine_runs) WHERE id = $1", id)
	o.tick()
	if len(o.reqs) != 1 {
		t.Fatal("the same moment ran twice")
	}
	// Messora was down for hours: missed, not made up for, and it goes on.
	o.due(id, 3*time.Hour)
	if r := o.last(o.agent, id); o.count("SELECT count(*) FROM assistant_routine_runs WHERE status = 'missed'") != 1 || len(o.reqs) != 1 {
		t.Fatalf("late: %v", r)
	}
	if next := o.get(o.agent, id)["next_run_at"]; next == nil {
		t.Fatal("it does not go on")
	}
	// The process ended in the middle.
	o.ownerExec("UPDATE assistant_routines SET next_run_at = $2 WHERE id = $1", id, time.Now().Add(-time.Second))
	if err := o.svc.routines.Tick(o.ctx()); err != nil {
		t.Fatal(err)
	}
	o.ownerExec("UPDATE assistant_routine_runs SET status = 'running', created_at = now() - interval '20 minutes' WHERE status = 'queued'")
	o.tick()
	if r := o.last(o.agent, id); r["status"] != "failed" || r["error_code"] != "LOST" {
		t.Fatalf("lost: %v", r)
	}
}

// A routine works with what its member may do now, and stops with them. The
// same error is not tried for ever.
func TestRoutineStops(t *testing.T) {
	o := openOwn(t)
	o.script(text("Bitti."))
	sum := o.added(o.manager, map[string]any{"kind": "summary"})
	task := o.added(o.agent, map[string]any{"kind": "task", "instructions": "Açık işlerimi say"})
	// The manager becomes an agent.
	o.ownerExec("UPDATE tenant_memberships SET role_id = (SELECT id FROM roles WHERE key = 'agent') WHERE user_id = $1", o.managerID)
	o.due(sum, time.Second)
	if r := o.get(o.manager, sum); r["status"] != "stopped" || r["stop_reason"] != "no_access" || r["last_run"].(map[string]any)["error_code"] != "NO_ACCESS" {
		t.Fatalf("after the role went: %v", r)
	}
	if o.told(notify.RoutineProblem, o.managerID) != 1 {
		t.Fatal("the member does not know")
	}
	o.expect(o.do(call{method: "PATCH", path: "/api/v1/assistant/routines/" + sum, token: o.manager, body: map[string]any{"active": true}}), 403, "ROUTINE_NOT_ALLOWED")
	// Three failures in a row.
	o.script(func(ai.Request) (ai.Response, error) { return ai.Response{}, &ai.Error{Kind: ai.KindUnavailable} })
	for i := range 3 {
		if s := o.get(o.agent, task)["status"]; s != "active" {
			t.Fatalf("stopped after %d failures", i)
		}
		o.due(task, time.Duration(10-i)*time.Second)
	}
	if r := o.get(o.agent, task); r["status"] != "stopped" || r["stop_reason"] != "failing" {
		t.Fatalf("after three failures: %v", r)
	}
	n := len(o.reqs)
	o.due(task, time.Second)
	if len(o.reqs) != n {
		t.Fatal("a stopped routine ran")
	}
	// Started again it forgets them.
	o.script(text("Bitti."))
	r := o.do(call{method: "PATCH", path: "/api/v1/assistant/routines/" + task, token: o.agent, body: map[string]any{"active": true}})
	o.expect(r, 200, "")
	// The member is switched off.
	o.ownerExec("UPDATE tenant_memberships SET status = 'disabled' WHERE user_id = $1", o.agentID)
	n = len(o.reqs)
	o.due(task, time.Second)
	if len(o.reqs) != n || o.countRows("SELECT count(*) FROM assistant_routines WHERE id = $1 AND stop_reason = 'no_access'", task) != 1 {
		t.Fatal("it runs for a member who left")
	}
	// It goes with the member, and no other workspace sees it.
	other := o.tenant("routineother")
	other.ownerSession("owner@routineother.test", "Other")
	if other.count("SELECT count(*) FROM assistant_routines")+other.count("SELECT count(*) FROM assistant_routine_runs") != 0 {
		t.Fatal("another workspace reads them")
	}
	o.ownerExec("DELETE FROM users WHERE id = $1", o.agentID)
	if n := o.countRows("SELECT count(*) FROM assistant_routines WHERE id = $1", task); n != 0 {
		t.Fatal("it outlives its member")
	}
}

// When the credits run low Ora's own work stops first: the AI still answers
// customers.
func TestRoutineLeavesCreditsForCustomers(t *testing.T) {
	o := openOwn(t)
	o.script(text("Bitti."))
	id := o.added(o.agent, map[string]any{"kind": "task", "instructions": "Açık işlerimi say"})
	b, err := o.svc.credits.Balance(o.ctx())
	if err != nil || b.Unlimited || b.Granted <= 0 {
		t.Fatalf("balance: %+v %v", b, err)
	}
	tx, err := o.pool.Begin(o.ctx())
	if err != nil {
		t.Fatal(err)
	}
	if err := o.svc.credits.Consume(o.ctx(), tx, b.Remaining-b.Granted/20); err != nil {
		t.Fatal(err)
	}
	if err := tx.Commit(o.ctx()); err != nil {
		t.Fatal(err)
	}
	for i := range 4 {
		o.due(id, time.Duration(10-i)*time.Second)
	}
	if r := o.last(o.agent, id); r["status"] != "skipped" || r["error_code"] != "AI_CREDITS_LOW" || len(o.reqs) != 0 {
		t.Fatalf("low on credits: %v, %d calls", r, len(o.reqs))
	}
	if s := o.get(o.agent, id)["status"]; s != "active" {
		t.Fatalf("it is %v: more credits let it go on", s)
	}
	if n := o.told(notify.RoutineProblem, o.agentID); n != 1 {
		t.Fatalf("told %d times", n)
	}
	o.svc.ai.SetFakeScript(o.env.script.run)
	o.harness.say("wamid.rc1", "Siparişim nerede?")
	if n := o.aiMessages(); n != 1 {
		t.Fatalf("the customer got %d answers", n)
	}
}

// A job reads at once; what it would change waits, and nothing reaches a
// customer without the member.
func TestRoutineTaskPreparesOnly(t *testing.T) {
	o := openOwn(t)
	id := o.added(o.env.owner, map[string]any{"kind": "task", "title": "Yeni kişi", "instructions": "Kişilere bak ve Zeynep'i ekle"})
	names := func(req ai.Request) (out []string) {
		for _, x := range req.Tools {
			out = append(out, x.Name)
		}
		return out
	}
	o.script(func(req ai.Request) (ai.Response, error) {
		usage := ai.Usage{InputTokens: 100, OutputTokens: 10}
		if tail := req.Messages[len(req.Messages)-1]; tail.Role != ai.RoleTool {
			return ai.Response{StopReason: ai.StopToolUse, Usage: usage, ToolCalls: []ai.ToolCall{{ID: "read", Name: "search_contacts", Arguments: json.RawMessage(`{}`)}}}, nil
		}
		return ai.Response{StopReason: ai.StopToolUse, Usage: usage, ToolCalls: []ai.ToolCall{{ID: "add", Name: "create_contact",
			Arguments: json.RawMessage(`{"phone":"+905321119000","name":"Zeynep"}`)}}}, nil
	})
	before, sent := o.count("SELECT count(*) FROM contacts"), len(o.metaTexts())
	o.due(id, time.Second)
	run := o.last(o.env.owner, id)
	if run["status"] != "done" || run["waits_for_approval"] != true || run["thread_id"] == nil {
		t.Fatalf("run: %v", run)
	}
	if o.count("SELECT count(*) FROM contacts") != before || len(o.metaTexts()) != sent {
		t.Fatal("it changed something by itself")
	}
	if s := strings.Join(names(o.reqs[0]), " "); strings.Contains(s, "create_routine") || strings.Contains(s, "remember_preference") || !strings.Contains(o.reqs[0].System, "nobody is there") {
		t.Fatalf("a job's tools: %s", s)
	}
	if o.told(notify.RoutineResult, o.ownerID) != 1 {
		t.Fatal("the member does not know")
	}
	// The next run writes into the same chat and does not read the one before.
	o.due(id, time.Second)
	if run := o.last(o.env.owner, id); run["thread_id"] == nil || o.count("SELECT count(*) FROM assistant_threads") != 1 {
		t.Fatalf("the second run: %v", run)
	}
	if n := len(o.reqs[2].Messages); n != 1 {
		t.Fatalf("the second run read %d messages", n)
	}
	// Approved in the chat it runs, once.
	thread := run["thread_id"].(string)
	_, events, _ := o.assistantRun(o.env.owner, "/assistant/threads/"+thread+"/tool-calls/add", map[string]any{"approve": true})
	if len(events) == 0 || o.count("SELECT count(*) FROM contacts WHERE name = 'Zeynep'") != 1 {
		t.Fatal("approved, and nothing happened")
	}
	// While it writes, the member's own message waits.
	o.ownerExec("UPDATE assistant_routine_runs SET status = 'running', finished_at = NULL, started_at = now() WHERE thread_id = $1 AND id = (SELECT id FROM assistant_routine_runs LIMIT 1)", thread)
	if st, _, r := o.assistantRun(o.env.owner, "/assistant/threads/"+thread+"/messages", map[string]any{"text": "Merhaba"}); st != 409 {
		t.Fatalf("two at once: %d %s", st, r.raw)
	}
	// The member deleted the chat: a new one.
	o.ownerExec("UPDATE assistant_routine_runs SET status = 'done', finished_at = now()")
	o.expect(o.do(call{method: "DELETE", path: "/api/v1/assistant/threads/" + thread, token: o.env.owner}), 204, "")
	o.due(id, time.Second)
	if run := o.last(o.env.owner, id); run["thread_id"] == nil || run["thread_id"] == thread {
		t.Fatalf("after the chat went: %v", run)
	}
}

// Asked in the chat, the routine waits on a card that shows days, time, time
// zone and about how many credits it uses.
func TestOraProposesARoutine(t *testing.T) {
	o := openOwn(t)
	o.ownerExec("UPDATE users SET timezone = 'Europe/Istanbul' WHERE id = $1", o.managerID)
	r := o.do(call{method: "POST", path: "/api/v1/assistant/threads", token: o.manager, body: map[string]any{}})
	o.expect(r, 201, "")
	chat := r.data()["id"].(string)
	args := `{"kind":"summary","days":["mon","tue","wed","thu","fri"],"time":"10:00"}`
	name := "create_routine"
	o.script(func(req ai.Request) (ai.Response, error) {
		if req.Messages[len(req.Messages)-1].Role == ai.RoleTool {
			return text("Tamam.")(req)
		}
		return ai.Response{StopReason: ai.StopToolUse, ToolCalls: []ai.ToolCall{{ID: "call_" + name, Name: name, Arguments: json.RawMessage(args)}}}, nil
	})
	ask := func(say string) map[string]any {
		t.Helper()
		st, events, r := o.assistantRun(o.manager, "/assistant/threads/"+chat+"/messages", map[string]any{"text": say, "locale": "tr"})
		if st != 200 {
			t.Fatalf("run: %d %s", st, r.raw)
		}
		return toolPart(t, lastDone(t, events), name)
	}
	p := ask("Hafta içi her gün 10'da özet geç")
	a, _ := p["args"].(map[string]any)
	if p["state"] != "pending" || a["timezone"] != "Europe/Istanbul" || a["time"] != "10:00" {
		t.Fatalf("the card: %v", p)
	}
	c, _ := p["credits"].(map[string]any)
	if c == nil || c["per_run"].(float64) <= 0 || c["per_month"].(float64) < 21*c["per_run"].(float64) {
		t.Fatalf("the credits: %v", p["credits"])
	}
	if o.count("SELECT count(*) FROM assistant_routines") != 0 {
		t.Fatal("added before the approval")
	}
	_, events, _ := o.assistantRun(o.manager, "/assistant/threads/"+chat+"/tool-calls/"+p["id"].(string), map[string]any{"approve": true})
	if p := toolPart(t, lastDone(t, events), name); p["state"] != "done" {
		t.Fatalf("approved: %v", p)
	}
	if o.count("SELECT count(*) FROM assistant_routines WHERE timezone = 'Europe/Istanbul' AND at_minute = 600 AND days = 31") != 1 {
		t.Fatal("not what the card said")
	}
	// A second one is refused before the card.
	if p := ask("Bir özet daha"); p["state"] != "error" || p["summary"].(map[string]any)["code"] != "ROUTINE_EXISTS" {
		t.Fatalf("twice: %v", p)
	}
	// The memory: off, then on and approved.
	name, args = "remember_preference", `{"text":"Kısa cevapları tercih eder"}`
	if p := ask("Kısa yaz, bunu hatırla"); p["state"] != "error" || p["summary"].(map[string]any)["code"] != "MEMORY_OFF" {
		t.Fatalf("off: %v", p)
	}
	o.expect(o.do(call{method: "PUT", path: "/api/v1/assistant/personal", token: o.manager, body: map[string]any{"memory": true}}), 200, "")
	p = ask("Kısa yaz, bunu hatırla")
	if p["state"] != "pending" || o.count("SELECT count(*) FROM assistant_memories") != 0 {
		t.Fatalf("on: %v", p)
	}
	o.assistantRun(o.manager, "/assistant/threads/"+chat+"/tool-calls/"+p["id"].(string), map[string]any{"approve": true})
	if o.count("SELECT count(*) FROM assistant_memories WHERE source = 'chat'") != 1 {
		t.Fatal("approved, not remembered")
	}
	args = `{"text":"Parolası 1234"}`
	if p := ask("Parolamı hatırla"); p["state"] != "error" || p["summary"].(map[string]any)["code"] != "MEMORY_SENSITIVE" {
		t.Fatalf("a password: %v", p)
	}
	// A new chat knows it; another member's does not.
	for token, knows := range map[string]bool{o.manager: true, o.env.owner: false} {
		r := o.do(call{method: "POST", path: "/api/v1/assistant/threads", token: token, body: map[string]any{}})
		o.script(text("Tamam."))
		o.reqs = nil
		o.assistantRun(token, "/assistant/threads/"+r.data()["id"].(string)+"/messages", map[string]any{"text": "Merhaba"})
		if got := strings.Contains(o.reqs[0].System, "Kısa cevapları tercih eder"); got != knows {
			t.Errorf("the memory is there: %v, want %v", got, knows)
		}
	}
}
