package billing

import (
	"context"
	"encoding/json"
)

// The message balance is retired (docs/BILLING.md "Meta message fees").
// Every company pays Meta for its WhatsApp messages itself, with its own
// payment method in its WhatsApp Business Account, whichever way the
// number is connected (its own Meta app or Messora's Tech Provider
// connection). Messora is not a credit provider: nothing is debited for
// Meta's fees, nothing is checked before a send and no top-up is sold.
// The tables message_wallets and message_wallet_entries keep what earlier
// versions recorded (exports and erasure still cover them); no code writes
// to them any more.

// TypeNotify is the task that sends a billing notice after the
// transaction that triggered it. Its only notice, the low message balance
// e-mail, is retired; the handler stays so tasks queued before the upgrade
// are dropped instead of retried.
const TypeNotify = "billing:notify"

// NotifyPayload is TypeNotify's payload.
type NotifyPayload struct {
	Kind string `json:"kind"`
}

// TypeTick is the per-tenant billing job.
const TypeTick = "billing:tick"

// HandleNotify drops a TypeNotify task: every kind it had is retired.
func (s *Service) HandleNotify(ctx context.Context, payload []byte) error {
	var p NotifyPayload
	if err := json.Unmarshal(payload, &p); err != nil {
		return err
	}
	s.o.Logger.InfoContext(ctx, "billing notice retired; dropped", "kind", p.Kind)
	return nil
}
