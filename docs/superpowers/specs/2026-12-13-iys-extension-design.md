# İYS as a free market extension — design sketch

Date: 2026-12-13 · Status: queued. Starts **after**
`docs/superpowers/plans/2026-12-13-search-commands-mcp-coverage.md`. Before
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

## Open for the brainstorming session

1. Is the "send anyway with responsibility" path allowed, and for which roles?
2. Does the gate apply to API/partner bulk sends too?
3. Is Messora registering as an İYS integrator (needed for API access), or does
   each tenant bring its own İYS credentials?
4. Extension SDK fit: does the extension runtime (`internal/extensions`)
   allow a hook into campaign preflight, or does core need an extension point?
