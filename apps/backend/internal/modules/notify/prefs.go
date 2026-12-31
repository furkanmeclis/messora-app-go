package notify

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// Digest is how a person's notification e-mails are sent.
type Digest string

// Digest frequencies.
const (
	Immediate Digest = "immediate"
	Hourly    Digest = "hourly"
	Daily     Digest = "daily"
)

// Valid reports whether d is a known frequency.
func (d Digest) Valid() bool { return d == Immediate || d == Hourly || d == Daily }

// Overrides maps a kind to the channels a person or workspace set; a
// missing channel takes the next level (person → workspace → catalogue).
type Overrides map[Kind]map[Channel]bool

// ParseOverrides reads the JSON of the preference tables, ignoring kinds
// and channels the catalogue does not know.
func ParseOverrides(raw []byte) Overrides {
	out := Overrides{}
	if len(raw) == 0 {
		return out
	}
	var m map[string]map[string]bool
	if json.Unmarshal(raw, &m) != nil {
		return out
	}
	for k, chs := range m {
		if _, ok := byKind[Kind(k)]; !ok {
			continue
		}
		for c, on := range chs {
			ch := Channel(c)
			if ch != InApp && ch != Push && ch != MobilePush && ch != Email {
				continue
			}
			if out[Kind(k)] == nil {
				out[Kind(k)] = map[Channel]bool{}
			}
			out[Kind(k)][ch] = on
		}
	}
	return out
}

// JSON encodes o for the preference tables.
func (o Overrides) JSON() []byte {
	if o == nil {
		return []byte("{}")
	}
	b, _ := json.Marshal(o)
	return b
}

// QuietHours is a daily window (minutes after midnight in the person's
// time zone) without push or immediate e-mail. Start after End wraps
// midnight (22:00–08:00).
type QuietHours struct {
	Enabled    bool
	Start, End int
}

// Contains reports whether t (in loc) falls inside the window.
func (q QuietHours) Contains(t time.Time, loc *time.Location) bool {
	if !q.Enabled || q.Start == q.End {
		return false
	}
	if loc == nil {
		loc = time.UTC
	}
	lt := t.In(loc)
	m := lt.Hour()*60 + lt.Minute()
	if q.Start < q.End {
		return m >= q.Start && m < q.End
	}
	return m >= q.Start || m < q.End
}

// Ends returns the first moment at or after t (in loc) outside the window.
func (q QuietHours) Ends(t time.Time, loc *time.Location) time.Time {
	if !q.Contains(t, loc) {
		return t
	}
	if loc == nil {
		loc = time.UTC
	}
	lt := t.In(loc)
	end := time.Date(lt.Year(), lt.Month(), lt.Day(), q.End/60, q.End%60, 0, 0, loc)
	if !end.After(lt) {
		end = end.AddDate(0, 0, 1)
	}
	return end
}

// Quiet is a person's quiet hours in their time zone.
type Quiet struct {
	QuietHours
	Location *time.Location
}

// After is the moment d after t, not counting quiet hours: a time limit that
// rests while the person does.
func (q Quiet) After(t time.Time, d time.Duration) time.Time {
	const step = time.Minute
	t = q.Ends(t, q.Location)
	for ; d > 0; d -= step {
		t = q.Ends(t.Add(min(d, step)), q.Location)
	}
	return t
}

// QuietOf reads a member's quiet hours (off for somebody without any).
func QuietOf(ctx context.Context, q *db.Queries, user uuid.UUID) (Quiet, error) {
	rs, err := q.ListNotifyRecipients(ctx, db.ListNotifyRecipientsParams{Ids: []uuid.UUID{user}})
	if err != nil || len(rs) == 0 {
		return Quiet{}, err
	}
	p, _, err := prefsOf(ctx, q, user, rs[0].Timezone, Overrides{}, string(Immediate))
	return Quiet{p.Quiet, p.Location}, err
}

// Prefs are one person's effective preferences.
type Prefs struct {
	person, workspace Overrides
	Digest            Digest
	Quiet             QuietHours
	Location          *time.Location
}

// Resolve combines the person's choices over the workspace's defaults
// over the catalogue. digest is the person's (nil: the workspace's).
func Resolve(person, workspace Overrides, personDigest *string, workspaceDigest string, quiet QuietHours, tz string) Prefs {
	d := Digest(workspaceDigest)
	if personDigest != nil && Digest(*personDigest).Valid() {
		d = Digest(*personDigest)
	}
	if !d.Valid() {
		d = Immediate
	}
	loc, err := time.LoadLocation(tz)
	if err != nil || tz == "" {
		loc = time.UTC
	}
	return Prefs{person: person, workspace: workspace, Digest: d, Quiet: quiet, Location: loc}
}

// Channels returns the channels kind reaches this person on.
func (p Prefs) Channels(k Kind) Channels {
	d, ok := byKind[k]
	if !ok {
		return Channels{}
	}
	out := d.Defaults
	for _, ch := range AllChannels {
		if v, ok := p.workspace[k][ch]; ok {
			out.Set(ch, v)
		}
		if v, ok := p.person[k][ch]; ok {
			out.Set(ch, v)
		}
		if d.IsLocked(ch) {
			out.Set(ch, d.Defaults.Get(ch))
		}
	}
	return out
}

// DefaultChannels are kind's channels at the workspace level (for the
// person's settings page: "default").
func DefaultChannels(workspace Overrides, k Kind) Channels {
	return Prefs{workspace: workspace}.Channels(k)
}

// Minutes parses "HH:MM" into minutes after midnight.
func Minutes(s string) (int, error) {
	var h, m int
	if _, err := fmt.Sscanf(s, "%d:%d", &h, &m); err != nil || h < 0 || h > 23 || m < 0 || m > 59 || len(s) != 5 {
		return 0, fmt.Errorf("notify: %q is not HH:MM", s)
	}
	return h*60 + m, nil
}

// Clock formats minutes after midnight as "HH:MM".
func Clock(m int) string { return fmt.Sprintf("%02d:%02d", m/60, m%60) }

// DigestDue reports whether a person's waiting e-mails go out now: hourly
// at least an hour after the last digest, daily once a day from 08:00 in
// their time zone, never during quiet hours. Immediate e-mails held back
// by quiet hours go out with the first run after the window.
func (p Prefs) DigestDue(now time.Time, last *time.Time) bool {
	if p.Quiet.Contains(now, p.Location) {
		return false
	}
	switch p.Digest {
	case Hourly:
		return last == nil || now.Sub(*last) >= 55*time.Minute
	case Daily:
		lt := now.In(p.Location)
		if lt.Hour() < 8 {
			return false
		}
		return last == nil || now.Sub(*last) >= 20*time.Hour
	default:
		return true
	}
}
