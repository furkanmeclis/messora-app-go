package whatsapp_test

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

func newClient(t *testing.T, m *whatsapptest.Server, timeout time.Duration) *whatsapp.Client {
	t.Helper()
	c, err := whatsapp.New(whatsapp.Options{BaseURL: m.URL, Timeout: timeout})
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func text(to string) whatsapp.Message {
	return whatsapp.Message{To: to, Type: "text", Text: &whatsapp.Text{Body: "hello"}, BizOpaqueCallbackData: "m:123"}
}

func TestSendSuccessCarriesCallbackData(t *testing.T) {
	m := whatsapptest.New()
	defer m.Close()
	c := newClient(t, m, 5*time.Second)
	res, err := c.SendMessage(context.Background(), "PN1", "tok", text("+905551112233"), 0)
	if err != nil || res.MessageID == "" || res.WaID != "905551112233" {
		t.Fatalf("send: %+v %v", res, err)
	}
	sent := m.Sent()
	if len(sent) != 1 || sent[0].Message.MessagingProduct != "whatsapp" || sent[0].Message.BizOpaqueCallbackData != "m:123" || sent[0].Token != "tok" {
		t.Fatalf("request not as expected: %+v", sent)
	}
}

func TestSendOutcomeClassification(t *testing.T) {
	cases := []struct {
		name    string
		b       whatsapptest.Behavior
		timeout time.Duration
		want    whatsapp.Outcome
		account bool
	}{
		{"throughput", whatsapptest.Behavior{ErrorCode: 130429, HTTPStatus: 429}, 5 * time.Second, whatsapp.Retryable, false},
		{"pair rate", whatsapptest.Behavior{ErrorCode: 131056}, 5 * time.Second, whatsapp.Retryable, false},
		{"unknown meta error", whatsapptest.Behavior{ErrorCode: 131000, HTTPStatus: 500}, 5 * time.Second, whatsapp.Retryable, false},
		{"outside window", whatsapptest.Behavior{ErrorCode: 131047}, 5 * time.Second, whatsapp.Permanent, false},
		{"invalid recipient", whatsapptest.Behavior{ErrorCode: 131026}, 5 * time.Second, whatsapp.Permanent, false},
		{"user id not allowed", whatsapptest.Behavior{ErrorCode: 131062}, 5 * time.Second, whatsapp.Permanent, false},
		{"template mismatch", whatsapptest.Behavior{ErrorCode: 132000}, 5 * time.Second, whatsapp.Permanent, false},
		{"expired token", whatsapptest.Behavior{ErrorCode: 190, HTTPStatus: 401}, 5 * time.Second, whatsapp.Permanent, true},
		{"timeout after sending", whatsapptest.Behavior{Delay: 2 * time.Second}, 300 * time.Millisecond, whatsapp.Ambiguous, false},
		{"connection dropped", whatsapptest.Behavior{DropConnection: true}, 5 * time.Second, whatsapp.Ambiguous, false},
		{"gateway 502 without body", whatsapptest.Behavior{BareStatus: 502}, 5 * time.Second, whatsapp.Ambiguous, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			m := whatsapptest.New()
			defer m.Close()
			m.Script(tc.b)
			_, err := newClient(t, m, tc.timeout).SendMessage(context.Background(), "PN1", "tok", text("+1555"), 1)
			se, ok := whatsapp.AsSendError(err)
			if !ok {
				t.Fatalf("want SendError, got %v", err)
			}
			if se.Outcome != tc.want || se.AccountProblem != tc.account {
				t.Fatalf("outcome=%s account=%v, want %s/%v (%v)", se.Outcome, se.AccountProblem, tc.want, tc.account, err)
			}
			if se.Outcome == whatsapp.Retryable && se.RetryAfter <= 0 {
				t.Fatal("retryable errors must suggest a delay")
			}
		})
	}
}

// A user id (BSUID) belongs in recipient. Meta answers one in "to" with a
// message id and drops the message; the fake refuses it, so a test sees it.
func TestFakeRefusesUserIDInTo(t *testing.T) {
	m := whatsapptest.New()
	defer m.Close()
	c := newClient(t, m, 5*time.Second)
	for _, id := range []string{"TR.u1x9", "+TR.u1x9", "US.ENT.11815799212886844830"} {
		if _, err := c.SendMessage(context.Background(), "PN1", "tok", text(id), 0); err == nil {
			t.Errorf("%s accepted in to", id)
		}
		msg := text("")
		msg.Recipient = strings.TrimPrefix(id, "+")
		if res, err := c.SendMessage(context.Background(), "PN1", "tok", msg, 0); err != nil || res.MessageID == "" {
			t.Errorf("%s refused in recipient: %v", msg.Recipient, err)
		}
	}
	if n := len(m.Sent()); n != 3 {
		t.Errorf("%d messages recorded, want the 3 with recipient", n)
	}
}

func TestConnectionRefusedIsSafeToRetry(t *testing.T) {
	m := whatsapptest.New()
	url := m.URL
	m.Close() // nothing listens: the request is never written
	c, _ := whatsapp.New(whatsapp.Options{BaseURL: url, Timeout: time.Second})
	_, err := c.SendMessage(context.Background(), "PN1", "tok", text("+1555"), 0)
	se, ok := whatsapp.AsSendError(err)
	if !ok || se.Outcome != whatsapp.Retryable {
		t.Fatalf("want retryable, got %v", err)
	}
}

func TestDryRunBlocksMeta(t *testing.T) {
	c, err := whatsapp.New(whatsapp.Options{DryRun: true})
	if err != nil {
		t.Fatal(err)
	}
	_, err = c.SendMessage(context.Background(), "PN1", "tok", text("+1555"), 0)
	if !errors.Is(err, whatsapp.ErrDryRun) {
		t.Fatalf("dry-run must refuse graph.facebook.com, got %v", err)
	}
	se, _ := whatsapp.AsSendError(err)
	if se.Outcome != whatsapp.Permanent {
		t.Fatal("a dry-run refusal must never be retried")
	}
}

func TestAccountTemplatesAndMedia(t *testing.T) {
	ctx := context.Background()
	m := whatsapptest.New()
	defer m.Close()
	m.AddPhoneNumber("WABA1", whatsapp.PhoneNumber{ID: "PN1", DisplayPhoneNumber: "+1 555-0100", VerifiedName: "Acme", QualityRating: "GREEN"})
	m.AddTemplate("WABA1", whatsapp.TemplateInfo{ID: "T1", Name: "welcome", Language: "en", Category: "UTILITY", Status: "APPROVED"})
	c := newClient(t, m, 5*time.Second)

	nums, err := c.ListPhoneNumbers(ctx, "WABA1", "tok")
	if err != nil || len(nums) != 1 || nums[0].VerifiedName != "Acme" {
		t.Fatalf("numbers: %+v %v", nums, err)
	}
	if err := c.RegisterPhoneNumber(ctx, "PN1", "tok", "123456"); err != nil {
		t.Fatal(err)
	}
	tpls, err := c.ListTemplates(ctx, "WABA1", "tok")
	if err != nil || len(tpls) != 1 || tpls[0].Status != "APPROVED" {
		t.Fatalf("templates: %+v %v", tpls, err)
	}
	id, status, err := c.CreateTemplate(ctx, "WABA1", "tok", []byte(`{"name":"promo","language":"en","category":"MARKETING","components":[]}`))
	if err != nil || id == "" || status != "PENDING" {
		t.Fatalf("create: %s %s %v", id, status, err)
	}
	if err := c.DeleteTemplate(ctx, "WABA1", "tok", "promo", ""); err != nil {
		t.Fatal(err)
	}

	mid, err := c.UploadMedia(ctx, "PN1", "tok", "a.txt", "text/plain", stringReader("file-content"))
	if err != nil || mid == "" {
		t.Fatalf("upload: %v", err)
	}
	info, err := c.GetMedia(ctx, mid, "tok")
	if err != nil || info.URL == "" || info.MimeType != "text/plain" {
		t.Fatalf("get media: %+v %v", info, err)
	}
	var buf bytesBuffer
	if _, err := c.DownloadMedia(ctx, info.URL, "tok", &buf, 1<<20); err != nil || buf.String() != "file-content" {
		t.Fatalf("download: %q %v", buf.String(), err)
	}
	if _, err := c.DownloadMedia(ctx, info.URL, "tok", &buf, 3); err == nil {
		t.Fatal("size limit not enforced")
	}
}

func TestWebhookSignatureAndChallenge(t *testing.T) {
	body := []byte(`{"object":"whatsapp_business_account"}`)
	sig := whatsapp.Sign(body, "secret-1")
	if !whatsapp.VerifySignature(body, sig, "other", "secret-1") {
		t.Fatal("valid signature rejected")
	}
	if whatsapp.VerifySignature(append(body, ' '), sig, "secret-1") || whatsapp.VerifySignature(body, sig, "wrong") ||
		whatsapp.VerifySignature(body, "sha1=abc", "secret-1") || whatsapp.VerifySignature(body, sig) {
		t.Fatal("invalid signature accepted")
	}
	if c, ok := whatsapp.VerifyChallenge("subscribe", "tok", "42", "tok"); !ok || c != "42" {
		t.Fatal("challenge")
	}
	for _, in := range [][3]string{{"subscribe", "nope", "42"}, {"unsubscribe", "tok", "42"}, {"subscribe", "tok", ""}} {
		if _, ok := whatsapp.VerifyChallenge(in[0], in[1], in[2], "tok"); ok {
			t.Fatalf("accepted %v", in)
		}
	}
	if _, ok := whatsapp.VerifyChallenge("subscribe", "", "42", ""); ok {
		t.Fatal("empty configured token must never verify")
	}
}

type bytesBuffer = strings.Builder

func stringReader(s string) *strings.Reader { return strings.NewReader(s) }

// Meta's resumable upload session id carries a signature query
// ("upload:…?sig=…"); it must reach Meta as a query, not as part of the path.
func TestUploadTemplateSampleKeepsSessionSignature(t *testing.T) {
	m := whatsapptest.New()
	defer m.Close()
	c := newClient(t, m, 5*time.Second)
	h, err := c.UploadTemplateSample(context.Background(), "APP1", "tok", "a.png", "image/png", []byte("png-bytes"))
	if err != nil || !strings.HasPrefix(h, "4::mock-handle-") {
		t.Fatalf("upload: %q %v", h, err)
	}
}

func TestWebhookOverridesAreRead(t *testing.T) {
	m := whatsapptest.New()
	defer m.Close()
	c := newClient(t, m, 5*time.Second)
	ctx := context.Background()
	m.SetSubscribed("W1", "APP1", "APP2")
	m.SetSubscriptionOverride("W1", "APP2", "https://alt.example/hook")
	apps, err := c.SubscribedApps(ctx, "W1", "tok")
	if err != nil || len(apps) != 2 || apps[0].OverrideCallbackURI != "" || apps[1].OverrideCallbackURI != "https://alt.example/hook" {
		t.Fatalf("subscribed apps: %+v %v", apps, err)
	}

	cfg, err := c.GetWebhookConfiguration(ctx, "111", "tok")
	if level, uri := cfg.Effective(); err != nil || level != "" || uri != "" {
		t.Fatalf("no configuration: %+v %v", cfg, err)
	}
	for _, tc := range []struct {
		cfg        whatsapp.WebhookConfiguration
		level, uri string
	}{
		{whatsapp.WebhookConfiguration{PhoneNumber: "p", WhatsAppBusinessAccount: "w", Application: "a"}, whatsapp.WebhookLevelPhoneNumber, "p"},
		{whatsapp.WebhookConfiguration{WhatsAppBusinessAccount: "w", Application: "a"}, whatsapp.WebhookLevelWABA, "w"},
		{whatsapp.WebhookConfiguration{Application: "a"}, whatsapp.WebhookLevelApplication, "a"},
	} {
		m.SetWebhookConfiguration("111", tc.cfg)
		cfg, err := c.GetWebhookConfiguration(ctx, "111", "tok")
		if level, uri := cfg.Effective(); err != nil || cfg != tc.cfg || level != tc.level || uri != tc.uri {
			t.Fatalf("configuration %+v: got %+v %s %s %v", tc.cfg, cfg, level, uri, err)
		}
	}
}

func TestMarkReadSendsStatusRead(t *testing.T) {
	m := whatsapptest.New()
	defer m.Close()
	c := newClient(t, m, 5*time.Second)
	if err := c.MarkRead(context.Background(), "PN1", "tok", "wamid.A", false); err != nil {
		t.Fatal(err)
	}
	calls := m.MarkReads()
	if len(calls) != 1 || calls[0].PhoneNumberID != "PN1" || calls[0].Token != "tok" || calls[0].WAMID != "wamid.A" || calls[0].Typing {
		t.Fatalf("calls: %+v", calls)
	}
	var body map[string]any
	if err := json.Unmarshal(calls[0].Raw, &body); err != nil {
		t.Fatal(err)
	}
	if body["status"] != "read" || body["message_id"] != "wamid.A" || body["messaging_product"] != "whatsapp" {
		t.Fatalf("body: %s", calls[0].Raw)
	}
	if _, has := body["typing_indicator"]; has {
		t.Fatalf("typing_indicator must be absent: %s", calls[0].Raw)
	}
	if len(m.Sent()) != 0 {
		t.Fatal("a read receipt is not an outbound message")
	}
}

func TestMarkReadWithTyping(t *testing.T) {
	m := whatsapptest.New()
	defer m.Close()
	c := newClient(t, m, 5*time.Second)
	if err := c.MarkRead(context.Background(), "PN1", "tok", "wamid.A", true); err != nil {
		t.Fatal(err)
	}
	calls := m.MarkReads()
	if len(calls) != 1 || !calls[0].Typing {
		t.Fatalf("calls: %+v", calls)
	}
	var body struct {
		TypingIndicator struct {
			Type string `json:"type"`
		} `json:"typing_indicator"`
	}
	if err := json.Unmarshal(calls[0].Raw, &body); err != nil || body.TypingIndicator.Type != "text" {
		t.Fatalf("typing body: %s %v", calls[0].Raw, err)
	}
}

func TestMarkReadSurfacesGraphError(t *testing.T) {
	m := whatsapptest.New()
	defer m.Close()
	m.FailOnce("POST", "messages", 131009, "too old")
	if err := newClient(t, m, 5*time.Second).MarkRead(context.Background(), "PN1", "tok", "wamid.A", false); err == nil {
		t.Fatal("want error")
	}
}

func TestRequestSMBSync(t *testing.T) {
	m := whatsapptest.New()
	defer m.Close()
	c := newClient(t, m, 5*time.Second)
	ctx := context.Background()
	for kind, want := range map[whatsapp.SMBSyncKind]string{whatsapp.SMBSyncContacts: "smb_app_state_sync", whatsapp.SMBSyncHistory: "history"} {
		id, err := c.RequestSMBSync(ctx, "PN1", "tok", kind)
		if err != nil || id == "" {
			t.Fatalf("%s: %q %v", kind, id, err)
		}
		if string(kind) != want {
			t.Fatalf("constant %q, want %q", kind, want)
		}
	}
	calls := m.SMBSyncs()
	if len(calls) != 2 || calls[0].PhoneNumberID != "PN1" || calls[0].Token != "tok" {
		t.Fatalf("calls: %+v", calls)
	}
	kinds := map[whatsapp.SMBSyncKind]bool{calls[0].Kind: true, calls[1].Kind: true}
	if !kinds[whatsapp.SMBSyncContacts] || !kinds[whatsapp.SMBSyncHistory] {
		t.Fatalf("kinds: %+v", calls)
	}

	m.SetSMBSyncError(whatsapp.SMBSyncHistory, 2593109)
	_, err := c.RequestSMBSync(ctx, "PN1", "tok", whatsapp.SMBSyncHistory)
	var api *whatsapp.APIError
	if !errors.As(err, &api) || api.Code != 2593109 {
		t.Fatalf("scripted error: %v", err)
	}
	if _, err := c.RequestSMBSync(ctx, "PN2", "tok", whatsapp.SMBSyncContacts); err != nil {
		t.Fatalf("other kind unaffected: %v", err)
	}
	// Once per number.
	if _, err := c.RequestSMBSync(ctx, "PN2", "tok", whatsapp.SMBSyncContacts); !errors.As(err, &api) || api.Code != 2593107 {
		t.Fatalf("second request: %v", err)
	}
}

func TestSendToRecipient(t *testing.T) {
	m := whatsapptest.New()
	defer m.Close()
	c := newClient(t, m, 5*time.Second)
	res, err := c.SendMessage(context.Background(), "PN1", "tok",
		whatsapp.Message{Recipient: "TR.13491208655302741918", Type: "text", Text: &whatsapp.Text{Body: "hi"}}, 0)
	if err != nil || res.MessageID == "" {
		t.Fatalf("send: %+v %v", res, err)
	}
	sent := m.Sent()
	if len(sent) != 1 {
		t.Fatalf("sent: %+v", sent)
	}
	var raw map[string]any
	if err := json.Unmarshal(sent[0].Raw, &raw); err != nil {
		t.Fatal(err)
	}
	if _, has := raw["to"]; has {
		t.Fatalf("to must be absent: %s", sent[0].Raw)
	}
	if raw["recipient"] != "TR.13491208655302741918" || raw["recipient_type"] != "individual" {
		t.Fatalf("body: %s", sent[0].Raw)
	}
}

func TestSendToPhoneKeepsToAndNoRecipient(t *testing.T) {
	m := whatsapptest.New()
	defer m.Close()
	if _, err := newClient(t, m, 5*time.Second).SendMessage(context.Background(), "PN1", "tok", text("+905551112233"), 0); err != nil {
		t.Fatal(err)
	}
	want := `{"messaging_product":"whatsapp","recipient_type":"individual","to":"+905551112233","type":"text","biz_opaque_callback_data":"m:123","text":{"body":"hello"}}`
	if got := string(m.Sent()[0].Raw); got != want {
		t.Fatalf("body changed:\n got %s\nwant %s", got, want)
	}
}
