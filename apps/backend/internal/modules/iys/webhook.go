package iys

import (
	"errors"
	"net/http"
	"strings"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider/netgsm"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// NetgsmWebhookHandler takes NetGSM's İYS consent changes at
// NetgsmWebhookPath + token (no session: the company's random token
// authenticates it; it names its tenant before the dot). token reads the
// path's last segment.
func (s *Service) NetgsmWebhookHandler(token func(*http.Request) string) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			w.Header().Set("Allow", http.MethodPost)
			httpx.WriteError(w, r, &apperr.Error{Status: http.StatusMethodNotAllowed, Code: "METHOD_NOT_ALLOWED", Message: "Use POST."}, s.o.Logger)
			return
		}
		got := token(r)
		notFound := apperr.NotFound("Unknown address.")
		head, _, ok := strings.Cut(got, ".")
		id, err := uuid.Parse(head)
		if !ok || err != nil {
			httpx.WriteError(w, r, notFound, s.o.Logger)
			return
		}
		ctx := tenant.WithID(r.Context(), id)
		row, exists, err := load(ctx, s.q)
		if err != nil {
			httpx.WriteError(w, r, err, s.o.Logger)
			return
		}
		st, err := s.extensionState(ctx, id)
		if err != nil {
			httpx.WriteError(w, r, err, s.o.Logger)
			return
		}
		if !exists || row.Provider != "netgsm" || len(row.WebhookTokenEnc) == 0 || !active(st) {
			httpx.WriteError(w, r, notFound, s.o.Logger)
			return
		}
		want, err := s.o.Sealer.Open(row.WebhookTokenEnc, adWebhookToken)
		if err != nil {
			httpx.WriteError(w, r, err, s.o.Logger)
			return
		}
		changes, err := netgsm.ParseConsentChange(r, string(want), got)
		switch {
		case errors.Is(err, netgsm.ErrBadToken):
			httpx.WriteError(w, r, notFound, s.o.Logger)
			return
		case err != nil:
			httpx.WriteError(w, r, apperr.Validation("body", "Unreadable consent change."), s.o.Logger)
			return
		}
		n, err := s.ApplyConsentChanges(ctx, s.q, changes)
		if err != nil {
			httpx.WriteError(w, r, err, s.o.Logger)
			return
		}
		httpx.JSON(w, r, http.StatusOK, map[string]int{"applied": n})
	})
}
