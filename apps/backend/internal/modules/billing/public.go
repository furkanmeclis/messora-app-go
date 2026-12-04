package billing

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/httpx"
)

// PublicCompanyCacheControl keeps the company details short-lived in HTTP
// caches: an edit in the platform admin shows on the website within minutes.
const PublicCompanyCacheControl = "public, max-age=60"

// PublicCompany is the part of the seller setting the website shows. It is
// an allowlist: every field is copied by name, so a field added to the
// seller (bank accounts, invoice note, e-mail …) stays private until it is
// listed here and in the spec.
func PublicCompany(s api.BillingSeller) api.PublicCompany {
	v := func(x *string) *string {
		if x == nil {
			return nil
		}
		if t := strings.Join(strings.Fields(*x), " "); t != "" {
			return &t
		}
		return nil
	}
	return api.PublicCompany{
		CompanyName: v(&s.CompanyName), MersisNo: v(s.MersisNo),
		TradeRegistryOffice: v(s.TradeRegistryOffice), TradeRegistryNumber: v(s.TradeRegistryNumber),
		TaxOffice: v(&s.TaxOffice), TaxNumber: publicTaxNumber(v(&s.TaxNumber)),
		Address: v(&s.Address), RegisteredCity: v(s.RegisteredCity), KepAddress: v(s.KepAddress),
		Phone: v(&s.Phone), DataControllerContact: v(s.DataControllerContact),
	}
}

// publicTaxNumber withholds a sole trader's tax number: it is the person's
// national identity number (11 digits; a company's tax number has 10).
func publicTaxNumber(n *string) *string {
	if n == nil {
		return nil
	}
	digits := 0
	for _, r := range *n {
		if r >= '0' && r <= '9' {
			digits++
		}
	}
	if digits == 11 {
		return nil
	}
	return n
}

// GetPublicCompany answers GET/HEAD /api/v1/company with an ETag and 304 on
// a match. The operation is anonymous (x-messora-public): internal/app
// serves it outside the guarded API, with CORS and the per-address limit,
// without a tenant.
func (h *Handler) GetPublicCompany(w http.ResponseWriter, r *http.Request) {
	seller, _, err := h.svc.settings(r.Context())
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	body, err := json.Marshal(api.PublicCompanyResponse{Data: PublicCompany(seller)})
	if err != nil {
		httpx.WriteError(w, r, err, h.log)
		return
	}
	sum := sha256.Sum256(body)
	hd := w.Header()
	hd.Set("Content-Type", "application/json; charset=utf-8")
	hd.Set("Cache-Control", PublicCompanyCacheControl)
	hd.Set("ETag", `"`+hex.EncodeToString(sum[:12])+`"`)
	http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(append(body, '\n')))
}
