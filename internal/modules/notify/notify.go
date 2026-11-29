// Package notify is the per-user notification layer (Phase 18 P6,
// docs/NOTIFICATIONS.md). Producers describe what happened with an Event
// and call Send in the transaction of their change; the worker delivers
// it to each recipient on the channels their preferences allow:
//
//   - in-app: a row in notifications, announced on the person's realtime
//     channel user:<user_id> (tenant-prefixed on the wire) and listed by
//     the notification center;
//   - web push: an encrypted message to each of their browsers (VAPID
//     key in the platform settings);
//   - e-mail: the branded notification e-mail at once, or a digest
//     (hourly/daily), in their language; quiet hours hold back push and
//     immediate e-mail.
//
// Delivery is tenant-scoped (outbox → queue with the tenant header, row
// level security) and idempotent (one receipt per event and person), and
// repeated events about the same object coalesce into one unread
// notification within the kind's window.
package notify

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// Task types (outbox → queue, tenant-scoped).
const (
	TypeDeliver = "notify:deliver"
	TypePush    = "notify:push"
	// TypeMobilePush sends a notification to the mobile app (Expo);
	// TypeMobileReceipts reads Expo's receipts of what it sent.
	TypeMobilePush     = "notify:mobile_push"
	TypeMobileReceipts = "notify:mobile_receipts"
	TypeEmail          = "notify:email"
	TypeDigest         = "notify:digest"
	TypeRetention      = "notify:retention"
)

// Event is something that happened that people should hear about.
type Event struct {
	Kind Kind `json:"kind"`
	// Users are the recipients. Empty: every active member whose role
	// grants Permission (which must then be set).
	Users      []uuid.UUID `json:"users,omitempty"`
	Permission string      `json:"permission,omitempty"`
	// Exclude are never notified (the person who did it).
	Exclude []uuid.UUID `json:"exclude,omitempty"`
	// Params fill the kind's words ({actor}, {contact}, …).
	Params map[string]string `json:"params,omitempty"`
	// Link is the panel path the notification opens ("/inbox?c=…").
	Link string `json:"link,omitempty"`
	// GroupKey names the object repeated events coalesce on (a
	// conversation id); empty never coalesces.
	GroupKey string `json:"group_key,omitempty"`
	// Key makes the event idempotent across producers' retries (e.g.
	// "msg:<message_id>"); empty uses the delivery task's id.
	Key string `json:"key,omitempty"`
	// Data is kept with the notification (ids for the client).
	Data map[string]string `json:"data,omitempty"`
}

// ErrUnknownKind is returned by Send for a kind not in the catalogue.
var ErrUnknownKind = errors.New("notify: unknown kind")

// Validate checks e before it is queued.
func (e Event) Validate() error {
	if _, ok := byKind[e.Kind]; !ok {
		return fmt.Errorf("%w %q", ErrUnknownKind, e.Kind)
	}
	if len(e.Users) == 0 && e.Permission == "" {
		return errors.New("notify: an event needs users or a permission")
	}
	if e.Link != "" && (!strings.HasPrefix(e.Link, "/") || strings.HasPrefix(e.Link, "//")) {
		return fmt.Errorf("notify: link %q is not a panel path", e.Link)
	}
	if len(e.Key) > 150 || len(e.GroupKey) > 200 {
		return errors.New("notify: key too long")
	}
	return nil
}

// Send queues e for delivery in tx, the producer's transaction: it is
// delivered only if the change commits, at least once, to the tenant of
// ctx. Call it for any of the catalogue's kinds; billing, support and
// later modules use the same entry point.
func Send(ctx context.Context, tx outbox.DBTX, e Event) error {
	if err := e.Validate(); err != nil {
		return err
	}
	if _, ok := tenant.FromCtx(ctx); !ok || tenant.IsSystem(ctx) || tenant.IsPlatform(ctx) {
		return errors.New("notify: Send needs a tenant context")
	}
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeDeliver), e, 0)
	return err
}

// Users is a convenience for one or more recipients, dropping nil ones.
func Users(ids ...*uuid.UUID) []uuid.UUID {
	out := make([]uuid.UUID, 0, len(ids))
	for _, id := range ids {
		if id != nil && *id != uuid.Nil {
			out = append(out, *id)
		}
	}
	return out
}
