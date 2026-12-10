package channels

import (
	"context"
	"encoding/binary"
	"fmt"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// CheckSkipped is a connection test line that could not be checked (Meta
// did not answer it, or there is too little to judge); it never fails the
// test.
const CheckSkipped = "skipped"

// maxTargetNumbers caps the webhook_configuration reads of one test.
const maxTargetNumbers = 5

// inboundWindow is how far back the routing hint looks: delivered
// messages but no customer message in this time point at Conversation
// routing. inboundMinDelivered is the least traffic it judges.
const (
	inboundWindow       = 7 * 24 * time.Hour
	inboundMinDelivered = 5
)

// ConversationRoutingPath is where Meta's Conversation routing is set.
const ConversationRoutingPath = "Meta Business Settings → Accounts → WhatsApp accounts → (the account) → the number → Conversation routing"

// sameURL compares two webhook URLs without case in scheme and host and
// without a trailing slash.
func sameURL(a, b *url.URL) bool {
	return strings.EqualFold(a.Scheme, b.Scheme) && strings.EqualFold(a.Host, b.Host) &&
		strings.TrimSuffix(a.Path, "/") == strings.TrimSuffix(b.Path, "/")
}

// ourWebhook reports whether raw reaches Messora for this workspace: one
// of the known addresses (the keyed and host callback URLs, the Tech
// Provider address), a keyed address whose key routes to this workspace
// (an earlier key in its grace period too), or the host webhook path on a
// known host.
func (s *Service) ourWebhook(ctx context.Context, raw string, known []string) bool {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Host == "" {
		return false
	}
	path := strings.TrimSuffix(u.Path, "/")
	for _, k := range known {
		ku, err := url.Parse(k)
		if err != nil {
			continue
		}
		if sameURL(u, ku) || (path == HostWebhookPath && strings.EqualFold(u.Host, ku.Host)) {
			return true
		}
	}
	if key, ok := strings.CutPrefix(path, WebhookKeyPath); ok && WellFormedKey(key) {
		t, hasTenant := tenant.FromCtx(ctx)
		route, found, err := s.WebhookKeyTenant(ctx, key)
		return err == nil && found && hasTenant && route.TenantID == t
	}
	return false
}

// webhookTargetCheck reads where Meta sends the message webhooks of the
// account's numbers: the WABA's alternate callback URL for the app
// (override, from subscribed_apps) and each number's webhook_configuration
// (number, WABA, app, in Meta's order). An address that does not reach
// Messora is a warning: customers' messages and their statuses go there.
// A read Meta refuses (a missing permission) skips the check.
func (s *Service) webhookTargetCheck(ctx context.Context, numbers []whatsapp.PhoneNumber, token, override string, known []string) ConnectionCheck {
	warn := func(code, msg string, params ...string) ConnectionCheck {
		c := ConnectionCheck{Key: "webhook_target", Status: CheckWarning, Code: code, Message: msg, Params: map[string]string{}}
		for i := 0; i+1 < len(params); i += 2 {
			c.Params[params[i]] = params[i+1]
		}
		return c
	}
	if override != "" && !s.ourWebhook(ctx, override, known) {
		return warn("target_waba_elsewhere", "This WhatsApp Business Account sends your app's message webhooks to "+override+
			" (an alternate callback URL), not to Messora. Remove the override or point it at Messora's callback URL.", "url", override)
	}
	var checked, failed int
	var detail, confirmed string
	for i, n := range numbers {
		if i == maxTargetNumbers {
			break
		}
		cfg, err := s.wa.GetWebhookConfiguration(ctx, n.ID, token)
		if err != nil {
			failed++
			detail = metaFailure(err).Error()
			continue
		}
		level, uri := cfg.Effective()
		if uri == "" {
			continue
		}
		checked++
		if s.ourWebhook(ctx, uri, known) {
			confirmed = uri
			continue
		}
		number := n.DisplayPhoneNumber
		switch level {
		case whatsapp.WebhookLevelPhoneNumber:
			return warn("target_number_elsewhere", "Meta sends the message webhooks of "+number+" to "+uri+
				" (the number's alternate callback URL), not to Messora. Remove the override or point it at Messora's callback URL.", "number", number, "url", uri)
		case whatsapp.WebhookLevelWABA:
			return warn("target_waba_elsewhere", "This WhatsApp Business Account sends your app's message webhooks to "+uri+
				" (an alternate callback URL), not to Messora. Remove the override or point it at Messora's callback URL.", "url", uri)
		default:
			return warn("target_app_elsewhere", "Your app's callback URL is "+uri+", not Messora's. Enter Messora's callback URL in the app (WhatsApp → Configuration).", "url", uri)
		}
	}
	switch {
	case checked > 0:
		return ConnectionCheck{Key: "webhook_target", Status: CheckOK, Code: "target_ok", Params: map[string]string{"url": confirmed},
			Message: "Meta sends the numbers' message webhooks to Messora (" + confirmed + ")."}
	case failed > 0:
		return ConnectionCheck{Key: "webhook_target", Status: CheckSkipped, Code: "target_unchecked", Params: map[string]string{"detail": detail},
			Message: "Meta did not say where it sends the numbers' webhooks (" + detail + "); this check was skipped."}
	default:
		return ConnectionCheck{Key: "webhook_target", Status: CheckSkipped, Code: "target_unreported", Params: map[string]string{},
			Message: "Meta did not report where it sends the numbers' webhooks; this check was skipped."}
	}
}

// uuidV7Floor is the smallest UUIDv7 of the millisecond t: message ids
// at or after it were created at or after t.
func uuidV7Floor(t time.Time) uuid.UUID {
	var u uuid.UUID
	var ms [8]byte
	binary.BigEndian.PutUint64(ms[:], uint64(t.UnixMilli())) //nolint:gosec // after 1970
	copy(u[:6], ms[2:])
	u[6] = 0x70
	u[8] = 0x80
	return u
}

// inboundCheck is the routing hint from Messora's own data: a number whose
// outbound messages Meta keeps reporting delivered or read, while no
// customer message has arrived in the same time, most likely has its
// Conversation routing set to another business or app (Meta then sends
// customers' messages there, while the statuses of Messora's messages
// still come here). It is only a warning: some numbers never get replies.
func (s *Service) inboundCheck(ctx context.Context, account uuid.UUID) ConnectionCheck {
	now := time.Now()
	since := now.Add(-inboundWindow)
	rows, err := s.q.InboundRoutingSignals(ctx, db.InboundRoutingSignalsParams{SinceID: uuidV7Floor(since), AccountID: account})
	if err != nil {
		s.log.WarnContext(ctx, "read the inbound routing signals", "account_id", account, "error", err)
		return ConnectionCheck{Key: "inbound", Status: CheckSkipped, Code: "inbound_unknown", Params: map[string]string{},
			Message: "Messora could not read the numbers' recent messages; this check was skipped."}
	}
	days := fmt.Sprint(int(inboundWindow.Hours() / 24))
	var latest time.Time
	for _, r := range rows {
		if r.LastInboundAt.After(latest) {
			latest = r.LastInboundAt
		}
		if r.Delivered < inboundMinDelivered || r.LastInboundAt.After(since) {
			continue
		}
		params := map[string]string{"number": r.DisplayPhoneNumber, "days": days, "path": ConversationRoutingPath}
		msg := fmt.Sprintf("Meta reports your messages from %s as delivered, but no customer message has arrived for %s days. "+
			"If customers write to this number, Meta may be routing their messages to another business or app: check %s.", r.DisplayPhoneNumber, days, ConversationRoutingPath)
		code := "inbound_none"
		if r.LastInboundAt.Unix() > 0 {
			code = "inbound_silent"
			params["at"] = r.LastInboundAt.UTC().Format(time.RFC3339)
		}
		return ConnectionCheck{Key: "inbound", Status: CheckWarning, Code: code, Params: params, Message: msg}
	}
	if latest.After(since) {
		at := latest.UTC().Format(time.RFC3339)
		return ConnectionCheck{Key: "inbound", Status: CheckOK, Code: "inbound_ok", Params: map[string]string{"at": at},
			Message: "Customers' messages arrive; the last one at " + at + "."}
	}
	return ConnectionCheck{Key: "inbound", Status: CheckSkipped, Code: "inbound_quiet", Params: map[string]string{"days": days},
		Message: "Too few messages in the last " + days + " days to tell whether customers' messages reach Messora."}
}
