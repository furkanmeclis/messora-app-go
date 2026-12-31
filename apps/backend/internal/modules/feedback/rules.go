package feedback

import (
	"slices"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// When a person is asked, and about what.
const (
	// quietStart: a new account is not asked at first.
	quietStart = 7 * 24 * time.Hour
	// laterWait is how long "Later" waits at least.
	laterWait = 3 * 24 * time.Hour
	// usagePeriod is what "lately" means in the periodic form.
	usagePeriod = 30
	// oftenDays: a module used on that many days of the period is one the
	// person uses.
	oftenDays = 3
	// knownDays: with openings on fewer days, or for a shorter time, not
	// counted does not mean not used (an older app does not count).
	knownDays, knownFor = 5, 14
	// askedAgain is how long an answered module is left alone.
	askedAgain = 90 * 24 * time.Hour
	// KeepUsage is how many days of usage are kept.
	KeepUsage = 90
)

// Frequencies.
const (
	daily   = "daily"
	weekly  = "weekly"
	monthly = "monthly"
	never   = "never"
)

// interval is the days between two invitations.
func interval(frequency string) int {
	switch frequency {
	case daily:
		return 1
	case weekly:
		return 7
	}
	return 30
}

// day is t's calendar day in loc, at midnight UTC (days can be compared and
// counted without a change of clocks in between).
func day(t time.Time, loc *time.Location) time.Time {
	y, m, d := t.In(loc).Date()
	return time.Date(y, m, d, 0, 0, 0, 0, time.UTC)
}

// zone is the person's time zone (UTC when unknown).
func zone(name string) *time.Location {
	if loc, err := time.LoadLocation(name); err == nil {
		return loc
	}
	return time.UTC
}

// due reports whether the person may be invited now. Days are the person's
// own: one invitation a day at most, on every device together.
func due(p db.FeedbackPreference, created, now time.Time, loc *time.Location) bool {
	if p.Frequency == never || now.Before(created.Add(quietStart)) {
		return false
	}
	today := day(now, loc)
	if p.LastInvitedAt != nil && !day(*p.LastInvitedAt, loc).Before(today) {
		return false
	}
	if p.SnoozedUntil != nil {
		return !now.Before(*p.SnoozedUntil)
	}
	var last *time.Time
	for _, t := range []*time.Time{p.LastInvitedAt, p.LastAnsweredAt} {
		if t != nil && (last == nil || t.After(*last)) {
			last = t
		}
	}
	return last == nil || !today.Before(day(*last, loc).AddDate(0, 0, interval(p.Frequency)))
}

// used is how a member used a module in the period.
type used struct {
	module string
	days   int64
}

// usage is what is known of a member's use in the period, most used first.
type usage struct {
	modules []used
	// known: enough was counted to say what was not used.
	known bool
}

func (u usage) of(key string) int64 {
	for _, m := range u.modules {
		if m.module == key {
			return m.days
		}
	}
	return 0
}

// favourite is the module of open the member uses most and was not asked
// about lately ("" when there is none).
func favourite(open []module, u usage, asked []string) string {
	for _, m := range u.modules {
		if m.days >= oftenDays && !slices.Contains(asked, m.module) && slices.ContainsFunc(open, func(o module) bool { return o.key == m.module }) {
			return m.module
		}
	}
	return ""
}

// periodic picks the modules of the periodic form: one the member uses, and
// one they may open but did not; two used ones when there is no such module.
func periodic(open []module, u usage, asked []string) (usedKeys []string, unusedKey string) {
	first := favourite(open, u, asked)
	if first != "" {
		usedKeys = append(usedKeys, first)
	}
	if u.known {
		for _, m := range open {
			if m.counted && u.of(m.key) == 0 && !slices.Contains(asked, m.key) {
				return usedKeys, m.key
			}
		}
	}
	if first != "" {
		if second := favourite(open, u, append(slices.Clone(asked), first)); second != "" {
			usedKeys = append(usedKeys, second)
		}
	}
	return usedKeys, ""
}

// rotation is the forms in the order they are tried: the one after the last
// asked first.
func rotation(last *string) []string {
	order := []string{setModule, setPeriodic, setGeneral, setListing}
	if last == nil {
		return order
	}
	i := slices.Index(order, *last) + 1
	return append(slices.Clone(order[i:]), order[:i]...)
}
