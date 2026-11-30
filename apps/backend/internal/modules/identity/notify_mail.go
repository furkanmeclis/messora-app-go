package identity

import (
	"context"
	"strconv"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/mailer/templates"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// SendUserMail implements notify.Mailer: kind to the member userID of the
// current workspace, in their language, branded and linked like every
// identity e-mail.
func (s *Service) SendUserMail(ctx context.Context, userID uuid.UUID, kind templates.Kind,
	build func(link func(path string) string, c templates.Common) templates.Data) bool {
	id, ok := tenant.FromCtx(ctx)
	if !ok {
		return false
	}
	u, err := s.q.GetUserByID(tenant.System(ctx), userID)
	if err != nil {
		s.o.Logger.ErrorContext(ctx, "load user for a notification e-mail", "user_id", userID, "err", err)
		return false
	}
	return s.sendToUser(ctx, id, u, kind, func(w workspace) templates.Data {
		return build(func(path string) string { return w.link(path) }, w.common(u.Name))
	})
}

// WorkspaceLink implements notify.Mailer: the absolute link of a panel path
// of the current workspace ("" when it cannot be built).
func (s *Service) WorkspaceLink(ctx context.Context, path string) string {
	id, ok := tenant.FromCtx(ctx)
	if !ok {
		return ""
	}
	w, err := s.workspaceOf(ctx, id)
	if err != nil {
		return ""
	}
	return w.link(path)
}

// notifySignIn shows the new sign-in in the notification center too (the
// e-mail is login_alert). Best effort, after the session's transaction.
func (s *Service) notifySignIn(ctx context.Context, a *newSignIn) {
	err := notify.Send(ctx, s.pool, notify.Event{Kind: notify.SecurityNewLogin, Users: []uuid.UUID{a.user.ID},
		Params: map[string]string{"device": deviceOf(a.ua), "ip": a.ip}, Link: "/account/security",
		Key: "login:" + a.user.ID.String() + ":" + strconv.FormatInt(a.at.UnixNano(), 10)})
	if err != nil {
		s.o.Logger.WarnContext(ctx, "notify sign-in", "err", err)
	}
}
