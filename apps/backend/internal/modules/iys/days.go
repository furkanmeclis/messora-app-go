package iys

import (
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider"
)

// Holidays are Türkiye's public holidays (whole and half days, by date in
// Istanbul) that the report deadline skips. Religious holidays move every
// year: add the next year's before December (TestHolidaysCoverNextYear).
// The religious holidays of 2027 are the calculated dates; check them
// against the official calendar when it is published.
var Holidays = map[int][]string{
	2026: {
		"2026-01-01", "2026-03-19", "2026-03-20", "2026-03-21", "2026-03-22", "2026-04-23", "2026-05-01", "2026-05-19",
		"2026-05-26", "2026-05-27", "2026-05-28", "2026-05-29", "2026-05-30", "2026-07-15", "2026-08-30",
		"2026-10-28", "2026-10-29",
	},
	2027: {
		"2027-01-01", "2027-03-09", "2027-03-10", "2027-03-11", "2027-03-12", "2027-04-23", "2027-05-01", "2027-05-15",
		"2027-05-16", "2027-05-17", "2027-05-18", "2027-05-19", "2027-07-15", "2027-08-30", "2027-10-28", "2027-10-29",
	},
}

var holidaySet = func() map[string]bool {
	m := map[string]bool{}
	for _, days := range Holidays {
		for _, d := range days {
			m[d] = true
		}
	}
	return m
}()

func holidaysCover(year int) bool { return len(Holidays[year]) > 0 }

// businessDay: not a weekend or a holiday, in Istanbul.
func businessDay(t time.Time) bool {
	t = t.In(provider.Istanbul)
	if wd := t.Weekday(); wd == time.Saturday || wd == time.Sunday {
		return false
	}
	return !holidaySet[t.Format("2006-01-02")]
}

// BusinessDaysAfter is t moved n business days on (the days after t that
// are not weekends or holidays), keeping the time of day (Istanbul).
func BusinessDaysAfter(t time.Time, n int) time.Time {
	t = t.In(provider.Istanbul)
	for n > 0 {
		t = t.AddDate(0, 0, 1)
		if businessDay(t) {
			n--
		}
	}
	return t
}
