package library

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/storage"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Handler serves the library operations (library.read / library.upload /
// library.manage) and template examples taken from the library.
type Handler struct {
	svc *Service
	ch  *channels.Service
	log *slog.Logger
}

// NewHandler returns the handler; ch uploads template examples.
func NewHandler(svc *Service, ch *channels.Service, log *slog.Logger) *Handler {
	return &Handler{svc: svc, ch: ch, log: log}
}

func toAPI(a db.MediaAsset, names map[uuid.UUID]string) api.MediaAsset {
	out := api.MediaAsset{Id: a.ID, Name: a.Name, Kind: api.MediaAssetKind(a.Kind), MimeType: a.MimeType, SizeBytes: a.SizeBytes,
		DurationMs: a.DurationMs, Checksum: a.Checksum, Folder: a.Folder, Tags: a.Tags, Visibility: api.MediaAssetVisibility(a.Visibility),
		OwnerId: a.OwnerID, HasThumbnail: a.ThumbKey != nil, UseCount: a.UseCount, LastUsedAt: a.LastUsedAt,
		CreatedAt: a.CreatedAt, UpdatedAt: a.UpdatedAt}
	if out.Tags == nil {
		out.Tags = []string{}
	}
	if a.Width != nil {
		w := int(*a.Width)
		out.Width = &w
	}
	if a.Height != nil {
		h := int(*a.Height)
		out.Height = &h
	}
	if a.OwnerID != nil {
		if n, ok := names[*a.OwnerID]; ok {
			out.OwnerName = &n
		}
	}
	return out
}

func (h *Handler) one(w http.ResponseWriter, r *http.Request, status int, a db.MediaAsset, err error) {
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, status, toAPI(a, h.svc.OwnerNames(r.Context(), []db.MediaAsset{a})))
}

// GetMediaLibrary implements api.ServerInterface.
func (h *Handler) GetMediaLibrary(w http.ResponseWriter, r *http.Request) {
	s, err := h.svc.Summary(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.MediaLibrarySummary{LibraryBytes: s.LibraryBytes, Assets: s.Assets, StorageUsed: s.StorageUsed,
		StorageLimit: s.StorageLimit, Folders: nonNil(s.Folders), Tags: nonNil(s.Tags),
		Settings: api.LibrarySettings{ShareByDefault: s.Settings.ShareByDefault}})
}

// UpdateLibrarySettings implements api.ServerInterface.
func (h *Handler) UpdateLibrarySettings(w http.ResponseWriter, r *http.Request) {
	var req api.LibrarySettings
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	v, err := h.svc.SaveSettings(r.Context(), Settings{ShareByDefault: req.ShareByDefault})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.LibrarySettings{ShareByDefault: v.ShareByDefault})
}

func toAPIFolder(f Folder) api.MediaFolder {
	return api.MediaFolder{Path: f.Path, Files: f.Files, CanEdit: f.CanEdit}
}

// ListMediaFolders implements api.ServerInterface.
func (h *Handler) ListMediaFolders(w http.ResponseWriter, r *http.Request) {
	rows, err := h.svc.Folders(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.MediaFolder, len(rows))
	for i, f := range rows {
		out[i] = toAPIFolder(f)
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// CreateMediaFolder implements api.ServerInterface.
func (h *Handler) CreateMediaFolder(w http.ResponseWriter, r *http.Request) {
	var req api.MediaFolderCreate
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	f, err := h.svc.CreateFolder(r.Context(), req.Path)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, toAPIFolder(f))
}

// RenameMediaFolder implements api.ServerInterface.
func (h *Handler) RenameMediaFolder(w http.ResponseWriter, r *http.Request) {
	var req api.MediaFolderRename
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	f, err := h.svc.RenameFolder(r.Context(), req.Path, req.NewPath)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, toAPIFolder(f))
}

// DeleteMediaFolder implements api.ServerInterface.
func (h *Handler) DeleteMediaFolder(w http.ResponseWriter, r *http.Request, p api.DeleteMediaFolderParams) {
	if err := h.svc.DeleteFolder(r.Context(), p.Path); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

// ListMediaAssets implements api.ServerInterface.
func (h *Handler) ListMediaAssets(w http.ResponseWriter, r *http.Request, p api.ListMediaAssetsParams) {
	f := Filter{Q: p.Q, Folder: p.Folder, Tag: p.Tag, Owner: p.OwnerId}
	if p.Kind != nil {
		k := string(*p.Kind)
		f.Kind = &k
	}
	if p.Visibility != nil {
		v := string(*p.Visibility)
		f.Visibility = &v
	}
	if p.Limit != nil {
		f.Limit = *p.Limit
	}
	if p.Cursor != nil && *p.Cursor != "" {
		c, err := uuid.Parse(*p.Cursor)
		if err != nil {
			httpx.WriteError(w, r, apperr.Validation("cursor", "Invalid cursor."), h.log)
			return
		}
		f.Cursor = &c
	}
	if f.Tag != nil {
		t := strings.ToLower(strings.TrimSpace(*f.Tag))
		f.Tag = &t
	}
	rows, next, err := h.svc.List(r.Context(), f)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	names := h.svc.OwnerNames(r.Context(), rows)
	out := make([]api.MediaAsset, len(rows))
	for i, a := range rows {
		out[i] = toAPI(a, names)
	}
	httpx.JSONPage(w, r, http.StatusOK, out, next)
}

// UploadMediaAsset implements api.ServerInterface; the body is the file.
func (h *Handler) UploadMediaAsset(w http.ResponseWriter, r *http.Request, p api.UploadMediaAssetParams) {
	in := UploadInput{Filename: p.Filename, ContentType: r.Header.Get("Content-Type")}
	if p.Visibility != nil {
		in.Visibility = string(*p.Visibility)
	}
	if p.Folder != nil {
		in.Folder = *p.Folder
	}
	if p.Tags != nil {
		in.Tags = strings.Split(*p.Tags, ",")
	}
	if p.Width != nil {
		v := pixels(*p.Width)
		in.Width = &v
	}
	if p.Height != nil {
		v := pixels(*p.Height)
		in.Height = &v
	}
	in.DurationMS = p.DurationMs
	a, dedup, err := h.svc.Upload(r.Context(), in, r.Body)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := toAPI(a, h.svc.OwnerNames(r.Context(), []db.MediaAsset{a}))
	out.Deduplicated = &dedup
	httpx.JSON(w, r, http.StatusCreated, out)
}

// GetMediaAsset implements api.ServerInterface.
func (h *Handler) GetMediaAsset(w http.ResponseWriter, r *http.Request, id api.AssetId) {
	a, err := h.svc.Get(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	uses, err := h.svc.Uses(r.Context(), id)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	base := toAPI(a, h.svc.OwnerNames(r.Context(), []db.MediaAsset{a}))
	out := struct {
		api.MediaAsset
		Uses []api.MediaAssetUse `json:"uses"`
	}{MediaAsset: base, Uses: make([]api.MediaAssetUse, len(uses))}
	for i, u := range uses {
		out.Uses[i] = api.MediaAssetUse{Kind: api.MediaAssetUseKind(u.RefKind), Id: u.RefID, Label: u.Label, Status: u.Status,
			Active: u.Active, UsedAt: u.UsedAt}
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

// UpdateMediaAsset implements api.ServerInterface.
func (h *Handler) UpdateMediaAsset(w http.ResponseWriter, r *http.Request, id api.AssetId) {
	var req api.MediaAssetUpdate
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	c := Change{Name: req.Name, Folder: req.Folder, Tags: req.Tags}
	if req.Visibility != nil {
		v := string(*req.Visibility)
		c.Visibility = &v
	}
	a, err := h.svc.Update(r.Context(), id, c)
	h.one(w, r, http.StatusOK, a, err)
}

// DeleteMediaAsset implements api.ServerInterface.
func (h *Handler) DeleteMediaAsset(w http.ResponseWriter, r *http.Request, id api.AssetId, p api.DeleteMediaAssetParams) {
	if err := h.svc.Delete(r.Context(), id, p.Force != nil && *p.Force); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.NoContent(w)
}

// DownloadMediaAsset implements api.ServerInterface.
func (h *Handler) DownloadMediaAsset(w http.ResponseWriter, r *http.Request, id api.AssetId, p api.DownloadMediaAssetParams) {
	thumb := p.Thumbnail != nil && *p.Thumbnail
	a, key, err := h.svc.Open(r.Context(), id, thumb, p.ConversationId)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	ct, disp := a.MimeType, disposition(a)
	if thumb {
		ct = "image/jpeg"
	}
	if p.Download != nil && *p.Download {
		disp = "attachment"
	}
	o := storage.ServeOptions{ContentType: ct, ContentDisposition: storage.DispositionHeader(disp, a.Name)}
	switch {
	case disp == "attachment":
		o.CacheControl = storage.CacheNone
		err = storage.Serve(w, r, h.svc.stores.Private, key, o)
	case p.Preview != nil && *p.Preview && !thumb:
		err = h.svc.previews.Serve(w, r, key, a.MimeType, o)
	default:
		o.CacheControl, o.ETag = storage.CacheImmutable, storage.KeyETag(key, "")
		err = storage.Serve(w, r, h.svc.stores.Private, key, o)
	}
	if errors.Is(err, storage.ErrNotFound) {
		httpx.WriteError(w, r, apperr.NotFound("The stored file is missing."), h.log)
		return
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
	}
}

// CreateMediaAssetLink implements api.ServerInterface.
func (h *Handler) CreateMediaAssetLink(w http.ResponseWriter, r *http.Request, id api.AssetId) {
	var req api.CreateMediaAssetLinkJSONBody
	if r.ContentLength != 0 {
		if err := httpx.Decode(r, &req); err != nil {
			httpx.WriteError(w, r, err, h.log)
			return
		}
	}
	ttl := time.Hour
	if req.ExpiresInSeconds != nil {
		ttl = time.Duration(*req.ExpiresInSeconds) * time.Second
	}
	u, exp, err := h.svc.Link(r.Context(), id, ttl)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.MediaAssetLink{Url: u, ExpiresAt: exp})
}

// ImportTemplateMedia implements api.ServerInterface.
func (h *Handler) ImportTemplateMedia(w http.ResponseWriter, r *http.Request) {
	var req api.TemplateMediaImportRequest
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	folder := ""
	if req.Folder != nil {
		folder = *req.Folder
	}
	m, err := h.svc.ImportTemplateMedia(r.Context(), req.AccountId, folder)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, api.TemplateMediaImport{Saved: m.Saved, Existing: m.Existing, Failed: m.Failed, Remaining: m.Remaining,
		StorageFull: m.StorageFull})
}

// UploadTemplateSampleFromLibrary implements api.ServerInterface.
func (h *Handler) UploadTemplateSampleFromLibrary(w http.ResponseWriter, r *http.Request) {
	var req api.UploadTemplateSampleFromLibraryJSONBody
	if err := httpx.Decode(r, &req); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	handle, mime, size, err := h.svc.TemplateSample(r.Context(), h.ch, req.AccountId, req.AssetId)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusCreated, api.TemplateSample{Handle: handle, MimeType: mime, Size: size})
}

// pixels bounds a measured edge (the spec allows 1…100000).
func pixels(v int) int32 { return int32(min(max(v, 1), 100_000)) } //nolint:gosec // G115: clamped to 1…100000

func nonNil(s []string) []string {
	if s == nil {
		return []string{}
	}
	return s
}
