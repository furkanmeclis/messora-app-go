package assistant

import (
	"encoding/json"
	"slices"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/mcp"
)

// Choosing the tools of a model call (docs/ASSISTANT.md "Which tools a
// question gets"). The whole catalogue in every call costs credits and makes
// the model choose worse, so a call gets the packs the conversation is
// about: named by the member's words, by the page, by the tools already
// used, or opened by the model with open_tools. The choice only decides what
// is offered. What the member may do is ToolSet's, and a tool the model
// names without having been offered it still runs, when it is the member's.

const (
	// allToolsUpTo is the tool set small enough to be sent whole (an
	// agent's, for example).
	allToolsUpTo = 40
	// recentTurns are the member's earlier messages that still say what a
	// short follow-up ("and last week?") is about.
	recentTurns = 2

	toolOpenTools = "open_tools"
	toolReadMore  = "read_more"
)

// alwaysOffered are the tools of every call: looking anything up by name and
// the overview. A colleague is named by nothing but their name, so asking one
// cannot be told from the words.
var alwaysOffered = []string{"search", "get_overview", "find_colleagues", "ask_colleague", "create_routine", "remember_preference"}

// usualPacks are offered when nothing says what a question is about: most
// questions are about people, conversations and campaigns.
var usualPacks = []string{"contacts", "inbox", "campaigns"}

// packTopic is what a pack is about.
type packTopic struct {
	// about is what the model reads in open_tools.
	about string
	// words start the words of a question about the pack, in the panel's six
	// languages, folded (foldText). One with a space is a phrase.
	words []string
	// pages start the panel's pages of the pack.
	pages []string
	// with are other packs' tools its work needs: a campaign takes a
	// template, an audience and a number.
	with []string
}

// packTopics has every pack of the catalogue (TestEveryPackHasATopic).
//
//nolint:misspell // words of six languages
var packTopics = map[string]packTopic{
	"contacts": {
		about: "contacts, tags, groups, segments, notes on a contact, consent",
		words: []string{"telefonunu", "isaretle", "kitle", "alici", "kayitli", "vip", "buyer", "people who", "lead ", "leads", "empfanger", "kaufer", "markier", "acheteur", "destinatari", "client", "comprador", "marca ",
			"kisi", "musteri", "rehber", "etiket", "grup", "segment", "izin", "abonel", "numarasi kayitli",
			"contact", "customer", "client", "tag", "group", "consent", "opt out", "opted out", "opt in", "subscriber", "audience",
			"kontakt", "kunde", "kundin", "gruppe", "einwilligung", "schlagwort", "zielgruppe", "abgemeldet",
			"etiquette", "groupe", "consentement", "desabonn",
			"contacto", "etiqueta", "grupo", "consentimiento", "segmento",
			"contatt", "etichett", "gruppo", "gruppi", "consenso", "iscritt"},
		pages: []string{"/contacts", "/groups", "/segments", "/tags"},
	},
	"inbox": {
		about: "conversations: reading, replying, assigning, closing, internal notes, quick replies",
		words: []string{"gorusme", "donus yap", "kime", "ustlen", "ilgilen", "temsilci", "kapat", "thread", "respond", "give this", "hand over", "close this", "get back to", "talked", "wrote", "writes", "ask for", "asked", "asking", "istendi", "istedi", "istiyor", "sordu", "soruyor", "soruldu", "gefragt", "gewunscht", "demande par", "ont demande", "pidier", "preguntar", "hanno chiesto", "beantwort", "schliess", "ferme ", "contest", "cierra", "chiudi", "scritto", "escrib",
			"konusma", "sohbet", "gelen kutu", "mesaj", "yanit", "cevap", "bekleyen", "atan", "devral", "hazir cevap", "hazir yanit", "yaz", "sikayet",
			"conversation", "chat", "inbox", "message", "reply", "replies", "answer", "waiting", "assign", "unread", "respond", "complain",
			"unterhaltung", "gesprach", "posteingang", "nachricht", "antwort", "wartend", "wartet", "zuweis", "ungelesen", "beschwer",
			"boite de reception", "reponse", "repondre", "repond", "attente", "attribu", "non lu", "plainte",
			"conversacion", "bandeja", "mensaje", "respuesta", "responder", "responde", "espera", "asigna", "queja",
			"conversazion", "posta in arrivo", "messaggi", "rispost", "rispond", "attesa", "assegna", "reclam"},
		pages: []string{"/inbox"},
		with:  []string{"search_contacts", "get_contact"},
	},
	"messaging": {
		about: "the WhatsApp numbers, sending one message or template, a sent message's status",
		words: []string{"ilet", "ulasti mi",
			"gonder", "mesaj at", "numaralar", "numaram", "whatsapp numara", "hat ", "telefon numara",
			"send", "phone number", "our number", "whatsapp number", "delivered",
			"send", "sende", "schick", "nummer", "telefonnummer", "zugestellt",
			"envoy", "envoi", "numero", "livre",
			"envia", "envio", "enviar", "entregad",
			"invia", "invio", "numeri", "consegnat"},
		pages: []string{"/channels", "/settings/channels"},
		with:  []string{"list_templates", "search_contacts"},
	},
	"templates": {
		about: "message templates, template drafts, approval requests, offers",
		words: []string{"sablon", "taslak", "onay", "teklif", "kupon", "indirim",
			"template", "draft", "approval", "approve", "offer", "coupon", "discount",
			"vorlage", "entwurf", "genehmig", "freigabe", "angebot", "gutschein", "rabatt",
			"modele", "brouillon", "approbation", "offre", "remise",
			"plantilla", "borrador", "aprobacion", "oferta", "cupon", "descuento",
			"modell", "bozza", "bozze", "approvazion", "offert", "sconto"},
		pages: []string{"/templates", "/offers", "/approvals"},
		with:  []string{"list_phone_numbers"},
	},
	"campaigns": {
		about: "campaigns: drafts, checks, scheduling, pausing, results, comparing, campaign labels",
		words: []string{"gonderim", "duyur", "kac kisi", "okudu", "okumus", "ulasti", "blast", "mailing", "how many people", "reach", "promotion", "aktion", "wie viele", "combien de personnes", "lu ", "promotion", "promocion", "cuantas personas", "promozion", "quante persone",
			"kampanya", "toplu mesaj", "toplu gonder", "donusum", "okunma oran", "yanit oran", "duyuru",
			"campaign", "broadcast", "bulk", "newsletter", "read rate", "reply rate", "announce",
			"kampagne", "rundschreiben", "massen", "leserate", "ankundig",
			"campagne", "diffusion", "taux de lecture", "annonce",
			"campana", "difusion", "tasa de lectura", "anunci",
			"campagna", "broadcast", "tasso di lettura", "annunci"},
		pages: []string{"/campaigns"},
		with:  []string{"list_templates", "list_segments", "list_groups", "list_tags", "list_phone_numbers", "search_contacts"},
	},
	"automations": {
		about: "automations: their steps, switching them on or off, their runs",
		words: []string{"hos geldin", "kural", "kendiliginden", "rule", "bot", "robot", "regel", "regle", "regla", "regola",
			"otomasyon", "otomatik", "tetikle", "akis", "karsilama",
			"automation", "automatic", "trigger", "workflow", "flow", "welcome",
			"automatisier", "automatisch", "ausloser", "ablauf", "willkommen",
			"automatisation", "automatis", "automatique", "declencheur", "bienvenue",
			"automatizacion", "automatizar", "automatic", "disparador", "flujo", "bienvenida",
			"automazion", "automatic", "flusso", "benvenuto"},
		pages: []string{"/automations"},
		with:  []string{"list_templates", "list_tags", "list_groups", "list_ai_profiles", "list_phone_numbers"},
	},
	"webhooks": {
		about: "webhook endpoints of the workspace, test events, deliveries",
		words: []string{"webhook", "endpoint", "uc nokta", "entegrasyon", "integration", "integracion", "integrazion", "teslimat log"},
		pages: []string{"/settings/webhooks"},
	},
	"library": {
		about: "the media library's files",
		words: []string{"medya", "gorsel", "resim", "foto", "video", "dosya", "kutuphane", "belge",
			"media", "image", "picture", "photo", "file", "library", "document",
			"medien", "bild", "datei", "bibliothek", "dokument",
			"mediatheque", "fichier", "bibliotheque",
			"biblioteca", "imagen", "archivo", "documento",
			"libreria", "immagin", "multimedia"},
		pages: []string{"/library"},
	},
	"insights": {
		about: "results of a tag, segment or group, notifications, quiet hours, automatic-reply settings, Meta's prices, referrals, data requests",
		words: []string{"gece ", "geceleri", "ne kadar", "tutar", "kac lira", "sayi", "kac tane", "bu ay", "at night", "how much", "how many", "expensive", "nachts", "wie viel", "teuer", "combien", "la nuit", "cuanto", "cuesta", "por la noche", "quanto", "di notte", "davet kod",
			"rapor", "analiz", "istatistik", "bildirim", "sessiz saat", "fiyat", "ucret", "maliyet", "kac para", "davet", "referans", "veri talep", "performans", "ozet",
			"report", "analytic", "insight", "statistic", "notification", "quiet hour", "price", "pricing", "cost", "referral", "data request", "performance", "summary",
			"bericht", "analyse", "statistik", "benachrichtig", "ruhezeit", "preis", "kosten", "kostet", "empfehl", "datenanfrage", "ubersicht",
			"rapport", "statistique", "heures calmes", "prix", "tarif", "cout", "parrainage",
			"informe", "analisis", "estadistic", "notificacion", "horas de silencio", "precio", "coste", "costo", "referid", "resumen",
			"analisi", "notific", "ore di silenzio", "prezzo", "prezzi", "costi", "riepilogo"},
		pages: []string{"/overview", "/insights", "/notifications"},
		with:  []string{"list_tags", "list_segments", "list_groups", "list_campaigns"},
	},
	"market": {
		about: "the Market's extensions, what is installed, their settings",
		words: []string{"eklenti", "market ", "markett", "marketi", "kurulu", "yukle", "baglanti",
			"extension", "plugin", "plug in", "add on", "addon", "install", "app store",
			"erweiterung", "installier", "verbindung",
			"module", "installe", "boutique",
			"extension", "instal", "complemento", "conexion",
			"estension", "componente", "connession"},
		pages: []string{"/market", "/extensions"},
	},
	"ai_profiles": {
		about: "AI profiles (the numbers' AI agents) and handing a conversation to the AI",
		words: []string{"asistan", "ton ", "tonunu", "tone",
			"yapay zeka", "ai", "bot", "robot", "profil", "talimat",
			"artificial intelligence", "agent", "profile", "instruction",
			"ki", "kunstliche intelligenz", "anweisung",
			"ia", "intelligence artificielle", "consigne", "inteligencia artificial", "perfil", "instruccion",
			"intelligenza artificiale", "profilo", "istruzion"},
		pages: []string{"/ai-profiles", "/settings/ai"},
		with:  []string{"list_conversations", "list_phone_numbers"},
	},
	"support": {
		about: "the workspace's support tickets with Messora's own team",
		words: []string{"messora destek", "destek", "messora ekib", "ariza", "hata bildir",
			"messora support", "support", "bug ", "bugs", "problem with messora",
			"hilfe", "fehler", "assistance", "assistenza", "soporte", "ayuda", "aide", "supporto"},
		pages: []string{"/support"},
	},
	"departments": {
		about: "departments, their members and routing, moving a conversation to another department, who is available",
		words: []string{"mola", "cevrimici", "cevrim ici", "online", "nobet", "vardiya", "shift", "colleague", "kollege", "collegue", "companero", "collega", "satis ekib",
			"departman", "birim", "ekip", "yonlendir", "aktar", "musait", "molada", "durumum", "temsilci",
			"department", "team", "routing", "route", "transfer", "available", "my status", "on a break", "agent",
			"abteilung", "weiterleit", "ubertrag", "verfugbar", "pause", "mitarbeit",
			"departement", "service", "equipe", "transfere", "disponib",
			"departamento", "equipo", "transferir", "transfiere", "agente",
			"reparto", "reparti", "squadra", "trasferi"},
		pages: []string{"/departments", "/settings/departments"},
		with:  []string{"list_conversations", "get_conversation"},
	},
	"tickets": {
		about: "numbered tickets about a contact: opening, changing, answering, internal notes",
		words: []string{"ticket", "talep", "kayit ac", "is kaydi",
			"case", "request", "vorgang", "anfrage", "demande", "dossier", "solicitud", "caso", "incidencia", "richiest", "segnalazion"},
		pages: []string{"/tickets"},
		with:  []string{"search_contacts", "get_contact", "list_departments"},
	},
	"knowledge": {
		about: "the knowledge base the company's AI answers from: sources, pages, questions with answers",
		words: []string{"cevapsiz", "yanitsiz", "cevaplayama", "yanitlayama", "cevaplanama", "yanitlanama", "bilemedi", "bilmedigi", "unanswered", "could not answer", "couldn t answer", "unbeantwortet", "nicht beantwort", "sans reponse", "pas su repondre", "sin respuesta", "sin responder", "no supo", "senza risposta", "non ha saputo",
			"bilgi banka", "bilgi taban", "kaynak", "sss", "sikca sorulan",
			"knowledge", "faq", "source", "wissen", "quelle", "base de connaissance", "connaissances", "source", "base de conocimiento", "conocimiento", "fuente",
			"base di conoscenza", "conoscenz", "fonte", "fonti"},
		pages: []string{"/ai-knowledge"},
		with:  []string{"list_ai_profiles"},
	},
	"iys": {
		about: "İYS (the Turkish consent register): whether it applies, opt-outs to report, what templates lack, its settings",
		words: []string{"iys", "ileti yonetim", "mersis", "ticari ileti"},
		pages: []string{"/iys", "/settings/iys"},
	},
	"stores": {
		about: "connected online stores and the orders of a conversation's customer",
		words: []string{"magaza", "siparis", "urun", "kargo", "store", "shop", "order", "shipment", "product",
			"geschaft", "laden", "bestell", "versand", "boutique", "commande", "livraison", "tienda", "pedido", "negozio", "ordin", "spedizion"},
		pages: []string{"/stores"},
		with:  []string{"list_conversations", "search_contacts"},
	},
	"workspace": {
		about: "the workspace's settings, team members and roles, AI usage and credits, the audit log, failed background jobs, support's access",
		words: []string{"ayar", "uye", "ekip", "ekib", "calisan", "rol", "yetki", "denetim", "kim degistir", "kim sil", "kredi", "ai kullanim", "yapay zeka kullanim", "bolge", "basarisiz is",
			"setting", "member", "team", "staff", "role", "permission", "audit", "who changed", "who deleted", "credit", "ai usage", "region", "failed job",
			"einstellung", "mitglied", "rolle", "berechtigung", "protokoll", "wer hat", "guthaben",
			"parametre", "reglage", "membre", "equipe", "autorisation", "journal", "qui a",
			"ajuste", "configuracion", "miembro", "equipo", "permiso", "auditoria", "registro", "quien ha",
			"impostazion", "membri", "membro", "ruol", "permess", "registro", "chi ha", "crediti"},
		pages: []string{"/settings"},
	},
}

// foldLetters are the letters decomposition does not take apart.
var foldLetters = strings.NewReplacer("ı", "i", "ß", "ss", "œ", "oe", "æ", "ae", "ø", "o")

// foldText is text in lower case without accents, its words separated by one
// space.
func foldText(text string) string {
	var b strings.Builder
	space := true
	for _, r := range norm.NFD.String(foldLetters.Replace(strings.ToLower(text))) {
		switch {
		case unicode.Is(unicode.Mn, r):
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			b.WriteRune(r)
			space = false
		case !space:
			b.WriteByte(' ')
			space = true
		}
	}
	return strings.TrimSpace(b.String())
}

// shortWord is a word too short to be the start of others ("ai" in "aile").
const shortWord = 3

// mentions reports whether folded text has a word that starts with word (a
// short one: is it).
func mentions(text, word string) bool {
	padded := " " + text + " "
	if len(strings.TrimSpace(word)) < shortWord {
		return strings.Contains(padded, " "+strings.TrimSpace(word)+" ")
	}
	return strings.Contains(padded, " "+word)
}

// packsOf are the packs folded text is about.
func packsOf(text string) []string {
	var out []string
	for _, c := range mcp.Categories {
		if slices.ContainsFunc(packTopics[c.Key].words, func(w string) bool { return mentions(text, w) }) {
			out = append(out, c.Key)
		}
	}
	return out
}

// topic is what a model call is about.
type topic struct {
	// texts are the member's messages, the current one last.
	texts []string
	page  string
	// used are the tools the conversation called.
	used []string
	// opened are the packs the model asked for.
	opened []string
}

// topicOf reads the topic from the earlier turns and the run's parts.
func topicOf(hist []ai.Message, parts []Part, page string) topic {
	t := topic{page: page}
	users := 0
	for _, m := range slices.Backward(hist) {
		if users > recentTurns {
			break
		}
		switch m.Role {
		case ai.RoleUser:
			users++
			t.texts = append([]string{withoutFiles(m.Text)}, t.texts...)
		case ai.RoleAssistant:
			for _, c := range m.ToolCalls {
				t.addCall(c.Name, c.Arguments)
			}
		}
	}
	for _, p := range parts {
		if p.Type == PartTool {
			t.addCall(p.Name, p.Args)
		}
	}
	return t
}

func (t *topic) addCall(name string, args json.RawMessage) {
	if name != toolOpenTools {
		t.used = append(t.used, name)
		return
	}
	t.opened = append(t.opened, openArgs(args)...)
}

// openArgs are the packs an open_tools call names.
func openArgs(args json.RawMessage) []string {
	var a struct {
		Areas []string `json:"areas"`
	}
	_ = json.Unmarshal(args, &a)
	return a.Areas
}

// chooseTools are the tools of tools (the member's) to offer about t, in the
// catalogue's order, and the packs left closed.
func chooseTools(tools []*mcp.Tool, t topic) (offered []*mcp.Tool, closed []string) {
	if len(tools) <= allToolsUpTo {
		return tools, nil
	}
	packs, names := map[string]bool{}, map[string]bool{}
	for _, n := range alwaysOffered {
		names[n] = true
	}
	open := func(pack string) {
		packs[pack] = true
		for _, n := range packTopics[pack].with {
			names[n] = true
		}
	}
	for _, p := range t.opened {
		open(p)
	}
	for i, text := range t.texts {
		found := packsOf(foldText(text))
		// The current question decides; earlier ones speak only when it
		// names nothing itself.
		if i < len(t.texts)-1 && len(packsOf(foldText(t.texts[len(t.texts)-1]))) > 0 {
			continue
		}
		for _, p := range found {
			open(p)
		}
	}
	for pack, pt := range packTopics {
		if slices.ContainsFunc(pt.pages, func(p string) bool {
			return t.page == p || strings.HasPrefix(t.page, p+"/") || strings.HasPrefix(t.page, p+"?")
		}) {
			open(pack)
		}
	}
	// A tool in use keeps its pack: the next step usually needs its
	// neighbours, and an approved call's follow-up too.
	for _, tool := range tools {
		if slices.Contains(t.used, tool.Name) && !slices.Contains(alwaysOffered, tool.Name) {
			open(tool.Category)
		}
	}
	if len(packs) == 0 {
		for _, p := range usualPacks {
			open(p)
		}
	}
	has := map[string]bool{}
	for _, tool := range tools {
		if packs[tool.Category] || names[tool.Name] {
			offered = append(offered, tool)
			continue
		}
		has[tool.Category] = true
	}
	for _, c := range mcp.Categories {
		if has[c.Key] && !packs[c.Key] {
			closed = append(closed, c.Key)
		}
	}
	return offered, closed
}

// openTool is the assistant's own tool that adds packs to the next call. It
// names every tool that was left out, so the model knows what the member can
// do and never answers that something is impossible because of the choice.
func openTool(tools []*mcp.Tool, closed []string) ai.Tool {
	var b strings.Builder
	b.WriteString("Loads the tools of other areas of the workspace; they are there from your next step on. " +
		"Only the tools that seem to fit the question are loaded at first: when a tool named here does the job better than yours, call this first, " +
		"and never say that something cannot be done before you looked here. Areas and their tools:")
	enum := make([]any, len(closed))
	for i, k := range closed {
		enum[i] = k
		b.WriteString("\n- " + k + " (" + packTopics[k].about + "): ")
		first := true
		for _, t := range tools {
			if t.Category != k {
				continue
			}
			if !first {
				b.WriteString(", ")
			}
			b.WriteString(t.Name)
			first = false
		}
	}
	return ai.Tool{Name: toolOpenTools, Description: b.String(), Parameters: map[string]any{
		"type": "object", "additionalProperties": false, "required": []any{"areas"},
		"properties": map[string]any{"areas": map[string]any{"type": "array", "minItems": 1, "items": map[string]any{"type": "string", "enum": enum}}},
	}}
}

// openedResult answers an open_tools call: the tools the areas bring.
func openedResult(tools []*mcp.Tool, areas []string) (string, bool) {
	type entry struct {
		Name  string `json:"name"`
		Title string `json:"title"`
	}
	var out []entry
	for _, t := range tools {
		if slices.Contains(areas, t.Category) {
			out = append(out, entry{t.Name, t.Title})
		}
	}
	if len(out) == 0 {
		return errorJSON("UNKNOWN_AREA", "The member has no tools in these areas"), false
	}
	b, _ := json.Marshal(map[string]any{"data": out})
	return string(b), true
}
