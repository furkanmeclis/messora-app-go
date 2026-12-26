package whatsapp

import (
	"context"
	"errors"
	"net/http"
	"net/url"
)

// BusinessAccount is a WhatsApp Business Account as Meta lists it.
type BusinessAccount struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// listAll reads every page of an edge whose items have an id and a name.
func (c *Client) listAll(ctx context.Context, path, token string) ([]BusinessAccount, error) {
	q := url.Values{"fields": {"id,name"}, "limit": {"100"}}
	var all []BusinessAccount
	for page := 0; page < 20; page++ {
		var out struct {
			Data   []BusinessAccount `json:"data"`
			Paging struct {
				Cursors struct {
					After string `json:"after"`
				} `json:"cursors"`
				Next string `json:"next"`
			} `json:"paging"`
		}
		if _, err := c.do(ctx, http.MethodGet, c.endpoint(path, q), token, nil, "", &out); err != nil {
			return all, err
		}
		all = append(all, out.Data...)
		if out.Paging.Next == "" || out.Paging.Cursors.After == "" {
			return all, nil
		}
		q.Set("after", out.Paging.Cursors.After)
	}
	return all, errors.New("whatsapp: too many pages")
}

// OwnedAccounts lists the WhatsApp Business Accounts of a business
// portfolio.
func (c *Client) OwnedAccounts(ctx context.Context, businessID, token string) ([]BusinessAccount, error) {
	return c.listAll(ctx, url.PathEscape(businessID)+"/owned_whatsapp_business_accounts", token)
}

// AssignedAccounts lists the WhatsApp Business Accounts assigned to the
// (system) user of token.
func (c *Client) AssignedAccounts(ctx context.Context, token string) ([]BusinessAccount, error) {
	return c.listAll(ctx, "me/assigned_whatsapp_business_accounts", token)
}

// Businesses lists the ids of the portfolios the user of token belongs to.
func (c *Client) Businesses(ctx context.Context, token string) ([]string, error) {
	list, err := c.listAll(ctx, "me/businesses", token)
	ids := make([]string, len(list))
	for i, b := range list {
		ids[i] = b.ID
	}
	return ids, err
}

// AppOwnerBusiness is the id of the portfolio that owns a Meta app (""
// when Meta names none).
func (c *Client) AppOwnerBusiness(ctx context.Context, appID, token string) (string, error) {
	var out struct {
		Owner BusinessAccount `json:"owner_business"`
	}
	_, err := c.do(ctx, http.MethodGet, c.endpoint(url.PathEscape(appID), url.Values{"fields": {"owner_business"}}), token, nil, "", &out)
	return out.Owner.ID, err
}

// GetBusinessAccount reads one WhatsApp Business Account.
func (c *Client) GetBusinessAccount(ctx context.Context, wabaID, token string) (BusinessAccount, error) {
	var out BusinessAccount
	_, err := c.do(ctx, http.MethodGet, c.endpoint(url.PathEscape(wabaID), url.Values{"fields": {"id,name"}}), token, nil, "", &out)
	return out, err
}
