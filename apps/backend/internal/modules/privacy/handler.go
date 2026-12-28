package privacy

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Handler serves the data request operations of workspaces and of the
// platform admin panel.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

func respond[T any](h *Handler, w http.ResponseWriter, r *http.Request, status int, v T, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, status, v)
}

func decode[T any](h *Handler, w http.ResponseWriter, r *http.Request) (T, bool) {
	var v T
	if err := httpx.Decode(r, &v); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return v, false
	}
	return v, true
}

// GetDataRequestOptions implements api.ServerInterface.
func (h *Handler) GetDataRequestOptions(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Options(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// ListDataRequests implements api.ServerInterface.
func (h *Handler) ListDataRequests(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.List(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// CreateDataRequest implements api.ServerInterface.
func (h *Handler) CreateDataRequest(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.CreateDataRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Create(r.Context(), req)
	respond(h, w, r, http.StatusCreated, v, err)
}

// GetDataRequest implements api.ServerInterface.
func (h *Handler) GetDataRequest(w http.ResponseWriter, r *http.Request, id api.DataRequestId) {
	v, err := h.svc.Get(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// CancelDataRequest implements api.ServerInterface.
func (h *Handler) CancelDataRequest(w http.ResponseWriter, r *http.Request, id api.DataRequestId) {
	v, err := h.svc.Cancel(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// RevealDataRequestPassword implements api.ServerInterface.
func (h *Handler) RevealDataRequestPassword(w http.ResponseWriter, r *http.Request, id api.DataRequestId) {
	req, ok := decode[api.DataRequestPasswordRequest](h, w, r)
	if !ok {
		return
	}
	pw, err := h.svc.RevealPassword(r.Context(), id, req.Password)
	w.Header().Set("Cache-Control", "no-store")
	respond(h, w, r, http.StatusOK, struct {
		Password string `json:"password"`
	}{pw}, err)
}

// DownloadDataRequest implements api.ServerInterface.
func (h *Handler) DownloadDataRequest(w http.ResponseWriter, r *http.Request, id api.DataRequestId) {
	key, name, err := h.svc.OpenDownload(r.Context(), id)
	h.serveZip(w, r, key, name, err)
}

// serveZip sends an export file, or err.
func (h *Handler) serveZip(w http.ResponseWriter, r *http.Request, key, name string, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	// Local files are served here; S3 objects redirect to a short-lived
	// presigned URL with the same type and file name.
	err = storage.Serve(w, r, h.svc.Objects(), key, storage.ServeOptions{ContentType: "application/zip",
		ContentDisposition: storage.DispositionHeader("attachment", name), CacheControl: "private, no-store"})
	if errors.Is(err, storage.ErrNotFound) {
		httpx.WriteError(w, r, apperr.Conflict("EXPORT_NOT_READY", "The export file is gone."), h.log)
		return
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
	}
}

// ListContactDataExports implements api.ServerInterface.
func (h *Handler) ListContactDataExports(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.ContactExports(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// CreateContactDataExport implements api.ServerInterface.
func (h *Handler) CreateContactDataExport(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.CreateContactDataExport](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.CreateContactExport(r.Context(), req.ContactId)
	respond(h, w, r, http.StatusCreated, v, err)
}

// DownloadContactDataExport implements api.ServerInterface.
func (h *Handler) DownloadContactDataExport(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	key, name, err := h.svc.OpenContactExport(r.Context(), id)
	h.serveZip(w, r, key, name, err)
}

// ListPlatformDataRequests implements api.ServerInterface.
func (h *Handler) ListPlatformDataRequests(w http.ResponseWriter, r *http.Request, p api.ListPlatformDataRequestsParams) {
	v, err := h.svc.PlatformList(r.Context(), p)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformDataRequest implements api.ServerInterface.
func (h *Handler) GetPlatformDataRequest(w http.ResponseWriter, r *http.Request, id api.DataRequestId) {
	v, err := h.svc.PlatformGet(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}

// ApprovePlatformDataRequest implements api.ServerInterface.
func (h *Handler) ApprovePlatformDataRequest(w http.ResponseWriter, r *http.Request, id api.DataRequestId) {
	var req api.DataRequestDecision
	if r.ContentLength != 0 {
		var ok bool
		if req, ok = decode[api.DataRequestDecision](h, w, r); !ok {
			return
		}
	}
	v, err := h.svc.Approve(r.Context(), id, deref(req.Note))
	respond(h, w, r, http.StatusOK, v, err)
}

// RejectPlatformDataRequest implements api.ServerInterface.
func (h *Handler) RejectPlatformDataRequest(w http.ResponseWriter, r *http.Request, id api.DataRequestId) {
	req, ok := decode[api.DataRequestRejection](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.Reject(r.Context(), id, req.Reason)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetPlatformDataRequestSettings implements api.ServerInterface.
func (h *Handler) GetPlatformDataRequestSettings(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.PlatformSettings(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// UpdatePlatformDataRequestSettings implements api.ServerInterface.
func (h *Handler) UpdatePlatformDataRequestSettings(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.DataRequestSettings](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.SaveSettings(r.Context(), req)
	respond(h, w, r, http.StatusOK, v, err)
}

// GetAccountDeletion implements api.ServerInterface.
func (h *Handler) GetAccountDeletion(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.AccountDeletion(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// RequestAccountDeletion implements api.ServerInterface.
func (h *Handler) RequestAccountDeletion(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.AccountDeletionRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.RequestAccountDeletion(r.Context(), req)
	respond(h, w, r, http.StatusAccepted, v, err)
}

// ListPlatformAccountDeletions implements api.ServerInterface.
func (h *Handler) ListPlatformAccountDeletions(w http.ResponseWriter, r *http.Request, params api.ListPlatformAccountDeletionsParams) {
	var status *string
	if params.Status != nil {
		v := string(*params.Status)
		status = &v
	}
	v, err := h.svc.PlatformAccountDeletions(r.Context(), status)
	respond(h, w, r, http.StatusOK, v, err)
}

// ListPlatformWorkspaceDeletions implements api.ServerInterface.
func (h *Handler) ListPlatformWorkspaceDeletions(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.WorkspaceDeletions(r.Context())
	respond(h, w, r, http.StatusOK, v, err)
}

// CreatePlatformPurge implements api.ServerInterface.
func (h *Handler) CreatePlatformPurge(w http.ResponseWriter, r *http.Request) {
	req, ok := decode[api.CreatePlatformPurgeRequest](h, w, r)
	if !ok {
		return
	}
	v, err := h.svc.StartPurge(r.Context(), req)
	respond(h, w, r, http.StatusAccepted, v, err)
}

// GetPlatformPurge implements api.ServerInterface.
func (h *Handler) GetPlatformPurge(w http.ResponseWriter, r *http.Request, id uuid.UUID) {
	v, err := h.svc.PurgeRun(r.Context(), id)
	respond(h, w, r, http.StatusOK, v, err)
}
