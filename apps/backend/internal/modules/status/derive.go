// Package status is the uptime monitor and the public status page's data
// (Phase 18 P12, docs/OPERATIONS.md "İzleme"): every minute the worker
// runs the probes (the installation's own components, its public addresses
// from the outside, certificates, backups, queues), records them, derives
// each public component's state with hysteresis, opens and resolves draft
// incidents and raises alerts. The public API (GET /api/v1/status) shows
// only coarse states of the user-facing components — never a host name,
// version, address, queue or error.
package status

import (
	"slices"
	"strings"
)

// Level is a probe's result.
type Level string

// Probe levels. Skip: not configured here (e.g. no SMTP sender, no
// backup sidecar); it never affects a component.
const (
	Unknown Level = "unknown"
	OK      Level = "ok"
	Warn    Level = "warn"
	Fail    Level = "fail"
	Skip    Level = "skip"
)

func (l Level) bad() bool { return l == Warn || l == Fail }

// State is a public component's state.
type State string

// Component states, in increasing order of severity (Maintenance sits
// between operational and degraded for the overall state).
const (
	Operational   State = "operational"
	Maintenance   State = "maintenance"
	Degraded      State = "degraded"
	PartialOutage State = "partial_outage"
	MajorOutage   State = "major_outage"
)

var stateRank = map[State]int{Operational: 0, Maintenance: 1, Degraded: 2, PartialOutage: 3, MajorOutage: 4}

// Worse returns the more severe of a and b.
func Worse(a, b State) State {
	if stateRank[b] > stateRank[a] {
		return b
	}
	return a
}

// Component is a user-facing service of the status page.
type Component struct {
	Key    string
	NameTR string
	NameEN string
}

// Components are the public components, in display order.
var Components = []Component{
	{Key: "app", NameTR: "Panel", NameEN: "Panel"},
	{Key: "api", NameTR: "API", NameEN: "API"},
	{Key: "webhooks", NameTR: "Webhook'lar (Meta)", NameEN: "Webhooks (Meta)"},
	{Key: "realtime", NameTR: "Gerçek zamanlı güncellemeler", NameEN: "Realtime updates"},
	{Key: "email", NameTR: "E-posta", NameEN: "E-mail"},
	{Key: "website", NameTR: "Web sitesi", NameEN: "Website"},
}

// ComponentKeys are the public components' keys.
func ComponentKeys() []string {
	out := make([]string, len(Components))
	for i, c := range Components {
		out[i] = c.Key
	}
	return out
}

func component(key string) (Component, bool) {
	for _, c := range Components {
		if c.Key == key {
			return c, true
		}
	}
	return Component{}, false
}

// impact is what a failing probe does to a component (a warning is always
// Degraded).
type impact struct {
	component string
	onFail    State
}

// impacts maps probe keys to the components they affect. Probes not listed
// (scheduler, failed jobs, certificates, backups, disk, the admin panel)
// are internal: they alert but never show on the status page.
var impacts = map[string][]impact{
	"postgres":      {{"app", MajorOutage}, {"api", MajorOutage}, {"webhooks", MajorOutage}},
	"redis":         {{"app", MajorOutage}, {"api", MajorOutage}, {"webhooks", PartialOutage}, {"realtime", PartialOutage}},
	"storage":       {{"app", Degraded}, {"api", Degraded}},
	"worker":        {{"webhooks", PartialOutage}, {"email", PartialOutage}},
	"queue_backlog": {{"webhooks", Degraded}},
	"centrifugo":    {{"realtime", MajorOutage}},
	"smtp":          {{"email", MajorOutage}},
	"http_app":      {{"app", MajorOutage}},
	"http_api":      {{"api", MajorOutage}},
	"http_hooks":    {{"webhooks", MajorOutage}},
	"http_website":  {{"website", MajorOutage}},
}

// Derive computes each public component's state from the probes'
// effective levels (after hysteresis).
func Derive(levels map[string]Level) map[string]State {
	out := make(map[string]State, len(Components))
	for _, c := range Components {
		out[c.Key] = Operational
	}
	for probe, lvl := range levels {
		for _, im := range impacts[probeFamily(probe)] {
			switch lvl {
			case Fail:
				out[im.component] = Worse(out[im.component], im.onFail)
			case Warn:
				out[im.component] = Worse(out[im.component], Degraded)
			}
		}
	}
	return out
}

// probeFamily is "cert" for "cert:<host>", the key otherwise.
func probeFamily(key string) string {
	if f, _, ok := strings.Cut(key, ":"); ok {
		return f
	}
	return key
}

// Thresholds are the hysteresis: how many consecutive raw results it takes
// to change a probe's effective level.
type Thresholds struct {
	Failure  int // ok → warn/fail
	Recovery int // warn/fail → ok
}

// ProbeState is a probe's effective level and how many consecutive raw
// results disagreed with it.
type ProbeState struct {
	Level  Level
	Streak int
}

// Step applies one raw result to prev. A probe turns bad after Failure
// consecutive bad results (2 by default: one lost packet is no outage)
// and good again after Recovery consecutive good ones; while bad, the
// severity follows the latest result at once (warn ↔ fail). The first
// result of a new probe counts immediately; skip is taken at once.
func Step(prev ProbeState, raw Level, t Thresholds) ProbeState {
	failN, okN := max(t.Failure, 1), max(t.Recovery, 1)
	switch {
	case raw == Skip || raw == Unknown:
		return ProbeState{Level: raw}
	case prev.Level == Unknown || prev.Level == Skip:
		if raw.bad() && failN > 1 {
			// A new probe starts healthy until the failure is confirmed.
			return ProbeState{Level: OK, Streak: 1}
		}
		return ProbeState{Level: raw}
	case prev.Level == OK && raw == OK:
		return ProbeState{Level: OK}
	case prev.Level == OK: // raw bad
		if prev.Streak+1 >= failN {
			return ProbeState{Level: raw}
		}
		return ProbeState{Level: OK, Streak: prev.Streak + 1}
	case raw.bad(): // prev bad
		return ProbeState{Level: raw}
	default: // prev bad, raw ok
		if prev.Streak+1 >= okN {
			return ProbeState{Level: OK}
		}
		return ProbeState{Level: prev.Level, Streak: prev.Streak + 1}
	}
}

// Overlay is what published incidents and maintenance windows add to the
// derived states: a maintenance in progress shows as maintenance, an open
// incident's impact is the least its components show.
type Overlay struct {
	Maintenance map[string]bool
	Floor       map[string]State
}

// Public applies the overlay to the derived states and returns each
// component's public state and the overall one.
func Public(derived map[string]State, o Overlay) (map[string]State, State) {
	out := make(map[string]State, len(derived))
	overall := Operational
	for _, c := range Components {
		s := derived[c.Key]
		if s == "" {
			s = Operational
		}
		if f, ok := o.Floor[c.Key]; ok {
			s = Worse(s, f)
		}
		if o.Maintenance[c.Key] {
			s = Maintenance
		}
		out[c.Key] = s
		overall = Worse(overall, s)
	}
	return out, overall
}

// incidentTitle names an automatic incident after its components and
// impact, in Turkish and English.
func incidentTitle(components []string, worst State) (string, string) {
	var tr, en []string
	for _, k := range ComponentKeys() {
		if !slices.Contains(components, k) {
			continue
		}
		c, _ := component(k)
		tr, en = append(tr, c.NameTR), append(en, c.NameEN)
	}
	trWhat, enWhat := "yavaşlama", "degraded performance"
	switch worst {
	case PartialOutage:
		trWhat, enWhat = "kısmi kesinti", "partial outage"
	case MajorOutage:
		trWhat, enWhat = "kesinti", "outage"
	}
	return join(tr, " ve ") + ": " + trWhat, join(en, " and ") + ": " + enWhat
}

func join(items []string, last string) string {
	switch len(items) {
	case 0:
		return ""
	case 1:
		return items[0]
	}
	return strings.Join(items[:len(items)-1], ", ") + last + items[len(items)-1]
}
