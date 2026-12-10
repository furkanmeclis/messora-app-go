// Package googlefake is a stand-in for the Google APIs the admin panel uses
// (Analytics, Search Console, Tag Manager): the integration tests and the
// E2E stack (`messora fake-meta`) point GOOGLE_API_BASE_URL at it. It checks
// the service account's signed assertion and each call's scope, and keeps a
// Tag Manager container with workspaces and versions in memory.
package googlefake

import (
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

// What the fake knows.
const (
	Property  = "123456"
	Account   = "11"
	Container = "22"
	PublicID  = "GTM-FAKE123"
	Site      = "sc-domain:example.com"
	Email     = "panel@fake-project.iam.gserviceaccount.com"
)

type obj = map[string]any

// Fake is the server's state. Its fields may be set before it serves.
type Fake struct {
	// NoData makes Analytics and Search Console answer empty reports.
	NoData bool
	// Since is the first day Analytics has data for (YYYY-MM-DD); "" is
	// always. A property that started counting lately is small.
	Since string
	// Created is the Analytics property's creation day (YYYY-MM-DD); ""
	// is 40 days ago. The stored figures are backfilled to it.
	Created string

	key *rsa.PrivateKey

	mu       sync.Mutex
	events   []Event
	fails    map[string]failure
	calls    map[string]int
	sitemaps []obj
	ws       string
	next     int
	versions []obj
	live     string
	entities map[string][]obj // tags, triggers of the workspace
	changes  []obj
}

// MeasurementPlaceholder stands in for the Measurement Protocol secret: the
// only value the fake records events for.
const MeasurementPlaceholder = "example-api-secret"

// Event is a Measurement Protocol request.
type Event struct {
	Stream string
	Body   map[string]any
}

// Events are the events taken so far. Like Google, the fake answers 204 to
// a wrong secret and drops the event.
func (f *Fake) Events() []Event {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]Event{}, f.events...)
}

type failure struct {
	status int
	body   string
}

// New returns a fake with a key of its own.
func New() *Fake {
	k, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		panic(err)
	}
	return &Fake{key: k, fails: map[string]failure{}, calls: map[string]int{}, ws: "2", next: 10, live: "1",
		versions: []obj{{"containerVersionId": "1", "name": "Empty Container"}}, entities: map[string][]obj{}}
}

// ServiceAccount is the JSON key file the fake accepts.
func (f *Fake) ServiceAccount() string {
	der, err := x509.MarshalPKCS8PrivateKey(f.key)
	if err != nil {
		panic(err)
	}
	//nolint:gosec // G101: a key made for this process
	b, _ := json.Marshal(obj{"type": "service_account", "project_id": "fake-project", "private_key_id": "k1", "client_email": Email,
		"private_key": string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der})), "token_uri": "https://attacker.invalid/token"})
	return string(b)
}

// Fail makes calls whose "METHOD path" contains part fail until status 0.
func (f *Fake) Fail(part string, status int, reason, message string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if status == 0 {
		delete(f.fails, part)
		return
	}
	b, _ := json.Marshal(obj{"error": obj{"code": status, "message": message, "errors": []obj{{"reason": reason}}}})
	f.fails[part] = failure{status, string(b)}
}

// Control sets the state over HTTP (the E2E stack): since=YYYY-MM-DD,
// nodata=true, and fail=<part>&status=<n>&message=<text>.
func (f *Fake) Control(w http.ResponseWriter, r *http.Request) {
	v := r.URL.Query()
	f.mu.Lock()
	f.Since, f.NoData = v.Get("since"), v.Get("nodata") == "true"
	f.fails = map[string]failure{}
	f.mu.Unlock()
	if part := v.Get("fail"); part != "" {
		status, _ := strconv.Atoi(v.Get("status"))
		f.Fail(part, status, "", v.Get("message"))
	}
	w.WriteHeader(http.StatusNoContent)
}

// Calls counts the calls whose "METHOD path" contains part.
func (f *Fake) Calls(part string) int {
	f.mu.Lock()
	defer f.mu.Unlock()
	n := 0
	for k, v := range f.calls {
		if strings.Contains(k, part) {
			n += v
		}
	}
	return n
}

// Live is the published version's id.
func (f *Fake) Live() string {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.live
}

// Tags are the workspace's tags as they were sent.
func (f *Fake) Tags() []map[string]any {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]obj{}, f.entities["tags"]...)
}

// Edit changes the workspace from outside (another person in Tag Manager).
func (f *Fake) Edit(name string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.add("triggers", obj{"name": name, "type": "click"})
}

func (f *Fake) scopeFor(path string) string {
	switch {
	case strings.HasPrefix(path, "/analytics"):
		return "analytics.readonly"
	case strings.HasPrefix(path, "/tagmanager"):
		return "tagmanager.edit.containers"
	}
	return "auth/webmasters"
}

func (f *Fake) token(w http.ResponseWriter, r *http.Request) {
	parts := strings.Split(r.FormValue("assertion"), ".")
	if r.FormValue("grant_type") != "urn:ietf:params:oauth:grant-type:jwt-bearer" || len(parts) != 3 {
		answer(w, 400, obj{"error": "unsupported_grant_type"})
		return
	}
	sig, _ := base64.RawURLEncoding.DecodeString(parts[2])
	sum := sha256.Sum256([]byte(parts[0] + "." + parts[1]))
	raw, _ := base64.RawURLEncoding.DecodeString(parts[1])
	var c struct{ Iss, Scope string }
	_ = json.Unmarshal(raw, &c)
	if rsa.VerifyPKCS1v15(&f.key.PublicKey, crypto.SHA256, sum[:], sig) != nil || c.Iss != Email {
		answer(w, 400, obj{"error": "invalid_grant", "error_description": "Invalid JWT Signature."})
		return
	}
	answer(w, 200, obj{"access_token": base64.RawURLEncoding.EncodeToString([]byte(c.Scope)), "token_type": "Bearer", "expires_in": 3600})
}

func answer(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func missing(w http.ResponseWriter) {
	answer(w, 404, obj{"error": obj{"code": 404, "message": "Not found or permission denied.", "errors": []obj{{"reason": "notFound"}}}})
}

// ServeHTTP implements http.Handler.
func (f *Fake) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.URL.Path == "/token" {
		f.token(w, r)
		return
	}
	name := r.Method + " " + r.URL.EscapedPath()
	f.mu.Lock()
	f.calls[name]++
	fail := failure{}
	for part, x := range f.fails {
		if strings.Contains(name, part) {
			fail = x
		}
	}
	f.mu.Unlock()
	if fail.status != 0 {
		w.WriteHeader(fail.status)
		_, _ = w.Write([]byte(fail.body))
		return
	}
	if r.URL.Path == "/measurement/mp/collect" {
		var in obj
		_ = json.NewDecoder(r.Body).Decode(&in)
		if q := r.URL.Query(); q.Get("api_secret") == MeasurementPlaceholder {
			f.mu.Lock()
			f.events = append(f.events, Event{q.Get("measurement_id"), in})
			f.mu.Unlock()
		}
		w.WriteHeader(http.StatusNoContent)
		return
	}
	scope, _ := base64.RawURLEncoding.DecodeString(strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer "))
	if !strings.Contains(string(scope), f.scopeFor(r.URL.Path)) {
		answer(w, 401, obj{"error": obj{"code": 401, "message": "Request had invalid authentication credentials."}})
		return
	}
	var in obj
	if r.Body != nil {
		_ = json.NewDecoder(r.Body).Decode(&in)
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	p := r.URL.EscapedPath()
	switch {
	case strings.HasPrefix(p, "/analyticsdata/v1beta/properties/"+Property+":"):
		f.analytics(w, p, in)
	case p == "/analyticsadmin/v1beta/properties/"+Property:
		created := time.Now().UTC().AddDate(0, 0, -40).Format("2006-01-02")
		if f.Created != "" {
			created = f.Created
		}
		answer(w, 200, obj{"displayName": "Example website", "timeZone": "Europe/Istanbul", "createTime": created + "T09:30:00Z"})
	case p == "/analyticsadmin/v1beta/properties/"+Property+"/keyEvents":
		answer(w, 200, obj{"keyEvents": []obj{{"eventName": "generate_lead"}, {"eventName": "purchase"}}})
	case strings.HasPrefix(p, "/webmasters/sites/"+url.QueryEscape(Site)):
		f.search(w, r.Method, strings.TrimPrefix(p, "/webmasters/sites/"+url.QueryEscape(Site)), in)
	case p == "/searchconsole/v1/urlInspection/index:inspect":
		f.inspect(w, in)
	case strings.HasPrefix(p, "/tagmanager/accounts/"+Account+"/containers/"+Container):
		f.tags(w, r.Method, strings.TrimPrefix(p, "/tagmanager/accounts/"+Account+"/containers/"+Container), in)
	default:
		missing(w)
	}
}

// ── Analytics ──────────────────────────────────────────────────────────────

func rows(metrics int, list ...[]string) []obj {
	out := []obj{}
	for _, l := range list {
		d, m := []obj{}, []obj{}
		for i, v := range l {
			if i < len(l)-metrics {
				d = append(d, obj{"value": v})
			} else {
				m = append(m, obj{"value": v})
			}
		}
		out = append(out, obj{"dimensionValues": d, "metricValues": m})
	}
	return out
}

// series is a small wave, so a chart has a shape.
func series(i, scale int) string { return strconv.Itoa(scale * (6 + (i*i*7+3*i)%9 + i/3)) }

func days(from, to string) []time.Time {
	a, _ := time.Parse("2006-01-02", from)
	b, _ := time.Parse("2006-01-02", to)
	var out []time.Time
	for ; !a.After(b); a = a.AddDate(0, 0, 1) {
		out = append(out, a)
	}
	return out
}

func (f *Fake) report(q obj) obj {
	res := obj{"metadata": obj{"timeZone": "Europe/Istanbul"}}
	if f.NoData {
		return res
	}
	dim := ""
	var dims, names []string
	if d, ok := q["dimensions"].([]any); ok && len(d) > 0 {
		dim, _ = d[0].(obj)["name"].(string)
		for _, x := range d {
			n, _ := x.(obj)["name"].(string)
			dims = append(dims, n)
		}
	}
	for _, x := range q["metrics"].([]any) {
		n, _ := x.(obj)["name"].(string)
		names = append(names, n)
	}
	metrics := len(q["metrics"].([]any))
	// The stored reports: a day and one dimension (or the day's totals).
	if dim == "date" && (len(dims) > 1 || slices.Contains(names, "engagedSessions")) {
		return f.daily(res, q, dims, names)
	}
	if rg, ok := q["dateRanges"].([]any); ok && f.Since != "" {
		return f.young(res, dim, metrics, rg[0].(obj))
	}
	switch dim {
	case "":
		res["rows"] = rows(metrics, []string{"412", "305", "538", "1490", "0.61", "94.5", "23"}[:metrics])
	case "date":
		rg := q["dateRanges"].([]any)[0].(obj)
		list := [][]string{}
		for i, d := range days(rg["startDate"].(string), rg["endDate"].(string)) {
			list = append(list, []string{d.Format("20060102"), series(i, 1), series(i, 2), series(i, 4), strconv.Itoa(i % 3)})
		}
		res["rows"] = rows(metrics, list...)
	case "sessionSourceMedium":
		res["rows"] = rows(metrics, []string{"google / organic", "190", "240", "11"}, []string{"google / cpc", "120", "158", "9"}, []string{"(direct) / (none)", "80", "110", "3"})
	case "sessionCampaignName":
		res["rows"] = rows(metrics, []string{"(organic)", "190", "240", "11"}, []string{"spring-whatsapp-api", "120", "158", "9"}, []string{"(direct)", "80", "110", "3"})
	case "pagePath":
		res["rows"] = rows(metrics, []string{"/", "610", "300", "8"}, []string{"/pricing", "320", "180", "12"}, []string{"/en/whatsapp-business-api", "210", "140", "3"})
	case "eventName":
		if metrics == 1 {
			res["rows"] = rows(metrics, []string{"page_view", "21"}, []string{"scroll", "9"})
		} else {
			res["rows"] = rows(metrics, []string{"page_view", "1490", "412", "0"}, []string{"generate_lead", "23", "21", "23"})
		}
	case "minutesAgo":
		res["rows"] = rows(metrics, []string{"00", "3"}, []string{"04", "2"}, []string{"17", "1"})
	case "unifiedScreenName":
		res["rows"] = rows(metrics, []string{"Messora | WhatsApp Business API", "4"}, []string{"Pricing | Messora", "2"})
	case "country":
		res["rows"] = rows(metrics, []string{"Türkiye", "5"}, []string{"Germany", "1"})
	}
	return res
}

// gaNames are the values of the stored reports' dimensions.
var gaNames = map[string][]string{
	"sessionDefaultChannelGroup": {"Organic Search", "Direct", "Paid Search"},
	"sessionSourceMedium":        {"google / organic", "google / cpc", "(direct) / (none)"},
	"sessionCampaignName":        {"(organic)", "spring-whatsapp-api", "(direct)"},
	"landingPage":                {"/", "/pricing"},
	"pagePath":                   {"/", "/pricing", "/en/whatsapp-business-api"},
	"country":                    {"Türkiye", "Germany"},
	"deviceCategory":             {"desktop", "mobile"},
	"eventName":                  {"page_view", "generate_lead"},
}

// gaValue is a metric of a day (n: days since 1970) and a row of weight w:
// the same day always has the same figures.
func gaValue(metric string, n, w int) string {
	base := 6 + (n*7)%9
	switch metric {
	case "activeUsers":
		return strconv.Itoa(base * w)
	case "newUsers":
		return strconv.Itoa(base * w / 2)
	case "sessions":
		return strconv.Itoa((base + 2) * w)
	case "engagedSessions":
		return strconv.Itoa((base + 2) * w / 2)
	case "screenPageViews":
		return strconv.Itoa((base + 4) * w * 2)
	case "eventCount":
		return strconv.Itoa((base + 4) * w * 3)
	case "keyEvents":
		return strconv.Itoa(n % 3 * w)
	case "averageSessionDuration":
		return strconv.Itoa(60+n%30) + ".5"
	}
	return "0"
}

// page cuts a list to the request's offset and limit (strings, as the API
// sends them), as the APIs do.
func page[T any](list []T, offset, limit int) []T {
	offset = min(max(offset, 0), len(list))
	if limit <= 0 {
		limit = len(list)
	}
	return list[offset:min(len(list), offset+limit)]
}

func number(v any) int {
	switch x := v.(type) {
	case string:
		n, _ := strconv.Atoi(x)
		return n
	case float64:
		return int(x)
	}
	return 0
}

// daily is a stored report: per day of the range (from f.Since on), the
// day's totals or a row per value of the second dimension.
func (f *Fake) daily(res obj, q obj, dims, metrics []string) obj {
	rg := q["dateRanges"].([]any)[0].(obj)
	from, to := rg["startDate"].(string), rg["endDate"].(string)
	if f.Since != "" {
		from = max(from, f.Since)
	}
	names := []string{""}
	if len(dims) > 1 {
		names = gaNames[dims[1]]
	}
	list := []obj{}
	for _, d := range days(from, to) {
		n := int(d.Unix() / 86400)
		for j, name := range names {
			dv := []obj{{"value": d.Format("20060102")}}
			if len(dims) > 1 {
				dv = append(dv, obj{"value": name})
			}
			mv := []obj{}
			for _, m := range metrics {
				mv = append(mv, obj{"value": gaValue(m, n, len(names)-j)})
			}
			list = append(list, obj{"dimensionValues": dv, "metricValues": mv})
		}
	}
	res["rowCount"] = len(list)
	res["rows"] = page(list, number(q["offset"]), number(q["limit"]))
	return res
}

// young is a report of a property that counts since f.Since.
func (f *Fake) young(res obj, dim string, metrics int, rg obj) obj {
	from, to := max(rg["startDate"].(string), f.Since), rg["endDate"].(string)
	if to < from {
		return res
	}
	res["metadata"].(obj)["subjectToThresholding"] = true
	switch dim {
	case "":
		res["rows"] = rows(metrics, []string{"5", "4", "7", "41", "0.43", "71.2", "0"}[:metrics])
	case "date":
		list := [][]string{}
		for i, d := range days(from, to) {
			list = append(list, []string{d.Format("20060102"), strconv.Itoa(4 - 2*(i%2)), strconv.Itoa(5 - 3*(i%2)), strconv.Itoa(31 - 21*(i%2)), "0"})
		}
		res["rows"] = rows(metrics, list...)
	case "sessionSourceMedium":
		res["rows"] = rows(metrics, []string{"(direct) / (none)", "5", "7", "0"})
	case "pagePath":
		res["rows"] = rows(metrics, []string{"/", "24", "5", "0"}, []string{"/pricing", "17", "3", "0"})
	case "eventName":
		res["rows"] = rows(metrics, []string{"page_view", "41", "5", "0"})
	}
	return res
}

func (f *Fake) analytics(w http.ResponseWriter, p string, in obj) {
	switch {
	case strings.HasSuffix(p, ":batchRunReports"):
		out := []obj{}
		for _, q := range in["requests"].([]any) {
			out = append(out, f.report(q.(obj)))
		}
		answer(w, 200, obj{"reports": out})
	case strings.HasSuffix(p, ":runRealtimeReport"):
		q := f.report(in)
		if in["dimensions"] == nil && !f.NoData {
			q["rows"] = rows(1, []string{"6"})
		}
		answer(w, 200, q)
	default:
		missing(w)
	}
}

// ── Search Console ─────────────────────────────────────────────────────────

// scNames are the values of the dimensions in the stored grains.
var scNames = map[string][]string{
	"query":   {"messora", "whatsapp business api", "whatsapp toplu mesaj"},
	"page":    {"https://example.com/", "https://example.com/pricing"},
	"country": {"tur", "deu"},
	"device":  {"DESKTOP", "MOBILE"},
}

func (f *Fake) search(w http.ResponseWriter, method, rest string, in obj) {
	switch {
	case rest == "":
		answer(w, 200, obj{"siteUrl": Site, "permissionLevel": "siteFullUser"})
	case rest == "/sitemaps":
		answer(w, 200, obj{"sitemap": f.sitemaps})
	case strings.HasPrefix(rest, "/sitemaps/") && method == http.MethodPut:
		path, _ := url.QueryUnescape(strings.TrimPrefix(rest, "/sitemaps/"))
		f.sitemaps = []obj{{"path": path, "lastSubmitted": time.Now().UTC().Format(time.RFC3339), "isPending": true, "isSitemapsIndex": true,
			"warnings": "0", "errors": "0", "contents": []obj{{"type": "web", "submitted": "3", "indexed": "0"}}}}
		w.WriteHeader(http.StatusNoContent)
	case rest == "/searchAnalytics/query":
		var dims []string
		if d, ok := in["dimensions"].([]any); ok {
			for _, x := range d {
				dims = append(dims, x.(string))
			}
		}
		dim := ""
		if len(dims) > 0 {
			dim = dims[0]
		}
		row := func(clicks, impressions, position float64, keys ...string) obj {
			return obj{"keys": keys, "clicks": clicks, "impressions": impressions, "ctr": clicks / impressions, "position": position}
		}
		res := obj{"responseAggregationType": "byProperty"}
		if f.NoData {
			answer(w, 200, res)
			return
		}
		switch dim {
		case "":
			res["rows"] = []obj{row(84, 2310, 14.2)}
		case "date":
			list := []obj{}
			all := days(in["startDate"].(string), in["endDate"].(string))
			for _, d := range all {
				n := int(d.Unix() / 86400)
				if n%17 == 0 {
					continue // Google leaves out days without data
				}
				if len(dims) == 1 {
					list = append(list, row(float64(n%6), float64(40+(n*13)%50), 12+float64(n%5), d.Format("2006-01-02")))
					continue
				}
				// A day and one or two dimensions (the stored grains).
				combos := [][]string{{d.Format("2006-01-02")}}
				for _, dm := range dims[1:] {
					var next [][]string
					for _, c := range combos {
						for _, v := range scNames[dm] {
							next = append(next, append(slices.Clone(c), v))
						}
					}
					combos = next
				}
				for j, keys := range combos {
					list = append(list, row(float64((n+j)%4), float64(20+(n*7+j*11)%40), 2+float64((n+j)%9)+0.5, keys...))
				}
			}
			res["rows"] = page(list, number(in["startRow"]), number(in["rowLimit"]))
			res["metadata"] = obj{"firstIncompleteDate": all[max(0, len(all)-2)].Format("2006-01-02")}
		case "query":
			res["rows"] = []obj{row(22, 180, 3.1, "messora"), row(9, 640, 18.4, "whatsapp business api"), row(4, 310, 22.8, "whatsapp toplu mesaj")}
		case "page":
			res["rows"] = []obj{row(51, 900, 6.2, "https://example.com/"), row(12, 430, 19.5, "https://example.com/pricing")}
		}
		answer(w, 200, res)
	default:
		missing(w)
	}
}

// inspect answers by what the address contains.
func (f *Fake) inspect(w http.ResponseWriter, in obj) {
	page, _ := in["inspectionUrl"].(string)
	if in["siteUrl"] != Site {
		answer(w, 403, obj{"error": obj{"code": 403, "message": "You do not own this site."}})
		return
	}
	st := obj{"verdict": "PASS", "coverageState": "Submitted and indexed", "robotsTxtState": "ALLOWED", "indexingState": "INDEXING_ALLOWED",
		"pageFetchState": "SUCCESSFUL", "lastCrawlTime": "2026-11-30T14:29:23Z", "googleCanonical": page, "userCanonical": page}
	switch {
	case strings.Contains(page, "new"):
		st = obj{"verdict": "NEUTRAL", "coverageState": "URL is unknown to Google", "robotsTxtState": "ROBOTS_TXT_STATE_UNSPECIFIED",
			"indexingState": "INDEXING_STATE_UNSPECIFIED", "pageFetchState": "PAGE_FETCH_STATE_UNSPECIFIED"}
	case strings.Contains(page, "broken"):
		st["verdict"], st["coverageState"], st["pageFetchState"] = "FAIL", "Server error (5xx)", "SERVER_ERROR"
	case strings.Contains(page, "refused"):
		answer(w, 400, obj{"error": obj{"code": 400, "message": "Invalid URL."}})
		return
	}
	answer(w, 200, obj{"inspectionResult": obj{"inspectionResultLink": "https://search.google.com/search-console/inspect?id=x", "indexStatusResult": st}})
}

// ── Tag Manager ────────────────────────────────────────────────────────────

var entity = map[string]struct{ one, id string }{"tags": {"tag", "tagId"}, "triggers": {"trigger", "triggerId"}}

func (f *Fake) add(kind string, in obj) obj {
	f.next++
	e := entity[kind]
	in[e.id], in["fingerprint"] = strconv.Itoa(f.next), strconv.Itoa(1000+f.next)
	f.entities[kind] = append(f.entities[kind], in)
	f.changes = append(f.changes, obj{e.one: in, "changeStatus": "added"})
	return in
}

func (f *Fake) tags(w http.ResponseWriter, method, rest string, in obj) {
	base := "/workspaces/" + f.ws
	switch {
	case rest == "":
		answer(w, 200, obj{"name": "example.com", "publicId": PublicID, "tagManagerUrl": "https://tagmanager.google.com/#/container/accounts/11/containers/22"})
	case rest == "/workspaces":
		answer(w, 200, obj{"workspace": []obj{{"workspaceId": f.ws, "name": "Default Workspace", "fingerprint": "1"}}})
	case rest == "/versions:live":
		for _, v := range f.versions {
			if v["containerVersionId"] == f.live {
				answer(w, 200, v)
				return
			}
		}
		missing(w)
	case strings.HasSuffix(rest, ":publish") && method == http.MethodPost:
		id := strings.TrimSuffix(strings.TrimPrefix(rest, "/versions/"), ":publish")
		f.live = id
		answer(w, 200, obj{"containerVersion": obj{"containerVersionId": id}})
	case !strings.HasPrefix(rest, base):
		missing(w)
	case rest == base+":create_version":
		id := strconv.Itoa(len(f.versions) + 1)
		v := obj{"containerVersionId": id, "name": in["name"]}
		f.versions = append(f.versions, v)
		n, _ := strconv.Atoi(f.ws)
		f.ws, f.changes = strconv.Itoa(n+1), nil
		answer(w, 200, obj{"containerVersion": v, "newWorkspacePath": fmt.Sprintf("accounts/%s/containers/%s/workspaces/%s", Account, Container, f.ws)})
	case rest == base+"/status":
		answer(w, 200, obj{"workspaceChange": f.changes})
	case rest == base+"/variables":
		answer(w, 200, obj{"variable": []obj{{"variableId": "5", "name": "Lead form type", "type": "v"}}})
	case rest == base+"/built_in_variables":
		answer(w, 200, obj{"builtInVariable": []obj{{"name": "Page URL", "type": "pageUrl"}, {"name": "Event", "type": "event"}}})
	case rest == base+"/tags", rest == base+"/triggers":
		kind := strings.TrimPrefix(rest, base+"/")
		if method == http.MethodGet {
			answer(w, 200, obj{entity[kind].one: f.entities[kind]})
			return
		}
		answer(w, 200, f.add(kind, in))
	case strings.HasPrefix(rest, base+"/triggers/") && method == http.MethodDelete:
		id := strings.TrimPrefix(rest, base+"/triggers/")
		keep, changes := []obj{}, []obj{}
		for _, t := range f.entities["triggers"] {
			if t["triggerId"] != id {
				keep = append(keep, t)
			}
		}
		for _, c := range f.changes {
			if t, ok := c["trigger"].(obj); !ok || t["triggerId"] != id {
				changes = append(changes, c)
			}
		}
		f.entities["triggers"], f.changes = keep, changes
		w.WriteHeader(http.StatusNoContent)
	default:
		missing(w)
	}
}
