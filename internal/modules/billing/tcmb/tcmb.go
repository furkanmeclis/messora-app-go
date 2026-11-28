// Package tcmb reads the Central Bank of the Republic of Türkiye's daily
// indicative exchange rates (https://www.tcmb.gov.tr/kurlar/today.xml).
//
// The bulletin is published on business days (around 15:30 Istanbul time);
// on weekends and public holidays today.xml keeps serving the last
// business day's bulletin, so a bulletin is identified by its own date
// (the Tarih attribute, DD.MM.YYYY; Date is the same day as MM/DD/YYYY),
// never by the day it was fetched. Values have a dot as the decimal
// separator; empty values are empty elements; a rate is per Unit (100 for
// JPY).
package tcmb

import (
	"context"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"strings"
	"time"
)

// TodayURL is the current bulletin.
const TodayURL = "https://www.tcmb.gov.tr/kurlar/today.xml"

// Rate is one currency of a bulletin. Values are decimal strings per one
// unit of the currency ("" when TCMB gives none).
type Rate struct {
	Code            string
	Unit            int64
	ForexBuying     string
	ForexSelling    string
	BanknoteBuying  string
	BanknoteSelling string
}

// Bulletin is a day's rates.
type Bulletin struct {
	// Day is the bulletin's date (midnight UTC of the Istanbul date).
	Day    time.Time
	Number string
	Rates  map[string]Rate
}

type xmlBulletin struct {
	Tarih      string `xml:"Tarih,attr"`
	Date       string `xml:"Date,attr"`
	BultenNo   string `xml:"Bulten_No,attr"`
	Currencies []struct {
		Code            string `xml:"CurrencyCode,attr"`
		Kod             string `xml:"Kod,attr"`
		Unit            string `xml:"Unit"`
		ForexBuying     string `xml:"ForexBuying"`
		ForexSelling    string `xml:"ForexSelling"`
		BanknoteBuying  string `xml:"BanknoteBuying"`
		BanknoteSelling string `xml:"BanknoteSelling"`
	} `xml:"Currency"`
}

// ErrBulletin is an unreadable bulletin.
var ErrBulletin = errors.New("tcmb: not a rates bulletin")

// perUnit divides a value by the unit and renders it with up to six
// decimals ("" stays "").
func perUnit(v string, unit int64) (string, error) {
	v = strings.TrimSpace(v)
	if v == "" {
		return "", nil
	}
	r, ok := new(big.Rat).SetString(v)
	if !ok || r.Sign() <= 0 {
		return "", fmt.Errorf("%w: value %q", ErrBulletin, v)
	}
	if unit > 1 {
		r.Quo(r, big.NewRat(unit, 1))
	}
	s := r.FloatString(6)
	s = strings.TrimRight(strings.TrimRight(s, "0"), ".")
	return s, nil
}

// Parse reads a bulletin.
func Parse(r io.Reader) (Bulletin, error) {
	var x xmlBulletin
	dec := xml.NewDecoder(io.LimitReader(r, 2<<20))
	// Older bulletins declare ISO-8859-9; only ASCII digits are read, so
	// any declared charset is read as is.
	dec.CharsetReader = func(_ string, in io.Reader) (io.Reader, error) { return in, nil }
	if err := dec.Decode(&x); err != nil {
		return Bulletin{}, fmt.Errorf("%w: %v", ErrBulletin, err)
	}
	day, err := time.Parse("02.01.2006", strings.TrimSpace(x.Tarih))
	if err != nil {
		if day, err = time.Parse("01/02/2006", strings.TrimSpace(x.Date)); err != nil {
			return Bulletin{}, fmt.Errorf("%w: no date", ErrBulletin)
		}
	}
	b := Bulletin{Day: day.UTC(), Number: strings.TrimSpace(x.BultenNo), Rates: map[string]Rate{}}
	for _, c := range x.Currencies {
		code := strings.ToUpper(strings.TrimSpace(c.Code))
		if code == "" {
			code = strings.ToUpper(strings.TrimSpace(c.Kod))
		}
		if len(code) != 3 {
			continue
		}
		unit := int64(1)
		if u := strings.TrimSpace(c.Unit); u != "" {
			if _, err := fmt.Sscan(u, &unit); err != nil || unit <= 0 {
				return Bulletin{}, fmt.Errorf("%w: unit of %s", ErrBulletin, code)
			}
		}
		rt := Rate{Code: code, Unit: unit}
		for _, f := range []struct {
			dst *string
			v   string
		}{{&rt.ForexBuying, c.ForexBuying}, {&rt.ForexSelling, c.ForexSelling}, {&rt.BanknoteBuying, c.BanknoteBuying}, {&rt.BanknoteSelling, c.BanknoteSelling}} {
			if *f.dst, err = perUnit(f.v, unit); err != nil {
				return Bulletin{}, err
			}
		}
		b.Rates[code] = rt
	}
	if len(b.Rates) == 0 {
		return Bulletin{}, fmt.Errorf("%w: no currencies", ErrBulletin)
	}
	return b, nil
}

// Fetch downloads and parses the bulletin at url (TodayURL).
func Fetch(ctx context.Context, c *http.Client, url string) (Bulletin, error) {
	if c == nil {
		c = &http.Client{Timeout: 20 * time.Second}
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return Bulletin{}, err
	}
	req.Header.Set("Accept", "application/xml, text/xml")
	res, err := c.Do(req)
	if err != nil {
		return Bulletin{}, fmt.Errorf("tcmb: %w", err)
	}
	defer func() { _ = res.Body.Close() }()
	if res.StatusCode != http.StatusOK {
		return Bulletin{}, fmt.Errorf("tcmb: HTTP %d", res.StatusCode)
	}
	return Parse(res.Body)
}
