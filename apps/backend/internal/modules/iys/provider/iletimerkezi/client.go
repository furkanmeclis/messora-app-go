// Package iletimerkezi is İleti Merkezi's İYS API (docs/IYS.md §3.1):
// consent check one recipient per request, consent create up to 5,000.
package iletimerkezi

import (
	"context"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider"
)

// DefaultBaseURL is İleti Merkezi's API.
const DefaultBaseURL = "https://api.iletimerkezi.com"

// Provider is İleti Merkezi.
type Provider struct{}

func init() { provider.Register(Provider{}) }

// Key implements provider.Provider.
func (Provider) Key() string { return "iletimerkezi" }

// Name implements provider.Provider.
func (Provider) Name() string { return "İleti Merkezi" }

// Fields implements provider.Provider: the panel's API key and hash.
func (Provider) Fields() []provider.Field {
	return []provider.Field{{Key: "api_key", Secret: true, Hint: true}, {Key: "api_hash", Secret: true}}
}

// MaxBatch implements provider.Provider (consent create's limit).
func (Provider) MaxBatch() int { return 5000 }

type status struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

type response struct {
	Response struct {
		Status  status `json:"status"`
		Consent *struct {
			Status string `json:"status"`
		} `json:"consent"`
	} `json:"response"`
}

func (Provider) call(ctx context.Context, c provider.Config, path string, consent map[string]any) (response, error) {
	base := c.BaseURL
	if base == "" {
		base = DefaultBaseURL
	}
	body := map[string]any{"request": map[string]any{
		"authentication": map[string]any{"key": c.Creds["api_key"], "hash": c.Creds["api_hash"]},
		"consent":        consent,
	}}
	code, raw, err := provider.PostJSON(ctx, c.HTTP, strings.TrimRight(base, "/")+path, body, nil)
	if err != nil {
		return response{}, err
	}
	var out response
	if err := json.Unmarshal(raw, &out); err != nil {
		return out, fmt.Errorf("%w: HTTP %d, unreadable answer", provider.ErrUnavailable, code)
	}
	if out.Response.Status.Code == 0 {
		out.Response.Status.Code = code
	}
	return out, nil
}

// errOf maps İleti Merkezi's status codes.
func errOf(s status) error {
	switch s.Code {
	case 200:
		return nil
	case 401, 403:
		return fmt.Errorf("%w: %d %s", provider.ErrAuth, s.Code, s.Message)
	case 405, 422, 475, 400, 404:
		return fmt.Errorf("%w: %d %s", provider.ErrInvalid, s.Code, s.Message)
	}
	return fmt.Errorf("%w: %d %s", provider.ErrUnavailable, s.Code, s.Message)
}

func brand(c provider.Config) any {
	if n, err := strconv.Atoi(c.ID.BrandCode); err == nil {
		return n
	}
	return c.ID.BrandCode
}

func (p Provider) check(ctx context.Context, c provider.Config, r provider.Recipient) (string, error) {
	typ := r.Type
	if typ == "" {
		typ = "BIREYSEL"
	}
	res, err := p.call(ctx, c, "/v1/consent/show/json", map[string]any{"brandCode": brand(c), "recipient": r.Phone, "recipientType": typ, "type": "MESAJ"})
	if err != nil {
		return "", err
	}
	// No record answers 422 without a consent (docs/IYS.md §3.1).
	if res.Response.Status.Code == 422 && res.Response.Consent == nil {
		return provider.None, nil
	}
	if err := errOf(res.Response.Status); err != nil {
		return "", err
	}
	if res.Response.Consent == nil {
		return provider.None, nil
	}
	switch res.Response.Consent.Status {
	case provider.Onay, provider.Ret:
		return res.Response.Consent.Status, nil
	}
	return provider.None, nil
}

// Test implements provider.Provider: a check of a fixed number (200 or a
// no-record 422 both prove the credentials).
func (p Provider) Test(ctx context.Context, c provider.Config) error {
	_, err := p.check(ctx, c, provider.Recipient{Phone: "+905000000000", Type: "BIREYSEL"})
	return err
}

// Check implements provider.Provider, one request per recipient.
func (p Provider) Check(ctx context.Context, c provider.Config, rs []provider.Recipient) ([]provider.Status, error) {
	out := make([]provider.Status, 0, len(rs))
	for _, r := range rs {
		st, err := p.check(ctx, c, r)
		if err != nil {
			return out, err
		}
		out = append(out, provider.Status{Phone: r.Phone, Message: st})
	}
	return out, nil
}

// Report implements provider.Provider: consent create in 5,000-item
// batches. İleti Merkezi returns no reference per item; the batch is
// atomic, so a refusal fails every item of the batch.
func (p Provider) Report(ctx context.Context, c provider.Config, cs []provider.Change) ([]provider.Result, error) {
	out := make([]provider.Result, 0, len(cs))
	for _, ch := range provider.Chunks(len(cs), p.MaxBatch()) {
		part := cs[ch[0]:ch[1]]
		list := make([]map[string]any, len(part))
		for i, x := range part {
			list[i] = map[string]any{"recipient": x.Phone, "recipientType": x.Type, "type": "MESAJ", "status": x.Status,
				"source": x.Source, "consentDate": provider.ConsentDate(x.At)}
		}
		res, err := p.call(ctx, c, "/v1/consent/create/json", map[string]any{"brandCode": brand(c), "list": list})
		if err == nil {
			err = errOf(res.Response.Status)
		}
		if err != nil {
			return out, err
		}
		for _, x := range part {
			out = append(out, provider.Result{Phone: x.Phone, Ref: "iletimerkezi:accepted"})
		}
	}
	return out, nil
}
