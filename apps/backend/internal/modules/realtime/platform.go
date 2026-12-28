package realtime

import (
	"context"
	"fmt"
	"strings"

	"github.com/centrifugal/gocent/v4/token"
	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// The platform admin panel has channels of its own. On the wire they stand
// where a tenant's id stands (tenant:platform:<logical name>), in the same
// namespace, so existing Centrifugo configurations need no change:
// "platform" is not a UUID, so SplitChannel refuses such a name and no
// workspace session ever gets a token for it, and Publisher (tenant events)
// can never address one. Only platform admins get a connection to them.

// PlatformTopicPrefix marks outbox events for the platform admin panel:
// "platform-rt:<channel>".
const PlatformTopicPrefix = "platform-rt:"

// PlatformChannelPrefix is the wire prefix of the platform's channels.
const PlatformChannelPrefix = Namespace + ":platform:"

// SupportChannel carries support.ticket.updated: in a workspace the changes
// of its own tickets it can see, on the platform those of every ticket.
const SupportChannel = "support:tickets"

// TypeSupportTicketUpdated says that a ticket was opened or something on it
// changed (a reply, its status, priority, category …).
const TypeSupportTicketUpdated = "support.ticket.updated"

// SupportTicketEvent names a support ticket to read again.
type SupportTicketEvent struct {
	Envelope
	TicketID uuid.UUID `json:"ticket_id"`
}

// PublishSupportTicket announces a change of ticket id in the caller's
// transaction: to the support team always, and to the ticket's company only
// when the change is public. A change the company cannot see (an internal
// note, the assignee) must leave public false: nothing is sent to it then.
func PublishSupportTicket(ctx context.Context, tx outbox.DBTX, company *uuid.UUID, id uuid.UUID, public bool) error {
	event := func() SupportTicketEvent {
		return SupportTicketEvent{Envelope: NewEnvelope(TypeSupportTicketUpdated), TicketID: id}
	}
	if _, err := outbox.Write(ctx, tx, PlatformTopicPrefix+SupportChannel, event(), 0); err != nil {
		return err
	}
	if !public || company == nil {
		return nil
	}
	return Publish(tenant.WithID(ctx, *company), tx, SupportChannel, event())
}

// PlatformPublisher relays "platform-rt:<channel>" outbox events to the
// platform's channels.
func PlatformPublisher(c publishClient) outbox.Publisher {
	return outbox.PublisherFunc(func(ctx context.Context, e outbox.Event) error {
		channel := strings.TrimPrefix(e.Topic, PlatformTopicPrefix)
		if channel == "" {
			return fmt.Errorf("realtime: outbox event %d has no channel", e.ID)
		}
		return c.Publish(ctx, PlatformChannelPrefix+channel, e.Payload, fmt.Sprintf("outbox:%d", e.ID))
	})
}

// PlatformConnection issues a connection token for a platform admin of the
// admin panel. The platform's channels are subscribed server-side; there are
// no subscription tokens for them.
func (i *Issuer) PlatformConnection(p *principal.Principal) (Token, error) {
	if p == nil || p.Kind != principal.KindUser || !p.Platform || p.MFAPending || p.ID == uuid.Nil {
		return Token{}, ErrChannelForbidden
	}
	now := i.now()
	exp := now.Add(i.ttl)
	tok, err := token.Connection(i.key, token.ConnectionClaims{
		User: "platform:" + p.ID.String(), ExpiresAt: exp, IssuedAt: now,
		Subs: map[string]token.SubscribeOptions{PlatformChannelPrefix + SupportChannel: {}},
	})
	return Token{Token: tok, ExpiresAt: exp, ChannelPrefix: PlatformChannelPrefix}, err
}
