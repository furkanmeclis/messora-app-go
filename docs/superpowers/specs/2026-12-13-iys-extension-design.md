# İYS as a free market extension — design sketch

Date: 2026-12-13 · Status: queued. Starts **after** the coverage plan and
the region work (`docs/superpowers/specs/2026-12-13-tenant-user-region-design.md`),
which it depends on. Before
implementation, finish this design with the owner (brainstorming) and write
its plan.

## Owner's idea (2026-12-13)

İYS compliance ships as a **free extension in the Messora market**. Tenants
who want it install it. Installing (and every setting change) is written to
the tenant's audit log. When a tenant **first tries a bulk send to recipients
without recorded marketing consent**, Messora asks them to install and use the
extension. The goal is that the legal responsibility for consent sits with
the sending business, and that Messora can show it offered the tool and the
business chose.

## Legal background (research 2026-12-13, not legal advice)

- Law 6563 defines commercial electronic messages by example ("telefon, …,
  kısa mesaj **gibi** vasıtalar"); WhatsApp is not named but most likely
  covered. Prior consent is required (Art. 6), refusal must be honoured, the
  sender's identity (MERSİS/trade name) and a free opt-out must be in the
  message; burden of proof is on the sender.
- İYS today holds consents only for ARAMA, MESAJ (SMS) and EPOSTA; there is
  no WhatsApp channel, so WhatsApp consent **cannot** be registered in İYS.
  No fine or court decision on WhatsApp under 6563 was found.
- Messora is an intermediary; the Regulation (Art. 11(6)) says intermediaries
  must not send for providers not registered in İYS. The extension and the
  audit trail **reduce** Messora's exposure (the business is the sender and
  data controller, and it made the choice on record) but **do not remove
  every obligation**: Messora must still honour opt-outs, keep records and
  not knowingly send unlawful messages. Copy must not promise "you are now
  compliant".

## Owner's requirements (2026-12-13, second round)

- **Scope is Turkey only, a hard line.** İYS applies to messages to Turkish
  recipients. A company from any country may install it, but only contacts
  with a **+90 phone number** are in scope. Messages sent to a username/BSUID
  without a phone are **out of scope** (İYS covers phone numbers and e-mail).
- **Platform admin enforcement setting.** In the platform admin there is an
  "İYS required" control for this extension:
  - When on and Messora detects a marketing send (MARKETING template, or a
    bulk send) to in-scope recipients, the company gets a warning and must
    use the extension.
  - Not required for informational (UTILITY/AUTHENTICATION) templates.
  - **Exceptions are decided only by us:** the platform admin can turn the
    requirement off globally or for a single company; companies cannot.
  - Every change is written to the platform audit log; the company's install
    and settings changes are written to its own audit log.
- **The extension is fully dynamic (configured in its settings).**
  - Opt-out detection: STOP-like phrases ("istemiyorum", "dur", "beni
    silin", "RET" …) are detected; the list is editable in the extension.
    The company is notified when one arrives.
  - İYS notification: whether and how opt-outs/consents are reported to İYS
    (automatic, or queued for approval) is chosen in the extension settings.
  - The extension brings **no** preset templates and **no** automations.

## What the extension does (first sketch)

- Settings: İYS brand code, MERSİS number, trade name (esnaf: name + ID),
  İYS API credentials (integrator), "recipients are tacir/esnaf" default.
- Before a marketing campaign: query İYS for each recipient's MESAJ (and
  ARAMA) status; a **RET** blocks WhatsApp marketing to that person (cautious
  reading); an **ONAY** is shown as a hint, not as WhatsApp consent.
- Pushes STOP/opt-outs received on WhatsApp to İYS as MESAJ RET (optional
  toggle) within 3 business days.
- Marketing template checks: MERSİS, trade name, contact info, opt-out line.
- Evidence export: consent records with source, time, wording, channel.

## The first-bulk-send gate (core, not the extension)

- Trigger: a campaign (or API bulk send) with a MARKETING template where some
  recipients have no recorded marketing consent, the first time for the
  tenant.
- Dialog: explains the rule in plain Turkish, offers "Install the İYS
  extension (free)" and "Send only to people who consented". A third path,
  "I take responsibility and send anyway", needs the owner's decision during
  brainstorming (it may defeat the purpose).
- Every choice is written to the audit log with user, time, campaign and the
  shown text version.

## Owner answers (2026-12-13, third round)

- **No "send anyway" path.** When the requirement is on, the only choices are
  "install the İYS extension" or "send only to people who consented".
  Exceptions are made per company by the platform admin.
- **API and partner bulk sends are covered too:** a MARKETING template sent
  in bulk to +90 recipients without consent returns an error; UTILITY and
  AUTHENTICATION sends are not affected.
- **İYS access:** Messora will **not** become an İYS integrator. Each company
  uses its own İYS access, if the İYS API is easy enough for a company to set
  up (being researched; decide the setup UX from that).
- **Region and İYS:** the extension is **visible to companies of every
  region**. When the admin requirement is on, a MARKETING template sent to
  Turkish (+90) recipients is gated **whatever the company's region** (a
  foreign company marketing to Turkey is held to the same rule).

## İYS access research (2026-12-13, unverified parts marked)

- The İYS API itself is simple: OAuth2 password grant (`POST /oauth2/token`),
  `iysCode` + `brandCode`, sandbox `https://api.sandbox.iys.org.tr`, production
  `https://api.iys.org.tr`; single/bulk consent add, status query, change pull
  (no push to brands found). Small open-source clients exist (Go:
  github.com/icobani/iys).
- But "each company enters its own İYS API user" is **not realistic for most
  SMEs**: direct API access needs a contract with the İYS operator (Tebliğ RG
  32666, 18.09.2024, Art. 14), a secondary source says only brands with more
  than 250,000 approved addresses may connect directly (unverified), and a SaaS
  doing consent work for a brand may count as an unlicensed integrator
  (Art. 7(1)).
- Realistic options (owner rejected becoming an integrator ourselves):
  (a) **connect through an existing licensed integrator** (NetGSM, Verimor,
  İleti Merkezi …): the company selects that integrator in its İYS panel and
  enters the integrator's API key in our extension — recommended;
  (c) "own İYS API user" as an advanced option for large brands.
  Confirm the 250,000 rule and the Art. 7/14 reading with İYS before building.

## Owner decisions (2026-12-13, fourth round)

- **Provider choice at install:** the extension's setup lets the company pick
  the İYS integrator it already works with. First two providers:
  **İleti Merkezi** (public API: consent create, consent check, up to 5,000
  recipients per request; API access toggle in their panel) and **NetGSM**
  (address upload, result query, consent-change webhook). Build a provider
  interface so more integrators can be added later. Direct İYS access stays
  an advanced option for large brands.
- **Help center:** İYS articles with step-by-step setup: "İleti Merkezi ile
  İYS bağlama", "NetGSM ile İYS kontrolü", what is checked and when, and the
  scope rule below.
- **Website:** list "İYS izinleri desteklenir" as a feature, stating plainly
  that it applies **only in Turkey and only to the phone numbers of customers
  in Turkey (+90)**; link to the help center setup articles.
- Verify both providers' endpoints against their live docs before building.

## Open for the brainstorming session

1. (answered above) 2. (answered above) 3. Setup UX for the company's own
   İYS API user, after the research.
4. Extension SDK fit: does the extension runtime (`internal/extensions`)
   allow a hook into campaign preflight, or does core need an extension point?
