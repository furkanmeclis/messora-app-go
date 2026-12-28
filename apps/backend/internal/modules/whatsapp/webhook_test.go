package whatsapp_test

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp/whatsapptest"
)

// The payloads below follow the examples of Meta's webhook reference
// (2026-11): field names must match exactly.

func change(t *testing.T, body string) (whatsapp.Entry, whatsapp.Change) {
	t.Helper()
	var n whatsapp.Notification
	if err := json.Unmarshal([]byte(body), &n); err != nil {
		t.Fatal(err)
	}
	return n.Entry[0], n.Entry[0].Changes[0]
}

func TestStatusPricing(t *testing.T) {
	_, c := change(t, `{"object":"whatsapp_business_account","entry":[{"id":"102290129340398","changes":[{"field":"messages","value":{
		"messaging_product":"whatsapp","metadata":{"display_phone_number":"15550783881","phone_number_id":"106540352242922"},
		"statuses":[{"id":"wamid.X","status":"sent","timestamp":"1750030073","recipient_id":"16505551234",
		"conversation":{"id":"72b14d6bd5407799e66f64d1b338e567","expiration_timestamp":"1750116480","origin":{"type":"marketing"}},
		"pricing":{"billable":true,"pricing_model":"PMP","type":"regular","category":"marketing"}}]}}]}]}`)
	var v whatsapp.MessagesValue
	if err := json.Unmarshal(c.Value, &v); err != nil {
		t.Fatal(err)
	}
	p := v.Statuses[0].Pricing
	if p == nil || p.Type != "regular" || p.Category != "marketing" || p.PricingModel != "PMP" || p.Billable == nil || !*p.Billable {
		t.Fatalf("pricing: %+v", p)
	}
	free := `{"statuses":[{"id":"w","status":"delivered","timestamp":"1","pricing":{"pricing_model":"PMP","type":"free_customer_service","category":"service","subtype":"free_tier"}}]}`
	var v2 whatsapp.MessagesValue
	if err := json.Unmarshal([]byte(free), &v2); err != nil {
		t.Fatal(err)
	}
	if p := v2.Statuses[0].Pricing; p.Subtype != "free_tier" || p.Billable != nil {
		t.Fatalf("free pricing: %+v", p)
	}
	// Statuses without pricing (the other of sent/delivered, read) leave it nil.
	var v3 whatsapp.MessagesValue
	if err := json.Unmarshal([]byte(`{"statuses":[{"id":"w","status":"read","timestamp":"1"}]}`), &v3); err != nil || v3.Statuses[0].Pricing != nil {
		t.Fatalf("read status: %+v %v", v3.Statuses[0].Pricing, err)
	}
}

func TestQualityUpdate(t *testing.T) {
	e, c := change(t, `{"entry":[{"id":"102290129340398","time":1748454394,"changes":[{"value":{
		"display_phone_number":"15550783881","event":"THROUGHPUT_UPGRADE","current_limit":"TIER_UNLIMITED"},
		"field":"phone_number_quality_update"}]}],"object":"whatsapp_business_account"}`)
	var v whatsapp.QualityValue
	if err := json.Unmarshal(c.Value, &v); err != nil {
		t.Fatal(err)
	}
	if v.Event != "THROUGHPUT_UPGRADE" || v.DisplayPhoneNumber != "15550783881" || v.MessagingLimit() != "" {
		t.Fatalf("throughput upgrade: %+v limit %q", v, v.MessagingLimit())
	}
	if e.ID != "102290129340398" || !e.At().Equal(time.Unix(1748454394, 0)) {
		t.Fatalf("entry: %+v", e)
	}
	_ = json.Unmarshal([]byte(`{"display_phone_number":"1","event":"UPGRADE","current_limit":"TIER_10K","old_limit":"TIER_2K"}`), &v)
	if v.MessagingLimit() != "TIER_10K" || v.OldLimit != "TIER_2K" {
		t.Fatalf("legacy limit: %+v", v)
	}
	_ = json.Unmarshal([]byte(`{"display_phone_number":"1","event":"UPGRADE","current_limit":"TIER_10K","max_daily_conversations_per_business":"TIER_100K"}`), &v)
	if v.MessagingLimit() != "TIER_100K" {
		t.Fatalf("portfolio limit wins: %q", v.MessagingLimit())
	}
	if (whatsapp.Entry{}).At().IsZero() {
		t.Fatal("missing time must default to now")
	}
}

func TestAccountUpdate(t *testing.T) {
	_, c := change(t, `{"entry":[{"id":"1","time":1,"changes":[{"value":{"event":"ACCOUNT_RESTRICTION",
		"restriction_info":[{"restriction_type":"RESTRICTED_BIZ_INITIATED_MESSAGING","expiration":1641330498}]},
		"field":"account_update"}]}],"object":"whatsapp_business_account"}`)
	var v whatsapp.AccountUpdateValue
	if err := json.Unmarshal(c.Value, &v); err != nil {
		t.Fatal(err)
	}
	if v.Event != "ACCOUNT_RESTRICTION" || len(v.RestrictionInfo) != 1 || v.RestrictionInfo[0].RestrictionType != "RESTRICTED_BIZ_INITIATED_MESSAGING" {
		t.Fatalf("restriction: %+v", v)
	}
	_ = json.Unmarshal([]byte(`{"event":"ACCOUNT_VIOLATION","phone_number":"15550783881","violation_info":{"violation_type":"SCAM"}}`), &v)
	if v.PhoneNumber != "15550783881" || v.ViolationInfo == nil || v.ViolationInfo.ViolationType != "SCAM" {
		t.Fatalf("violation: %+v", v)
	}
}

func TestTemplateQualityUpdate(t *testing.T) {
	_, c := change(t, `{"entry":[{"id":"102290129340398","time":1674864290,"changes":[{"value":{
		"previous_quality_score":"GREEN","new_quality_score":"YELLOW","message_template_id":806312974732579,
		"message_template_name":"welcome_template","message_template_language":"en-US"},
		"field":"message_template_quality_update"}]}],"object":"whatsapp_business_account"}`)
	var v whatsapp.TemplateQualityValue
	if err := json.Unmarshal(c.Value, &v); err != nil {
		t.Fatal(err)
	}
	if v.NewQualityScore != "YELLOW" || v.PreviousQualityScore != "GREEN" || v.MessageTemplateID.String() != "806312974732579" ||
		v.MessageTemplateName != "welcome_template" || v.MessageTemplateLanguage != "en-US" {
		t.Fatalf("template quality: %+v", v)
	}
}

func TestCapabilityUpdate(t *testing.T) {
	cases := map[string]string{
		`{"max_daily_conversations_per_business":"TIER_2K","max_phone_numbers_per_waba":25}`: "TIER_2K",
		`{"max_daily_conversations_per_business":2000,"max_phone_numbers_per_waba":25}`:      "TIER_2K",
		`{"max_daily_conversation_per_phone":-1}`:                                            "TIER_UNLIMITED",
		`{"max_daily_conversation_per_phone":250,"max_phone_numbers_per_business":2}`:        "TIER_250",
		`{"max_phone_numbers_per_waba":25}`:                                                  "",
	}
	for body, want := range cases {
		_, c := change(t, `{"entry":[{"id":"1","changes":[{"field":"business_capability_update","value":`+body+`}]}]}`)
		var v whatsapp.CapabilityValue
		if err := json.Unmarshal(c.Value, &v); err != nil {
			t.Fatal(err)
		}
		if got := v.MessagingLimit(); got != want {
			t.Errorf("%s: %q, want %q", body, got, want)
		}
	}
}

func TestUserPreferences(t *testing.T) {
	_, c := change(t, `{"object":"whatsapp_business_account","entry":[{"id":"102290129340398","changes":[{"value":{
		"messaging_product":"whatsapp","metadata":{"display_phone_number":"15550783881","phone_number_id":"106540352242922"},
		"contacts":[{"profile":{"name":"Sheena Nelson"},"wa_id":"16505551234","user_id":"US.13491208655302741918"}],
		"user_preferences":[{"wa_id":"16505551234","user_id":"US.13491208655302741918","detail":"User requested to stop marketing messages",
		"category":"marketing_messages","value":"stop","timestamp":1731705721}]},"field":"user_preferences"}]}]}`)
	var v whatsapp.UserPreferencesValue
	if err := json.Unmarshal(c.Value, &v); err != nil {
		t.Fatal(err)
	}
	p := v.UserPreferences[0]
	if v.Metadata.PhoneNumberID != "106540352242922" || p.WaID != "16505551234" || p.UserID != "US.13491208655302741918" ||
		p.Category != "marketing_messages" || p.Value != "stop" || !p.Time().Equal(time.Unix(1731705721, 0)) || p.Detail == "" {
		t.Fatalf("user preference: %+v", v)
	}
}

func TestThroughputMPS(t *testing.T) {
	for level, want := range map[string]int{"STANDARD": 80, "HIGH": 1000, "high": 1000, "NOT_APPLICABLE": 0, "": 0} {
		var n whatsapp.PhoneNumber
		n.Throughput.Level = level
		if got := n.ThroughputMPS(); got != want {
			t.Errorf("%q: %d, want %d", level, got, want)
		}
	}
}

func TestPricingAnalyticsAndCurrency(t *testing.T) {
	m := whatsapptest.New()
	defer m.Close()
	c := newClient(t, m, 5*time.Second)
	m.SetCurrency("555", "EUR")
	cost := 0.25
	m.SetPricingAnalytics("555", []whatsapp.PricingDataPoint{
		{Start: 1748847600, End: 1748934000, Country: "DE", PhoneNumber: "15550783881", PricingType: "REGULAR", PricingCategory: "MARKETING", Volume: 5, Cost: &cost},
		{Start: 1748847600, End: 1748934000, Country: "DE", PricingType: "FREE_ENTRY_POINT", PricingCategory: "SERVICE", Volume: 2},
	})
	ctx := context.Background()
	cur, err := c.GetAccountCurrency(ctx, "555", "tok")
	if err != nil || cur != "EUR" {
		t.Fatalf("currency %q %v", cur, err)
	}
	start := time.Unix(1748761200, 0)
	points, err := c.PricingAnalytics(ctx, "555", "tok", whatsapp.PricingQuery{Start: start, End: start.Add(72 * time.Hour),
		Granularity: "DAILY", Dimensions: []string{"PHONE", "COUNTRY"}, MetricTypes: []string{"COST", "VOLUME"}})
	if err != nil || len(points) != 2 || *points[0].Cost != 0.25 || points[1].Cost != nil || points[0].PhoneNumber != "15550783881" {
		t.Fatalf("points %+v %v", points, err)
	}
	q := m.PricingQueries()
	if len(q) != 1 || q[0] != "pricing_analytics.start(1748761200).end(1749020400).granularity(DAILY).dimensions(PHONE,COUNTRY).metric_types(COST,VOLUME)" {
		t.Fatalf("query: %v", q)
	}
	if _, err := c.GetAccountCurrency(ctx, "unknown", "tok"); err == nil || !strings.Contains(err.Error(), "Unsupported") {
		t.Fatalf("unknown waba: %v", err)
	}
}

func decodeValue(t *testing.T, body string) whatsapp.MessagesValue {
	t.Helper()
	_, c := change(t, body)
	var v whatsapp.MessagesValue
	if err := json.Unmarshal(c.Value, &v); err != nil {
		t.Fatal(err)
	}
	return v
}

func TestParseEchoHistoryStateSync(t *testing.T) {
	echo := decodeValue(t, `{"object":"whatsapp_business_account","entry":[{"id":"W1","changes":[{"field":"smb_message_echoes","value":{
		"messaging_product":"whatsapp","metadata":{"display_phone_number":"15550783881","phone_number_id":"PN1"},
		"message_echoes":[
		 {"from":"15550783881","to":"16505551234","id":"wamid.E1","timestamp":"1750030073","type":"text","text":{"body":"merhaba"}},
		 {"from":"15550783881","to":"","to_user_id":"TR.111","to_parent_user_id":"TR.ENT.222","id":"wamid.E2","timestamp":"1750030074","type":"text","text":{"body":"selam"}}]}}]}]}`)
	if len(echo.MessageEchoes) != 2 {
		t.Fatalf("echoes: %+v", echo.MessageEchoes)
	}
	e := echo.MessageEchoes[0]
	if e.From != "15550783881" || e.To != "16505551234" || e.ID != "wamid.E1" || e.Type != "text" || e.Body() != "merhaba" || e.Time().Unix() != 1750030073 {
		t.Fatalf("echo: %+v", e)
	}
	if e := echo.MessageEchoes[1]; e.To != "" || e.ToUserID != "TR.111" || e.ToParentUserID != "TR.ENT.222" {
		t.Fatalf("username echo: %+v", e)
	}
	if echo.Metadata.PhoneNumberID != "PN1" {
		t.Fatalf("metadata: %+v", echo.Metadata)
	}

	hist := decodeValue(t, `{"object":"whatsapp_business_account","entry":[{"id":"W1","changes":[{"field":"history","value":{
		"messaging_product":"whatsapp","metadata":{"display_phone_number":"15550783881","phone_number_id":"PN1"},
		"history":[{"metadata":{"phase":1,"chunk_order":3,"progress":42},"threads":[
		 {"id":"16505551234","context":{"wa_id":"16505551234","user_id":"TR.111","username":"@ayse"},"messages":[
		  {"from":"16505551234","id":"wamid.H1","timestamp":"1740000000","type":"text","text":{"body":"eski"},"history_context":{"status":"READ"}},
		  {"from":"15550783881","id":"wamid.H2","timestamp":"1740000100","type":"text","text":{"body":"yanit"},"history_context":{"status":"DELIVERED"}}]}]}]}}]}]}`)
	if len(hist.History) != 1 {
		t.Fatalf("history: %+v", hist.History)
	}
	h := hist.History[0]
	if h.Metadata.Phase != 1 || h.Metadata.ChunkOrder != 3 || h.Metadata.Progress != 42 || len(h.Threads) != 1 {
		t.Fatalf("chunk: %+v", h)
	}
	th := h.Threads[0]
	if th.ID != "16505551234" || th.Context.WaID != "16505551234" || th.Context.UserID != "TR.111" || th.Context.Username != "ayse" || len(th.Messages) != 2 {
		t.Fatalf("thread: %+v", th)
	}
	if th.Messages[1].From != "15550783881" || th.Messages[1].HistoryContext == nil || th.Messages[1].HistoryContext.Status != "DELIVERED" || th.Messages[0].Body() != "eski" {
		t.Fatalf("thread messages: %+v", th.Messages)
	}

	declined := decodeValue(t, `{"entry":[{"id":"W1","changes":[{"field":"history","value":{
		"messaging_product":"whatsapp","metadata":{"phone_number_id":"PN1"},
		"history":[{"errors":[{"code":2593109,"title":"declined","message":"History sharing declined"}]}]}}]}]}`)
	if len(declined.History) != 1 || len(declined.History[0].Errors) != 1 || declined.History[0].Errors[0].Code != 2593109 {
		t.Fatalf("declined: %+v", declined.History)
	}
	top := decodeValue(t, `{"entry":[{"id":"W1","changes":[{"field":"history","value":{"errors":[{"code":2593109,"title":"declined"}]}}]}]}`)
	if len(top.Errors) != 1 || top.Errors[0].Code != 2593109 {
		t.Fatalf("value errors: %+v", top.Errors)
	}

	sync := decodeValue(t, `{"entry":[{"id":"W1","changes":[{"field":"smb_app_state_sync","value":{
		"messaging_product":"whatsapp","metadata":{"display_phone_number":"15550783881","phone_number_id":"PN1"},
		"state_sync":[
		 {"type":"contact","contact":{"full_name":"Ayse Yilmaz","first_name":"Ayse","phone_number":"16505551234"},"action":"add","metadata":{"timestamp":"1750030000"}},
		 {"type":"contact","contact":{"phone_number":"16505559999"},"action":"remove","metadata":{"timestamp":"1750030001"}}]}}]}]}`)
	if len(sync.StateSync) != 2 {
		t.Fatalf("state sync: %+v", sync.StateSync)
	}
	s := sync.StateSync[0]
	if s.Type != "contact" || s.Action != "add" || s.Contact.FullName != "Ayse Yilmaz" || s.Contact.FirstName != "Ayse" || s.Contact.PhoneNumber != "16505551234" || s.Metadata.Timestamp != "1750030000" {
		t.Fatalf("state sync item: %+v", s)
	}
	if sync.StateSync[1].Action != "remove" {
		t.Fatalf("remove: %+v", sync.StateSync[1])
	}
}

func TestParseUsernameOnlySender(t *testing.T) {
	v := decodeValue(t, `{"entry":[{"id":"W1","changes":[{"field":"messages","value":{
		"messaging_product":"whatsapp","metadata":{"phone_number_id":"PN1"},
		"contacts":[{"user_id":"TR.111","parent_user_id":"TR.ENT.222","profile":{"name":"Ayse","username":"@ayse.y"}}],
		"messages":[{"from_user_id":"TR.111","id":"wamid.U1","timestamp":"1750030073","type":"text","text":{"body":"merhaba"}}],
		"statuses":[{"id":"wamid.S1","status":"delivered","timestamp":"1750030075","recipient_user_id":"TR.111","recipient_parent_user_id":"TR.ENT.222"}]}}]}]}`)
	m := v.Messages[0]
	if m.From != "" || m.FromUserID != "TR.111" {
		t.Fatalf("sender: %+v", m)
	}
	c := v.Contacts[0]
	if c.WaID != "" || c.UserID != "TR.111" || c.ParentUserID != "TR.ENT.222" || c.Profile.Name != "Ayse" || c.Profile.Username != "ayse.y" {
		t.Fatalf("contact: %+v", c)
	}
	if st := v.Statuses[0]; st.RecipientID != "" || st.RecipientUserID != "TR.111" || st.RecipientParentUserID != "TR.ENT.222" {
		t.Fatalf("status: %+v", st)
	}
	// A username without a leading @ is left alone.
	v = decodeValue(t, `{"entry":[{"id":"W1","changes":[{"field":"messages","value":{"contacts":[{"profile":{"username":"plain"}}]}}]}]}`)
	if v.Contacts[0].Profile.Username != "plain" {
		t.Fatalf("username: %q", v.Contacts[0].Profile.Username)
	}
}

func TestParseSystemIdentityChanges(t *testing.T) {
	v := decodeValue(t, `{"entry":[{"id":"W1","changes":[{"field":"messages","value":{"messages":[
		{"from_user_id":"TR.222","id":"wamid.Y1","timestamp":"1750030073","type":"system","system":{"type":"user_changed_user_id","previous_user_id":"TR.111","user_id":"TR.222","previous_parent_user_id":"TR.ENT.1","parent_user_id":"TR.ENT.2"}},
		{"from":"16505551234","id":"wamid.Y2","timestamp":"1750030074","type":"system","system":{"type":"user_changed_number","wa_id":"16505559999"}}]}}]}]}`)
	a, b := v.Messages[0].System, v.Messages[1].System
	if a == nil || a.Type != "user_changed_user_id" || a.PreviousUserID != "TR.111" || a.UserID != "TR.222" || a.PreviousParentUserID != "TR.ENT.1" || a.ParentUserID != "TR.ENT.2" {
		t.Fatalf("user_changed_user_id: %+v", a)
	}
	if b == nil || b.Type != "user_changed_number" || b.WaID != "16505559999" {
		t.Fatalf("user_changed_number: %+v", b)
	}
}

func TestParseReferralAndDisconnectionInfo(t *testing.T) {
	v := decodeValue(t, `{"entry":[{"id":"W1","changes":[{"field":"messages","value":{"messages":[
		{"from":"1","id":"w","timestamp":"1","type":"text","text":{"body":"x"},"referral":{"source_url":"https://fb.me/x","source_id":"123","source_type":"ad","headline":"H","body":"B","media_type":"image","image_url":"https://i","video_url":"https://v","thumbnail_url":"https://t","ctwa_clid":"CL","welcome_message":{"text":"hos geldin"}}}]}}]}]}`)
	r := v.Messages[0].Referral
	if r == nil || r.SourceURL != "https://fb.me/x" || r.SourceID != "123" || r.SourceType != "ad" || r.Headline != "H" || r.Body != "B" || r.MediaType != "image" ||
		r.ImageURL != "https://i" || r.VideoURL != "https://v" || r.ThumbnailURL != "https://t" || r.CtwaClid != "CL" || r.WelcomeMessage.Text != "hos geldin" {
		t.Fatalf("referral: %+v", r)
	}
	var a whatsapp.AccountUpdateValue
	if err := json.Unmarshal([]byte(`{"event":"PARTNER_REMOVED","disconnection_info":{"reason":"business_removed","initiated_by":"business"}}`), &a); err != nil {
		t.Fatal(err)
	}
	if a.DisconnectionInfo == nil || a.DisconnectionInfo.Reason != "business_removed" || a.DisconnectionInfo.InitiatedBy != "business" {
		t.Fatalf("disconnection: %+v", a.DisconnectionInfo)
	}
}

func TestMockCoexistenceBuildersDecode(t *testing.T) {
	at := time.Unix(1750030073, 0)
	var n whatsapp.Notification
	if err := json.Unmarshal(whatsapptest.EchoMessage("PN1", "16505551234", "wamid.E", "hi", at), &n); err != nil || n.Entry[0].Changes[0].Field != "smb_message_echoes" {
		t.Fatalf("echo: %v %+v", err, n)
	}
	var v whatsapp.MessagesValue
	_ = json.Unmarshal(n.Entry[0].Changes[0].Value, &v)
	if len(v.MessageEchoes) != 1 || v.MessageEchoes[0].To != "16505551234" || v.MessageEchoes[0].Body() != "hi" || v.Metadata.PhoneNumberID != "PN1" {
		t.Fatalf("echo value: %+v", v)
	}

	n = whatsapp.Notification{}
	chunk := whatsapptest.HistoryChunk("PN1", 0, 2, 50, whatsapp.HistoryThread{ID: "t1", Messages: []whatsapp.InboundMessage{{ID: "wamid.H", Type: "text"}}})
	if err := json.Unmarshal(chunk, &n); err != nil || n.Entry[0].Changes[0].Field != "history" {
		t.Fatalf("history: %v", err)
	}
	v = whatsapp.MessagesValue{}
	_ = json.Unmarshal(n.Entry[0].Changes[0].Value, &v)
	if len(v.History) != 1 || v.History[0].Metadata.ChunkOrder != 2 || v.History[0].Metadata.Progress != 50 || len(v.History[0].Threads[0].Messages) != 1 {
		t.Fatalf("history value: %+v", v)
	}

	n = whatsapp.Notification{}
	st := whatsapptest.StateSync("PN1", whatsapp.StateSyncItem{Type: "contact", Action: "add"})
	if err := json.Unmarshal(st, &n); err != nil || n.Entry[0].Changes[0].Field != "smb_app_state_sync" {
		t.Fatalf("state sync: %v", err)
	}
	v = whatsapp.MessagesValue{}
	_ = json.Unmarshal(n.Entry[0].Changes[0].Value, &v)
	if len(v.StateSync) != 1 || v.StateSync[0].Action != "add" {
		t.Fatalf("state sync value: %+v", v)
	}

	n = whatsapp.Notification{}
	if err := json.Unmarshal(whatsapptest.InboundFromUserID("PN1", "TR.111", "@ayse", "wamid.I", "hey", at), &n); err != nil {
		t.Fatal(err)
	}
	v = whatsapp.MessagesValue{}
	_ = json.Unmarshal(n.Entry[0].Changes[0].Value, &v)
	if m := v.Messages[0]; m.From != "" || m.FromUserID != "TR.111" || m.Body() != "hey" || v.Contacts[0].WaID != "" || v.Contacts[0].Profile.Username != "ayse" {
		t.Fatalf("username inbound: %+v %+v", v.Messages, v.Contacts)
	}

	n = whatsapp.Notification{}
	if err := json.Unmarshal(whatsapptest.AccountDisconnect("W1", "PARTNER_REMOVED", "business_removed", "business"), &n); err != nil {
		t.Fatal(err)
	}
	var a whatsapp.AccountUpdateValue
	_ = json.Unmarshal(n.Entry[0].Changes[0].Value, &a)
	if a.Event != "PARTNER_REMOVED" || a.DisconnectionInfo == nil || a.DisconnectionInfo.Reason != "business_removed" {
		t.Fatalf("account update: %+v", a)
	}
}

// What a message that Meta does not pass on was; a form nobody knows yet must
// not cost the rest of the webhook.
func TestUnsupportedKind(t *testing.T) {
	for _, tc := range []struct {
		in, kind string
		notice   bool
	}{
		{`{"type":"unsupported","unsupported":{"type":"revoke","raw_type":"revoke"}}`, "revoke", true},
		{`{"type":"unsupported","unsupported":{"type":"edit"}}`, "edit", true},
		{`{"type":"unsupported","unsupported":{"type":"poll_update"}}`, "poll_update", true},
		{`{"type":"unsupported","unsupported":{"type":"poll_creation"}}`, "poll_creation", false},
		{`{"type":"unsupported","unsupported":{"type":"unknown","raw_type":"gif"}}`, "gif", false},
		{`{"type":"unsupported","unsupported":{"type":"unknown"}}`, "unknown", false},
		{`{"type":"unsupported","unsupported":{"type":7,"raw_type":["x"]}}`, "", false},
		{`{"type":"unsupported","unsupported":"revoke"}`, "", false},
		{`{"type":"unsupported","unsupported":null}`, "", false},
		{`{"type":"unsupported"}`, "", false},
		{`{"type":"text","unsupported":{"type":"revoke"}}`, "revoke", false},
	} {
		var m whatsapp.InboundMessage
		if err := json.Unmarshal([]byte(tc.in), &m); err != nil {
			t.Fatalf("%s: %v", tc.in, err)
		}
		if m.Unsupported.Kind() != tc.kind || m.IsNotice() != tc.notice {
			t.Errorf("%s: %q, notice %v", tc.in, m.Unsupported.Kind(), m.IsNotice())
		}
	}
}
