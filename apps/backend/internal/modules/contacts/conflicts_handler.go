package contacts

import (
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// ListContactIdentityConflicts implements api.ServerInterface.
func (h *Handler) ListContactIdentityConflicts(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.IdentityConflicts(r.Context(), 100)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	out := make([]api.ContactIdentityConflict, len(rows))
	for i, x := range rows {
		out[i] = api.ContactIdentityConflict{Id: x.ID, Reason: api.ContactIdentityConflictReason(x.Reason), CreatedAt: x.CreatedAt,
			ContactA: api.ContactIdentityConflictContact{Id: x.AID, Name: x.AName, ProfileName: x.AProfileName, Phone: x.APhone, WaUserId: &x.AWaUserID, WaUsername: &x.AWaUsername, CreatedAt: x.ACreatedAt},
			ContactB: api.ContactIdentityConflictContact{Id: x.BID, Name: x.BName, ProfileName: x.BProfileName, Phone: x.BPhone, WaUserId: &x.BWaUserID, WaUsername: &x.BWaUsername, CreatedAt: x.BCreatedAt}}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// MergeContactIdentityConflict implements api.ServerInterface.
func (h *Handler) MergeContactIdentityConflict(w http.ResponseWriter, r *http.Request, id api.ConflictId) {
	keep, err := h.svc.MergeIdentityConflict(r.Context(), id)
	if err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeContact(w, r, http.StatusOK, keep)
}

// MergeContact implements api.ServerInterface.
func (h *Handler) MergeContact(w http.ResponseWriter, r *http.Request, id api.ContactId) {
	var req api.MergeContactRequest
	if err := httpx.Decode(r, &req); err != nil {
		h.fail(w, r, err)
		return
	}
	if err := h.svc.MergeContacts(r.Context(), id, req.ContactId); err != nil {
		h.fail(w, r, err)
		return
	}
	h.writeContact(w, r, http.StatusOK, id)
}

// DismissContactIdentityConflict implements api.ServerInterface.
func (h *Handler) DismissContactIdentityConflict(w http.ResponseWriter, r *http.Request, id api.ConflictId) {
	if err := h.svc.DismissIdentityConflict(r.Context(), id); err != nil {
		h.fail(w, r, err)
		return
	}
	httpx.NoContent(w)
}
