package identity

import (
	"net/url"
	"regexp"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/channel"
	"github.com/furkanmeclis/messora-app-go/internal/shared/conversionswitch"
)

// Sign-up attribution: the first and last marketing
// touch the website or the sign-up page saw, stored on the new workspace
// (tenant_attribution, read by the platform admin panel only).

// cleanAttr trims v, drops control characters and cuts it to n runes; ""
// becomes nil.
func cleanAttr(v *string, n int) *string {
	if v == nil {
		return nil
	}
	s := strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return -1
		}
		return r
	}, *v)
	s = strings.TrimSpace(s)
	if r := []rune(s); len(r) > n {
		s = strings.TrimSpace(string(r[:n]))
	}
	if s == "" {
		return nil
	}
	return &s
}

// cleanReferrer keeps the host name of a referrer (a URL or a bare host).
func cleanReferrer(v *string) *string {
	s := cleanAttr(v, 300)
	if s == nil {
		return nil
	}
	host := *s
	if strings.Contains(host, "://") {
		u, err := url.Parse(host)
		if err != nil || u.Hostname() == "" {
			return nil
		}
		host = u.Hostname()
	}
	host = strings.ToLower(strings.TrimSuffix(host, "."))
	return cleanAttr(&host, 100)
}

// cleanLanding keeps the path of a landing page (no query or fragment).
func cleanLanding(v *string) *string {
	s := cleanAttr(v, 500)
	if s == nil {
		return nil
	}
	p := *s
	if i := strings.IndexAny(p, "?#"); i >= 0 {
		p = p[:i]
	}
	return cleanAttr(&p, 200)
}

// cleanAt accepts a touch time within the past year (and not in the future).
func cleanAt(at *time.Time, now time.Time) *time.Time {
	if at == nil || at.After(now.Add(time.Hour)) || at.Before(now.AddDate(-1, 0, 0)) {
		return nil
	}
	t := at.UTC()
	return &t
}

type cleanTouch struct {
	source, medium, campaign, term, content *string
	gclid, gbraid, wbraid, fbclid           *string
	landing, referrer                       *string
	at                                      *time.Time
}

func touchOf(t *api.AttributionTouch, now time.Time) cleanTouch {
	if t == nil {
		return cleanTouch{}
	}
	return cleanTouch{
		source: cleanAttr(t.Source, 100), medium: cleanAttr(t.Medium, 100), campaign: cleanAttr(t.Campaign, 100),
		term: cleanAttr(t.Term, 100), content: cleanAttr(t.Content, 100),
		gclid: cleanAttr(t.Gclid, 200), gbraid: cleanAttr(t.Gbraid, 200), wbraid: cleanAttr(t.Wbraid, 200), fbclid: cleanAttr(t.Fbclid, 200),
		landing: cleanLanding(t.LandingPage), referrer: cleanReferrer(t.Referrer), at: cleanAt(t.At, now),
	}
}

// withoutClickIDs is the touch without ad click ids: they need marketing
// consent, which the website hands over and an ad that leads straight to the
// sign-up page cannot. The network's name, which tells nothing about the
// person, stays.
func (c cleanTouch) withoutClickIDs() cleanTouch {
	network := func(source, medium string) {
		if c.source == nil {
			c.source = &source
			if c.medium == nil {
				c.medium = &medium
			}
		}
	}
	switch {
	case c.gclid != nil || c.gbraid != nil || c.wbraid != nil:
		network(channel.Google, channel.GoogleAds)
	case c.fbclid != nil:
		network(channel.Facebook, channel.FacebookAds)
	}
	c.gclid, c.gbraid, c.wbraid, c.fbclid = nil, nil, nil, nil
	return c
}

// The ids Google's tag gives: "1234567890.1764700000" and the session's
// start. Anything else is not stored.
var (
	gaClientID  = regexp.MustCompile(`^[0-9]{1,20}\.[0-9]{1,20}$`)
	gaSessionID = regexp.MustCompile(`^[0-9]{1,20}$`)
)

func matching(v *string, re *regexp.Regexp) *string {
	if v == nil || !re.MatchString(*v) {
		return nil
	}
	return v
}

func (c cleanTouch) empty() bool {
	return c == cleanTouch{}
}

// attributionParams is the tenant_attribution row of a sign-up. Without a
// first touch the last one is the first too (one visit, or the sign-up page
// reached straight from an ad). The platform admin's switches decide whether
// ad click ids and Analytics ids are kept at all; the visitor's consent is
// recorded either way.
func attributionParams(tenantID uuid.UUID, a *api.SignupAttribution, now time.Time, on conversionswitch.Switches) db.InsertTenantAttributionParams {
	var (
		ft, lt          cleanTouch
		consent         bool
		client, session *string
	)
	if a != nil {
		ft, lt = touchOf(a.FirstTouch, now), touchOf(a.LastTouch, now)
		consent = a.MarketingConsent != nil && *a.MarketingConsent
		if on.SignupEvents {
			if client = matching(a.GaClientId, gaClientID); client != nil {
				session = matching(a.GaSessionId, gaSessionID)
			}
		}
	}
	if !consent || !on.AdsConversions {
		ft, lt = ft.withoutClickIDs(), lt.withoutClickIDs()
	}
	if ft.empty() {
		ft = lt
	}
	if lt.empty() {
		lt = ft
	}
	return db.InsertTenantAttributionParams{
		TenantID: tenantID, SignupAt: now, MarketingConsent: consent, GaClientID: client, GaSessionID: session,
		FtSource: ft.source, FtMedium: ft.medium, FtCampaign: ft.campaign, FtTerm: ft.term, FtContent: ft.content,
		FtGclid: ft.gclid, FtGbraid: ft.gbraid, FtWbraid: ft.wbraid, FtFbclid: ft.fbclid,
		FtLandingPage: ft.landing, FtReferrer: ft.referrer, FtAt: ft.at,
		LtSource: lt.source, LtMedium: lt.medium, LtCampaign: lt.campaign, LtTerm: lt.term, LtContent: lt.content,
		LtGclid: lt.gclid, LtGbraid: lt.gbraid, LtWbraid: lt.wbraid, LtFbclid: lt.fbclid,
		LtLandingPage: lt.landing, LtReferrer: lt.referrer, LtAt: lt.at,
	}
}
