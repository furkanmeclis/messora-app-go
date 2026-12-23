package notify

import (
	"strconv"
	"strings"
	"time"
)

// Kind names a notification event ("<area>.<event>").
type Kind string

// The catalogue (docs/NOTIFICATIONS.md). Adding a kind: a Def below with
// its words in both languages; producers call Send with it.
const (
	ConversationAssigned Kind = "conversation.assigned"
	ConversationMessage  Kind = "conversation.message"
	NoteMention          Kind = "note.mention"
	HandoffToMe          Kind = "conversation.handoff"
	CampaignFinished     Kind = "campaign.finished"
	CampaignFailed       Kind = "campaign.failed"
	CampaignResumed      Kind = "campaign.resumed"
	CampaignNotResumed   Kind = "campaign.not_resumed"
	ImportFinished       Kind = "import.finished"
	AutomationFailed     Kind = "automation.failed"
	ChannelDisconnected  Kind = "channel.disconnected"
	ChannelSyncFailed    Kind = "channel.sync_failed"
	PlanLimitApproaching Kind = "plan.limit_approaching"
	PlanLimitReached     Kind = "plan.limit_reached"
	PaymentDue           Kind = "billing.payment_due"
	PaymentFailed        Kind = "billing.payment_failed"
	ExtensionPause       Kind = "billing.extension_pause"
	SupportReply         Kind = "support.reply"
	SecurityNewLogin     Kind = "security.new_login"
	// İYS (docs/IYS.md): an opt-out to report, a report near its
	// deadline, a report İYS did not take, credentials İYS refused.
	IYSOptOut           Kind = "iys.opt_out"
	IYSReportDue        Kind = "iys.report_due"
	IYSReportFailed     Kind = "iys.report_failed"
	IYSConnectionFailed Kind = "iys.connection_failed"
)

// Channel is a way a notification reaches a person.
type Channel string

// Channels.
const (
	InApp Channel = "in_app"
	Push  Channel = "push" // web push (browsers)
	// MobilePush is the mobile app's push (Expo), docs/MOBILE.md.
	MobilePush Channel = "mobile_push"
	Email      Channel = "email"
)

// AllChannels in display order.
var AllChannels = []Channel{InApp, Push, MobilePush, Email}

// Channels is a channel switch set (fields in AllChannels order).
type Channels struct {
	InApp      bool `json:"in_app"`
	Push       bool `json:"push"`
	MobilePush bool `json:"mobile_push"`
	Email      bool `json:"email"`
}

// Get reports whether c is on.
func (c Channels) Get(ch Channel) bool {
	switch ch {
	case InApp:
		return c.InApp
	case Push:
		return c.Push
	case MobilePush:
		return c.MobilePush
	case Email:
		return c.Email
	}
	return false
}

// Set switches c on or off.
func (c *Channels) Set(ch Channel, on bool) {
	switch ch {
	case InApp:
		c.InApp = on
	case Push:
		c.Push = on
	case MobilePush:
		c.MobilePush = on
	case Email:
		c.Email = on
	}
}

// Words are a kind's title and body in one language. Placeholders are
// {name}; {count} is the number of events a coalesced notification
// gathers. TitleMany, when set, is used for count > 1.
type Words struct {
	Title, TitleMany, Body string
}

// Def describes a kind.
type Def struct {
	Kind     Kind
	Category string
	// Defaults are the channels a person gets without a preference.
	Defaults Channels
	// Locked channels cannot be turned off (security notices in-app).
	Locked []Channel
	// Coalesce folds repeated events about the same object (GroupKey)
	// into one unread notification while it is younger than this.
	Coalesce time.Duration
	// Urgency of the push message (RFC 8030).
	Urgency string
	TR, EN  Words
	// More are the words in further languages (de, fr, it, es); English
	// stands in for a language a kind lacks.
	More map[string]Words
}

// Categories in display order.
var Categories = []string{"inbox", "campaigns", "contacts", "automations", "channels", "billing", "support", "security", "compliance"}

var defs = []Def{
	{Kind: ConversationAssigned, Category: "inbox", Defaults: Channels{true, true, true, true}, Coalesce: 10 * time.Minute, Urgency: "high",
		TR: Words{Title: "{actor} size bir konuşma atadı", Body: "{contact}"},
		EN: Words{Title: "{actor} assigned you a conversation", Body: "{contact}"}},
	{Kind: ConversationMessage, Category: "inbox", Defaults: Channels{true, true, true, false}, Coalesce: 15 * time.Minute, Urgency: "high",
		TR: Words{Title: "{contact} kişisinden yeni mesaj", TitleMany: "{contact} kişisinden {count} yeni mesaj", Body: "{preview}"},
		EN: Words{Title: "New message from {contact}", TitleMany: "{count} new messages from {contact}", Body: "{preview}"}},
	{Kind: NoteMention, Category: "inbox", Defaults: Channels{true, true, true, true}, Coalesce: 10 * time.Minute, Urgency: "high",
		TR: Words{Title: "{actor} bir notta sizden bahsetti", TitleMany: "{actor} notlarda sizden {count} kez bahsetti", Body: "{preview}"},
		EN: Words{Title: "{actor} mentioned you in a note", TitleMany: "{actor} mentioned you in {count} notes", Body: "{preview}"}},
	{Kind: HandoffToMe, Category: "inbox", Defaults: Channels{true, true, true, true}, Coalesce: 10 * time.Minute, Urgency: "high",
		TR: Words{Title: "Bir konuşma size devredildi", Body: "{contact}"},
		EN: Words{Title: "A conversation was handed over to you", Body: "{contact}"}},
	{Kind: CampaignFinished, Category: "campaigns", Defaults: Channels{true, false, false, true},
		TR: Words{Title: "Kampanya tamamlandı: {campaign}", Body: "{recipients} alıcı"},
		EN: Words{Title: "Campaign finished: {campaign}", Body: "{recipients} recipients"}},
	{Kind: CampaignFailed, Category: "campaigns", Defaults: Channels{true, true, true, true}, Urgency: "high",
		TR: Words{Title: "Kampanya durdu: {campaign}", Body: "{reason}"},
		EN: Words{Title: "Campaign stopped: {campaign}", Body: "{reason}"}},
	// After a disconnected WhatsApp account was connected again.
	{Kind: CampaignResumed, Category: "campaigns", Defaults: Channels{true, true, true, false},
		TR: Words{Title: "Kampanya devam ediyor: {campaign}", Body: "WhatsApp yeniden bağlandı. Kalan {remaining} kişiye gönderiliyor."},
		EN: Words{Title: "Campaign resumed: {campaign}", Body: "WhatsApp is connected again. Sending to the remaining {remaining} people."}},
	{Kind: CampaignNotResumed, Category: "campaigns", Defaults: Channels{true, true, true, true}, Urgency: "high",
		TR: Words{Title: "Kampanya devam etmedi: {campaign}", Body: "WhatsApp yeniden bağlandı, ama kampanya kaldığı yerden sürmüyor. {reason}"},
		EN: Words{Title: "Campaign did not continue: {campaign}", Body: "WhatsApp is connected again, but the campaign did not go on. {reason}"}},
	{Kind: ImportFinished, Category: "contacts", Defaults: Channels{true, false, false, false},
		TR: Words{Title: "Kişi içe aktarma bitti: {file}", Body: "{created} yeni, {updated} güncellendi, {failed} hatalı"},
		EN: Words{Title: "Contact import finished: {file}", Body: "{created} new, {updated} updated, {failed} failed"}},
	{Kind: AutomationFailed, Category: "automations", Defaults: Channels{true, false, false, true}, Coalesce: time.Hour,
		TR: Words{Title: "Otomasyon hata verdi: {automation}", TitleMany: "Otomasyon {count} kez hata verdi: {automation}", Body: "{reason}"},
		EN: Words{Title: "Automation failed: {automation}", TitleMany: "Automation failed {count} times: {automation}", Body: "{reason}"}},
	// Nothing can be sent until someone connects the account again.
	{Kind: ChannelDisconnected, Category: "channels", Defaults: Channels{true, true, true, true}, Locked: []Channel{InApp}, Urgency: "high",
		TR: Words{Title: "WhatsApp bağlantısı kesildi: {account}", Body: "{reason} Yeniden bağlanana kadar mesaj gönderilmez; gelen kutusundan yazılanlar bekler, kampanyalar duraklatılır."},
		EN: Words{Title: "WhatsApp is disconnected: {account}", Body: "{reason} Nothing is sent until it is connected again; inbox replies wait and campaigns are paused."}},
	// A coexistence number works, but its app's data did not come.
	{Kind: ChannelSyncFailed, Category: "channels", Defaults: Channels{true, true, true, true}, Urgency: "normal",
		TR: Words{Title: "WhatsApp verileri aktarılamadı: {account}", Body: "{what} WhatsApp Business uygulamasından alınamadı ve süre doldu. {state} Yeniden denemek için telefondaki uygulamada bağlantıyı kesin, sonra numarayı yeniden bağlayın."},
		EN: Words{Title: "WhatsApp data was not transferred: {account}", Body: "{what} could not be taken from the WhatsApp Business app and the time for it is over. {state} To try again, disconnect in the app on your phone, then connect the number again."}},
	{Kind: PlanLimitApproaching, Category: "billing", Defaults: Channels{true, false, false, true}, Coalesce: 24 * time.Hour,
		TR: Words{Title: "Plan limitine yaklaştınız: {resource}", Body: "{used} / {limit}"},
		EN: Words{Title: "You are close to your plan's limit: {resource}", Body: "{used} / {limit}"}},
	{Kind: PlanLimitReached, Category: "billing", Defaults: Channels{true, true, true, true}, Coalesce: 24 * time.Hour, Urgency: "high",
		TR: Words{Title: "Plan limitine ulaştınız: {resource}", Body: "{used} / {limit}"},
		EN: Words{Title: "You reached your plan's limit: {resource}", Body: "{used} / {limit}"}},
	// Billing e-mails go out from the billing module already.
	{Kind: PaymentDue, Category: "billing", Defaults: Channels{true, false, false, false}, Coalesce: 24 * time.Hour,
		TR: Words{Title: "Ödeme günü yaklaşıyor", Body: "{summary}"},
		EN: Words{Title: "A payment is due soon", Body: "{summary}"}},
	{Kind: PaymentFailed, Category: "billing", Defaults: Channels{true, true, true, false}, Coalesce: 24 * time.Hour, Urgency: "high",
		TR: Words{Title: "Ödeme alınamadı", Body: "{summary}"},
		EN: Words{Title: "A payment failed", Body: "{summary}"}},
	// The extension_pause_notice e-mail goes out from the billing module.
	{Kind: ExtensionPause, Category: "billing", Defaults: Channels{true, false, false, false}, Coalesce: 24 * time.Hour,
		TR: Words{Title: "Bazı eklentiler duraklatılacak", Body: "{summary}"},
		EN: Words{Title: "Some extensions will be paused", Body: "{summary}"}},
	// The branded support_reply e-mail goes out from the support module.
	{Kind: SupportReply, Category: "support", Defaults: Channels{true, true, true, false}, Coalesce: 10 * time.Minute,
		TR: Words{Title: "Destek talebinize yanıt geldi", Body: "{subject}"},
		EN: Words{Title: "Support replied to your request", Body: "{subject}"}},
	// The sign-in alert is e-mailed by identity; in-app it cannot be off.
	{Kind: SecurityNewLogin, Category: "security", Defaults: Channels{true, false, false, false}, Locked: []Channel{InApp},
		TR: Words{Title: "Yeni bir cihazdan giriş yapıldı", Body: "{device} · {ip}"},
		EN: Words{Title: "New sign-in from another device", Body: "{device} · {ip}"}},
	{Kind: IYSOptOut, Category: "compliance", Defaults: Channels{true, false, false, true}, Coalesce: time.Hour,
		TR: Words{Title: "İYS'ye bildirilecek ret: {contact}", TitleMany: "İYS'ye bildirilecek {count} ret", Body: "{phone} pazarlama mesajlarını durdurdu. Son gün: {due}"},
		EN: Words{Title: "Opt-out to report to İYS: {contact}", TitleMany: "{count} opt-outs to report to İYS", Body: "{phone} stopped marketing messages. Due: {due}"},
		More: map[string]Words{
			"de": {Title: "An İYS zu meldender Widerspruch: {contact}", TitleMany: "{count} an İYS zu meldende Widersprüche", Body: "{phone} hat Marketingnachrichten abbestellt. Frist: {due}"},
			"fr": {Title: "Opposition à déclarer à l'İYS : {contact}", TitleMany: "{count} oppositions à déclarer à l'İYS", Body: "{phone} a refusé les messages marketing. Échéance : {due}"},
			"it": {Title: "Opposizione da comunicare a İYS: {contact}", TitleMany: "{count} opposizioni da comunicare a İYS", Body: "{phone} ha rifiutato i messaggi di marketing. Scadenza: {due}"},
			"es": {Title: "Baja que comunicar a İYS: {contact}", TitleMany: "{count} bajas que comunicar a İYS", Body: "{phone} dejó de recibir mensajes de marketing. Plazo: {due}"},
		}},
	{Kind: IYSReportDue, Category: "compliance", Defaults: Channels{true, true, true, true}, Coalesce: 24 * time.Hour, Urgency: "high",
		TR: Words{Title: "İYS bildirimleri onay bekliyor", Body: "{count} ret bildiriminin süresi bir iş günü içinde doluyor (en erken {due})."},
		EN: Words{Title: "İYS reports are waiting for approval", Body: "{count} opt-out reports are due within one business day (the first at {due})."},
		More: map[string]Words{
			"de": {Title: "İYS-Meldungen warten auf Freigabe", Body: "{count} Widerspruchsmeldungen sind innerhalb eines Werktags fällig (die erste am {due})."},
			"fr": {Title: "Des déclarations İYS sont en attente de votre accord", Body: "{count} déclarations d'opposition arrivent à échéance sous un jour ouvré (la première le {due})."},
			"it": {Title: "Comunicazioni İYS in attesa di approvazione", Body: "{count} comunicazioni di opposizione scadono entro un giorno lavorativo (la prima il {due})."},
			"es": {Title: "Comunicaciones a İYS pendientes de aprobación", Body: "{count} comunicaciones de baja vencen en un día hábil (la primera el {due})."},
		}},
	{Kind: IYSReportFailed, Category: "compliance", Defaults: Channels{true, true, true, true}, Urgency: "high",
		TR: Words{Title: "İYS bildirimi gönderilemedi: {phone}", Body: "Entegratörünüz bildirimi üç kez kabul etmedi. Son gün: {due}. Ayarları kontrol edip yeniden deneyin."},
		EN: Words{Title: "An İYS report could not be sent: {phone}", Body: "Your integrator did not take the report three times. Due: {due}. Check the settings and try again."},
		More: map[string]Words{
			"de": {Title: "Eine İYS-Meldung konnte nicht gesendet werden: {phone}", Body: "Ihr Integrator hat die Meldung dreimal nicht angenommen. Frist: {due}. Prüfen Sie die Einstellungen und versuchen Sie es erneut."},
			"fr": {Title: "Une déclaration İYS n'a pas pu être envoyée : {phone}", Body: "Votre intégrateur a refusé la déclaration trois fois. Échéance : {due}. Vérifiez les réglages et réessayez."},
			"it": {Title: "Una comunicazione İYS non è stata inviata: {phone}", Body: "Il tuo integratore non ha accettato la comunicazione per tre volte. Scadenza: {due}. Controlla le impostazioni e riprova."},
			"es": {Title: "No se pudo enviar una comunicación a İYS: {phone}", Body: "Tu integrador no aceptó la comunicación tres veces. Plazo: {due}. Revisa los ajustes y vuelve a intentarlo."},
		}},
	{Kind: IYSConnectionFailed, Category: "compliance", Defaults: Channels{true, true, true, true}, Coalesce: 24 * time.Hour, Urgency: "high",
		TR: Words{Title: "İYS bağlantısı çalışmıyor", Body: "Entegratörünüz bilgilerinizi kabul etmedi. Bağlantıyı yeniden test edene kadar +90 numaralara pazarlama şablonları İYS'ye sorulamaz."},
		EN: Words{Title: "The İYS connection stopped working", Body: "Your integrator refused your credentials. Until the connection is tested again, İYS cannot be asked about marketing templates to +90 numbers."},
		More: map[string]Words{
			"de": {Title: "Die İYS-Verbindung funktioniert nicht mehr", Body: "Ihr Integrator hat Ihre Zugangsdaten abgelehnt. Bis die Verbindung erneut getestet ist, kann İYS zu Marketingvorlagen an +90-Nummern nicht befragt werden."},
			"fr": {Title: "La connexion İYS ne fonctionne plus", Body: "Votre intégrateur a refusé vos identifiants. Tant que la connexion n'est pas testée à nouveau, l'İYS ne peut pas être consulté pour les modèles marketing vers les numéros +90."},
			"it": {Title: "La connessione İYS non funziona più", Body: "Il tuo integratore ha rifiutato le credenziali. Finché la connessione non viene testata di nuovo, i numeri +90 non vengono verificati in İYS per i modelli di marketing."},
			"es": {Title: "La conexión con İYS dejó de funcionar", Body: "Tu integrador rechazó tus credenciales. Hasta que vuelvas a probar la conexión, no se puede consultar İYS para plantillas de marketing a números +90."},
		}},
}

var byKind = func() map[Kind]Def {
	m := make(map[Kind]Def, len(defs))
	for _, d := range defs {
		m[d.Kind] = d
	}
	return m
}()

// Lookup returns kind's definition.
func Lookup(k Kind) (Def, bool) {
	d, ok := byKind[k]
	return d, ok
}

// Defs returns the catalogue in display order.
func Defs() []Def { return append([]Def(nil), defs...) }

// IsLocked reports whether ch of d cannot be turned off.
func (d Def) IsLocked(ch Channel) bool {
	for _, l := range d.Locked {
		if l == ch {
			return true
		}
	}
	return false
}

// Render returns the title and body of d in locale ("tr" or English) for
// params and count. Unknown placeholders become empty; text is cut to
// what the table holds.
func (d Def) Render(locale string, params map[string]string, count int) (title, body string) {
	w, lang := d.EN, "en"
	l := strings.ToLower(locale)
	if strings.HasPrefix(l, "tr") {
		w, lang = d.TR, "tr"
	} else if len(l) >= 2 {
		if m, ok := d.More[l[:2]]; ok {
			w, lang = m, l[:2]
		}
	}
	tpl := w.Title
	if count > 1 && w.TitleMany != "" {
		tpl = w.TitleMany
	}
	title = clip(fill(tpl, params, lang, count), 200)
	body = clip(fill(w.Body, params, lang, count), 1000)
	if strings.Trim(title, " ·:") == "" {
		title = string(d.Kind)
	}
	return title, strings.Trim(body, " ·")
}

// fill replaces the placeholders of tpl; a parameter "name.<lang>" (e.g.
// "summary.tr") wins over "name" in that language.
func fill(tpl string, params map[string]string, lang string, count int) string {
	var b strings.Builder
	for {
		i := strings.IndexByte(tpl, '{')
		if i < 0 {
			b.WriteString(tpl)
			break
		}
		j := strings.IndexByte(tpl[i:], '}')
		if j < 0 {
			b.WriteString(tpl)
			break
		}
		b.WriteString(tpl[:i])
		name := tpl[i+1 : i+j]
		if name == "count" {
			b.WriteString(strconv.Itoa(count))
		} else if v, ok := params[name+"."+lang]; ok {
			b.WriteString(oneLine(v))
		} else {
			b.WriteString(oneLine(params[name]))
		}
		tpl = tpl[i+j+1:]
	}
	return strings.TrimSpace(b.String())
}

func oneLine(s string) string { return strings.Join(strings.Fields(s), " ") }

func clip(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n-1]) + "…"
}
