package realtime

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Re-sync limits: a client that missed more than this reloads instead.
const (
	SyncConversationLimit = 200
	SyncCampaignLimit     = 50
)

// ConversationScope narrows a re-sync to the conversations one channel
// announces (see ConversationChannels). The zero value is every
// conversation the caller may read.
type ConversationScope struct {
	Unassigned bool       // inbox:unassigned
	Assignee   *uuid.UUID // personal:#<id>
	ID         *uuid.UUID // conversation:<id>
	Department *uuid.UUID // inbox:department:<id>
}

// ConversationsSince returns up to limit conversations in scope, changed at
// or after since and visible to p, oldest change first. The conversations
// module provides it.
type ConversationsSince func(ctx context.Context, p *principal.Principal, scope ConversationScope, since time.Time, limit int) ([]db.Conversation, error)

// CampaignsSince returns up to limit campaign events (campaign id, or all
// with nil) for campaigns changed at or after since or still active. The
// campaigns module provides it.
type CampaignsSince func(ctx context.Context, id *uuid.UUID, since time.Time, limit int) ([]CampaignEvent, error)

// NotificationsSince returns up to limit notification events of p created
// or updated at or after since, oldest first. The notify module provides
// it.
type NotificationsSince func(ctx context.Context, p *principal.Principal, since time.Time, limit int) ([]Event, error)

// SyncNotificationLimit bounds a re-sync of a user's notification channel.
const SyncNotificationLimit = 100

// Syncer answers GET /realtime/sync: the current state of what a channel
// would have announced since a moment, as that channel's events.
type Syncer struct {
	// Access is Checks.Conversation (kept for callers that set only it).
	Access        ConversationAccess
	Checks        Checks
	Conversations ConversationsSince
	Campaigns     CampaignsSince
	Notifications NotificationsSince
}

// Sync checks that p may read channel (a wire name of p's tenant) and
// returns snapshot events, and whether more changed than returned. The
// sources read through the request's tenant (row-level security).
func (s Syncer) Sync(ctx context.Context, p *principal.Principal, channel string, since time.Time) ([]Event, bool, error) {
	chk := s.Checks
	if chk.Conversation == nil {
		chk.Conversation = s.Access
	}
	logical, err := authorizeLogical(ctx, p, channel, chk)
	if err != nil {
		return nil, false, err
	}
	ns, rest, _ := strings.Cut(logical, ":")
	var scope ConversationScope
	switch ns {
	case "inbox":
		scope.Unassigned = rest == "unassigned"
		if id, ok := strings.CutPrefix(rest, "department:"); ok {
			d := uuid.MustParse(id) // checked by authorizeLogical
			scope.Department = &d
		}
	case "personal":
		scope.Assignee = &p.ID
	case "conversation":
		id := uuid.MustParse(rest) // checked by AuthorizeContext
		scope.ID = &id
	case "user":
		if s.Notifications == nil {
			return []Event{}, false, nil
		}
		evs, err := s.Notifications(ctx, p, since, SyncNotificationLimit+1)
		if err != nil {
			return nil, false, err
		}
		return evs[:min(len(evs), SyncNotificationLimit)], len(evs) > SyncNotificationLimit, nil
	case "campaign":
		if s.Campaigns == nil {
			return []Event{}, false, nil
		}
		var id *uuid.UUID
		if rest != "all" {
			cid := uuid.MustParse(rest)
			id = &cid
		}
		evs, err := s.Campaigns(ctx, id, since, SyncCampaignLimit+1)
		if err != nil {
			return nil, false, err
		}
		more := len(evs) > SyncCampaignLimit
		out := make([]Event, 0, min(len(evs), SyncCampaignLimit))
		for _, e := range evs[:min(len(evs), SyncCampaignLimit)] {
			out = append(out, e)
		}
		return out, more, nil
	default: // system notices and support hints are not re-synced
		return []Event{}, false, nil
	}
	if s.Conversations == nil {
		return []Event{}, false, nil
	}
	cs, err := s.Conversations(ctx, p, scope, since, SyncConversationLimit+1)
	if err != nil {
		return nil, false, err
	}
	more := len(cs) > SyncConversationLimit
	out := make([]Event, 0, min(len(cs), SyncConversationLimit))
	for _, c := range cs[:min(len(cs), SyncConversationLimit)] {
		out = append(out, NewConversationEvent(c))
	}
	return out, more, nil
}
