package departments

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
	"github.com/furkanmeclis/messora-app-go/internal/platform/safehttp"
)

// The panel (Departments › own system) and the help article show a request,
// an answer and sample services. testdata/samples holds exactly those texts
// (apps/web/src/lib/classifier-samples.test.ts writes them and fails when
// they are stale); these tests hold them against the real code.

const (
	sampleAPI     = "https://acme.messora.tech/api/v1"
	sampleSecret  = "mcls_sample"
	sampleHook    = "whsec_sample"
	sampleAPIKey  = "msk_live_sample"
	sampleReturns = "I want to return order 10482"
	sampleShipped = "Where is my order 10517?"
)

var sampleDepts = []db.Department{{ID: supportID, Code: "support", Name: "Support"}, {ID: salesID, Code: "returns", Name: "Returns"}}

func sample(t *testing.T, name string) string {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("testdata", "samples", filepath.FromSlash(name)))
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

// strict decodes raw into v and fails on a field v does not have.
func strict(t *testing.T, raw []byte, v any) {
	t.Helper()
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		t.Fatalf("%v in %s", err, raw)
	}
}

// The examples have the fields the real types write: none missing, none
// invented, in the same order.
func TestSampleExamplesMatchTypes(t *testing.T) {
	same := func(name string, v any) {
		t.Helper()
		raw := sample(t, name)
		strict(t, []byte(raw), v)
		var got, want bytes.Buffer
		enc := json.NewEncoder(&got)
		enc.SetEscapeHTML(false)
		if err := enc.Encode(v); err != nil {
			t.Fatal(err)
		}
		if err := json.Compact(&want, []byte(raw)); err != nil {
			t.Fatal(err)
		}
		if strings.TrimSpace(got.String()) != want.String() {
			t.Errorf("%s\n shown %s\n real  %s", name, want.String(), got.String())
		}
	}
	var full, minimal ClassifierRequest
	same("request.json", &full)
	same("request-minimal.json", &minimal)
	if full.Contact.Phone == nil || minimal.Contact.Phone != nil {
		t.Error("the phone follows send_phone")
	}
	var data RoutingRequested
	env := webhooks.Envelope{Data: &data}
	same("event.json", &env)
	if env.Type != webhooks.TypeConversationRoutingRequested || env.Version != 1 || !data.AnswerBefore.Equal(env.CreatedAt.Add(time.Minute)) {
		t.Errorf("event %+v", env)
	}
	var answer ClassifierAnswer
	same("answer.json", &answer)
	if _, outcome, err := ParseAnswer([]byte(sample(t, "answer.json")), sampleDepts, members); outcome != OutcomeOK {
		t.Errorf("answer: %s %v", outcome, err)
	}
}

// The limits the page names.
func TestSampleLimits(t *testing.T) {
	var l struct {
		Messages, PreviousDepartments, ResponseKB, NoteCharacters      int
		BreakerFailures, BreakerMinutes, OverlapHours, ReplyCapSeconds int
	}
	strict(t, []byte(sample(t, "limits.json")), &l)
	if l.Messages != routingMessages || l.PreviousDepartments != 10 || l.ResponseKB<<10 != maxAnswerBytes ||
		l.BreakerFailures != BreakerThreshold || time.Duration(l.BreakerMinutes)*time.Minute != BreakerOpen ||
		time.Duration(l.OverlapHours)*time.Hour != SecretOverlap || time.Duration(l.ReplyCapSeconds)*time.Second != RoutingReplyCap {
		t.Fatalf("limits %+v", l)
	}
	answer, _ := json.Marshal(ClassifierAnswer{Department: "returns", Note: strings.Repeat("ş", l.NoteCharacters+1)})
	if d, _, err := ParseAnswer(answer, sampleDepts, members); err != nil || len([]rune(d.Note)) != l.NoteCharacters {
		t.Fatalf("note of %d characters, %v", len([]rune(d.Note)), err)
	}
}

// needs skips the test without a program; CI has them all.
func needs(t *testing.T, programs ...string) {
	t.Helper()
	for _, p := range programs {
		if _, err := exec.LookPath(p); err != nil {
			if os.Getenv("CI") != "" {
				t.Fatalf("%s is needed to run the sample: %v", p, err)
			}
			t.Skipf("%s is not installed", p)
		}
	}
}

// samplePort is the last port given to a sample service. They come from below
// the range the system hands out by itself (Linux from 32768, macOS from
// 49152): a port from there could go to another test's server between
// choosing it and the service listening on it.
var samplePort atomic.Int64

func init() { samplePort.Store(int64(20000 + os.Getpid()%10000)) }

// sampleAddr returns a free address no other test is given.
func sampleAddr(t *testing.T) string {
	t.Helper()
	var err error
	for range 50 {
		addr := net.JoinHostPort("127.0.0.1", strconv.Itoa(int(samplePort.Add(1))))
		var l net.Listener
		if l, err = net.Listen("tcp", addr); err == nil {
			_ = l.Close()
			return addr
		}
	}
	t.Fatalf("no free port for a sample service: %v", err)
	return ""
}

// startSample runs a sample service and returns its address.
func startSample(t *testing.T, mode, file, api string) string {
	t.Helper()
	program := map[string]string{".mjs": "node", ".php": "php", ".py": "python3", ".go": "go"}[filepath.Ext(file)]
	needs(t, program)
	dir := t.TempDir()
	src := strings.ReplaceAll(sample(t, mode+"/"+file), sampleAPI, api)
	if err := os.WriteFile(filepath.Join(dir, file), []byte(src), 0o600); err != nil {
		t.Fatal(err)
	}
	addr := sampleAddr(t)
	_, port, _ := net.SplitHostPort(addr)

	args := []string{file}
	switch program {
	case "php":
		args = []string{"-S", addr, file}
	case "go":
		bin := filepath.Join(dir, "service")
		build := exec.CommandContext(t.Context(), "go", "build", "-o", bin, file)
		build.Dir = dir
		if out, err := build.CombinedOutput(); err != nil {
			t.Fatalf("go build: %v\n%s", err, out)
		}
		program, args = bin, nil
	}
	cmd := exec.CommandContext(t.Context(), program, args...)
	cmd.Dir = dir
	cmd.Env = append(os.Environ(), "PORT="+port, "MESSORA_SECRET="+sampleSecret, "MESSORA_WEBHOOK_SECRET="+sampleHook, "MESSORA_API_KEY="+sampleAPIKey)
	var out bytes.Buffer
	cmd.Stdout, cmd.Stderr = &out, &out
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_ = cmd.Process.Kill()
		_ = cmd.Wait()
		if t.Failed() {
			t.Logf("%s wrote:\n%s", file, out.String())
		}
	})
	// Ready once it answers a request. A connection alone proves nothing: a
	// program another test starts at this moment holds sampleAddr's listener
	// until its exec, and accepts for a service that is not there yet.
	client := &http.Client{Timeout: time.Second}
	defer client.CloseIdleConnections()
	for deadline := time.Now().Add(20 * time.Second); ; time.Sleep(50 * time.Millisecond) {
		req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, "http://"+addr+"/messora/route", strings.NewReader("{}"))
		if err != nil {
			t.Fatal(err)
		}
		res, err := client.Do(req)
		if err == nil {
			_ = res.Body.Close()
			return req.URL.String()
		}
		if time.Now().After(deadline) {
			t.Fatalf("%s does not listen: %v", file, err)
		}
	}
}

// sampleRequest is the real request of a customer writing text.
func sampleRequest(text string) ClassifierRequest {
	phone := "+905550000000"
	return buildRequest(RouteInput{Contact: db.Contact{ID: uuid.New(), Name: "Ayşe", PhoneE164: &phone, Attributes: []byte(`{}`)},
		Conversation: db.Conversation{ID: outsider}, Departments: sampleDepts,
		Messages: []db.RoutingMessagesRow{{ID: uuid.New(), Type: "text", Body: "Merhaba 👋"}, {ID: uuid.New(), Type: "text", Body: text}}},
		"+90 850 000 00 00", true, nil, nil, nil)
}

// askSample sends the request as direct mode and the panel's test do.
func askSample(t *testing.T, url, text, secret string, prev []string, now func() time.Time) (string, callResult) {
	t.Helper()
	body, err := json.Marshal(sampleRequest(text))
	if err != nil {
		t.Fatal(err)
	}
	c := &Classifier{client: safehttp.New(safehttp.Options{AllowHTTP: true, AllowPrivate: true, MaxResponseBytes: maxAnswerBytes}), now: now}
	res := c.post(t.Context(), url, 10*time.Second, secret, prev, body)
	if res.outcome != OutcomeOK {
		return "", res
	}
	d, outcome, err := ParseAnswer(res.body, sampleDepts, members)
	if outcome != OutcomeOK {
		t.Fatalf("answer %s: %s %v", res.body, outcome, err)
	}
	return d.Detail["answer"].(string), res
}

// checkSample asks a running service what direct mode and the test ask.
func checkSample(t *testing.T, url string) {
	t.Helper()
	for text, want := range map[string]string{sampleReturns: "returns", sampleShipped: "support", "no order": "support"} {
		if got, res := askSample(t, url, text, sampleSecret, nil, time.Now); got != want {
			t.Errorf("%q: %q, want %q (%s %s)", text, got, want, res.outcome, res.body)
		}
	}
	// During a rotation's overlap either secret verifies.
	for _, s := range [][2]string{{sampleSecret, "mcls_old"}, {"mcls_new", sampleSecret}} {
		if got, res := askSample(t, url, sampleReturns, s[0], []string{s[1]}, time.Now); got != "returns" {
			t.Errorf("rotation %v: %s", s, res.outcome)
		}
	}
	refused := func(name, secret string, now func() time.Time) {
		t.Helper()
		if _, res := askSample(t, url, sampleReturns, secret, nil, now); res.status == nil || *res.status != http.StatusUnauthorized {
			t.Errorf("%s: %s %v, want 401", name, res.outcome, res.status)
		}
	}
	refused("another secret", "mcls_other", time.Now)
	refused("a replay", sampleSecret, func() time.Time { return time.Now().Add(-6 * time.Minute) })
}

var sampleFiles = []string{"route.mjs", "route.php", "route.py", "route.go"}

func TestSampleServicesDirect(t *testing.T) {
	for _, file := range sampleFiles {
		t.Run(file, func(t *testing.T) {
			t.Parallel()
			checkSample(t, startSample(t, "direct", file, sampleAPI))
		})
	}
}

// routeCalls is the API the webhook samples answer through.
func routeCalls(t *testing.T) (string, <-chan ClassifierAnswer) {
	calls := make(chan ClassifierAnswer, 10)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		var a ClassifierAnswer
		dec := json.NewDecoder(bytes.NewReader(body))
		dec.DisallowUnknownFields() // as httpx.Decode does
		id, route := strings.CutSuffix(strings.TrimPrefix(r.URL.Path, "/api/v1/conversations/"), "/route")
		if err := dec.Decode(&a); err != nil || r.Method != http.MethodPost || !route || uuid.Validate(id) != nil || r.Header.Get("Authorization") != "Bearer "+sampleAPIKey ||
			r.Header.Get("Content-Type") != "application/json" {
			t.Errorf("call %s %s %v: %s %v", r.Method, r.URL, r.Header, body, err)
		}
		_, _ = w.Write([]byte(`{}`))
		calls <- a
	}))
	t.Cleanup(srv.Close)
	return srv.URL + "/api/v1", calls
}

func TestSampleServicesWebhook(t *testing.T) {
	for _, file := range sampleFiles {
		t.Run(file, func(t *testing.T) {
			t.Parallel()
			api, calls := routeCalls(t)
			url := startSample(t, "webhook", file, api)
			send := func(typ, secret string, data any) int {
				t.Helper()
				body, err := json.Marshal(webhooks.Envelope{ID: uuid.New(), Type: typ, Version: 1, CreatedAt: time.Now().UTC(), Data: data})
				if err != nil {
					t.Fatal(err)
				}
				req, _ := http.NewRequestWithContext(t.Context(), http.MethodPost, url, bytes.NewReader(body))
				req.Header.Set("Content-Type", "application/json")
				req.Header.Set(webhooks.HeaderSignature, webhooks.Sign(secret, time.Now(), body))
				res, err := http.DefaultClient.Do(req)
				if err != nil {
					t.Fatal(err)
				}
				defer func() { _ = res.Body.Close() }()
				return res.StatusCode
			}
			event := RoutingRequested{ClassifierRequest: sampleRequest(sampleReturns), AnswerBefore: time.Now().Add(time.Minute)}
			if code := send(webhooks.TypeConversationRoutingRequested, "whsec_other", event); code != http.StatusUnauthorized {
				t.Errorf("another secret: %d", code)
			}
			// "Send test event" on the webhooks page: accepted, not answered.
			if code := send(webhooks.TypeTest, sampleHook, map[string]string{"message": "test"}); code/100 != 2 {
				t.Errorf("webhook.test: %d", code)
			}
			if code := send(webhooks.TypeConversationRoutingRequested, sampleHook, event); code/100 != 2 {
				t.Errorf("event: %d", code)
			}
			select {
			case a := <-calls:
				if a.Department != "returns" {
					t.Errorf("answered %+v", a)
				}
			case <-time.After(10 * time.Second):
				t.Error("no answer through the API")
			}
			// The panel's test asks the same service directly.
			checkSample(t, url)
			if len(calls) != 0 {
				t.Error("answered something else through the API")
			}
		})
	}
}

func runShell(t *testing.T, script string) string {
	t.Helper()
	needs(t, "sh", "curl", "openssl")
	ctx, cancel := context.WithTimeout(t.Context(), 20*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, "sh", "-ec", script).CombinedOutput()
	if err != nil {
		t.Fatalf("%v\n%s", err, out)
	}
	return string(out)
}

// The curl lines: a signed request to the service, the answer to the API.
func TestSampleCurl(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		if !webhooks.Verify(sampleSecret, r.Header.Get(webhooks.HeaderSignature), body, 5*time.Minute, time.Now()) {
			t.Errorf("%q does not verify", r.Header.Get(webhooks.HeaderSignature))
		}
		var req ClassifierRequest
		strict(t, body, &req)
		_, _ = w.Write([]byte("reached"))
	}))
	defer srv.Close()
	script := strings.NewReplacer("https://erp.example.com", srv.URL, "mcls_…", sampleSecret).Replace(sample(t, "direct/request.sh"))
	if out := runShell(t, script); !strings.HasSuffix(out, "reached") {
		t.Errorf("curl wrote %s", out)
	}

	api, calls := routeCalls(t)
	runShell(t, strings.NewReplacer(sampleAPI, api, "msk_live_…", sampleAPIKey).Replace(sample(t, "webhook/answer.sh")))
	if a := <-calls; a.Department != "returns" || a.Assignee == "" || a.Note == "" {
		t.Errorf("answered %+v", a)
	}
}
