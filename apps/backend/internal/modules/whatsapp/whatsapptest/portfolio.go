package whatsapptest

import (
	"net/http"
	"slices"

	"github.com/furkanmeclis/messora-app-go/internal/modules/whatsapp"
)

// portfolio is the business that owns the Tech Provider's app, with the
// system user token that works in it.
type portfolio struct {
	token, appID, businessID string
	owned, assigned, client  []whatsapp.BusinessAccount
	unlisted                 bool
	reach                    map[string]bool // wabas the token may use
}

// SetPortfolio scripts the business that owns appID and its system user
// token. The token reaches the accounts given to OwnAccount and
// AssignAccount and no other; other tokens are not limited.
func (s *Server) SetPortfolio(token, appID, businessID string) {
	s.mu.Lock()
	s.portfolio = portfolio{token: token, appID: appID, businessID: businessID, reach: map[string]bool{}}
	s.mu.Unlock()
}

// ReplacePortfolioToken gives the system user another token; the old one
// is refused from now on.
func (s *Server) ReplacePortfolioToken(token string) {
	s.mu.Lock()
	old := s.portfolio.token
	s.portfolio.token = token
	info := s.tokenInfo[old]
	s.tokenInfo[token] = info
	info.Invalid, info.Error = true, "Error validating access token"
	s.tokenInfo[old] = info
	s.mu.Unlock()
}

// OwnAccount adds a WABA the portfolio owns.
func (s *Server) OwnAccount(waba, name string) {
	s.mu.Lock()
	s.portfolio.owned = append(s.portfolio.owned, whatsapp.BusinessAccount{ID: waba, Name: name})
	s.portfolio.reach[waba] = true
	s.mu.Unlock()
}

// AssignAccount adds a WABA assigned to the system user.
func (s *Server) AssignAccount(waba, name string) {
	s.mu.Lock()
	s.portfolio.assigned = append(s.portfolio.assigned, whatsapp.BusinessAccount{ID: waba, Name: name})
	s.portfolio.reach[waba] = true
	s.mu.Unlock()
}

// ShareAccount adds a WABA another business shares with the portfolio.
func (s *Server) ShareAccount(waba, name string) {
	s.mu.Lock()
	s.portfolio.client = append(s.portfolio.client, whatsapp.BusinessAccount{ID: waba, Name: name})
	s.portfolio.reach[waba] = true
	s.mu.Unlock()
}

// HideBusiness makes me/businesses empty, as Meta answers some system
// users.
func (s *Server) HideBusiness() {
	s.mu.Lock()
	s.portfolio.unlisted = true
	s.mu.Unlock()
}

// ReachAccount lets the token use a WABA that no list names.
func (s *Server) ReachAccount(waba string) {
	s.mu.Lock()
	s.portfolio.reach[waba] = true
	s.mu.Unlock()
}

// portfolioRequest answers the requests about the portfolio and refuses its
// token elsewhere; false leaves the request to the others.
func (s *Server) portfolioRequest(w http.ResponseWriter, r *http.Request, id, edge, token string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	p := s.portfolio
	if p.token != "" && s.tokenInfo[token].Invalid {
		graphError(w, http.StatusUnauthorized, 190, "Error validating access token "+token)
		return true
	}
	if p.token == "" || token != p.token {
		return false
	}
	list := func(data []whatsapp.BusinessAccount) bool {
		// One item a page, so that a caller has to follow the cursor.
		i := 0
		if after := r.URL.Query().Get("after"); after != "" {
			i = slices.IndexFunc(data, func(a whatsapp.BusinessAccount) bool { return a.ID == after }) + 1
		}
		out := map[string]any{"data": data[i:min(i+1, len(data))]}
		if i+1 < len(data) {
			out["paging"] = map[string]any{"cursors": map[string]string{"after": data[i].ID}, "next": "https://graph.example/next"}
		}
		writeJSON(w, http.StatusOK, out)
		return true
	}
	switch {
	case id == "me" && edge == "assigned_whatsapp_business_accounts":
		return list(p.assigned)
	case id == "me" && edge == "businesses" && p.unlisted:
		return list(nil)
	case id == "me" && edge == "businesses":
		return list([]whatsapp.BusinessAccount{{ID: p.businessID, Name: "Portfolio"}})
	case id == p.businessID && edge == "owned_whatsapp_business_accounts":
		return list(p.owned)
	case id == p.businessID && edge == "client_whatsapp_business_accounts":
		return list(p.client)
	}
	waba := id
	for owner, numbers := range s.numbers {
		if slices.ContainsFunc(numbers, func(n whatsapp.PhoneNumber) bool { return n.ID == id }) {
			waba = owner
		}
	}
	if !p.reach[waba] {
		graphError(w, http.StatusBadRequest, 100, "Object with ID '"+id+"' does not exist or cannot be loaded due to missing permissions")
		return true
	}
	if id == waba && edge == "" && r.URL.Query().Get("fields") == "id,name" {
		a := whatsapp.BusinessAccount{ID: waba}
		for _, x := range slices.Concat(p.owned, p.assigned, p.client) {
			if x.ID == waba {
				a = x
			}
		}
		writeJSON(w, http.StatusOK, a)
		return true
	}
	return false
}
