// Package netgsm is NetGSM's İYS API (docs/IYS.md §3.2; shapes from
// open-source clients, to verify before enabling).
package netgsm

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider"
)

// DefaultBaseURL is NetGSM's API.
const DefaultBaseURL = "https://api.netgsm.com.tr"

// Provider is NetGSM.
type Provider struct{}

func init() { provider.Register(Provider{}) }

// Key implements provider.Provider.
func (Provider) Key() string { return "netgsm" }

// Name implements provider.Provider.
func (Provider) Name() string { return "NetGSM" }

// Fields implements provider.Provider: the NetGSM user code and password.
func (Provider) Fields() []provider.Field {
	return []provider.Field{{Key: "user_code", Hint: true}, {Key: "password", Secret: true}}
}

// MaxBatch implements provider.Provider (unverified; docs/IYS.md §3.2).
func (Provider) MaxBatch() int { return 1000 }

type answer struct {
	Code  string `json:"code"`
	Error string `json:"error"`
	UID   string `json:"uid"`
	Query *struct {
		Status string `json:"status"`
	} `json:"query"`
	ErrorItem map[string]any `json:"erroritem"`
}

func (Provider) call(ctx context.Context, c provider.Config, path string, data []map[string]any) (answer, error) {
	base := c.BaseURL
	if base == "" {
		base = DefaultBaseURL
	}
	body := map[string]any{
		"header": map[string]any{"username": c.Creds["user_code"], "password": c.Creds["password"], "brandCode": c.ID.BrandCode},
		"body":   map[string]any{"data": data},
	}
	code, raw, err := provider.PostJSON(ctx, c.HTTP, strings.TrimRight(base, "/")+path, body, nil)
	if err != nil {
		return answer{}, err
	}
	if code == 401 || code == 403 {
		return answer{}, fmt.Errorf("%w: HTTP %d", provider.ErrAuth, code)
	}
	var out answer
	if err := json.Unmarshal(raw, &out); err != nil {
		return out, fmt.Errorf("%w: HTTP %d, unreadable answer", provider.ErrUnavailable, code)
	}
	return out, nil
}

// errOf maps NetGSM's codes: 0 success, 50 no record, 30/40/70 the
// credentials or the request (as in NetGSM's SMS API; unverified).
func errOf(a answer) error {
	switch a.Code {
	case "0", "50":
		return nil
	case "30", "70":
		return fmt.Errorf("%w: %s %s", provider.ErrAuth, a.Code, a.Error)
	case "40":
		return fmt.Errorf("%w: %s %s", provider.ErrInvalid, a.Code, a.Error)
	}
	return fmt.Errorf("%w: %s %s", provider.ErrUnavailable, a.Code, a.Error)
}

func (p Provider) search(ctx context.Context, c provider.Config, r provider.Recipient) (string, error) {
	typ := r.Type
	if typ == "" {
		typ = "BIREYSEL"
	}
	a, err := p.call(ctx, c, "/iys/search", []map[string]any{{"type": "MESAJ", "recipient": r.Phone, "recipientType": typ}})
	if err != nil {
		return "", err
	}
	if err := errOf(a); err != nil {
		return "", err
	}
	if a.Code == "50" || a.Query == nil {
		return provider.None, nil
	}
	switch a.Query.Status {
	case provider.Onay, provider.Ret:
		return a.Query.Status, nil
	}
	return provider.None, nil
}

// Test implements provider.Provider: a search of a fixed number.
func (p Provider) Test(ctx context.Context, c provider.Config) error {
	_, err := p.search(ctx, c, provider.Recipient{Phone: "+905000000000", Type: "BIREYSEL"})
	return err
}

// Check implements provider.Provider, one search per recipient.
func (p Provider) Check(ctx context.Context, c provider.Config, rs []provider.Recipient) ([]provider.Status, error) {
	out := make([]provider.Status, 0, len(rs))
	for _, r := range rs {
		st, err := p.search(ctx, c, r)
		if err != nil {
			return out, err
		}
		out = append(out, provider.Status{Phone: r.Phone, Message: st})
	}
	return out, nil
}

// Report implements provider.Provider: address add in batches; items
// NetGSM refuses (erroritem by index) carry their message.
func (p Provider) Report(ctx context.Context, c provider.Config, cs []provider.Change) ([]provider.Result, error) {
	out := make([]provider.Result, 0, len(cs))
	for _, ch := range provider.Chunks(len(cs), p.MaxBatch()) {
		part := cs[ch[0]:ch[1]]
		data := make([]map[string]any, len(part))
		for i, x := range part {
			data[i] = map[string]any{"type": "MESAJ", "source": x.Source, "recipient": x.Phone, "status": x.Status,
				"consentDate": provider.ConsentDate(x.At), "recipientType": x.Type}
		}
		a, err := p.call(ctx, c, "/iys/add", data)
		if err == nil {
			err = errOf(a)
		}
		if err != nil {
			return out, err
		}
		for i, x := range part {
			r := provider.Result{Phone: x.Phone, Ref: a.UID}
			if e, ok := a.ErrorItem[fmt.Sprint(i)]; ok {
				r.Ref, r.Error = "", fmt.Sprint(e)
			}
			out = append(out, r)
		}
	}
	return out, nil
}
