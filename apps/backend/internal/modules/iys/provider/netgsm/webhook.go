package netgsm

import (
	"bytes"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider"
)

// ErrBadToken means the webhook address's token is not the company's.
var ErrBadToken = errors.New("netgsm webhook: bad token")

type change struct {
	Recipient     string `json:"recipient"`
	Type          string `json:"type"`
	Status        string `json:"status"`
	RecipientType string `json:"recipientType"`
}

// ParseConsentChange reads NetGSM's consent-change callback. NetGSM
// documents no signature (docs/IYS.md §3.2), so the address carries the
// company's random token: got (from the path) must equal want. The body is
// one change or a list, in the shape of an address search answer.
func ParseConsentChange(r *http.Request, want, got string) ([]provider.Status, error) {
	if want == "" || subtle.ConstantTimeCompare([]byte(want), []byte(got)) != 1 {
		return nil, ErrBadToken
	}
	raw, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		return nil, err
	}
	raw = bytes.TrimSpace(raw)
	var list []change
	if len(raw) > 0 && raw[0] == '[' {
		err = json.Unmarshal(raw, &list)
	} else {
		var one change
		err = json.Unmarshal(raw, &one)
		list = []change{one}
	}
	if err != nil {
		return nil, err
	}
	out := make([]provider.Status, 0, len(list))
	for _, c := range list {
		if c.Recipient == "" || (c.Status != provider.Onay && c.Status != provider.Ret) {
			continue
		}
		s := provider.Status{Phone: c.Recipient}
		switch c.Type {
		case "MESAJ":
			s.Message = c.Status
		case "ARAMA":
			s.Call = c.Status
		default:
			continue
		}
		out = append(out, s)
	}
	return out, nil
}
