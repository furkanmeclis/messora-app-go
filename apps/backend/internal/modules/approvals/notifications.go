package approvals

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/modules/webhooks"
)

// decisionWords are the decision as the requester's notification says it,
// per language ({decision.<lang>}).
var decisionWords = map[string]map[string]string{
	StatusApproved: {"tr": "onaylandı", "en": "approved", "de": "genehmigt", "es": "aprobada", "fr": "approuvée", "it": "approvata"},
	StatusRejected: {"tr": "reddedildi", "en": "rejected", "de": "abgelehnt", "es": "rechazada", "fr": "refusée", "it": "rifiutata"},
	StatusFailed: {"tr": "onaylandı, ama işlem başarısız oldu", "en": "approved, but the action failed",
		"de": "genehmigt, aber die Aktion ist fehlgeschlagen", "es": "aprobada, pero la acción falló",
		"fr": "approuvée, mais l’action a échoué", "it": "approvata, ma l’azione non è riuscita"},
}

// link is the panel page of a request.
func link(r db.ApprovalRequest) string { return "/settings/approvals?request=" + r.ID.String() }

func webhookData(e Event) webhooks.ApprovalData {
	r := e.Request
	d := webhooks.ApprovalData{ApprovalID: r.ID, ActionType: r.ActionType, Status: r.Status, Summary: r.Summary,
		Requester: webhooks.ApprovalPerson{ID: r.RequesterID, Name: e.RequesterName}, Reason: r.Reason, OccurredAt: time.Now().UTC()}
	if r.DecidedBy != nil {
		d.DecidedBy = &webhooks.ApprovalPerson{ID: r.DecidedBy, Name: e.DeciderName}
	}
	return d
}

// notifyRequested tells every owner and admin (approvals.manage) that a
// request waits, and emits approval.requested.
func notifyRequested(ctx context.Context, tx pgx.Tx, _ *db.Queries, e Event) error {
	r := e.Request
	ev := notify.Event{Kind: notify.ApprovalRequested, Permission: PermManage, Link: link(r), GroupKey: "approvals",
		Key: "approval:" + r.ID.String(), Params: map[string]string{"actor": e.RequesterName, "summary": r.Summary},
		Data: map[string]string{"approval_id": r.ID.String()}}
	if r.RequesterID != nil {
		ev.Exclude = append(ev.Exclude, *r.RequesterID)
	}
	if err := notify.Send(ctx, tx, ev); err != nil {
		return err
	}
	return webhooks.Approval(ctx, tx, webhooks.TypeApprovalRequested, webhookData(e))
}

// notifyDecided tells the requester the outcome and emits
// approval.decided.
func notifyDecided(ctx context.Context, tx pgx.Tx, _ *db.Queries, e Event) error {
	r := e.Request
	if r.RequesterID != nil && (r.DecidedBy == nil || *r.DecidedBy != *r.RequesterID) {
		params := map[string]string{"summary": r.Summary, "actor": e.DeciderName}
		if r.Reason != nil {
			params["reason"] = *r.Reason
		}
		for lang, w := range decisionWords[r.Status] {
			params["decision."+lang] = w
		}
		params["decision"] = decisionWords[r.Status]["en"]
		if err := notify.Send(ctx, tx, notify.Event{Kind: notify.ApprovalDecided, Users: []uuid.UUID{*r.RequesterID}, Link: link(r),
			Key: "approval:" + r.ID.String() + ":" + r.Status, Params: params,
			Data: map[string]string{"approval_id": r.ID.String(), "status": r.Status}}); err != nil {
			return err
		}
	}
	return webhooks.Approval(ctx, tx, webhooks.TypeApprovalDecided, webhookData(e))
}
