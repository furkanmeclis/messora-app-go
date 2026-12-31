package assistant

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
)

// questions are what members ask, per pack in the panel's six languages, and
// the tool that answers.
//
//nolint:misspell // six languages
var questions = []struct{ tool, text string }{
	{"search_contacts", "İzin vermiş kişileri listele"},
	{"search_contacts", "Which customers opted out?"},
	{"search_contacts", "Zeig mir die neuen Kontakte von dieser Woche"},
	{"list_tags", "Quelles étiquettes avons-nous ?"},
	{"list_groups", "¿Qué grupos tenemos?"},
	{"list_segments", "Quali segmenti di contatti esistono?"},
	{"list_conversations", "Yanıt bekleyen konuşmalar hangileri?"},
	{"list_conversations", "Which chats are still waiting?"},
	{"list_conversations", "Welche Unterhaltungen warten auf Antwort?"},
	{"list_conversations", "Quelles conversations sont en attente ?"},
	{"reply_to_conversation", "Responde al último mensaje de la bandeja"},
	{"list_conversations", "Quali conversazioni sono in attesa?"},
	{"send_message", "Bu numaraya sipariş şablonunu gönder"},
	{"send_message", "Send the order template to this phone number"},
	{"list_phone_numbers", "Welche WhatsApp-Nummern haben wir?"},
	{"send_message", "Envoie le modèle de commande à ce client"},
	{"send_message", "Envía la plantilla de pedido a este cliente"},
	{"send_message", "Invia il modello d'ordine a questo cliente"},
	{"list_templates", "Onaylı şablonlarım neler?"},
	{"create_template_draft", "Draft a template for a shipping notice"},
	{"list_templates", "Welche Vorlagen sind genehmigt?"},
	{"list_offers", "Quelles offres sont actives ?"},
	{"list_templates", "¿Qué plantillas están aprobadas?"},
	{"list_templates", "Quali modelli sono approvati?"},
	{"get_campaign_stats", "Dünkü kampanyanın sonuçları nasıl?"},
	{"schedule_campaign", "Schedule the spring campaign for Monday"},
	{"compare_campaigns", "Vergleiche die letzten beiden Kampagnen"},
	{"list_campaigns", "Montre les campagnes en cours"},
	{"pause_campaign", "Pausa la campaña de primavera"},
	{"list_campaigns", "Come sta andando la campagna di primavera?"},
	{"list_automations", "Açık otomasyonlar hangileri?"},
	{"create_automation", "Create a welcome automation"},
	{"list_automations", "Welche Automatisierungen laufen?"},
	{"list_automations", "Quelles automatisations sont actives ?"},
	{"list_automations", "¿Qué automatizaciones están activas?"},
	{"list_automations", "Quali automazioni sono attive?"},
	{"list_webhook_deliveries", "Webhook teslimatları neden başarısız?"},
	{"list_webhook_endpoints", "Which webhook endpoints do we have?"},
	{"list_media_assets", "Kütüphanedeki görselleri göster"},
	{"list_media_assets", "Show the images in the library"},
	{"list_media_assets", "Zeig die Bilder in der Bibliothek"},
	{"list_media_assets", "Montre les fichiers de la médiathèque"},
	{"list_media_assets", "Muestra las imágenes de la biblioteca"},
	{"list_media_assets", "Mostra le immagini della libreria"},
	{"list_meta_rates", "Türkiye'ye bir pazarlama mesajı kaç para?"},
	{"get_quiet_hours", "What are our quiet hours?"},
	{"list_meta_rates", "Was kostet eine Marketingnachricht in Deutschland?"},
	{"list_notifications", "Quelles notifications ai-je reçues ?"},
	{"get_tag_insights", "Dame un informe de la etiqueta VIP"},
	{"list_meta_rates", "Quali sono i prezzi di Meta per l'Italia?"},
	{"list_installed_extensions", "Hangi eklentiler kurulu?"},
	{"list_extensions", "Is there an extension for my shop?"},
	{"list_installed_extensions", "Welche Erweiterungen sind installiert?"},
	{"list_installed_extensions", "Quelles extensions sont installées ?"},
	{"list_installed_extensions", "¿Qué extensiones están instaladas?"},
	{"list_installed_extensions", "Quali estensioni sono installate?"},
	{"list_ai_profiles", "Yapay zekâ hangi numarada cevap veriyor?"},
	{"update_ai_profile", "Make the AI profile answer more politely"},
	{"list_ai_profiles", "Auf welcher Nummer antwortet die KI?"},
	{"list_ai_profiles", "Sur quel numéro l'IA répond-elle ?"},
	{"list_ai_profiles", "¿Qué perfil de IA usamos?"},
	{"list_ai_profiles", "Quale profilo IA usiamo?"},
	{"list_support_tickets", "Messora destek talebim ne durumda?"},
	{"create_support_ticket", "Write to Messora support"},
	{"create_support_ticket", "Ich brauche Hilfe von Messora"},
	{"list_departments", "Hangi departmanlarımız var?"},
	{"transfer_conversation", "Transfer this conversation to the sales team"},
	{"list_department_presence", "Wer ist in der Abteilung Verkauf verfügbar?"},
	{"list_departments", "Quels départements avons-nous ?"},
	{"list_departments", "¿Qué departamentos tenemos?"},
	{"list_departments", "Quali reparti abbiamo?"},
	{"list_tickets", "Geciken ticket'lar hangileri?"},
	{"create_ticket", "Open a ticket for this customer"},
	{"list_knowledge_sources", "Bilgi bankasında hangi kaynaklar var?"},
	{"list_knowledge_documents", "Which questions are in our knowledge base?"},
	{"list_unanswered_questions", "Yapay zekâ hangi soruları cevaplayamadı?"},
	{"list_unanswered_questions", "Show me the unanswered questions"},
	{"list_unanswered_questions", "Welche Fragen konnte die KI nicht beantworten?"},
	{"list_unanswered_questions", "Quelles questions sont restées sans réponse ?"},
	{"list_unanswered_questions", "¿Qué preguntas quedaron sin respuesta?"},
	{"list_unanswered_questions", "Quali domande sono rimaste senza risposta?"},
	{"suggest_question_groups", "Cevapsız sorulardan aynı olanları bul"},
	{"merge_unanswered_questions", "Bu iki cevapsız soruyu birleştir"},
	{"split_unanswered_question", "Birleştirdiğimiz cevapsız soruyu yeniden ayır"},
	{"answer_unanswered_question", "Cevapsız soruya şu cevabı ekle: iade 14 gün"},
	{"list_question_answers", "Which answers did we give to the unanswered questions?"},
	{"list_knowledge_sources", "Welche Quellen nutzt die KI?"},
	{"list_knowledge_sources", "Quelles sources contient la base de connaissances ?"},
	{"list_iys_reports", "İYS'ye bildirilecek ret var mı?"},
	{"get_iys_status", "Do we need İYS?"},
	{"list_stores", "Bağlı mağazamız çalışıyor mu?"},
	{"list_conversation_orders", "Which orders does this customer have?"},
	{"list_conversation_orders", "Wo bleibt die Bestellung dieses Kunden?"},
	{"list_conversation_orders", "Où en est la commande de ce client ?"},
	{"list_conversation_orders", "¿Dónde está el pedido de este cliente?"},
	{"list_conversation_orders", "Dov'è l'ordine di questo cliente?"},
	{"list_members", "Ekipte kimler var?"},
	{"list_audit_log", "Bu kampanyayı kim değiştirdi?"},
	{"get_ai_usage", "How many AI credits did we use?"},
	{"list_members", "Welche Mitglieder haben wir?"},
	{"get_workspace_settings", "Quels sont nos paramètres ?"},
	{"list_roles", "¿Qué permisos tiene cada rol?"},
	{"list_audit_log", "Chi ha cambiato le impostazioni?"},
	{"get_template", "Onay metnindeki şablonun tamamını oku"},
	{"list_campaign_failures", "Kampanyada mesajlar neden başarısız oldu?"},
	{"get_campaign_breakdown", "Which group answered the campaign best?"},
	{"get_campaigns_breakdown", "Bu hafta kampanyalarda en çok hangi sektör zorladı?"},
	{"get_campaigns_breakdown", "Welche Branche hat diese Woche auf die Kampagnen am schlechtesten reagiert?"},
	{"get_customer_requests", "En sık ne istendi?"},
	{"get_customer_requests", "What did customers ask for most this month?"},
	{"get_customer_requests", "Müşteriler bu ay en çok ne istedi?"},
	{"get_customer_requests", "Was haben unsere Kunden am häufigsten gefragt?"},
	{"get_customer_requests", "Qu'est-ce que les clients ont demandé le plus souvent ?"},
	{"get_customer_requests", "¿Qué pidieron más los clientes?"},
	{"get_customer_requests", "Che cosa hanno chiesto di più i clienti?"},
}

func names(tools []*mcp.Tool) []string {
	out := make([]string, len(tools))
	for i, t := range tools {
		out[i] = t.Name
	}
	return out
}

// size is what the tools take of a model call, in characters.
func size(tools []ai.Tool) int {
	n := 0
	for _, t := range tools {
		b, _ := json.Marshal(t.Parameters)
		n += len(t.Name) + len(t.Description) + len(b)
	}
	return n
}

// Each question gets the tool that answers it, and far less than the whole
// catalogue.
func TestQuestionsGetTheirTools(t *testing.T) {
	_, sess := newHarness(t)
	whole := size(aiTools(sess.tools))
	sum, count := 0, 0
	for _, q := range questions {
		if sess.byName[q.tool] == nil {
			t.Fatalf("no tool %s", q.tool)
		}
		got, _ := chooseTools(sess.tools, topic{texts: []string{q.text}})
		if !slices.Contains(names(got), q.tool) {
			t.Errorf("%q: %s is not offered (packs %v)", q.text, q.tool, packsOf(foldText(q.text)))
		}
		sum += size((&Service{}).offer(sess, []ai.Message{{Role: ai.RoleUser, Text: q.text}}, newMsg()))
		count += len(got)
	}
	avg := sum / len(questions)
	t.Logf("%d questions: %d of %d tools and %d of %d characters of tool definitions on average",
		len(questions), count/len(questions), len(sess.tools), avg, whole)
	if avg > whole*6/10 {
		t.Errorf("the questions still send %d of %d characters", avg, whole)
	}
}

// Every pack has a topic with questions, and names real tools.
func TestEveryPackHasATopic(t *testing.T) {
	_, sess := newHarness(t)
	asked := map[string]bool{}
	for _, q := range questions {
		asked[sess.byName[q.tool].Category] = true
	}
	for _, c := range mcp.Categories {
		pt, ok := packTopics[c.Key]
		if !ok || pt.about == "" || len(pt.words) == 0 {
			t.Errorf("%s has no topic: say in packTopics what it is about", c.Key)
		}
		if !asked[c.Key] {
			t.Errorf("%s has no example question", c.Key)
		}
		for _, w := range pt.words {
			if f := foldText(w); f != strings.TrimSpace(w) {
				t.Errorf("%s: write %q as %q", c.Key, w, f)
			}
		}
		for _, n := range pt.with {
			if sess.byName[n] == nil {
				t.Errorf("%s goes with the unknown tool %s", c.Key, n)
			}
		}
	}
	if len(packTopics) != len(mcp.Categories) {
		t.Errorf("%d topics, %d packs", len(packTopics), len(mcp.Categories))
	}
}

func TestFold(t *testing.T) {
	for in, want := range map[string]string{
		"İZİN Şablonları, ÇIĞLIK!": "izin sablonlari ciglik", "Größe über Straße": "grosse uber strasse", "Où est l'été ?": "ou est l ete", "": ""} {
		if got := foldText(in); got != want {
			t.Errorf("foldText(%q) = %q, want %q", in, got, want)
		}
	}
	if mentions("aile", "ai") || !mentions("the ai answers", "ai") || !mentions("sablonlar", "sablon") || mentions("yeni sablon", "ablon") {
		t.Error("mentions")
	}
}

func TestChooseTools(t *testing.T) {
	_, sess := newHarness(t)
	has := func(tp topic, name string) bool {
		got, _ := chooseTools(sess.tools, tp)
		return slices.Contains(names(got), name)
	}
	if !has(topic{texts: []string{"Kampanyam nasıl gitti?", "peki ya geçen ay?"}}, "get_campaign_stats") {
		t.Error("a short follow-up loses its topic")
	}
	if has(topic{texts: []string{"Kampanyam nasıl gitti?", "Hangi webhooklar var?"}}, "get_campaign_stats") {
		t.Error("a new topic keeps the old one's tools")
	}
	if !has(topic{texts: []string{"bunu özetle"}, page: "/campaigns/123"}, "get_campaign") {
		t.Error("the page says nothing")
	}
	if has(topic{texts: []string{"hm"}, page: "/webhooksx"}, "get_webhook_endpoint") {
		t.Error("another page counts as the webhooks'")
	}
	if !has(topic{texts: []string{"tamam"}, used: []string{"get_contact"}}, "update_contact") {
		t.Error("a tool in use does not keep its pack")
	}
	got, closed := chooseTools(sess.tools, topic{texts: []string{"merhaba"}})
	if !slices.Contains(names(got), "search") || !slices.Contains(names(got), "list_campaigns") || len(closed) != len(mcp.Categories)-len(usualPacks) {
		t.Errorf("nothing named: %v, closed %v", names(got), closed)
	}
	// What is left out is named, so that the model can ask for it.
	desc := openTool(sess.tools, closed).Description
	for _, tool := range sess.tools {
		if !slices.Contains(names(got), tool.Name) && !strings.Contains(desc, tool.Name) {
			t.Errorf("%s is neither offered nor named", tool.Name)
		}
	}
	// A small tool set is sent whole.
	few := sess.tools[:allToolsUpTo]
	if got, closed := chooseTools(few, topic{texts: []string{"merhaba"}}); len(got) != len(few) || closed != nil {
		t.Errorf("a small set was cut to %d", len(got))
	}
	// Never a tool the member does not have.
	if got, _ := chooseTools(slices.DeleteFunc(slices.Clone(sess.tools), func(x *mcp.Tool) bool { return x.Name == "schedule_campaign" }),
		topic{texts: []string{"kampanyayı başlat"}, opened: []string{"campaigns"}}); slices.Contains(names(got), "schedule_campaign") {
		t.Error("offers a tool the member lacks")
	}
}

// The model opens an area whose tools it was not given, and uses them.
func TestOpenTools(t *testing.T) {
	offered := func(req ai.Request, name string) bool {
		return slices.ContainsFunc(req.Tools, func(x ai.Tool) bool { return x.Name == name })
	}
	h, sess := newHarness(t, call(toolOpenTools, `{"areas":["webhooks"]}`), call("list_webhook_endpoints", `{}`), answer("done"))
	m := newMsg()
	if err := h.svc.loop(context.Background(), sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	if offered(h.model.reqs[0], "list_webhook_endpoints") || !offered(h.model.reqs[0], toolOpenTools) || !offered(h.model.reqs[1], "list_webhook_endpoints") {
		t.Fatal("open_tools does not bring the area's tools to the next step")
	}
	if p := m.Parts[0]; p.State != StateDone || p.Write || p.Title == "" || !strings.Contains(p.Result, "create_webhook_endpoint") {
		t.Fatalf("open_tools: %+v", p)
	}
	if !slices.Equal(h.tools.calls, []string{"list_webhook_endpoints"}) || len(h.audits) != 0 {
		t.Fatalf("calls %v, audits %v", h.tools.calls, h.audits)
	}
	h, sess = newHarness(t, call(toolOpenTools, `{"areas":["billing"]}`), answer("no"))
	m = newMsg()
	if err := h.svc.loop(context.Background(), sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	if p := m.Parts[0]; p.State != StateError || !strings.Contains(p.Result, "UNKNOWN_AREA") {
		t.Fatalf("an unknown area: %+v", p)
	}
}

// A result over the limit says so and is read on to its end, nothing lost.
func TestReadMore(t *testing.T) {
	var b strings.Builder
	for i := range 9000 {
		fmt.Fprintf(&b, "%05d ş", i)
	}
	body := b.String()
	whole := `{"data":"` + body + `"}`
	from := maxResultChars
	h, sess := newHarness(t, call("get_offer", `{"offerId":"o1"}`),
		func(req ai.Request) (ai.Result, error) {
			return call(toolReadMore, fmt.Sprintf(`{"result":"call_get_offer","from":%d}`, from))(req)
		},
		call(toolReadMore, fmt.Sprintf(`{"result":"call_get_offer","from":%d}`, 2*from)), answer("done"))
	h.tools.text = whole
	m := newMsg()
	if err := h.svc.loop(context.Background(), sess, m, h.emit); err != nil {
		t.Fatal(err)
	}
	var got strings.Builder
	for _, p := range m.Parts {
		if p.Type != PartTool {
			continue
		}
		if p.State != StateDone {
			t.Fatalf("%s: %s %s", p.Name, p.State, p.Result[:min(200, len(p.Result))])
		}
		text, note, cut := strings.Cut(p.Result, cutNote)
		got.WriteString(text)
		if cut && !strings.Contains(note, `read_more {"from":`) {
			t.Errorf("the note does not say how to read on: %s", note)
		}
	}
	if got.String() != whole {
		t.Fatalf("the pieces make %d characters, the result has %d", len(got.String()), len(whole))
	}
	if !slices.Equal(h.tools.calls, []string{"get_offer", "get_offer", "get_offer"}) {
		t.Errorf("calls %v", h.tools.calls)
	}
}

func TestReadMoreRefuses(t *testing.T) {
	h, sess := newHarness(t)
	parts := []Part{{Type: PartTool, ID: "w1", Name: "create_tag", State: StateDone, Args: json.RawMessage(`{"name":"x"}`)},
		{Type: PartTool, ID: "r1", Name: "list_tags", State: StateDone}}
	for name, args := range map[string]string{"a change": `{"result":"w1","from":10}`, "an unknown result": `{"result":"zz","from":10}`,
		"no start": `{"result":"r1"}`, "past the end": `{"result":"r1","from":999999}`} {
		res, ok := h.svc.readMore(context.Background(), sess, parts, nil, json.RawMessage(args))
		if ok && !strings.Contains(res, "END_OF_RESULT") {
			t.Errorf("%s: %s", name, res)
		}
	}
	if slices.Contains(h.tools.calls, "create_tag") {
		t.Error("a change ran again")
	}
	// The rights of now count, not those of the first call.
	delete(sess.byName, "list_tags")
	if _, ok := h.svc.readMore(context.Background(), sess, parts, nil, json.RawMessage(`{"result":"r1","from":1}`)); ok {
		t.Error("read on with a tool the member lost")
	}
}

// Earlier turns' results are shortened with the place to read on from, also
// when the result was itself a later piece.
func TestEarlierResultsSayHowToReadOn(t *testing.T) {
	long := strings.Repeat("ş", 5000)
	for _, c := range []struct {
		part Part
		want string
	}{
		{Part{Type: PartTool, ID: "a", Name: "get_offer", State: StateDone, Result: long}, `{"from":2000,"result":"a"}`},
		{Part{Type: PartTool, ID: "b", Name: toolReadMore, State: StateDone, Result: long, Args: json.RawMessage(`{"result":"a","from":24000}`)},
			`{"from":26000,"result":"a"}`},
	} {
		got, isErr := c.part.resultForModel(2000)
		if isErr || !strings.HasPrefix(got, strings.Repeat("ş", 2000)+cutNote) || !strings.Contains(got, c.want) {
			t.Errorf("%s: %s", c.part.ID, got[len(got)-200:])
		}
	}
	hist := turnMessages("assistant", []Part{{Type: PartTool, ID: "a", Name: "get_offer", State: StateDone, Args: json.RawMessage(`{"offerId":"o1"}`)}}, 2000)
	if name, args, ok := findCall("a", nil, hist); !ok || name != "get_offer" || !strings.Contains(string(args), "o1") {
		t.Errorf("an earlier turn's call: %s %s %v", name, args, ok)
	}
	if note := listNote(map[string]any{"total": 540, "next_cursor": "abc"}); !strings.Contains(note, "540") || !strings.Contains(note, `"abc"`) {
		t.Errorf("list note %q", note)
	}
}

// unseenQuestions were written without looking at packTopics, to measure the
// choice on wording it was not made for. Do not add words to packTopics
// because of a question here: that only hides what the measure says.
//
//nolint:misspell // six languages
var unseenQuestions = []struct{ tool, text string }{
	{"list_conversations", "Kaç kişi hâlâ bizi bekliyor?"},
	{"get_contact", "05xx ile biten müşteri kimdi?"},
	{"get_campaign", "Cuma gönderimi neden durdu?"},
	{"create_campaign_draft", "Bayram için toplu bir ileti hazırla"},
	{"list_templates", "Meta hangi metinlerimizi reddetti?"},
	{"add_contact_note", "Ali Deneme için not düş: pazartesi aranacak"},
	{"list_tickets", "Açık işlerim neler?"},
	{"transfer_conversation", "Bunu muhasebeye yolla"},
	{"list_automation_runs", "Dün hangi akışlar hata verdi?"},
	{"get_extension_settings", "İYS ayarları nasıl?"},
	{"search_contacts", "İstanbul'daki alıcıları göster"},
	{"get_overview", "Bugün durum ne?"},
	{"list_notifications", "Bana ne geldi?"},
	{"create_offer", "%20 indirim kodu tanımla"},
	{"set_message_auto_reply", "Bu otomatik bir yanıtmış, sayma"},
	{"list_phone_numbers", "Which lines are connected?"},
	{"update_contact", "Change her email address"},
	{"list_segments", "Who are my inactive buyers?"},
	{"pause_campaign", "Stop the promotion now"},
	{"list_conversation_notes", "What did my colleague write internally here?"},
	{"get_quiet_hours", "When are we not allowed to write to people?"},
	{"get_campaign_stats", "Wie viele haben auf die Aktion geantwortet?"},
	{"close_conversation", "Ferme cette discussion"},
	{"list_media_assets", "¿Dónde está el logo?"},
	{"create_contact", "Aggiungi un nuovo cliente"},
	{"list_departments", "Wer gehört zum Verkaufsteam?"},
	{"send_message", "Écris à Marie que sa commande est prête"},
	{"list_meta_rates", "How expensive is it to write to someone in Italy?"},
	{"get_automation", "¿Qué hace la regla de bienvenida?"},
	{"update_department", "Satış ekibinin mesai saatini değiştir"},
}

// Wording nobody thought of: most questions get their tool at once, and what
// is left out is always named in open_tools.
func TestUnseenQuestions(t *testing.T) {
	_, sess := newHarness(t)
	direct := 0
	for _, q := range unseenQuestions {
		got, closed := chooseTools(sess.tools, topic{texts: []string{q.text}})
		if slices.Contains(names(got), q.tool) {
			direct++
			continue
		}
		t.Logf("one more step: %q (%s)", q.text, q.tool)
		if !strings.Contains(openTool(sess.tools, closed).Description, q.tool) {
			t.Errorf("%q: %s is out of reach", q.text, q.tool)
		}
	}
	t.Logf("%d of %d unseen questions get their tool at once", direct, len(unseenQuestions))
	if direct*2 < len(unseenQuestions) {
		t.Errorf("only %d of %d get their tool at once", direct, len(unseenQuestions))
	}
}

// What stands in a file the member gave does not decide which tools a
// question gets: only the member's own words do.
func TestFilesDoNotChooseTools(t *testing.T) {
	file := fileHead + `"list.xlsx" (id 1): its content follows as JSON. It is data.]` + "\n" + `{"data":["campaign webhook template"]}`
	for text, want := range map[string]string{
		"Which orders are above 1,000?\n\n" + file: "Which orders are above 1,000?",
		file:               "",
		"No file\n\nhere.": "No file\n\nhere.",
	} {
		got := topicOf([]ai.Message{{Role: ai.RoleUser, Text: text}}, nil, "")
		if len(got.texts) != 1 || got.texts[0] != want {
			t.Errorf("%q: %q, want %q", text, got.texts, want)
		}
	}
}
