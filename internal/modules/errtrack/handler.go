package errtrack

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"runtime/debug"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/database"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func stackTrace() string { return string(debug.Stack()) }

// Handler serves the platform admin panel's error pages and the panel's
// browser error reports.
type Handler struct {
	rec *Recorder
	log *slog.Logger
}

// NewHandler returns the handler.
func NewHandler(rec *Recorder, log *slog.Logger) *Handler { return &Handler{rec: rec, log: log} }

const groupCols = `id, fingerprint, source, kind, message, route, sample_stack, sample_request, release, count, status, first_seen, last_seen`

func scanGroup(row pgx.Row) (Group, error) {
	var g Group
	err := row.Scan(&g.ID, &g.Fingerprint, &g.Source, &g.Kind, &g.Message, &g.Route, &g.Stack, &g.Request, &g.Release, &g.Count,
		&g.Status, &g.FirstSeen, &g.LastSeen)
	return g, err
}

func (g Group) toAPI() api.ErrorGroup {
	return api.ErrorGroup{Id: g.ID, Fingerprint: g.Fingerprint, Source: api.ErrorSource(g.Source), Kind: api.ErrorGroupKind(g.Kind),
		Message: g.Message, Route: g.Route, Count: g.Count, Status: api.ErrorGroupStatus(g.Status), Release: g.Release,
		FirstSeen: g.FirstSeen.UTC(), LastSeen: g.LastSeen.UTC()}
}

func (g Group) detail() api.ErrorGroupDetail {
	a := g.toAPI()
	return api.ErrorGroupDetail{Id: a.Id, Fingerprint: a.Fingerprint, Source: a.Source, Kind: api.ErrorGroupDetailKind(a.Kind),
		Message: a.Message, Route: a.Route, Count: a.Count, Status: a.Status, Release: a.Release, FirstSeen: a.FirstSeen,
		LastSeen: a.LastSeen, SampleStack: g.Stack, SampleRequest: g.Request}
}

// ListErrorGroups implements api.ServerInterface.
func (h *Handler) ListErrorGroups(w http.ResponseWriter, r *http.Request, p api.ListErrorGroupsParams) {
	limit := 50
	if p.Limit != nil {
		limit = *p.Limit
	}
	var status, source, q string
	if p.Status != nil {
		status = string(*p.Status)
	}
	if p.Source != nil {
		source = string(*p.Source)
	}
	if p.Q != nil {
		q = strings.TrimSpace(*p.Q)
	}
	rows, err := h.rec.pool.Query(tenant.Platform(r.Context()), `SELECT `+groupCols+` FROM error_events
		WHERE ($1 = '' OR status = $1) AND ($2 = '' OR source = $2)
		  AND ($3 = '' OR message ILIKE '%' || $3 || '%' OR route ILIKE '%' || $3 || '%')
		ORDER BY last_seen DESC, id DESC LIMIT $4`, status, source, likeEscape(q), limit)
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	groups, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (Group, error) { return scanGroup(row) })
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	out := make([]api.ErrorGroup, len(groups))
	for i, g := range groups {
		out[i] = g.toAPI()
	}
	httpx.JSON(w, r, http.StatusOK, out)
}

func likeEscape(s string) string {
	return strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(s)
}

// GetErrorGroup implements api.ServerInterface.
func (h *Handler) GetErrorGroup(w http.ResponseWriter, r *http.Request, id api.ErrorId) {
	g, err := scanGroup(h.rec.pool.QueryRow(tenant.Platform(r.Context()), `SELECT `+groupCols+` FROM error_events WHERE id = $1`, id))
	if errors.Is(err, pgx.ErrNoRows) {
		err = apperr.NotFound("Error group not found")
	}
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, g.detail())
}

// UpdateErrorGroup implements api.ServerInterface.
func (h *Handler) UpdateErrorGroup(w http.ResponseWriter, r *http.Request, id api.ErrorId) {
	var in api.UpdateErrorGroupRequest
	if err := httpx.Decode(r, &in); err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	ctx := tenant.Platform(r.Context())
	var g Group
	err := database.InTx(ctx, h.rec.pool, func(tx pgx.Tx) error {
		var err error
		g, err = scanGroup(tx.QueryRow(ctx, `UPDATE error_events SET status = $2 WHERE id = $1 RETURNING `+groupCols, id, string(in.Status)))
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Error group not found")
		}
		if err != nil {
			return err
		}
		return audit.Record(ctx, db.New(tx), audit.Entry{Action: "error_group.update", EntityType: "error_group", EntityID: &id,
			Changes: map[string]any{"status": in.Status}})
	})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	httpx.JSON(w, r, http.StatusOK, g.detail())
}

// ClientErrorsPath is where the panel's BFF reports browser errors
// (outside the spec: only the BFF may call it).
const ClientErrorsPath = "/api/v1/client-errors"

// maxClientBody bounds a browser error report.
const maxClientBody = 16 << 10

type clientReport struct {
	Kind    string `json:"kind"`
	Message string `json:"message"`
	Stack   string `json:"stack"`
	Path    string `json:"path"`
	Release string `json:"release"`
}

var (
	reIDSegment = regexp.MustCompile(`/(?:[0-9a-fA-F-]{16,}|\d+)(/|$)`)
	rePath      = regexp.MustCompile(`^/[A-Za-z0-9/_.~-]*$`)
)

// ClientErrors records a browser error the BFF forwards (the caller puts
// RequireBFF and a per-address limit in front). It always answers 204: a
// report that cannot be stored is dropped.
func (h *Handler) ClientErrors(w http.ResponseWriter, r *http.Request) {
	var in clientReport
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxClientBody)).Decode(&in); err == nil && strings.TrimSpace(in.Message) != "" {
		kind := KindUnhandled
		if in.Kind == "rejection" {
			kind = KindRejection
		}
		path := in.Path
		if !rePath.MatchString(path) {
			path = ""
		}
		// Identifiers in the path would split one error into many groups.
		for reIDSegment.MatchString(path) {
			path = reIDSegment.ReplaceAllString(path, "/:id$1")
		}
		h.rec.Record(Event{Source: SourceWeb, Kind: kind, Message: in.Message, Stack: in.Stack, Route: path,
			RequestID: httpx.RequestIDFrom(r.Context())})
	}
	httpx.NoContent(w)
}
