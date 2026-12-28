package billing

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing/contracts"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// annexWords are the labels of the order block under an accepted text.
type annexWords struct {
	title, acceptedAt, acceptedBy, buyer, taxNumber, address, email, phone, orderNo, line, net, tax, total, note, start, yes, no string
}

var annexTexts = map[string]annexWords{
	"tr": {"Sipariş ve onay bilgileri", "Onay zamanı", "Onaylayan", "Alıcı", "Vergi / T.C. kimlik no", "Adres", "E-posta", "Telefon", "Proforma no", "Sipariş", //nolint:misspell // Turkish "Adres"
		"Vergisiz tutar", "Vergi", "Toplam", "Not", "Cayma süresi dolmadan hizmete başlanması için ayrı onay", "Verildi", "Verilmedi"},
	"en": {"Order and acceptance", "Accepted at", "Accepted by", "Buyer", "Tax / ID number", "Address", "E-mail", "Phone", "Proforma no.", "Order",
		"Amount without tax", "Tax", "Total", "Note", "Separate consent to start the service within the withdrawal period", "Given", "Not given"},
	"de": {"Bestellung und Zustimmung", "Zugestimmt am", "Zugestimmt von", "Käufer", "Steuer-/Ausweisnummer", "Anschrift", "E-Mail", "Telefon", "Proforma-Nr.", "Bestellung",
		"Betrag ohne Steuer", "Steuer", "Gesamt", "Hinweis", "Gesonderte Zustimmung zum Beginn der Leistung vor Ablauf der Widerrufsfrist", "Erteilt", "Nicht erteilt"},
	"fr": {"Commande et acceptation", "Accepté le", "Accepté par", "Acheteur", "Numéro fiscal / d’identité", "Adresse", "E-mail", "Téléphone", "N° de pro forma", "Commande",
		"Montant hors taxe", "Taxe", "Total", "Remarque", "Accord distinct pour commencer le service pendant le délai de rétractation", "Donné", "Non donné"},
	"it": {"Ordine e accettazione", "Accettato il", "Accettato da", "Acquirente", "Codice fiscale / documento", "Indirizzo", "E-mail", "Telefono", "Proforma n.", "Ordine",
		"Importo senza imposta", "Imposta", "Totale", "Nota", "Consenso separato all’inizio del servizio entro il termine di recesso", "Dato", "Non dato"}, //nolint:misspell // Italian "separato"
	"es": {"Pedido y aceptación", "Aceptado el", "Aceptado por", "Comprador", "Número fiscal / de identidad", "Dirección", "Correo electrónico", "Teléfono", "N.º de proforma", "Pedido",
		"Importe sin impuesto", "Impuesto", "Total", "Nota", "Consentimiento aparte para iniciar el servicio dentro del plazo de desistimiento", "Dado", "No dado"},
}

// annexNotes explain an order that made no proforma of its own.
var annexNotes = map[string]map[string]string{
	"scheduled": {
		"tr": "Değişiklik bir sonraki yenilemede geçerli olur; tutar, bir dönemin sipariş günündeki fiyatıdır.",
		"en": "The change applies from the next renewal; the amount is the price of one period on the day of the order.",
		"de": "Die Änderung gilt ab der nächsten Verlängerung; der Betrag ist der Preis eines Zeitraums am Tag der Bestellung.",
		"fr": "Le changement s’applique au prochain renouvellement ; le montant est le prix d’une période au jour de la commande.",
		"it": "La modifica vale dal prossimo rinnovo; l’importo è il prezzo di un periodo nel giorno dell’ordine.",
		"es": "El cambio se aplica en la próxima renovación; el importe es el precio de un periodo el día del pedido."},
	"pending": {
		"tr": "Eklenti, ilk plan proformasına eklenir; tutar, bir dönemin sipariş günündeki fiyatıdır.",
		"en": "The extension is added to the first plan proforma; the amount is the price of one period on the day of the order.",
		"de": "Die Erweiterung kommt auf die erste Plan-Proforma; der Betrag ist der Preis eines Zeitraums am Tag der Bestellung.",
		"fr": "L’extension s’ajoute à la première pro forma du forfait ; le montant est le prix d’une période au jour de la commande.",
		"it": "L’estensione si aggiunge alla prima proforma del piano; l’importo è il prezzo di un periodo nel giorno dell’ordine.",
		"es": "La extensión se añade a la primera proforma del plan; el importe es el precio de un periodo el día del pedido."},
}

func moneyIn(a api.Amount, currency api.BillingCurrency, lang string) string {
	minor, err := ParseKurus(a)
	if err != nil {
		return a + " " + string(currency)
	}
	return templates.FormatMoney(money(minor, string(currency)), lang)
}

// lineText is an order line's description in lang (Turkish or English when
// the line has no other).
func lineText(l api.ProformaLine, lang string) string {
	if l.Descriptions != nil && (*l.Descriptions)[lang] != "" {
		return (*l.Descriptions)[lang]
	}
	if lang == "tr" {
		return l.DescriptionTr
	}
	return l.DescriptionEn
}

func linesText(o api.BillingOrder, lang string) string {
	out := make([]string, len(o.Lines))
	for i, l := range o.Lines {
		out[i] = lineText(l, lang)
	}
	return strings.Join(out, "; ")
}

// annexOf is the order block printed under an accepted text.
func annexOf(lang string, a db.ContractAcceptance, o api.BillingOrder) contracts.Annex {
	w := annexTexts[lang]
	buyer := func(k string) string {
		v, _ := o.Buyer[k].(string)
		return v
	}
	address := strings.TrimSpace(strings.Join([]string{buyer("address"), buyer("city"), buyer("country")}, " "))
	out := contracts.Annex{Title: w.title, Facts: []contracts.Fact{
		{Label: w.acceptedAt, Value: a.AcceptedAt.In(istanbul).Format("02.01.2006 15:04:05 -07:00")},
		{Label: w.acceptedBy, Value: fmt.Sprintf("%s <%s>", a.UserName, a.UserEmail)},
		{Label: w.buyer, Value: buyer("name")},
		{Label: w.taxNumber, Value: buyer("tax_number")},
		{Label: w.address, Value: address},
		{Label: w.email, Value: buyer("email")},
		{Label: w.phone, Value: buyer("phone")},
		{Label: w.orderNo, Value: deref(o.ProformaNumber, "")},
	}}
	for _, l := range o.Lines {
		out.Facts = append(out.Facts, contracts.Fact{Label: w.line, Value: lineText(l, lang) + " · " + moneyIn(l.Net, o.Currency, lang)})
	}
	start := w.no
	if a.ImmediateStart {
		start = w.yes
	}
	out.Facts = append(out.Facts,
		contracts.Fact{Label: w.net, Value: moneyIn(o.Net, o.Currency, lang)},
		contracts.Fact{Label: w.tax, Value: strings.TrimSpace(o.TaxName+" %"+o.TaxRatePercent) + " · " + moneyIn(o.Tax, o.Currency, lang)},
		contracts.Fact{Label: w.total, Value: moneyIn(o.Total, o.Currency, lang)},
		contracts.Fact{Label: w.note, Value: annexNotes[string(o.Effect)][lang]},
		contracts.Fact{Label: w.start, Value: start})
	return out
}

func contractFilename(d contracts.Document) string {
	return "messora-" + strings.ReplaceAll(d.Key, "_", "-") + "-" + d.Language + "-v" + d.Version + ".pdf"
}

// mailContract e-mails the buyer the texts of acceptance aid as they were
// accepted (two PDFs). A copy that could not be sent is tried again by the
// billing job (mailUnsentContracts).
func (s *Service) mailContract(ctx context.Context, id, aid uuid.UUID) {
	if s.o.NotifyBuyer == nil {
		return
	}
	if err := s.sendContract(ctx, id, aid); err != nil {
		s.o.Logger.ErrorContext(ctx, "e-mail the accepted contracts", "tenant_id", id, "acceptance_id", aid, "err", err)
	}
}

func (s *Service) sendContract(ctx context.Context, id, aid uuid.UUID) error {
	pctx := tenant.Platform(ctx)
	a, err := s.q.GetContractAcceptance(pctx, aid)
	if err != nil || a.MailedAt != nil {
		return err
	}
	var o api.BillingOrder
	if err := json.Unmarshal(a.OrderSummary, &o); err != nil {
		return err
	}
	lang := "tr"
	var files []mailer.Attachment
	for _, key := range []string{contracts.PreInformation, contracts.DistanceSales} {
		d, annex, err := s.acceptedContract(ctx, a, key)
		if err != nil {
			return err
		}
		var buf bytes.Buffer
		if err := contracts.WritePDF(&buf, d, annex); err != nil {
			return err
		}
		lang = d.Language
		files = append(files, mailer.Attachment{Filename: contractFilename(d), ContentType: "application/pdf", Data: buf.Bytes()})
	}
	total, err := ParseKurus(o.Total)
	if err != nil {
		return err
	}
	sent := s.o.NotifyBuyer(tenant.WithID(ctx, id), identity.BuyerNotice{Kind: templates.ContractAccepted, Email: a.UserEmail, Name: a.UserName, Locale: lang,
		Attachments: files, Build: func(c templates.Common, link func(string) string, _ *time.Location) templates.Data {
			return templates.ContractAcceptedData{Common: c, AcceptedAt: a.AcceptedAt.In(istanbul), OrderNo: deref(o.ProformaNumber, ""), Order: linesText(o, lang),
				Amount: money(total, string(o.Currency)), BillingURL: link(BillingPath)}
		}})
	if !sent {
		return nil // no e-mail server, or it failed (logged): the job tries again
	}
	return s.q.MarkContractMailed(pctx, aid)
}

// mailUnsentContracts sends the copies of company id that did not go out
// with the order.
func (s *Service) mailUnsentContracts(ctx context.Context, id uuid.UUID) {
	if s.o.NotifyBuyer == nil {
		return
	}
	ids, err := s.q.ListUnmailedContractAcceptances(tenant.WithID(ctx, id))
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "list the contracts to e-mail", "tenant_id", id, "err", err)
		return
	}
	for _, aid := range ids {
		s.mailContract(ctx, id, aid)
	}
}
