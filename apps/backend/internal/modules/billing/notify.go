package billing

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/identity"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Billing e-mails (docs/EMAIL.md): invoice_issued for a new proforma,
// payment_reminder 7 and 3 days before the due date, on the due day and
// once overdue, payment_received, subscription_suspended when the
// workspace turns read-only, credit_low for the message balance. They go to
// the workspace's owners and its billing contact, branded and in each
// recipient's language. Best effort, after the transaction committed.

// BillingPath is the panel's billing page.
const BillingPath = "/settings/billing"

func (s *Service) notify(ctx context.Context, id uuid.UUID, kind templates.Kind, build func(c templates.Common, link func(string) string, loc *time.Location) templates.Data) {
	if s.o.Notify == nil {
		return
	}
	ctx = tenant.WithID(ctx, id)
	contact := ""
	if p, err := s.q.GetBillingProfile(ctx); err == nil {
		contact = p.Email
	}
	s.o.Notify(ctx, identity.BillingNotice{Kind: kind, Contact: contact, Build: build})
}

func money(minor int64, currency string) templates.Money {
	return templates.Money{Minor: minor, Currency: currency}
}

// bankOf is the e-mail's bank transfer block: the proforma's first account
// and its reference.
func bankOf(f db.Proforma) *templates.BankTransfer {
	var p party
	_ = json.Unmarshal(f.Seller, &p)
	if len(p.Banks) == 0 {
		return nil
	}
	b := p.Banks[0]
	return &templates.BankTransfer{BankName: b.BankName, AccountHolder: b.AccountHolder, IBAN: FormatIBAN(b.IBAN), Reference: DisplayReference(f.Reference)}
}

// periodOf is a proforma's service period as its first and last day (the
// end is exclusive in the database), on the Istanbul calendar like the
// proforma itself; the template writes it in the recipient's language.
func periodOf(f db.Proforma) (start, end time.Time) {
	if f.PeriodStart == nil || f.PeriodEnd == nil {
		return time.Time{}, time.Time{}
	}
	return f.PeriodStart.In(istanbul), f.PeriodEnd.Add(-time.Second).In(istanbul)
}

func (s *Service) mailIssued(ctx context.Context, f db.Proforma) {
	s.notify(ctx, f.TenantID, templates.InvoiceIssued, func(c templates.Common, link func(string) string, loc *time.Location) templates.Data {
		start, end := periodOf(f)
		return templates.InvoiceIssuedData{Common: c, InvoiceNo: f.Number, PeriodStart: start, PeriodEnd: end, Amount: money(f.TotalKurus-f.PaidKurus, f.Currency),
			DueDate: f.DueAt.In(loc), Bank: bankOf(f), InvoiceURL: link(BillingPath)}
	})
}

func (s *Service) mailReminder(ctx context.Context, id uuid.UUID, f db.Proforma, overdue bool, grace time.Time) {
	s.notify(ctx, id, templates.PaymentReminder, func(c templates.Common, link func(string) string, loc *time.Location) templates.Data {
		d := templates.PaymentReminderData{Common: c, InvoiceNo: f.Number, Amount: money(f.TotalKurus-f.PaidKurus, f.Currency), DueDate: f.DueAt.In(loc),
			Overdue: overdue, Bank: bankOf(f), PayURL: link(BillingPath)}
		if overdue {
			d.GraceEndsAt = grace.In(loc)
		}
		return d
	})
}

func (s *Service) mailPaid(ctx context.Context, id uuid.UUID, f db.Proforma, method string) {
	m := templates.MethodBankTransfer
	if method == "card" {
		m = templates.MethodCard
	}
	at := s.now()
	if f.PaidAt != nil {
		at = *f.PaidAt
	}
	s.notify(ctx, id, templates.PaymentReceived, func(c templates.Common, link func(string) string, loc *time.Location) templates.Data {
		return templates.PaymentReceivedData{Common: c, InvoiceNo: f.Number, Amount: money(f.TotalKurus, f.Currency), PaidAt: at.In(loc),
			Method: m, InvoiceURL: link(BillingPath)}
	})
}

func (s *Service) mailSuspended(ctx context.Context, id uuid.UUID, f *db.Proforma) {
	at := s.now()
	s.notify(ctx, id, templates.SubscriptionSuspended, func(c templates.Common, link func(string) string, loc *time.Location) templates.Data {
		d := templates.SubscriptionSuspendedData{Common: c, SuspendedAt: at.In(loc), BillingURL: link(BillingPath)}
		if f != nil {
			d.InvoiceNo, d.Amount = f.Number, money(f.TotalKurus-f.PaidKurus, f.Currency)
		}
		return d
	})
}

func (s *Service) mailMessageLow(ctx context.Context) {
	id, ok := tenant.FromCtx(ctx)
	if !ok {
		return
	}
	b, err := s.balanceMicros(ctx, s.q)
	if err != nil {
		s.o.Logger.WarnContext(ctx, "message balance for the low balance e-mail", "err", err)
		return
	}
	_, pricing, err := s.settings(ctx)
	if err != nil {
		return
	}
	s.notify(ctx, id, templates.CreditLow, func(c templates.Common, link func(string) string, _ *time.Location) templates.Data {
		return templates.CreditLowData{Common: c, CreditType: templates.CreditMessage, BalanceMoney: money(max(MicrosToKurus(b), 0), USD),
			ThresholdMoney: money(max(pricing.LowThreshold, 1), USD), TopUpURL: link(BillingPath)}
	})
}

// mailCardFailed tells the workspace an automatic card charge failed:
// when the next attempt is (zero: none left) and how to pay otherwise.
func (s *Service) mailCardFailed(ctx context.Context, id uuid.UUID, f db.Proforma, card, reason string, next *time.Time) {
	s.notify(ctx, id, templates.CardPaymentFailed, func(c templates.Common, link func(string) string, loc *time.Location) templates.Data {
		d := templates.CardPaymentFailedData{Common: c, InvoiceNo: f.Number, Amount: money(f.TotalKurus-f.PaidKurus, f.Currency), Card: card, Reason: reason,
			DueDate: f.DueAt.In(loc), Bank: bankOf(f), PayURL: link(BillingPath)}
		if next != nil {
			d.NextAttempt = next.In(loc)
		}
		return d
	})
}

// ── Workspace notifications (docs/NOTIFICATIONS.md) ───────────────────────

// PaymentDueDays is how long before a renewal's due date (the period's
// end) billing.payment_due is sent.
const PaymentDueDays = 3

// notice queues a notification for the workspace's billing people (owners,
// admins: notify.BillingPermission) once the platform transaction that
// decided it committed. The platform role does not write the outbox, so it
// is a transaction of its own in the tenant, best effort like the e-mails;
// the caller records the event once (billing_events, the card payment's
// status) and e.Key makes a repeat harmless.
func (s *Service) notice(ctx context.Context, id uuid.UUID, e notify.Event) {
	ctx = tenant.Enter(context.WithoutCancel(ctx), id)
	e.Permission, e.Link = notify.BillingPermission, BillingPath
	err := database.InTx(ctx, s.pool, func(tx pgx.Tx) error { return notify.Send(ctx, tx, e) })
	if err != nil {
		s.o.Logger.WarnContext(ctx, "queue the billing notification", "kind", e.Kind, "tenant_id", id, "err", err)
	}
}

// day writes a date on the Istanbul calendar (the proforma's) in lang.
func day(t time.Time, lang string) string {
	if lang == "tr" {
		return t.In(istanbul).Format("02.01.2006")
	}
	return t.In(istanbul).Format("2 Jan 2006")
}

// noticePaymentDue is billing.payment_due for an open renewal: with
// automatic renewal on, which card is charged; otherwise how much is due
// when. It names the last four digits at most, never more of the card.
func (s *Service) noticePaymentDue(ctx context.Context, id uuid.UUID, f db.Proforma, card string) {
	amount := money(f.TotalKurus-f.PaidKurus, f.Currency)
	tr, en := fmt.Sprintf("%s numaralı fatura: %s, son ödeme %s.", f.Number, templates.FormatMoney(amount, "tr"), day(f.DueAt, "tr")),
		fmt.Sprintf("Invoice %s: %s, due on %s.", f.Number, templates.FormatMoney(amount, "en"), day(f.DueAt, "en"))
	if card != "" {
		tr += " Otomatik yenileme " + card + " kartından çekecek."
		en += " Automatic renewal charges the card " + card + "."
	}
	s.notice(ctx, id, notify.Event{Kind: notify.PaymentDue, Key: "payment_due:" + f.ID.String(), GroupKey: "payment:" + f.ID.String(),
		Params: map[string]string{"summary.tr": tr, "summary.en": en},
		Data:   map[string]string{"proforma_id": f.ID.String(), "auto_renew": strconv.FormatBool(card != "")}})
}

// noticePaymentFailed is billing.payment_failed for one failed card
// attempt (cp): the invoice, the amount, the card's last four digits and
// when the next automatic attempt is (none: pay another way).
func (s *Service) noticePaymentFailed(ctx context.Context, id uuid.UUID, f db.Proforma, cp db.CardPayment, card string, next *time.Time) {
	amount := money(cp.AmountKurus, cp.Currency)
	tr, en := fmt.Sprintf("%s numaralı fatura, %s, %s kartından alınamadı.", f.Number, templates.FormatMoney(amount, "tr"), card),
		fmt.Sprintf("Invoice %s, %s, could not be charged to the card %s.", f.Number, templates.FormatMoney(amount, "en"), card)
	switch {
	case next != nil:
		tr += " Yeniden denenecek: " + day(*next, "tr") + "."
		en += " The next attempt is on " + day(*next, "en") + "."
	case cp.Kind == "recurring":
		tr += " Başka deneme yapılmayacak; faturalandırma sayfasından ödeyin."
		en += " No more attempts are made; pay it on the billing page."
	}
	s.notice(ctx, id, notify.Event{Kind: notify.PaymentFailed, Key: "payment_failed:" + cp.ID.String(), GroupKey: "payment:" + f.ID.String(),
		Params: map[string]string{"summary.tr": tr, "summary.en": en},
		Data:   map[string]string{"proforma_id": f.ID.String(), "card_payment_id": cp.ID.String(), "attempt": strconv.Itoa(int(cp.Attempt))}})
}
