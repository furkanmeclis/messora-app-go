package pricewatch

import (
	"crypto/sha256"
	"encoding/hex"
	"strings"

	"github.com/furkanmeclis/messora-app-go/internal/modules/alerts"
)

var names = map[Source]string{Meta: "Meta", OpenAI: "OpenAI", Anthropic: "Anthropic", Gemini: "Gemini"}

func panel(src Source) string {
	if src == Meta {
		return "/meta-rates"
	}
	return "/ai-prices"
}

// digest names a set of differences.
func digest(found []string) string {
	if len(found) == 0 {
		return ""
	}
	sum := sha256.Sum256([]byte(strings.Join(found, "\n")))
	return hex.EncodeToString(sum[:8])
}

func failureAlert(src Source, url string, st state) alerts.Alert {
	last, lastTR := "never", "hiç"
	if st.LastReadAt != nil {
		last = st.LastReadAt.Format("2006-01-02 15:04 UTC")
		lastTR = last
	}
	return alerts.Alert{Kind: alerts.PriceCheck, Key: "price_check:" + string(src), PanelPath: panel(src),
		Title: "Price check of " + names[src] + " fails", TitleTR: names[src] + " fiyat kontrolü başarısız",
		Fields: []alerts.Field{
			{Label: "Error", LabelTR: "Hata", Value: st.Error, Mono: true},
			{Label: "Last read", LabelTR: "Son okuma", Value: last, ValueTR: lastTR},
			{Label: "Prices", LabelTR: "Fiyatlar", Value: "Unchanged. Check them by hand.", ValueTR: "Değişmedi. Elle kontrol edin."},
			{Label: "Page", LabelTR: "Kaynak", Value: url, Mono: true},
		}}
}

func recoveredAlert(src Source, st state) alerts.Alert {
	a := alerts.Alert{Kind: alerts.PriceCheck, Key: "price_check:" + string(src) + ":ok", Recovered: true, PanelPath: panel(src),
		Title: "Price check of " + names[src] + " works again", TitleTR: names[src] + " fiyat kontrolü yeniden çalışıyor"}
	if st.FailingAt != nil {
		a.Since = *st.FailingAt
	}
	return a
}

func changeAlert(src Source, url string, found []string) alerts.Alert {
	a := alerts.Alert{Kind: alerts.PriceCheck, Key: "price_check:" + string(src) + ":" + digest(found), PanelPath: panel(src),
		Title: names[src] + " changed its AI prices", TitleTR: names[src] + " yapay zeka fiyatlarını değiştirdi"}
	what := alerts.Field{Label: "Models (input / output, $ per 1M)", LabelTR: "Modeller (giriş / çıkış, 1M için $)"}
	todo := alerts.Field{Label: "Next step", LabelTR: "Yapılacak", Value: "Review and apply the new prices.", ValueTR: "Yeni fiyatları inceleyip uygulayın."}
	if src == Meta {
		a.Title, a.TitleTR = "Meta published a rate card that is not imported", "Meta’nın yayımladığı fiyat kartı içe aktarılmadı"
		what.Label, what.LabelTR = "Valid from", "Geçerlilik başlangıcı"
		todo.Value, todo.ValueTR = "Import the card as CSV.", "Kartı CSV olarak içe aktarın."
	}
	if len(found) > 12 {
		found = append(found[:12:12], "…")
	}
	what.Value = strings.Join(found, ", ")
	a.Fields = []alerts.Field{what, todo, {Label: "Page", LabelTR: "Kaynak", Value: url, Mono: true}}
	return a
}
