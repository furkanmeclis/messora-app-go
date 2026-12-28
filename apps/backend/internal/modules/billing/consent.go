package billing

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/billing/contracts"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Contract consent (docs/BILLING.md "Contract consent"): whoever orders
// something accepts the distance sales agreement and the pre-information
// form first. The order names the exact texts that were shown by their
// SHA-256; the server refuses an order without them and records who
// accepted what, when and for which order in the order's transaction. The
// texts are stored once per content, so the record still shows them after
// the website's texts changed.

// Errors of an order's consent.
const (
	CodeConsentRequired   = "CONTRACT_CONSENT_REQUIRED"
	CodeConsentPersonOnly = "CONTRACT_CONSENT_PERSON_ONLY"
	CodeContractChanged   = "CONTRACT_TEXT_CHANGED"
)

// What was ordered (contract_acceptances.order_kind).
const (
	orderPlan        = "plan"
	orderAICredits   = "ai_credits"
	orderExtension   = "extension"
	orderCardPayment = "card_payment"
)

// effectCardPayment is the effect of paying an open proforma by card.
const effectCardPayment = "card_payment"

// contractPair are the two texts in one language.
type contractPair struct{ sales, info contracts.Document }

// contractSeller is the seller as the texts name it: the details the
// website shows.
func contractSeller(s api.BillingSeller) contracts.Seller {
	c := PublicCompany(s)
	v := func(p *string) string { return deref(p, "") }
	registry := v(c.TradeRegistryOffice)
	if n := v(c.TradeRegistryNumber); registry != "" && n != "" {
		registry += " / " + n
	} else {
		registry += n
	}
	return contracts.Seller{Name: v(c.CompanyName), Mersis: v(c.MersisNo), TradeRegistry: registry, TaxOffice: v(c.TaxOffice), TaxNumber: v(c.TaxNumber),
		Address: v(c.Address), City: v(c.RegisteredCity), KEP: v(c.KepAddress), Phone: v(c.Phone)}
}

func renderContracts(lang string, seller contracts.Seller) (p contractPair, err error) {
	if p.sales, err = contracts.Render(contracts.DistanceSales, lang, seller); err != nil {
		return p, err
	}
	p.info, err = contracts.Render(contracts.PreInformation, lang, seller)
	return p, err
}

func contractToAPI(d contracts.Document) api.ContractDocument {
	return api.ContractDocument{Key: api.ContractDocumentKey(d.Key), Language: d.Language, Version: d.Version, UpdatedOn: openapi_types.Date{Time: d.Updated},
		Title: d.Title, Body: d.Body, Url: d.URL, Sha256: d.SHA256()}
}

// Contracts are today's texts in the language of a panel locale ("": the
// Turkish originals).
func (s *Service) Contracts(ctx context.Context, locale string) (api.BillingContracts, error) {
	seller, _, err := s.settings(ctx)
	if err != nil {
		return api.BillingContracts{}, err
	}
	lang := "tr"
	if locale != "" {
		lang = contracts.Language(locale)
	}
	p, err := renderContracts(lang, contractSeller(seller))
	if err != nil {
		return api.BillingContracts{}, err
	}
	return api.BillingContracts{DistanceSales: contractToAPI(p.sales), PreInformation: contractToAPI(p.info)}, nil
}

// acceptance is a checked consent, ready to be recorded with its order.
type acceptance struct {
	contractPair
	user           principal.Principal
	immediateStart bool
}

// accept checks an order's consent: given by a member in person, for the
// texts as they are today. A previewed order needs none (nil).
func (s *Service) accept(ctx context.Context, actor *principal.Principal, c *api.ContractConsent) (*acceptance, error) {
	if previewing(ctx) {
		return nil, nil
	}
	if !actor.InPerson() || actor.Support != nil {
		return nil, apperr.Forbidden(CodeConsentPersonOnly, "Only a member of the company can accept the contracts and place an order, signed in to the panel.")
	}
	if c == nil || !c.Accepted {
		return nil, apperr.Conflict(CodeConsentRequired, "Read and accept the distance sales agreement and the pre-information form first.")
	}
	seller, _, err := s.settings(ctx)
	if err != nil {
		return nil, err
	}
	for _, lang := range contracts.Languages() {
		p, err := renderContracts(lang, contractSeller(seller))
		if err != nil {
			return nil, err
		}
		if p.sales.SHA256() == c.DistanceSales && p.info.SHA256() == c.PreInformation {
			return &acceptance{contractPair: p, user: *actor, immediateStart: c.ImmediateStart != nil && *c.ImmediateStart}, nil
		}
	}
	return nil, apperr.Conflict(CodeContractChanged, "The contracts changed since they were shown; read and accept them again.")
}

// order is what a buyer ordered: f is the issued proforma, or an unissued
// one that prices it.
type order struct {
	kind, effect string
	f            db.Proforma
}

func (o order) toAPI() api.BillingOrder {
	f := ProformaToAPI(o.f)
	out := api.BillingOrder{Effect: api.BillingOrderEffect(o.effect), Kind: api.BillingOrderKind(o.kind), Lines: f.Lines, Net: f.Net, Tax: f.Vat,
		TaxRatePercent: f.VatRatePercent, TaxName: f.TaxName, PricesIncludeTax: f.PricesIncludeTax, Total: f.Total, Currency: f.Currency,
		BillingCycle: f.BillingCycle, PeriodStart: f.PeriodStart, PeriodEnd: f.PeriodEnd, Buyer: f.Buyer}
	if f.Number != "" {
		out.ProformaNumber = &f.Number
	}
	return out
}

// orderTx runs fn, which places an order, in the company's transaction and
// records acc for the order it made (placed) in the same transaction.
func (s *Service) orderTx(ctx context.Context, id uuid.UUID, acc *acceptance, fn func(ctx context.Context, q *db.Queries, fx *effects) error, placed func() order) error {
	return s.tenantTx(ctx, id, func(ctx context.Context, q *db.Queries, fx *effects) error {
		if err := fn(ctx, q, fx); err != nil {
			return err
		}
		return s.recordAcceptance(ctx, q, fx, id, acc, placed())
	})
}

// recordAcceptance stores acc with the texts and the order as the buyer
// saw them, and e-mails the buyer a copy once the order is committed.
func (s *Service) recordAcceptance(ctx context.Context, q *db.Queries, fx *effects, id uuid.UUID, acc *acceptance, o order) error {
	if acc == nil {
		return nil
	}
	for _, d := range []contracts.Document{acc.sales, acc.info} {
		if err := q.SaveContractText(ctx, db.SaveContractTextParams{Sha256: d.SHA256(), Document: d.Key, Language: d.Language, Version: d.Version,
			UpdatedOn: pgtype.Date{Time: d.Updated, Valid: true}, Title: d.Title, Body: d.Body}); err != nil {
			return err
		}
	}
	summary, err := json.Marshal(o.toAPI())
	if err != nil {
		return err
	}
	var proforma *uuid.UUID
	if o.f.ID != uuid.Nil {
		proforma = &o.f.ID
	}
	a, err := q.InsertContractAcceptance(ctx, db.InsertContractAcceptanceParams{UserID: &acc.user.ID, UserName: truncate(acc.user.Name, 200), UserEmail: acc.user.Email,
		AcceptedAt: s.now(), OrderKind: o.kind, ProformaID: proforma, OrderSummary: summary, DistanceSalesSha256: acc.sales.SHA256(),
		PreInformationSha256: acc.info.SHA256(), ImmediateStart: acc.immediateStart})
	if err != nil {
		return err
	}
	if err := audit.RecordInTenant(ctx, q, audit.Entry{Action: "billing.contract_accept", EntityType: "contract_acceptance", EntityID: &a.ID,
		Changes: map[string]any{"order": o.kind, "proforma": o.f.Number, "language": acc.sales.Language, "distance_sales": acc.sales.Version,
			"pre_information": acc.info.Version, "immediate_start": acc.immediateStart}}); err != nil {
		return err
	}
	fx.later(func(ctx context.Context) { s.mailContract(ctx, id, a.ID) })
	return nil
}

// ── The order preview ──────────────────────────────────────────────────────

// previewKey marks a previewed order; its value are the extensions ordered
// just before it ([]string).
type previewKey struct{}

// errPreview ends a previewed order's transaction: nothing of it is kept.
var errPreview = errors.New("billing: the order was only previewed")

func previewing(ctx context.Context) bool { return ctx.Value(previewKey{}) != nil }

// orderedWith are the extensions a previewed order is placed with.
func orderedWith(ctx context.Context) []string {
	v, _ := ctx.Value(previewKey{}).([]string)
	return v
}

// OrderPreview checks and prices an order without placing it: it runs the
// order itself and rolls it back.
func (s *Service) OrderPreview(ctx context.Context, actor *principal.Principal, req api.BillingOrderPreviewRequest) (api.BillingOrderPreview, error) {
	n := 0
	for _, set := range []bool{req.Plan != nil, req.PackKey != nil, req.Extension != nil, req.ProformaId != nil} {
		if set {
			n++
		}
	}
	if n != 1 {
		return api.BillingOrderPreview{}, apperr.Validation("plan", "Give exactly one of plan, pack_key, extension and proforma_id.")
	}
	var with []string
	if req.With != nil {
		with = *req.With
	}
	pctx := context.WithValue(ctx, previewKey{}, with)
	var o order
	var err error
	switch {
	case req.Plan != nil:
		var r ChangeResult
		r, err = s.ChangePlan(pctx, actor, req.Plan.PlanKey, string(req.Plan.BillingCycle), deref(req.Plan.ContactTier, ""), deref(req.Plan.DiscountCode, ""), nil)
		o = r.order()
	case req.PackKey != nil:
		o = order{kind: orderAICredits, effect: EffectProforma}
		o.f, err = s.Purchase(pctx, actor, api.CreateBillingProformaRequest{Kind: api.CreateBillingProformaRequestKindAiCredits, PackKey: req.PackKey})
	case req.Extension != nil:
		var r ExtensionPurchase
		r, err = s.PurchaseExtension(pctx, actor, *req.Extension, "", nil)
		o = r.order()
	default:
		return s.previewCardPayment(ctx, *req.ProformaId)
	}
	if !errors.Is(err, errPreview) {
		if err == nil {
			err = errors.New("billing: a previewed order was placed")
		}
		return api.BillingOrderPreview{}, err
	}
	return api.BillingOrderPreview{Order: o.toAPI(), ConsentRequired: true}, nil
}

func (s *Service) previewCardPayment(ctx context.Context, id uuid.UUID) (api.BillingOrderPreview, error) {
	cfg, err := s.Paytr(ctx)
	if err != nil {
		return api.BillingOrderPreview{}, err
	}
	if !cfg.On() {
		return api.BillingOrderPreview{}, errCardsDisabled()
	}
	var out api.BillingOrderPreview
	err = s.tenantTx(ctx, tenant.ID(ctx), func(ctx context.Context, q *db.Queries, _ *effects) error {
		f, err := q.GetProforma(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return errProformaNotFound
		}
		if err != nil {
			return err
		}
		if f.Status != "open" && f.Status != "partially_paid" {
			return errProformaNotOpen()
		}
		has, err := q.HasContractAcceptance(ctx, f.ID)
		out = api.BillingOrderPreview{Order: order{kind: orderCardPayment, effect: effectCardPayment, f: f}.toAPI(), ConsentRequired: !has}
		return err
	})
	return out, err
}

// unissued is the proforma draft d would become, without a number: it is
// not stored.
func (s *Service) unissued(d draft, currency string, buyer party, seller api.BillingSeller, region string, tax Tax, now time.Time) db.Proforma {
	tot := Taxed(d.net, tax.RateBP, tax.Included)
	lines, _ := json.Marshal(d.lines)
	b, _ := json.Marshal(buyer)
	sel, _ := json.Marshal(sellerOf(seller, currency))
	return db.Proforma{Kind: d.kind, Status: "open", Renewal: d.renewal, Lines: lines, NetKurus: tot.Net, VatRateBp: tot.RateBP, VatKurus: tot.VAT,
		TotalKurus: tot.Total, PlanKey: d.planKey, BillingCycle: d.cycle, PeriodStart: d.periodStart, PeriodEnd: d.periodEnd, AiCredits: d.aiCredits,
		PackKey: d.packKey, Buyer: b, Seller: sel, DueAt: now, ContactTier: d.contactTier, DiscountKurus: d.discount, Currency: currency,
		TaxName: tax.Name, TaxCountry: region, PricesIncludeTax: tax.Included, TaxExemptionCode: tax.ExemptionCode, TaxExemptionNote: tax.ExemptionNote,
		CreatedAt: now}
}

// quote prices an order that makes no proforma now (price gives its amount
// and lines): what one period costs at today's prices. It works before the
// invoice details are entered.
func (s *Service) quote(ctx context.Context, q *db.Queries, d draft, price func() (int64, []line)) (db.Proforma, error) {
	seller, pricing, err := s.settings(ctx)
	if err != nil {
		return db.Proforma{}, err
	}
	var buyer party
	if p, err := q.GetBillingProfile(ctx); err == nil {
		buyer = buyerOf(p)
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return db.Proforma{}, err
	}
	region, err := q.GetTenantCountry(ctx)
	if err != nil {
		return db.Proforma{}, err
	}
	d.net, d.lines = price()
	now := s.now()
	tax, _ := pricing.TaxFor(region, now)
	return s.unissued(d, d.prices.Currency, buyer, seller, region, tax, now), nil
}

// ── The record ─────────────────────────────────────────────────────────────

func acceptanceToAPI(r db.ListContractAcceptancesRow) (api.ContractAcceptance, error) {
	out := api.ContractAcceptance{Id: r.ID, AcceptedAt: r.AcceptedAt, UserId: r.UserID, UserName: r.UserName, UserEmail: r.UserEmail, ProformaId: r.ProformaID,
		Language: r.Language, DistanceSalesVersion: r.DistanceSalesVersion, PreInformationVersion: r.PreInformationVersion,
		DistanceSalesSha256: r.DistanceSalesSha256, PreInformationSha256: r.PreInformationSha256, ImmediateStart: r.ImmediateStart, MailedAt: r.MailedAt}
	return out, json.Unmarshal(r.OrderSummary, &out.Order)
}

var errAcceptanceNotFound = apperr.NotFound("Acceptance not found.")

// AcceptedContract is the stored text key of acceptance id with the order
// it was accepted for (any company; platform admin).
func (s *Service) AcceptedContract(ctx context.Context, id uuid.UUID, key string) (contracts.Document, contracts.Annex, error) {
	ctx = tenant.Platform(ctx)
	a, err := s.q.GetContractAcceptance(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return contracts.Document{}, contracts.Annex{}, errAcceptanceNotFound
	}
	if err != nil {
		return contracts.Document{}, contracts.Annex{}, err
	}
	return s.acceptedContract(ctx, a, key)
}

func (s *Service) acceptedContract(ctx context.Context, a db.ContractAcceptance, key string) (contracts.Document, contracts.Annex, error) {
	sha := a.DistanceSalesSha256
	if key == contracts.PreInformation {
		sha = a.PreInformationSha256
	}
	t, err := s.q.GetContractText(tenant.Platform(ctx), sha)
	if err != nil {
		return contracts.Document{}, contracts.Annex{}, err
	}
	d := contracts.Document{Key: t.Document, Language: t.Language, Version: t.Version, Updated: t.UpdatedOn.Time, Title: t.Title, Body: t.Body}
	if d.SHA256() != sha {
		return d, contracts.Annex{}, fmt.Errorf("billing: contract text %s does not match its checksum", sha)
	}
	var o api.BillingOrder
	if err := json.Unmarshal(a.OrderSummary, &o); err != nil {
		return d, contracts.Annex{}, err
	}
	return d, annexOf(t.Language, a, o), nil
}
