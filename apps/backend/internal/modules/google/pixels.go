package google

import (
	"regexp"
	"slices"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/platform/googleapi"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// ── Pixel templates ────────────────────────────────────────────────────────
//
// Google's own pixels use Tag Manager's built-in tags, the others the
// network's published base code as a custom HTML tag. Every id is checked
// against a strict pattern before it is put into code. The website sets
// Consent Mode defaults to "denied": Google's tags respect it themselves,
// the custom HTML tags carry an additional consent check, so they fire only
// after the visitor accepted marketing cookies.

var (
	adsRe       = regexp.MustCompile(`^(?:AW-)?([0-9]{6,15})$`)
	labelRe     = regexp.MustCompile(`^[A-Za-z0-9_-]{5,60}$`)
	valueRe     = regexp.MustCompile(`^[0-9]{1,9}(\.[0-9]{1,2})?$`)
	metaRe      = regexp.MustCompile(`^[0-9]{8,20}$`)
	linkedinRe  = regexp.MustCompile(`^[0-9]{3,12}$`)
	tiktokRe    = regexp.MustCompile(`^[A-Z0-9]{10,30}$`)
	eventRe     = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9_.:-]{0,99}$`)
	pixelNameRe = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9]{1,49}$`)
)

// pixel is a tag ready to be created.
type pixel struct {
	tag   googleapi.Tag
	id    string
	event string // the dataLayer event it fires on; "" every page
}

// same reports whether a tag of the workspace already does what the pixel
// would do: the same type and content on the same trigger. trigger is the
// existing trigger of the pixel's event ("": none yet).
func (p pixel) same(t googleapi.Tag, trigger string) bool {
	if t.Type != p.tag.Type {
		return false
	}
	if p.event != "" {
		if trigger == "" || !slices.Contains(t.FiringTriggerID, trigger) {
			return false
		}
	} else if p.tag.Type == "html" && !slices.Contains(t.FiringTriggerID, triggerAllPages) {
		return false
	}
	for _, want := range p.tag.Parameter {
		if want.Key != "html" && want.Key != "tagId" && want.Key != "conversionLabel" {
			continue
		}
		for _, have := range t.Parameter {
			if have.Key == want.Key && (have.Value == want.Value || (want.Key == "html" && p.event == "" && strings.Contains(have.Value, p.id))) {
				return true
			}
		}
	}
	return false
}

func text(key, v string) googleapi.Parameter {
	return googleapi.Parameter{Type: "template", Key: key, Value: v}
}
func flag(key, v string) googleapi.Parameter {
	return googleapi.Parameter{Type: "boolean", Key: key, Value: v}
}

// marketingConsent makes a tag wait for the visitor's consent.
func marketingConsent() *googleapi.ConsentSetting {
	return &googleapi.ConsentSetting{ConsentStatus: "needed", ConsentType: &googleapi.Parameter{Type: "list", List: []googleapi.Parameter{
		{Type: "template", Value: "ad_storage"}, {Type: "template", Value: "ad_user_data"}, {Type: "template", Value: "ad_personalization"}}}}
}

func htmlTag(code string) googleapi.Tag {
	return googleapi.Tag{Type: "html", Parameter: []googleapi.Parameter{text("html", code), flag("supportDocumentWrite", "false")}, ConsentSettings: marketingConsent()}
}

const (
	metaBase = `<script>
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
window._msrPixels=window._msrPixels||{};
if(!window._msrPixels['meta:ID']){window._msrPixels['meta:ID']=1;fbq('init','ID');}
fbq('trackSingle','ID','EVENT');
</script>`

	linkedinBase = `<script>
window._linkedin_data_partner_ids=window._linkedin_data_partner_ids||[];
if(window._linkedin_data_partner_ids.indexOf('ID')<0)window._linkedin_data_partner_ids.push('ID');
(function(l){if(!l){window.lintrk=function(a,b){window.lintrk.q.push([a,b])};window.lintrk.q=[]}
if(window._msrLinkedin)return;window._msrLinkedin=1;
var s=document.getElementsByTagName('script')[0];var b=document.createElement('script');
b.type='text/javascript';b.async=true;b.src='https://snap.licdn.com/li.lms-analytics/insight.min.js';
s.parentNode.insertBefore(b,s);})(window.lintrk);
TRACK</script>`

	tiktokBase = `<script>
!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];if(!ttq.load){ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"];
ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};
for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);
ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};
ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=r;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};
var o=d.createElement("script");o.type="text/javascript";o.async=!0;o.src=r+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};}
w._msrPixels=w._msrPixels||{};if(!w._msrPixels['tiktok:ID']){w._msrPixels['tiktok:ID']=1;ttq.load('ID');}
TRACK
}(window,document,'ttq');
</script>`
)

func fill(code string, pairs ...string) string { return strings.NewReplacer(pairs...).Replace(code) }

// buildPixel checks the request and builds its tag.
func buildPixel(req api.CreatePlatformGoogleTagRequest) (pixel, error) {
	clean := func(v *string) string { return strings.TrimSpace(deref(v)) }
	p := pixel{id: strings.TrimSpace(req.PixelId), event: clean(req.EventName)}
	network := clean(req.PixelEvent)
	if p.event != "" && !eventRe.MatchString(p.event) {
		return p, apperr.Validation("event_name", "Use the event's name in the dataLayer, e.g. generate_lead.")
	}
	if network != "" && p.event == "" {
		return p, apperr.Validation("pixel_event", "Choose the website event that sends it first.")
	}
	if req.Template != api.GoogleAds && (clean(req.ConversionLabel) != "" || clean(req.ConversionValue) != "" || clean(req.ConversionCurrency) != "") {
		return p, apperr.Validation("conversion_label", "Conversion details are for Google Ads only.")
	}
	var title string
	switch req.Template {
	case api.Ga4:
		p.id = strings.ToUpper(p.id)
		if !measurementRe.MatchString(p.id) {
			return p, apperr.Validation("pixel_id", "A measurement id looks like G-ABC1234567.")
		}
		if p.event != "" || network != "" {
			return p, apperr.Validation("event_name", "The Google tag runs on every page.")
		}
		title = "GA4"
		p.tag = googleapi.Tag{Type: "googtag", Parameter: []googleapi.Parameter{text("tagId", p.id)}, FiringTriggerID: []string{triggerInitialization}}
	case api.GoogleAds:
		m := adsRe.FindStringSubmatch(strings.ToUpper(p.id))
		if m == nil {
			return p, apperr.Validation("pixel_id", "A conversion id looks like AW-123456789.")
		}
		p.id = "AW-" + m[1]
		label, amount, currency := clean(req.ConversionLabel), clean(req.ConversionValue), clean(req.ConversionCurrency)
		switch {
		case !labelRe.MatchString(label):
			return p, apperr.Validation("conversion_label", "Enter the conversion's label from Google Ads.")
		case p.event == "":
			return p, apperr.Validation("event_name", "Choose the website event that counts as the conversion.")
		case network != "":
			return p, apperr.Validation("pixel_event", "Google Ads needs no event of its own.")
		case amount != "" && !valueRe.MatchString(amount):
			return p, apperr.Validation("conversion_value", "Use a number such as 100 or 49.90.")
		case amount != "" && currency == "":
			return p, apperr.Validation("conversion_currency", "Choose the value's currency.")
		}
		title = "Google Ads conversion"
		p.tag = googleapi.Tag{Type: "awct", Parameter: []googleapi.Parameter{text("conversionId", m[1]), text("conversionLabel", label),
			flag("enableConversionLinker", "true"), text("conversionCookiePrefix", "_gcl")}}
		if amount != "" {
			p.tag.Parameter = append(p.tag.Parameter, text("conversionValue", amount), text("currencyCode", currency))
		}
	case api.MetaPixel:
		if !metaRe.MatchString(p.id) {
			return p, apperr.Validation("pixel_id", "A Meta pixel id is a number of about 15 digits.")
		}
		if network == "" {
			network = "PageView"
			if p.event != "" {
				network = "Lead"
			}
		}
		if !pixelNameRe.MatchString(network) {
			return p, apperr.Validation("pixel_event", "Use one of Meta's event names, e.g. Lead or CompleteRegistration.")
		}
		title = "Meta Pixel"
		p.tag = htmlTag(fill(metaBase, "ID", p.id, "EVENT", network))
	case api.Linkedin:
		if !linkedinRe.MatchString(p.id) {
			return p, apperr.Validation("pixel_id", "A LinkedIn partner id is a number.")
		}
		track := ""
		if p.event != "" {
			if !linkedinRe.MatchString(network) {
				return p, apperr.Validation("pixel_event", "Enter the number of the LinkedIn conversion.")
			}
			track = "window.lintrk('track',{conversion_id:" + network + "});\n"
		}
		title = "LinkedIn Insight"
		p.tag = htmlTag(fill(linkedinBase, "ID", p.id, "TRACK", track))
	case api.Tiktok:
		p.id = strings.ToUpper(p.id)
		if !tiktokRe.MatchString(p.id) {
			return p, apperr.Validation("pixel_id", "A TikTok pixel id has capital letters and digits, e.g. C9ABC123DEF456GHI789.")
		}
		track := "ttq.page();"
		if p.event != "" {
			if network == "" {
				network = "SubmitForm"
			}
			if !pixelNameRe.MatchString(network) {
				return p, apperr.Validation("pixel_event", "Use one of TikTok's event names, e.g. SubmitForm or CompleteRegistration.")
			}
			track = "ttq.instance('" + p.id + "').track('" + network + "');"
		}
		title = "TikTok Pixel"
		p.tag = htmlTag(fill(tiktokBase, "ID", p.id, "TRACK", track))
	default:
		return p, apperr.Validation("template", "Unknown template.")
	}
	if p.event == "" && len(p.tag.FiringTriggerID) == 0 {
		p.tag.FiringTriggerID = []string{triggerAllPages}
	}
	p.tag.TagFiringOption = "oncePerEvent"
	p.tag.Notes = "Added from the Messora admin panel."
	p.tag.Name = clean(req.Name)
	if p.tag.Name == "" {
		p.tag.Name = title + " - " + p.id
		if p.event != "" {
			p.tag.Name += " - " + p.event
		}
	}
	return p, nil
}
