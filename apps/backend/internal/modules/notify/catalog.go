package notify

import (
	"strconv"
	"strings"
	"time"
)

// Kind names a notification event ("<area>.<event>").
type Kind string

// The catalogue (docs/NOTIFICATIONS.md). Adding a kind: a Def below with
// its words in all six languages; producers call Send with it.
const (
	ConversationAssigned Kind = "conversation.assigned"
	ConversationMessage  Kind = "conversation.message"
	// ConversationWaiting: a customer has waited longer than the company's
	// waiting time in a conversation of the person; ConversationUnassigned:
	// nobody has taken one (to those who can). Once per wait.
	ConversationWaiting    Kind = "conversation.waiting"
	ConversationUnassigned Kind = "conversation.unassigned"
	// ConversationAIHandoff: the AI handed a conversation over and nobody has
	// taken it yet (to those who can), at once and an hour later.
	ConversationAIHandoff Kind = "conversation.ai_handoff"
	// ConversationsHandedOver: a colleague's open conversations were handed
	// to the person (or their department) at once.
	ConversationsHandedOver Kind = "conversation.bulk_handover"
	NoteMention             Kind = "note.mention"
	// AssistantTeamQuestion: the AI asks the team what it does not know (to
	// those who can answer the customer). It ends with the question.
	AssistantTeamQuestion Kind = "assistant.team_question"
	// AssistantColleagueQuestion: a colleague asks the person something
	// through Ora; AssistantColleagueAnswer: how their own question ended.
	AssistantColleagueQuestion Kind = "assistant.colleague_question"
	AssistantColleagueAnswer   Kind = "assistant.colleague_answer"
	HandoffToMe                Kind = "conversation.handoff"
	// What Ora does by itself (docs/ASSISTANT.md "Ora's own work"), each to the
	// member whose routine it is: the summary of the night, the result of a
	// job, suggestions for the AI profiles, and a routine that could not run.
	RoutineSummary     Kind = "routine.summary"
	RoutineResult      Kind = "routine.result"
	RoutineSuggestions Kind = "routine.suggestions"
	RoutineProblem     Kind = "routine.problem"
	CampaignFinished   Kind = "campaign.finished"
	CampaignFailed     Kind = "campaign.failed"
	CampaignResumed    Kind = "campaign.resumed"
	CampaignNotResumed Kind = "campaign.not_resumed"
	// CampaignCategory: a campaign stopped because Meta moved its template
	// to another category (or could not be asked for it); somebody decides.
	CampaignCategory Kind = "campaign.category_changed"
	// CampaignAwaitingApproval: another system left a draft with an API key;
	// somebody who may start campaigns checks it.
	CampaignAwaitingApproval Kind = "campaign.awaiting_approval"
	ImportFinished           Kind = "import.finished"
	// AssistantFileReady, AssistantFileFailed: a file the assistant prepared
	// in the background, to the member who asked for it.
	AssistantFileReady   Kind = "assistant.file_ready"
	AssistantFileFailed  Kind = "assistant.file_failed"
	AutomationFailed     Kind = "automation.failed"
	ChannelDisconnected  Kind = "channel.disconnected"
	ChannelSyncFailed    Kind = "channel.sync_failed"
	PlanLimitApproaching Kind = "plan.limit_approaching"
	PlanLimitReached     Kind = "plan.limit_reached"
	PaymentDue           Kind = "billing.payment_due"
	PaymentFailed        Kind = "billing.payment_failed"
	ExtensionPause       Kind = "billing.extension_pause"
	SupportReply         Kind = "support.reply"
	// AnswerReviewsOn: the team's answers are reviewed from now on (to
	// everybody, docs/ANSWER_REVIEWS.md); AnswerReviewObjection: a member
	// disagrees with a review; AnswerReviewDecided: what became of it.
	AnswerReviewsOn       Kind = "answer_review.on"
	AnswerReviewObjection Kind = "answer_review.objection"
	AnswerReviewDecided   Kind = "answer_review.decided"
	SecurityNewLogin      Kind = "security.new_login"
	ApprovalRequested     Kind = "approval.requested"
	ApprovalDecided       Kind = "approval.decided"
	// AIAccessLost: the company lost AI access (departments spec D24).
	AIAccessLost Kind = "ai.access_lost"
	// ClassifierUnavailable: the external classifier failed five times in
	// a row and is skipped for five minutes (departments spec D7).
	ClassifierUnavailable Kind = "classifier.unavailable"
	// ConversationTransferredIn: a conversation was transferred to the
	// person's department (its leads) or to them.
	ConversationTransferredIn Kind = "conversation.transferred_in"
	// NoteDepartmentMention: an internal note mentions the person's
	// department (@code, departments-notes).
	NoteDepartmentMention Kind = "note.department_mention"
	// TicketAssigned: a ticket was assigned to the person
	// (departments-tickets).
	TicketAssigned Kind = "ticket.assigned"
	// TicketCustomerReplied: the customer wrote in the conversation of a
	// ticket assigned to the person.
	TicketCustomerReplied Kind = "ticket.customer_replied"
	// SLAWarning: a response or resolution target is near (departments-sla).
	SLAWarning Kind = "sla.warning"
	// SLABreached: a target passed.
	SLABreached Kind = "sla.breached"
	// ConversationWindowClosing: the customer's 24-hour window closes in
	// two hours.
	ConversationWindowClosing Kind = "conversation.window_closing"
	// İYS (docs/IYS.md): an opt-out to report, a report near its
	// deadline, a report İYS did not take, credentials İYS refused.
	IYSOptOut           Kind = "iys.opt_out"
	IYSReportDue        Kind = "iys.report_due"
	IYSReportFailed     Kind = "iys.report_failed"
	IYSConnectionFailed Kind = "iys.connection_failed"
	// Warnings of a provider's team (docs/PARTNERS.md "Warnings"): a
	// sub-customer is low on credits; many sends failed.
	PartnerCreditLow   Kind = "partner.credit_low"
	PartnerSendsFailed Kind = "partner.sends_failed"
	// What Meta decided about a message template (docs/NOTIFICATIONS.md):
	// to the member who submitted it, owners and admins.
	TemplateApproved        Kind = "template.approved"
	TemplateRejected        Kind = "template.rejected"
	TemplatePaused          Kind = "template.paused"
	TemplateDisabled        Kind = "template.disabled"
	TemplateQualityDropped  Kind = "template.quality_dropped"
	TemplateCategoryChanged Kind = "template.category_changed"
)

// Languages are the languages of the panel and the app. Every kind has its
// words in all of them.
var Languages = []string{"tr", "en", "de", "es", "fr", "it"}

// InLanguages adds words (by language code) to params as the placeholder
// {name}: each reader gets the one in their language. It returns params.
func InLanguages(params map[string]string, name string, words map[string]string) map[string]string {
	for lang, w := range words {
		params[name+"."+lang] = w
	}
	return params
}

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
// gathers. TitleMany and BodyMany, when set, are used for count > 1.
type Words struct {
	Title, TitleMany, Body, BodyMany string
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
	// DE, ES, FR and IT may be in More instead.
	TR, EN, DE, ES, FR, IT Words
	// More are the words by language code (de, fr, it, es).
	More map[string]Words
}

// Categories in display order. "assistant" is Ora (docs/ASSISTANT.md): what
// it asks or reports itself; the choice of its channels appears with its
// first kind.
var Categories = []string{"inbox", "campaigns", "contacts", "automations", "channels", "billing", "support", "security", "compliance", "approvals", "ai", "departments", "templates", "assistant", "routines"}

var defs = []Def{
	{Kind: ConversationAssigned, Category: "inbox", Defaults: Channels{true, true, true, true}, Coalesce: 10 * time.Minute, Urgency: "high",
		TR: Words{Title: "{actor} size bir konuşma atadı", Body: "{contact}"},
		EN: Words{Title: "{actor} assigned you a conversation", Body: "{contact}"},
		DE: Words{Title: "{actor} hat Ihnen eine Unterhaltung zugewiesen", Body: "{contact}"},
		ES: Words{Title: "{actor} le ha asignado una conversación", Body: "{contact}"},
		FR: Words{Title: "{actor} vous a attribué une conversation", Body: "{contact}"},
		IT: Words{Title: "{actor} Le ha assegnato una conversazione", Body: "{contact}"}},
	{Kind: ConversationMessage, Category: "inbox", Defaults: Channels{true, true, true, false}, Coalesce: 15 * time.Minute, Urgency: "high",
		TR: Words{Title: "{contact} kişisinden yeni mesaj", TitleMany: "{contact} kişisinden {count} yeni mesaj", Body: "{preview}"},
		EN: Words{Title: "New message from {contact}", TitleMany: "{count} new messages from {contact}", Body: "{preview}"},
		DE: Words{Title: "Neue Nachricht von {contact}", TitleMany: "{count} neue Nachrichten von {contact}", Body: "{preview}"},
		ES: Words{Title: "Mensaje nuevo de {contact}", TitleMany: "{count} mensajes nuevos de {contact}", Body: "{preview}"},
		FR: Words{Title: "Nouveau message de {contact}", TitleMany: "{count} nouveaux messages de {contact}", Body: "{preview}"},
		IT: Words{Title: "Nuovo messaggio da {contact}", TitleMany: "{count} nuovi messaggi da {contact}", Body: "{preview}"}},
	// Customers who wait: one notification of a kind with how many there are
	// now (waits.go).
	{Kind: ConversationAIHandoff, Category: "inbox", Defaults: Channels{true, true, true, false}, Urgency: "high",
		TR: Words{Title: "{contact} ekip bekliyor", TitleMany: "{count} müşteri ekip bekliyor", Body: "{reason}", BodyMany: "Bu konuşmaları henüz kimse almadı."},
		EN: Words{Title: "{contact} is waiting for the team", TitleMany: "{count} customers are waiting for the team", Body: "{reason}", BodyMany: "Nobody has taken these conversations yet."},
		DE: Words{Title: "{contact} wartet auf das Team", TitleMany: "{count} Kunden warten auf das Team", Body: "{reason}", BodyMany: "Diese Unterhaltungen hat noch niemand übernommen."},
		ES: Words{Title: "{contact} espera al equipo", TitleMany: "{count} clientes esperan al equipo", Body: "{reason}", BodyMany: "Nadie se ha hecho cargo todavía de estas conversaciones."}, //nolint:misspell // Spanish "clientes"
		FR: Words{Title: "{contact} attend l’équipe", TitleMany: "{count} clients attendent l’équipe", Body: "{reason}", BodyMany: "Personne n’a encore pris ces conversations en charge."},     //nolint:misspell // French "attendent"
		IT: Words{Title: "{contact} attende il team", TitleMany: "{count} clienti attendono il team", Body: "{reason}", BodyMany: "Nessuno ha ancora preso in carico queste conversazioni."}},
	{Kind: ConversationWaiting, Category: "inbox", Defaults: Channels{true, true, true, false}, Urgency: "high",
		TR: Words{Title: "{contact} yanıtınızı bekliyor", TitleMany: "{count} müşteri yanıtınızı bekliyor", Body: "Belirlenen bekleme süresi doldu."},
		EN: Words{Title: "{contact} is waiting for your reply", TitleMany: "{count} customers are waiting for your reply", Body: "The set waiting time has passed."},
		DE: Words{Title: "{contact} wartet auf Ihre Antwort", TitleMany: "{count} Kunden warten auf Ihre Antwort", Body: "Die festgelegte Wartezeit ist überschritten."},
		ES: Words{Title: "{contact} espera su respuesta", TitleMany: "{count} clientes esperan su respuesta", Body: "Se ha superado el tiempo de espera establecido."}, //nolint:misspell // Spanish "clientes"
		FR: Words{Title: "{contact} attend votre réponse", TitleMany: "{count} clients attendent votre réponse", Body: "Le délai d’attente défini est dépassé."},       //nolint:misspell // French "attendent"
		IT: Words{Title: "{contact} attende la Sua risposta", TitleMany: "{count} clienti attendono la Sua risposta", Body: "Il tempo di attesa stabilito è trascorso."}},
	{Kind: ConversationUnassigned, Category: "inbox", Defaults: Channels{true, true, true, false}, Urgency: "high",
		TR: Words{Title: "{contact} ile henüz kimse ilgilenmiyor", TitleMany: "{count} konuşmayla henüz kimse ilgilenmiyor", Body: "Yanıt yazan kişi konuşmayı üstlenir."},
		EN: Words{Title: "Nobody has taken the conversation with {contact} yet", TitleMany: "Nobody has taken {count} conversations yet", Body: "Whoever replies takes the conversation."},
		DE: Words{Title: "Um {contact} kümmert sich noch niemand", TitleMany: "Um {count} Unterhaltungen kümmert sich noch niemand", Body: "Wer antwortet, übernimmt die Unterhaltung."},
		ES: Words{Title: "Nadie atiende todavía a {contact}", TitleMany: "Nadie atiende todavía {count} conversaciones", Body: "Quien responde se hace cargo de la conversación."},
		FR: Words{Title: "Personne ne s’occupe encore de {contact}", TitleMany: "Personne ne s’occupe encore de {count} conversations", Body: "La personne qui répond prend la conversation en charge."},
		IT: Words{Title: "Nessuno segue ancora {contact}", TitleMany: "Nessuno segue ancora {count} conversazioni", Body: "Chi risponde prende in carico la conversazione."}},
	// The customer's 24-hour window closes within two hours (wall clock, never
	// a breach).
	{Kind: ConversationWindowClosing, Category: "inbox", Defaults: Channels{true, true, true, false}, Urgency: "high",
		TR: Words{Title: "{contact} ile 24 saatlik pencere kapanıyor", TitleMany: "{count} müşteriyle 24 saatlik pencere kapanıyor", Body: "{expires} saatinden sonra yalnızca onaylı şablon gönderilebilir.", BodyMany: "Süre dolunca yalnızca onaylı şablon gönderilebilir."},
		EN: Words{Title: "The 24-hour window with {contact} is closing", TitleMany: "The 24-hour window with {count} customers is closing", Body: "After {expires} only approved templates can be sent.", BodyMany: "After that only approved templates can be sent."},
		DE: Words{Title: "Das 24-Stunden-Fenster mit {contact} schließt sich", TitleMany: "Das 24-Stunden-Fenster mit {count} Kunden schließt sich", Body: "Nach {expires} können nur genehmigte Vorlagen gesendet werden.", BodyMany: "Danach können nur genehmigte Vorlagen gesendet werden."},
		ES: Words{Title: "La ventana de 24 horas con {contact} se está cerrando", TitleMany: "La ventana de 24 horas con {count} clientes se está cerrando", Body: "Después de las {expires} solo se pueden enviar plantillas aprobadas.", BodyMany: "Después solo se pueden enviar plantillas aprobadas."}, //nolint:misspell // Spanish "clientes"
		FR: Words{Title: "La fenêtre de 24 heures avec {contact} se ferme", TitleMany: "La fenêtre de 24 heures avec {count} clients se ferme", Body: "Après {expires}, seuls des modèles approuvés peuvent être envoyés.", BodyMany: "Ensuite, seuls des modèles approuvés peuvent être envoyés."},
		IT: Words{Title: "La finestra di 24 ore con {contact} si sta chiudendo", TitleMany: "La finestra di 24 ore con {count} clienti si sta chiudendo", Body: "Dopo le {expires} si possono inviare solo modelli approvati.", BodyMany: "Dopo si possono inviare solo modelli approvati."}},
	{Kind: ConversationsHandedOver, Category: "inbox", Defaults: Channels{true, true, true, true}, Urgency: "high",
		TR: Words{Title: "{from} adlı kişinin açık konuşmaları devredildi", Body: "Size veya departmanınıza geçen konuşma sayısı: {conversations} · {actor}"},
		EN: Words{Title: "The open conversations of {from} were handed over", Body: "Now with you or your department: {conversations} · {actor}"},
		DE: Words{Title: "Die offenen Unterhaltungen von {from} wurden übergeben", Body: "Jetzt bei Ihnen oder Ihrer Abteilung: {conversations} · {actor}"},
		ES: Words{Title: "Se han traspasado las conversaciones abiertas de {from}", Body: "Ahora a su cargo o al de su departamento: {conversations} · {actor}"},
		FR: Words{Title: "Les conversations ouvertes de {from} ont été transmises", Body: "Désormais à votre charge ou à celle de votre service : {conversations} · {actor}"},
		IT: Words{Title: "Le conversazioni aperte di {from} sono state passate", Body: "Ora a Suo carico o a carico del Suo reparto: {conversations} · {actor}"}},
	{Kind: NoteMention, Category: "inbox", Defaults: Channels{true, true, true, true}, Coalesce: 10 * time.Minute, Urgency: "high",
		TR: Words{Title: "{actor} bir notta sizden bahsetti", TitleMany: "{actor} notlarda sizden {count} kez bahsetti", Body: "{preview}"},
		EN: Words{Title: "{actor} mentioned you in a note", TitleMany: "{actor} mentioned you in {count} notes", Body: "{preview}"},
		DE: Words{Title: "{actor} hat Sie in einer Notiz erwähnt", TitleMany: "{actor} hat Sie in {count} Notizen erwähnt", Body: "{preview}"},
		ES: Words{Title: "{actor} le ha mencionado en una nota", TitleMany: "{actor} le ha mencionado en {count} notas", Body: "{preview}"},
		FR: Words{Title: "{actor} vous a mentionné dans une note", TitleMany: "{actor} vous a mentionné dans {count} notes", Body: "{preview}"},
		IT: Words{Title: "{actor} L’ha menzionata in una nota", TitleMany: "{actor} L’ha menzionata in {count} note", Body: "{preview}"}},
	// A note mentions the person's department (@code).
	{Kind: NoteDepartmentMention, Category: "inbox", Defaults: Channels{true, true, true, true}, Coalesce: 10 * time.Minute, Urgency: "high",
		TR: Words{Title: "{actor} bir notta {department} departmanından bahsetti", TitleMany: "{actor} notlarda {department} departmanından {count} kez bahsetti", Body: "{preview}"},
		EN: Words{Title: "{actor} mentioned {department} in a note", TitleMany: "{actor} mentioned {department} in {count} notes", Body: "{preview}"},
		DE: Words{Title: "{actor} hat {department} in einer Notiz erwähnt", TitleMany: "{actor} hat {department} in {count} Notizen erwähnt", Body: "{preview}"},
		ES: Words{Title: "{actor} mencionó a {department} en una nota", TitleMany: "{actor} mencionó a {department} en {count} notas", Body: "{preview}"},
		FR: Words{Title: "{actor} a mentionné {department} dans une note", TitleMany: "{actor} a mentionné {department} dans {count} notes", Body: "{preview}"},
		IT: Words{Title: "{actor} ha menzionato {department} in una nota", TitleMany: "{actor} ha menzionato {department} in {count} note", Body: "{preview}"}},
	{Kind: HandoffToMe, Category: "inbox", Defaults: Channels{true, true, true, true}, Coalesce: 10 * time.Minute, Urgency: "high",
		TR: Words{Title: "Bir konuşma size devredildi", Body: "{contact}"},
		EN: Words{Title: "A conversation was handed over to you", Body: "{contact}"},
		DE: Words{Title: "Eine Unterhaltung wurde an Sie übergeben", Body: "{contact}"},
		ES: Words{Title: "Se le ha pasado una conversación", Body: "{contact}"},
		FR: Words{Title: "Une conversation vous a été transmise", Body: "{contact}"},
		IT: Words{Title: "Le è stata passata una conversazione", Body: "{contact}"}},
	{Kind: CampaignFinished, Category: "campaigns", Defaults: Channels{true, false, false, true},
		TR: Words{Title: "Kampanya tamamlandı: {campaign}", Body: "{recipients} alıcı"},
		EN: Words{Title: "Campaign finished: {campaign}", Body: "{recipients} recipients"},
		DE: Words{Title: "Kampagne abgeschlossen: {campaign}", Body: "{recipients} Empfänger"},
		ES: Words{Title: "Campaña terminada: {campaign}", Body: "{recipients} destinatarios"},
		FR: Words{Title: "Campagne terminée : {campaign}", Body: "{recipients} destinataires"},
		IT: Words{Title: "Campagna completata: {campaign}", Body: "{recipients} destinatari"}},
	{Kind: CampaignFailed, Category: "campaigns", Defaults: Channels{true, true, true, true}, Urgency: "high",
		TR: Words{Title: "Kampanya durdu: {campaign}", Body: "{reason}"},
		EN: Words{Title: "Campaign stopped: {campaign}", Body: "{reason}"},
		DE: Words{Title: "Kampagne gestoppt: {campaign}", Body: "{reason}"},
		ES: Words{Title: "Campaña detenida: {campaign}", Body: "{reason}"},
		FR: Words{Title: "Campagne arrêtée : {campaign}", Body: "{reason}"},
		IT: Words{Title: "Campagna interrotta: {campaign}", Body: "{reason}"}},
	// After a disconnected WhatsApp account was connected again.
	{Kind: CampaignResumed, Category: "campaigns", Defaults: Channels{true, true, true, false},
		TR: Words{Title: "Kampanya devam ediyor: {campaign}", Body: "WhatsApp yeniden bağlandı. Kalan {remaining} kişiye gönderiliyor."},
		EN: Words{Title: "Campaign resumed: {campaign}", Body: "WhatsApp is connected again. Sending to the remaining {remaining} people."},
		DE: Words{Title: "Kampagne läuft weiter: {campaign}", Body: "WhatsApp ist wieder verbunden. Der Versand an die übrigen {remaining} Personen läuft."},
		ES: Words{Title: "La campaña continúa: {campaign}", Body: "WhatsApp vuelve a estar conectado. Se está enviando a las {remaining} personas restantes."},
		FR: Words{Title: "La campagne reprend : {campaign}", Body: "WhatsApp est de nouveau connecté. Envoi en cours aux {remaining} personnes restantes."},
		IT: Words{Title: "La campagna riprende: {campaign}", Body: "WhatsApp è di nuovo collegato. Invio in corso alle {remaining} persone rimanenti."}},
	{Kind: CampaignNotResumed, Category: "campaigns", Defaults: Channels{true, true, true, true}, Urgency: "high",
		TR: Words{Title: "Kampanya devam etmedi: {campaign}", Body: "WhatsApp yeniden bağlandı, ama kampanya kaldığı yerden sürmüyor. {reason}"},
		EN: Words{Title: "Campaign did not continue: {campaign}", Body: "WhatsApp is connected again, but the campaign did not go on. {reason}"},
		DE: Words{Title: "Kampagne nicht fortgesetzt: {campaign}", Body: "WhatsApp ist wieder verbunden, aber die Kampagne läuft nicht weiter. {reason}"},
		ES: Words{Title: "La campaña no ha continuado: {campaign}", Body: "WhatsApp vuelve a estar conectado, pero la campaña no ha seguido. {reason}"},
		FR: Words{Title: "La campagne n’a pas repris : {campaign}", Body: "WhatsApp est de nouveau connecté, mais la campagne n’a pas repris. {reason}"},
		IT: Words{Title: "La campagna non è ripresa: {campaign}", Body: "WhatsApp è di nuovo collegato, ma la campagna non è ripresa. {reason}"}},
	{Kind: CampaignCategory, Category: "campaigns", Defaults: Channels{true, true, true, true}, Urgency: "high",
		TR: Words{Title: "Kampanya onay bekliyor: {campaign}", Body: "{reason}"},
		EN: Words{Title: "Campaign waits for approval: {campaign}", Body: "{reason}"},
		DE: Words{Title: "Kampagne wartet auf Freigabe: {campaign}", Body: "{reason}"},
		ES: Words{Title: "La campaña espera aprobación: {campaign}", Body: "{reason}"},
		FR: Words{Title: "La campagne attend une validation : {campaign}", Body: "{reason}"},
		IT: Words{Title: "La campagna attende l’approvazione: {campaign}", Body: "{reason}"}},
	// Another system left a draft with an API key.
	{Kind: CampaignAwaitingApproval, Category: "campaigns", Defaults: Channels{true, true, true, false},
		TR: Words{Title: "Onay bekleyen kampanya taslağı: {campaign}", Body: "“{key}” API anahtarı ile oluşturuldu. Kontrol edip başlatabilirsiniz."},
		EN: Words{Title: "Campaign draft waiting for approval: {campaign}", Body: "Created with the API key “{key}”. Check it and start it."},
		DE: Words{Title: "Kampagnenentwurf wartet auf Freigabe: {campaign}", Body: "Mit dem API-Schlüssel „{key}“ erstellt. Prüfen und starten Sie ihn."},
		ES: Words{Title: "Borrador de campaña pendiente de aprobación: {campaign}", Body: "Creado con la clave de API «{key}». Revíselo e inícielo."},
		FR: Words{Title: "Brouillon de campagne en attente de validation : {campaign}", Body: "Créé avec la clé API « {key} ». Vérifiez-le et lancez-le."},
		IT: Words{Title: "Bozza di campagna in attesa di approvazione: {campaign}", Body: "Creata con la chiave API «{key}». La controlli e la avvii."}},
	{Kind: ImportFinished, Category: "contacts", Defaults: Channels{true, false, false, false},
		TR: Words{Title: "Kişi içe aktarma bitti: {file}", Body: "{created} yeni, {updated} güncellendi, {skipped} zaten vardı, {failed} hatalı"},
		EN: Words{Title: "Contact import finished: {file}", Body: "{created} new, {updated} updated, {skipped} already existed, {failed} failed"},
		DE: Words{Title: "Kontaktimport abgeschlossen: {file}", Body: "{created} neu, {updated} aktualisiert, {skipped} bereits vorhanden, {failed} fehlerhaft"},
		ES: Words{Title: "Importación de contactos terminada: {file}", Body: "{created} nuevos, {updated} actualizados, {skipped} ya existían, {failed} con errores"}, //nolint:misspell // Spanish
		FR: Words{Title: "Import de contacts terminé : {file}", Body: "{created} nouveaux, {updated} mis à jour, {skipped} déjà existants, {failed} en erreur"},
		IT: Words{Title: "Importazione dei contatti terminata: {file}", Body: "{created} nuovi, {updated} aggiornati, {skipped} già presenti, {failed} con errori"}},
	{Kind: AssistantFileReady, Category: "ai", Defaults: Channels{true, true, true, false},
		TR: Words{Title: "Dosyanız hazır: {file}", Body: "Ora’nın hazırladığı dosyayı sohbetten 7 gün içinde indirebilirsiniz."},
		EN: Words{Title: "Your file is ready: {file}", Body: "Download the file Ora prepared from the chat within 7 days."},
		DE: Words{Title: "Ihre Datei ist fertig: {file}", Body: "Laden Sie die von Ora erstellte Datei innerhalb von 7 Tagen im Chat herunter."},
		ES: Words{Title: "Su archivo está listo: {file}", Body: "Descargue del chat, en un plazo de 7 días, el archivo que preparó Ora."},
		FR: Words{Title: "Votre fichier est prêt : {file}", Body: "Téléchargez dans la discussion, sous 7 jours, le fichier préparé par l’assistant."},
		IT: Words{Title: "Il suo file è pronto: {file}", Body: "Scarichi dalla chat, entro 7 giorni, il file dell’assistente Ora."}},
	{Kind: AssistantFileFailed, Category: "ai", Defaults: Channels{true, true, true, false},
		TR: Words{Title: "Dosya hazırlanamadı: {file}", Body: "Sohbeti açıp Ora’dan yeniden isteyin."},
		EN: Words{Title: "The file could not be prepared: {file}", Body: "Open the chat and ask Ora again."},
		DE: Words{Title: "Die Datei konnte nicht erstellt werden: {file}", Body: "Öffnen Sie den Chat und bitten Sie Ora erneut."},
		ES: Words{Title: "No se pudo preparar el archivo: {file}", Body: "Abra el chat y pídaselo de nuevo a Ora."},
		FR: Words{Title: "Le fichier n’a pas pu être préparé : {file}", Body: "Ouvrez la discussion et redemandez-le à l’assistant."},
		IT: Words{Title: "Il file non è stato creato: {file}", Body: "Apra la chat e lo chieda di nuovo all’assistente Ora."}},
	{Kind: AutomationFailed, Category: "automations", Defaults: Channels{true, false, false, true}, Coalesce: time.Hour,
		TR: Words{Title: "Otomasyon hata verdi: {automation}", TitleMany: "Otomasyon {count} kez hata verdi: {automation}", Body: "{reason}"},
		EN: Words{Title: "Automation failed: {automation}", TitleMany: "Automation failed {count} times: {automation}", Body: "{reason}"},
		DE: Words{Title: "Automatisierung fehlgeschlagen: {automation}", TitleMany: "Automatisierung {count}-mal fehlgeschlagen: {automation}", Body: "{reason}"},
		ES: Words{Title: "La automatización ha fallado: {automation}", TitleMany: "La automatización ha fallado {count} veces: {automation}", Body: "{reason}"},
		FR: Words{Title: "Échec de l’automatisation : {automation}", TitleMany: "{count} échecs de l’automatisation : {automation}", Body: "{reason}"},
		IT: Words{Title: "Automazione non riuscita: {automation}", TitleMany: "Automazione non riuscita {count} volte: {automation}", Body: "{reason}"}},
	// Nothing can be sent until someone connects the account again.
	{Kind: ChannelDisconnected, Category: "channels", Defaults: Channels{true, true, true, true}, Locked: []Channel{InApp}, Urgency: "high",
		TR: Words{Title: "WhatsApp bağlantısı kesildi: {account}", Body: "{reason} Yeniden bağlanana kadar mesaj gönderilmez; gelen kutusundan yazılanlar bekler, kampanyalar duraklatılır."},
		EN: Words{Title: "WhatsApp is disconnected: {account}", Body: "{reason} Nothing is sent until it is connected again; inbox replies wait and campaigns are paused."},
		DE: Words{Title: "WhatsApp ist getrennt: {account}", Body: "{reason} Bis zur erneuten Verbindung wird nichts gesendet; Antworten aus dem Posteingang warten, Kampagnen sind pausiert."},
		ES: Words{Title: "WhatsApp está desconectado: {account}", Body: "{reason} No se envía nada hasta que vuelva a conectarse; las respuestas de la bandeja de entrada esperan y las campañas quedan en pausa."},
		FR: Words{Title: "WhatsApp est déconnecté : {account}", Body: "{reason} Rien n’est envoyé avant la reconnexion ; les réponses de la boîte de réception attendent et les campagnes sont suspendues."}, //nolint:misspell // French "attendent"
		IT: Words{Title: "WhatsApp è scollegato: {account}", Body: "{reason} Non viene inviato nulla finché non viene ricollegato; le risposte dalla posta in arrivo restano in attesa e le campagne sono in pausa."}},
	// A coexistence number works, but its app's data did not come.
	{Kind: ChannelSyncFailed, Category: "channels", Defaults: Channels{true, true, true, true}, Urgency: "normal",
		TR: Words{Title: "WhatsApp verileri aktarılamadı: {account}", Body: "{what} WhatsApp Business uygulamasından alınamadı ve süre doldu. {state} Yeniden denemek için telefondaki uygulamada bağlantıyı kesin, sonra numarayı yeniden bağlayın."},
		EN: Words{Title: "WhatsApp data was not transferred: {account}", Body: "{what} could not be taken from the WhatsApp Business app and the time for it is over. {state} To try again, disconnect in the app on your phone, then connect the number again."},
		DE: Words{Title: "WhatsApp-Daten wurden nicht übertragen: {account}", Body: "{what} konnten nicht aus der WhatsApp Business App übernommen werden, und die Frist ist abgelaufen. {state} Für einen neuen Versuch trennen Sie die Verbindung in der App auf dem Telefon und verbinden die Nummer dann erneut."},
		ES: Words{Title: "No se transfirieron los datos de WhatsApp: {account}", Body: "No se han podido obtener {what} de la aplicación WhatsApp Business y el plazo ha terminado. {state} Para volver a intentarlo, desconecte en la aplicación del teléfono y conecte el número de nuevo."},
		FR: Words{Title: "Les données WhatsApp n’ont pas été transférées : {account}", Body: "Impossible de récupérer {what} depuis l’application WhatsApp Business, et le délai est écoulé. {state} Pour réessayer, déconnectez dans l’application du téléphone, puis reconnectez le numéro."},
		IT: Words{Title: "I dati di WhatsApp non sono stati trasferiti: {account}", Body: "Non è stato possibile acquisire {what} dall’app WhatsApp Business e il tempo a disposizione è scaduto. {state} Per riprovare, scolleghi nell’app sul telefono e poi colleghi di nuovo il numero."}}, //nolint:misspell // Italian "possibile"
	// A provider's sends; at most once in 24 hours (partners).
	{Kind: PartnerSendsFailed, Category: "channels", Defaults: Channels{true, false, true, true}, Urgency: "high",
		TR: Words{Title: "Müşterileriniz adına gönderilen mesajlar iletilemiyor", Body: "Son 24 saatte {failed} mesaj gönderilemedi. Nedenlerini kullanım raporunda görebilirsiniz."},
		EN: Words{Title: "Messages for your customers are failing", Body: "{failed} messages failed in the last 24 hours. The usage report shows why."},
		DE: Words{Title: "Nachrichten für Ihre Kunden schlagen fehl", Body: "In den letzten 24 Stunden sind {failed} Nachrichten fehlgeschlagen. Die Gründe finden Sie im Nutzungsbericht."},
		ES: Words{Title: "Fallan los mensajes enviados para sus clientes", Body: "En las últimas 24 horas han fallado {failed} mensajes. El informe de uso muestra los motivos."}, //nolint:misspell // Spanish
		FR: Words{Title: "Des messages envoyés pour vos clients échouent", Body: "{failed} messages ont échoué au cours des dernières 24 heures. Le rapport d’utilisation en indique les raisons."},
		IT: Words{Title: "I messaggi inviati per i Suoi clienti non arrivano", Body: "Nelle ultime 24 ore {failed} messaggi non sono stati inviati. Il rapporto di utilizzo ne mostra i motivi."}},
	{Kind: PlanLimitApproaching, Category: "billing", Defaults: Channels{true, false, false, true}, Coalesce: 24 * time.Hour,
		TR: Words{Title: "Plan limitine yaklaştınız: {resource}", Body: "{used} / {limit}"},
		EN: Words{Title: "You are close to your plan's limit: {resource}", Body: "{used} / {limit}"},
		DE: Words{Title: "Sie nähern sich dem Limit Ihres Tarifs: {resource}", Body: "{used} / {limit}"},
		ES: Words{Title: "Se acerca al límite de su plan: {resource}", Body: "{used} / {limit}"},
		FR: Words{Title: "Vous approchez de la limite de votre forfait : {resource}", Body: "{used} / {limit}"},
		IT: Words{Title: "Si sta avvicinando al limite del Suo piano: {resource}", Body: "{used} / {limit}"}},
	{Kind: PlanLimitReached, Category: "billing", Defaults: Channels{true, true, true, true}, Coalesce: 24 * time.Hour, Urgency: "high",
		TR: Words{Title: "Plan limitine ulaştınız: {resource}", Body: "{used} / {limit}"},
		EN: Words{Title: "You reached your plan's limit: {resource}", Body: "{used} / {limit}"},
		DE: Words{Title: "Limit Ihres Tarifs erreicht: {resource}", Body: "{used} / {limit}"},
		ES: Words{Title: "Ha alcanzado el límite de su plan: {resource}", Body: "{used} / {limit}"},
		FR: Words{Title: "Limite de votre forfait atteinte : {resource}", Body: "{used} / {limit}"},
		IT: Words{Title: "Ha raggiunto il limite del Suo piano: {resource}", Body: "{used} / {limit}"}},
	// Billing e-mails go out from the billing module already.
	{Kind: PaymentDue, Category: "billing", Defaults: Channels{true, false, false, false}, Coalesce: 24 * time.Hour,
		TR: Words{Title: "Ödeme günü yaklaşıyor", Body: "{summary}"},
		EN: Words{Title: "A payment is due soon", Body: "{summary}"},
		DE: Words{Title: "Eine Zahlung ist bald fällig", Body: "{summary}"},
		ES: Words{Title: "Se acerca la fecha de un pago", Body: "{summary}"},
		FR: Words{Title: "Un paiement arrive à échéance", Body: "{summary}"},
		IT: Words{Title: "Un pagamento è in scadenza", Body: "{summary}"}},
	{Kind: PaymentFailed, Category: "billing", Defaults: Channels{true, true, true, false}, Coalesce: 24 * time.Hour, Urgency: "high",
		TR: Words{Title: "Ödeme alınamadı", Body: "{summary}"},
		EN: Words{Title: "A payment failed", Body: "{summary}"},
		DE: Words{Title: "Eine Zahlung ist fehlgeschlagen", Body: "{summary}"},
		ES: Words{Title: "Ha fallado un pago", Body: "{summary}"},
		FR: Words{Title: "Un paiement a échoué", Body: "{summary}"},
		IT: Words{Title: "Un pagamento non è riuscito", Body: "{summary}"}},
	// A provider's sub-customer; once per customer and day (partners).
	{Kind: PartnerCreditLow, Category: "billing", Defaults: Channels{true, false, true, true}, Coalesce: 24 * time.Hour, Urgency: "high",
		TR: Words{Title: "{customer} müşterinizin kredisi azaldı", Body: "Kalan kredi: {available}, uyarı sınırı: {threshold}. Kredi bitince bu müşteri adına mesaj gönderilemez."},
		EN: Words{Title: "{customer} is low on credits", Body: "{available} credits left, your warning level is {threshold}. Without credits, no messages are sent for this customer."},
		DE: Words{Title: "{customer} hat nur noch wenig Guthaben", Body: "Verbleibende Credits: {available}, Ihre Warnschwelle: {threshold}. Ohne Credits werden für diesen Kunden keine Nachrichten gesendet."},
		ES: Words{Title: "A {customer} le quedan pocos créditos", Body: "Créditos restantes: {available}; su umbral de aviso: {threshold}. Sin créditos no se envían mensajes para este cliente."},
		FR: Words{Title: "{customer} n’a presque plus de crédits", Body: "Crédits restants : {available}, votre seuil d’alerte : {threshold}. Sans crédits, aucun message n’est envoyé pour ce client."},
		IT: Words{Title: "{customer} ha pochi crediti", Body: "Crediti rimasti: {available}, la Sua soglia di avviso: {threshold}. Senza crediti non vengono inviati messaggi per questo cliente."}},
	// The extension_pause_notice e-mail goes out from the billing module.
	{Kind: ExtensionPause, Category: "billing", Defaults: Channels{true, false, false, false}, Coalesce: 24 * time.Hour,
		TR: Words{Title: "Bazı eklentiler duraklatılacak", Body: "{summary}"},
		EN: Words{Title: "Some extensions will be paused", Body: "{summary}"},
		DE: Words{Title: "Einige Erweiterungen werden pausiert", Body: "{summary}"},
		ES: Words{Title: "Algunas extensiones se pausarán", Body: "{summary}"}, //nolint:misspell // Spanish "extensiones"
		FR: Words{Title: "Certaines extensions seront suspendues", Body: "{summary}"},
		IT: Words{Title: "Alcune estensioni saranno sospese", Body: "{summary}"}},
	// The branded support_reply e-mail goes out from the support module.
	{Kind: SupportReply, Category: "support", Defaults: Channels{true, true, true, false}, Coalesce: 10 * time.Minute,
		TR: Words{Title: "Destek talebinize yanıt geldi", Body: "{subject}"},
		EN: Words{Title: "Support replied to your request", Body: "{subject}"},
		DE: Words{Title: "Der Support hat auf Ihre Anfrage geantwortet", Body: "{subject}"},
		ES: Words{Title: "Soporte ha respondido a su solicitud", Body: "{subject}"},
		FR: Words{Title: "Le support a répondu à votre demande", Body: "{subject}"},
		IT: Words{Title: "Il supporto ha risposto alla Sua richiesta", Body: "{subject}"}},
	// The sign-in alert is e-mailed by identity; in-app it cannot be off.
	{Kind: SecurityNewLogin, Category: "security", Defaults: Channels{true, false, false, false}, Locked: []Channel{InApp},
		TR: Words{Title: "Yeni bir cihazdan giriş yapıldı", Body: "{device} · {ip}"},
		EN: Words{Title: "New sign-in from another device", Body: "{device} · {ip}"},
		DE: Words{Title: "Neue Anmeldung von einem anderen Gerät", Body: "{device} · {ip}"},
		ES: Words{Title: "Nuevo inicio de sesión desde otro dispositivo", Body: "{device} · {ip}"},
		FR: Words{Title: "Nouvelle connexion depuis un autre appareil", Body: "{device} · {ip}"}, //nolint:misspell // French "appareil"
		IT: Words{Title: "Nuovo accesso da un altro dispositivo", Body: "{device} · {ip}"}},
	// The company's approval mechanism: a request waits for owners and
	// admins; its requester hears the decision.
	{Kind: ApprovalRequested, Category: "approvals", Defaults: Channels{true, false, true, true}, Coalesce: 10 * time.Minute, Urgency: "high",
		TR: Words{Title: "{actor} onayınızı bekliyor", TitleMany: "{count} istek onayınızı bekliyor", Body: "{summary}"},
		EN: Words{Title: "{actor} is waiting for your approval", TitleMany: "{count} requests are waiting for your approval", Body: "{summary}"},
		DE: Words{Title: "{actor} wartet auf Ihre Freigabe", TitleMany: "{count} Anfragen warten auf Ihre Freigabe", Body: "{summary}"},
		ES: Words{Title: "{actor} espera tu aprobación", TitleMany: "{count} solicitudes esperan tu aprobación", Body: "{summary}"},
		FR: Words{Title: "{actor} attend votre approbation", TitleMany: "{count} requêtes à approuver", Body: "{summary}"},
		IT: Words{Title: "{actor} attende la tua approvazione", TitleMany: "{count} richieste attendono la tua approvazione", Body: "{summary}"}},
	{Kind: ApprovalDecided, Category: "approvals", Defaults: Channels{true, false, true, true}, Urgency: "normal",
		TR: Words{Title: "Onay isteği: {decision}", Body: "{summary} · {reason}"},
		EN: Words{Title: "Approval request: {decision}", Body: "{summary} · {reason}"},
		DE: Words{Title: "Freigabeanfrage: {decision}", Body: "{summary} · {reason}"},
		ES: Words{Title: "Solicitud de aprobación: {decision}", Body: "{summary} · {reason}"},
		FR: Words{Title: "Demande d’approbation : {decision}", Body: "{summary} · {reason}"},
		IT: Words{Title: "Richiesta di approvazione: {decision}", Body: "{summary} · {reason}"}},
	// Meta's decisions on message templates; {template} is the template (or
	// how many of them), {detail} says what it means.
	{Kind: TemplateApproved, Category: "templates", Defaults: Channels{true, true, true, false}, Urgency: "normal",
		TR: Words{Title: "Meta onayladı: {template}", Body: "{detail}"},
		EN: Words{Title: "Approved by Meta: {template}", Body: "{detail}"},
		DE: Words{Title: "Von Meta genehmigt: {template}", Body: "{detail}"},
		ES: Words{Title: "Aprobada por Meta: {template}", Body: "{detail}"},
		FR: Words{Title: "Approuvé par Meta : {template}", Body: "{detail}"},
		IT: Words{Title: "Approvato da Meta: {template}", Body: "{detail}"}},
	{Kind: TemplateRejected, Category: "templates", Defaults: Channels{true, true, true, true}, Urgency: "high",
		TR: Words{Title: "Meta reddetti: {template}", Body: "{detail}"},
		EN: Words{Title: "Rejected by Meta: {template}", Body: "{detail}"},
		DE: Words{Title: "Von Meta abgelehnt: {template}", Body: "{detail}"},
		ES: Words{Title: "Rechazada por Meta: {template}", Body: "{detail}"},
		FR: Words{Title: "Refusé par Meta : {template}", Body: "{detail}"},
		IT: Words{Title: "Rifiutato da Meta: {template}", Body: "{detail}"}},
	{Kind: TemplatePaused, Category: "templates", Defaults: Channels{true, true, true, true}, Urgency: "high",
		TR: Words{Title: "Meta duraklattı: {template}", Body: "{detail}"},
		EN: Words{Title: "Paused by Meta: {template}", Body: "{detail}"},
		DE: Words{Title: "Von Meta pausiert: {template}", Body: "{detail}"},
		ES: Words{Title: "Pausada por Meta: {template}", Body: "{detail}"},
		FR: Words{Title: "Suspendu par Meta : {template}", Body: "{detail}"},
		IT: Words{Title: "Sospeso da Meta: {template}", Body: "{detail}"}},
	{Kind: TemplateDisabled, Category: "templates", Defaults: Channels{true, true, true, true}, Urgency: "high",
		TR: Words{Title: "Meta devre dışı bıraktı: {template}", Body: "{detail}"},
		EN: Words{Title: "Disabled by Meta: {template}", Body: "{detail}"},
		DE: Words{Title: "Von Meta deaktiviert: {template}", Body: "{detail}"},
		ES: Words{Title: "Desactivada por Meta: {template}", Body: "{detail}"},
		FR: Words{Title: "Désactivé par Meta : {template}", Body: "{detail}"},
		IT: Words{Title: "Disattivato da Meta: {template}", Body: "{detail}"}},
	{Kind: TemplateQualityDropped, Category: "templates", Defaults: Channels{true, false, true, true}, Urgency: "normal",
		TR: Words{Title: "Şablon kalitesi düştü: {template}", Body: "{detail}"},
		EN: Words{Title: "Template quality dropped: {template}", Body: "{detail}"},
		DE: Words{Title: "Vorlagenqualität gesunken: {template}", Body: "{detail}"},
		ES: Words{Title: "Bajó la calidad de la plantilla: {template}", Body: "{detail}"},
		FR: Words{Title: "Qualité du modèle en baisse : {template}", Body: "{detail}"},
		IT: Words{Title: "Qualità del modello in calo: {template}", Body: "{detail}"}},
	// {headline}: changed, or about to change.
	{Kind: TemplateCategoryChanged, Category: "templates", Defaults: Channels{true, true, true, true}, Urgency: "high",
		TR: Words{Title: "Şablon kategorisi: {template}", Body: "{headline}. {detail}"},
		EN: Words{Title: "Template category: {template}", Body: "{headline}. {detail}"},
		DE: Words{Title: "Vorlagenkategorie: {template}", Body: "{headline}. {detail}"},
		ES: Words{Title: "Categoría de la plantilla: {template}", Body: "{headline}. {detail}"},
		FR: Words{Title: "Catégorie du modèle : {template}", Body: "{headline}. {detail}"},
		IT: Words{Title: "Categoria del modello: {template}", Body: "{headline}. {detail}"}},
	// The AI asks the team (docs/AI.md "Ask the team").
	{Kind: AssistantTeamQuestion, Category: "assistant", Defaults: Channels{true, true, true, false}, Coalesce: 15 * time.Minute, Urgency: "high",
		TR: Words{Title: "Yapay zekâ ekibe soruyor", Body: "{contact} yanıt bekliyor. En çok 10 dakika içinde yanıtlayın."},
		EN: Words{Title: "The AI asks the team", Body: "{contact} is waiting for an answer. Answer within 10 minutes."},
		DE: Words{Title: "Die KI fragt das Team", Body: "{contact} wartet auf eine Antwort. Antworten Sie innerhalb von 10 Minuten."},
		ES: Words{Title: "La IA pregunta al equipo", Body: "{contact} espera una respuesta. Responda en 10 minutos."},
		FR: Words{Title: "L’IA demande à l’équipe", Body: "{contact} attend une réponse. Répondez dans les 10 minutes."},
		IT: Words{Title: "L’IA chiede al team", Body: "{contact} attende una risposta. Rispondete entro 10 minuti."}},
	// A question from one member to another through Ora (docs/ASSISTANT.md
	// "Asking a colleague"): never what it says.
	{Kind: AssistantColleagueQuestion, Category: "assistant", Defaults: Channels{true, true, true, false}, Urgency: "high",
		TR: Words{Title: "{name} size bir şey soruyor", Body: "Soruyu Ora’da okuyup yanıtlayabilirsiniz."},
		EN: Words{Title: "{name} has a question for you", Body: "Read and answer it in Ora."},
		DE: Words{Title: "{name} hat eine Frage an Sie", Body: "Lesen und beantworten Sie sie in Ora."},
		ES: Words{Title: "{name} tiene una pregunta para usted", Body: "Léala y respóndala en Ora."},
		FR: Words{Title: "{name} a une question pour vous", Body: "Lisez-la et répondez-y dans Ora."},
		IT: Words{Title: "{name} ha una domanda per lei", Body: "La legga e risponda in Ora."}},
	{Kind: AssistantColleagueAnswer, Category: "assistant", Defaults: Channels{true, true, true, false}, Urgency: "normal",
		TR: Words{Title: "{name} kişisine sorunuz", Body: "{headline}. Ayrıntı Ora sohbetinizde."},
		EN: Words{Title: "Your question to {name}", Body: "{headline}. The details are in your chat with Ora."},
		DE: Words{Title: "Ihre Frage an {name}", Body: "{headline}. Die Einzelheiten stehen in Ihrem Chat mit Ora."},
		ES: Words{Title: "Su pregunta a {name}", Body: "{headline}. Los detalles están en su chat con Ora."},
		FR: Words{Title: "Votre question à {name}", Body: "{headline}. Les détails sont dans votre conversation avec Ora."},
		IT: Words{Title: "La sua domanda a {name}", Body: "{headline}. I dettagli sono nella sua chat con Ora."}},
	// The reviews of the team's answers: never whose review or what it says.
	{Kind: AnswerReviewsOn, Category: "assistant", Defaults: Channels{true, true, true, false}, Urgency: "normal",
		TR: Words{Title: "Yanıtlar artık değerlendiriliyor", Body: "{who}. Amacı, kapsamı ve saklama süresini okuyun."},
		EN: Words{Title: "Answers are now reviewed", Body: "{who}. Read the purpose, the scope and how long reviews are kept."},
		DE: Words{Title: "Antworten werden ab jetzt bewertet", Body: "{who}. Lesen Sie Zweck, Umfang und Speicherdauer."},
		ES: Words{Title: "Las respuestas se evalúan a partir de ahora", Body: "{who}. Lea la finalidad, el alcance y el plazo de conservación."},
		FR: Words{Title: "Les réponses sont désormais évaluées", Body: "{who}. Lisez la finalité, la portée et la durée de conservation."},
		IT: Words{Title: "Da ora le risposte vengono valutate", Body: "{who}. Legga lo scopo, l’ambito e la durata di conservazione."}},
	{Kind: AnswerReviewObjection, Category: "assistant", Defaults: Channels{true, true, true, false}, Coalesce: time.Hour, Urgency: "normal",
		TR: Words{Title: "Bir değerlendirmeye itiraz var", TitleMany: "{count} değerlendirmeye itiraz var", Body: "Kararı bir kişi verir. İtirazı okuyun."},
		EN: Words{Title: "Somebody disagrees with a review", TitleMany: "{count} reviews have an objection", Body: "A person decides. Read the objection."},
		DE: Words{Title: "Einwand gegen eine Bewertung", TitleMany: "Einwände gegen {count} Bewertungen", Body: "Ein Mensch entscheidet. Lesen Sie den Einwand."},
		ES: Words{Title: "Hay una objeción a una evaluación", TitleMany: "Hay objeciones a {count} evaluaciones", Body: "Decide una persona. Lea la objeción."},
		FR: Words{Title: "Une évaluation est contestée", TitleMany: "{count} évaluations sont contestées", Body: "Une personne décide. Lisez l’objection."},
		IT: Words{Title: "Obiezione a una valutazione", TitleMany: "Obiezioni a {count} valutazioni", Body: "Decide una persona. Legga l’obiezione."}},
	{Kind: AnswerReviewDecided, Category: "assistant", Defaults: Channels{true, true, true, false}, Urgency: "normal",
		TR: Words{Title: "İtirazınız sonuçlandı", Body: "{result}."},
		EN: Words{Title: "Your objection was decided", Body: "{result}."},
		DE: Words{Title: "Über Ihren Einwand wurde entschieden", Body: "{result}."},
		ES: Words{Title: "Se ha decidido sobre su objeción", Body: "{result}."},
		FR: Words{Title: "Votre objection a été tranchée", Body: "{result}."},
		IT: Words{Title: "La sua obiezione è stata decisa", Body: "{result}."}},
	// Ora's own work: figures of the server and names of the member's own jobs,
	// never what the model wrote.
	{Kind: RoutineSummary, Category: "routines", Defaults: Channels{true, true, true, false}, Urgency: "normal",
		TR: Words{Title: "Ora’nın özeti hazır", Body: "{detail}"},
		EN: Words{Title: "Ora’s summary is ready", Body: "{detail}"},
		DE: Words{Title: "Die Zusammenfassung von Ora ist da", Body: "{detail}"},
		ES: Words{Title: "El resumen de Ora está listo", Body: "{detail}"},
		FR: Words{Title: "Le résumé d’Ora est prêt", Body: "{detail}"},
		IT: Words{Title: "Il riepilogo di Ora è pronto", Body: "{detail}"}},
	{Kind: RoutineResult, Category: "routines", Defaults: Channels{true, true, true, false}, Urgency: "normal",
		TR: Words{Title: "Ora tamamladı: {title}", Body: "{detail}."},
		EN: Words{Title: "Ora finished: {title}", Body: "{detail}."},
		DE: Words{Title: "Ora ist fertig: {title}", Body: "{detail}."},
		ES: Words{Title: "Ora ha terminado: {title}", Body: "{detail}."},
		FR: Words{Title: "Ora a terminé : {title}", Body: "{detail}."},
		IT: Words{Title: "Ora ha finito: {title}", Body: "{detail}."}},
	{Kind: RoutineSuggestions, Category: "routines", Defaults: Channels{true, false, true, false}, Urgency: "normal",
		TR: Words{Title: "Ora’nın AI profilleri için önerisi var", Body: "Yeni öneri: {count}. Siz onaylamadan hiçbir şey değişmez."},
		EN: Words{Title: "Ora has suggestions for the AI profiles", Body: "New suggestions: {count}. Nothing changes until you approve it."},
		DE: Words{Title: "Ora hat Vorschläge für die KI-Profile", Body: "Neue Vorschläge: {count}. Ohne Ihre Freigabe ändert sich nichts."},
		ES: Words{Title: "Ora tiene sugerencias para los perfiles de IA", Body: "Sugerencias nuevas: {count}. Nada cambia hasta que usted lo apruebe."},
		FR: Words{Title: "Ora a des suggestions pour les profils IA", Body: "Nouvelles suggestions : {count}. Rien ne change sans votre approbation."},
		IT: Words{Title: "L’assistente Ora ha suggerimenti per i profili IA", Body: "Nuovi suggerimenti: {count}. Nulla cambia senza la sua approvazione."}},
	{Kind: RoutineProblem, Category: "routines", Defaults: Channels{true, false, true, false}, Urgency: "normal",
		TR: Words{Title: "Ora bunu yapamadı: {title}", Body: "{detail}."},
		EN: Words{Title: "Ora could not do this: {title}", Body: "{detail}."},
		DE: Words{Title: "Ora konnte das nicht tun: {title}", Body: "{detail}."},
		ES: Words{Title: "Ora no pudo hacerlo: {title}", Body: "{detail}."},
		FR: Words{Title: "Ora n’a pas pu le faire : {title}", Body: "{detail}."},
		IT: Words{Title: "Ora non è riuscita a farlo: {title}", Body: "{detail}."}},
	// AI routing and department AI profiles stop until AI works again.
	{Kind: AIAccessLost, Category: "ai", Defaults: Channels{true, false, false, true}, Coalesce: 24 * time.Hour, Urgency: "high",
		TR: Words{Title: "Yapay zekâ erişimi kesildi", Body: "AI ile yönlendirme ve departman AI profilleri, yapay zekâ yeniden çalışana kadar duruyor."},
		EN: Words{Title: "AI access was lost", Body: "AI routing and department AI profiles are paused until AI works again."},
		DE: Words{Title: "Der KI-Zugang ist verloren", Body: "KI-Routing und KI-Profile der Abteilungen ruhen, bis die KI wieder funktioniert."},
		ES: Words{Title: "Se perdió el acceso a la IA", Body: "El enrutamiento con IA y los perfiles de IA de los departamentos se detienen hasta que la IA vuelva a funcionar."},
		FR: Words{Title: "L’accès à l’IA est perdu", Body: "Le routage par IA et les profils IA des départements sont suspendus jusqu’à ce que l’IA fonctionne à nouveau."},
		IT: Words{Title: "L’accesso all’IA è stato perso", Body: "L’instradamento con IA e i profili IA dei reparti sono sospesi finché l’IA non torna a funzionare."}},
	// A conversation arrives in a department by transfer.
	{Kind: ConversationTransferredIn, Category: "departments", Defaults: Channels{true, true, false, true}, Urgency: "normal",
		TR: Words{Title: "{department} departmanına konuşma aktarıldı", Body: "{actor}, {contact} ile konuşmayı aktardı. {note}"},
		EN: Words{Title: "A conversation was transferred to {department}", Body: "{actor} transferred the conversation with {contact}. {note}"},
		DE: Words{Title: "Ein Gespräch wurde an {department} übergeben", Body: "{actor} hat das Gespräch mit {contact} übergeben. {note}"},
		ES: Words{Title: "Se transfirió una conversación a {department}", Body: "{actor} transfirió la conversación con {contact}. {note}"},
		FR: Words{Title: "Une conversation a été transférée à {department}", Body: "{actor} a transféré la conversation avec {contact}. {note}"},
		IT: Words{Title: "Una conversazione è stata trasferita a {department}", Body: "{actor} ha trasferito la conversazione con {contact}. {note}"}},
	// A ticket is assigned to the person.
	{Kind: TicketAssigned, Category: "departments", Defaults: Channels{true, true, true, true}, Urgency: "normal",
		TR: Words{Title: "{actor} size #{number} numaralı talebi atadı", Body: "{subject}"},
		EN: Words{Title: "{actor} assigned you ticket #{number}", Body: "{subject}"},
		DE: Words{Title: "{actor} hat Ihnen Ticket #{number} zugewiesen", Body: "{subject}"},
		ES: Words{Title: "{actor} te ha asignado el ticket #{number}", Body: "{subject}"},
		FR: Words{Title: "{actor} vous a attribué le ticket #{number}", Body: "{subject}"},
		IT: Words{Title: "{actor} ti ha assegnato il ticket #{number}", Body: "{subject}"}},
	// The customer wrote in the conversation of the person's ticket.
	{Kind: TicketCustomerReplied, Category: "departments", Defaults: Channels{true, true, true, false}, Coalesce: 15 * time.Minute, Urgency: "high",
		TR: Words{Title: "{contact}, #{number} numaralı talebe yazdı", TitleMany: "{contact}, #{number} numaralı talebe {count} mesaj yazdı", Body: "{preview}"},
		EN: Words{Title: "{contact} wrote about ticket #{number}", TitleMany: "{contact} wrote {count} messages about ticket #{number}", Body: "{preview}"},
		DE: Words{Title: "{contact} hat zu Ticket #{number} geschrieben", TitleMany: "{contact} hat {count} Nachrichten zu Ticket #{number} geschrieben", Body: "{preview}"},
		ES: Words{Title: "{contact} escribió sobre el ticket #{number}", TitleMany: "{contact} escribió {count} mensajes sobre el ticket #{number}", Body: "{preview}"},
		FR: Words{Title: "{contact} a écrit au sujet du ticket #{number}", TitleMany: "{contact} a écrit {count} messages au sujet du ticket #{number}", Body: "{preview}"},
		IT: Words{Title: "{contact} ha scritto sul ticket #{number}", TitleMany: "{contact} ha scritto {count} messaggi sul ticket #{number}", Body: "{preview}"}},
	// An SLA target is near; the lead hears of it 5 minutes after the
	// assignee.
	{Kind: SLAWarning, Category: "departments", Defaults: Channels{true, true, true, false}, Urgency: "high",
		TR: Words{Title: "{subject} için süre doluyor", Body: "{target} hedefi {due} saatinde doluyor."},
		EN: Words{Title: "Time is running out for {subject}", Body: "The {target} target is due at {due}."},
		DE: Words{Title: "Die Zeit für {subject} läuft ab", Body: "Das Ziel {target} ist um {due} fällig."},
		ES: Words{Title: "Se acaba el tiempo para {subject}", Body: "El objetivo {target} vence a las {due}."},
		FR: Words{Title: "Le temps presse pour {subject}", Body: "L’objectif {target} arrive à échéance à {due}."},
		IT: Words{Title: "Il tempo sta per scadere per {subject}", Body: "L’obiettivo {target} scade alle {due}."}},
	// An SLA target passed.
	{Kind: SLABreached, Category: "departments", Defaults: Channels{true, true, true, true}, Urgency: "high",
		TR: Words{Title: "{subject} için süre aşıldı", Body: "{target} hedefi kaçırıldı."},
		EN: Words{Title: "The target for {subject} was missed", Body: "The {target} target passed."},
		DE: Words{Title: "Das Ziel für {subject} wurde verfehlt", Body: "Das Ziel {target} ist abgelaufen."},
		ES: Words{Title: "Se incumplió el objetivo de {subject}", Body: "El objetivo {target} venció."},
		FR: Words{Title: "L’objectif de {subject} est dépassé", Body: "L’objectif {target} est échu."},
		IT: Words{Title: "L’obiettivo per {subject} è stato mancato", Body: "L’obiettivo {target} è scaduto."}},
	// The routing chain skips the classifier until it answers again.
	{Kind: ClassifierUnavailable, Category: "departments", Defaults: Channels{true, false, false, true}, Coalesce: time.Hour, Urgency: "high",
		TR: Words{Title: "Yönlendirme sisteminiz yanıt vermiyor", Body: "Yönlendirmenin sorduğu kendi sisteminiz art arda 5 kez başarısız oldu; yönlendirme 5 dakika onu atlayıp sonraki yöntemle devam ediyor."},
		EN: Words{Title: "Your routing system is not answering", Body: "Your own system failed 5 times in a row; routing skips it for 5 minutes and goes on with the next method."},
		DE: Words{Title: "Ihr Routing-System antwortet nicht", Body: "Ihr eigenes System ist 5-mal hintereinander fehlgeschlagen; das Routing überspringt es 5 Minuten lang und macht mit der nächsten Methode weiter."},
		ES: Words{Title: "Su sistema de enrutamiento no responde", Body: "Su propio sistema falló 5 veces seguidas; el enrutamiento lo omite durante 5 minutos y continúa con el siguiente método."},
		FR: Words{Title: "Votre système de routage ne répond pas", Body: "Votre propre système a échoué 5 fois de suite ; le routage l’ignore pendant 5 minutes et passe à la méthode suivante."},
		IT: Words{Title: "Il tuo sistema di instradamento non risponde", Body: "Il tuo sistema non ha funzionato 5 volte di seguito; l’instradamento lo salta per 5 minuti e prosegue con il metodo seguente."}},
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

// Render returns the title and body of d in locale (English for a language
// without words) for params and count. Unknown placeholders become empty; text is cut to
// what the table holds.
func (d Def) Render(locale string, params map[string]string, count int) (title, body string) {
	w, lang := d.words(locale)
	tpl := w.Title
	if count > 1 && w.TitleMany != "" {
		tpl = w.TitleMany
	}
	title = clip(fill(tpl, params, lang, count), 200)
	text := w.Body
	if count > 1 && w.BodyMany != "" {
		text = w.BodyMany
	}
	body = clip(fill(text, params, lang, count), 1000)
	if strings.Trim(title, " ·:") == "" {
		title = string(d.Kind)
	}
	return title, strings.Trim(body, " ·")
}

// langOf is the language code of a locale ("de-AT" → "de").
func langOf(locale string) string {
	l := strings.ToLower(locale)
	if len(l) > 2 {
		l = l[:2]
	}
	return l
}

// words picks the words of locale's language by its prefix; a language
// the kind has no words in reads English.
func (d Def) words(locale string) (Words, string) {
	l := langOf(locale)
	byLang := map[string]Words{"tr": d.TR, "de": d.DE, "es": d.ES, "fr": d.FR, "it": d.IT}
	if w, ok := byLang[l]; ok && w.Title != "" {
		return w, l
	}
	if w, ok := d.More[l]; ok && w.Title != "" {
		return w, l
	}
	return d.EN, "en"
}

// fill replaces the placeholders of tpl; a parameter "name.<lang>" (e.g.
// "summary.tr") wins over "name" in that language, and "name.en" stands in
// for a language that has neither.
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
		} else if v, ok := params[name]; ok {
			b.WriteString(oneLine(v))
		} else {
			b.WriteString(oneLine(params[name+".en"]))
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
