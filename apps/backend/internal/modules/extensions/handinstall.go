package extensions

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"slices"
	"strings"
	"text/tabwriter"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// The one-shot hand install (`messora admin extensions-report --install`,
// owner's answer O-2, 2026-12-22): for each workspace, the built-ins the
// report lists that the plan offers (included or owned) are installed in
// requires order, through InstallIncluded (the installations lock, the
// offer check, no consent row), each with a platform audit entry. What is
// purchasable or hidden is left to the owner.

// Outcomes of a hand install step.
const (
	// HandWouldInstall: a dry run would install it.
	HandWouldInstall = "install"
	// HandInstalled: installed now.
	HandInstalled = "installed"
	// HandAlreadyInstalled: installed meanwhile; nothing done.
	HandAlreadyInstalled = "already_installed"
	// HandNeedsOwner: purchasable or hidden, or it requires one that is:
	// the owner buys it or the platform admin grants it.
	HandNeedsOwner = "needs_owner"
	// HandNeedsSwitch: a platform switch it needs (builtin.PlatformFlags),
	// or one an extension it requires needs, is off. The install would
	// refuse it; while the switch is off the feature does not exist on the
	// platform, so it is not a failure.
	HandNeedsSwitch = "needs_platform_switch"
	// HandFailed: the install, its audit entry or reading the workspace
	// failed.
	HandFailed = "failed"
)

// HandInstallSource is the audit entries' source.
const HandInstallSource = "extensions-report"

// HandInstallStep is one extension of one workspace.
type HandInstallStep struct {
	TenantID  uuid.UUID `json:"tenant_id"`
	Slug      string    `json:"slug"`
	Extension string    `json:"extension"`
	Offer     string    `json:"offer"`
	Because   []string  `json:"because"`
	Outcome   string    `json:"outcome"`
	// Note says why it needs the owner or a switch, or failed.
	Note string `json:"note,omitempty"`
	// Switch is the platform switch that is off (HandNeedsSwitch).
	Switch string `json:"switch,omitempty"`
	// AuditFailed: installed, but its audit entry could not be written
	// (Note has the entry, to write by hand). It counts as a failure.
	AuditFailed bool `json:"audit_failed,omitempty"`
	// requires are the extensions it requires among the workspace's
	// steps.
	requires []string
}

// HandInstallRun is a hand install: planned (DryRun) or done.
type HandInstallRun struct {
	DryRun bool              `json:"dry_run"`
	Steps  []HandInstallStep `json:"steps"`
}

// offerInstalls reports whether an offer installs without a purchase or a right.
func offerInstalls(offer string) bool {
	return offer == entitlements.OfferIncluded || offer == entitlements.OfferOwned
}

// InstallPlan is the dry run of the report's hand installs: per workspace
// the listed built-ins, each after the ones it requires, to install when
// the plan offers them and they require nothing the owner must get first.
// flag reads the platform switches as the install does (flagsOn; nil: every
// switch is on): a built-in whose switch is off, or that requires one, is
// planned as needing the switch, whatever the offer. A workspace that could
// not be read is a failed step without an extension.
func (r Report) InstallPlan(ctx context.Context, flag func(ctx context.Context, key string) bool) HandInstallRun {
	off := func(key string) string {
		if flag == nil {
			return ""
		}
		for _, f := range builtinFlags(key) {
			if !flag(ctx, f) {
				return f
			}
		}
		return ""
	}
	run := HandInstallRun{DryRun: true, Steps: []HandInstallStep{}}
	for _, t := range r.Tenants {
		if t.Error != "" {
			run.Steps = append(run.Steps, HandInstallStep{TenantID: t.TenantID, Slug: t.Slug, Because: []string{}, Outcome: HandFailed,
				Note: "could not be read: " + t.Error})
			continue
		}
		listed := make(map[string]HandInstall, len(t.Install))
		for _, i := range t.Install {
			listed[i.Extension] = i
		}
		done := map[string]HandInstallStep{}
		var visit func(i HandInstall, path []string)
		visit = func(i HandInstall, path []string) {
			if _, ok := done[i.Extension]; ok || slices.Contains(path, i.Extension) {
				return
			}
			s := HandInstallStep{TenantID: t.TenantID, Slug: t.Slug, Extension: i.Extension, Offer: i.Offer, Because: i.Because,
				Outcome: HandWouldInstall}
			for _, req := range r.requires[i.Extension] {
				ri, ok := listed[req]
				if !ok {
					continue // installed already
				}
				visit(ri, append(path, i.Extension))
				s.requires = append(s.requires, req)
				switch d := done[req]; {
				case d.Outcome == HandNeedsSwitch && s.Outcome != HandNeedsSwitch:
					s.Outcome, s.Note, s.Switch = HandNeedsSwitch, "needs "+req+" first", d.Switch
				case d.Outcome == HandNeedsOwner && s.Outcome == HandWouldInstall:
					s.Outcome, s.Note = HandNeedsOwner, "needs "+req+" first"
				}
			}
			if !offerInstalls(i.Offer) && s.Outcome != HandNeedsSwitch {
				s.Outcome, s.Note = HandNeedsOwner, "the plan offers it as "+i.Offer
			}
			if f := off(i.Extension); f != "" {
				s.Outcome, s.Note, s.Switch = HandNeedsSwitch, "the platform switch "+f+" is off", f
			}
			done[i.Extension] = s
			run.Steps = append(run.Steps, s)
		}
		for _, i := range t.Install {
			visit(i, nil)
		}
	}
	return run
}

// HandAuditEntry is a hand install's platform audit entry.
type HandAuditEntry struct {
	Action     string         `json:"action"`
	EntityType string         `json:"entity_type"`
	TenantID   uuid.UUID      `json:"tenant_id"`
	Changes    map[string]any `json:"changes"`
}

// auditEntry is s's audit entry: extension.install, the workspace as
// tenant, the report's reasons, and operator (who ran the command).
func (s HandInstallStep) auditEntry(operator string) HandAuditEntry {
	return HandAuditEntry{Action: "extension.install", EntityType: "extension", TenantID: s.TenantID,
		Changes: map[string]any{"extension": s.Extension, "source": HandInstallSource, "offer": s.Offer, "because": s.Because,
			"operator": operator}}
}

// RunHandInstalls runs plan: install (InstallIncluded) for each step to
// install, in order, and record (the platform audit entry, naming
// operator) for each new installation. A step whose requirement failed
// fails without a try. A failed audit entry is a failure, but the
// extension is installed, so what requires it goes on; the step's note
// holds the entry as JSON.
func RunHandInstalls(ctx context.Context, plan HandInstallRun, operator string, install func(ctx context.Context, tid uuid.UUID, key string) (bool, error),
	record func(ctx context.Context, e HandAuditEntry) error) HandInstallRun {
	run := HandInstallRun{Steps: make([]HandInstallStep, 0, len(plan.Steps))}
	failed := map[uuid.UUID]map[string]bool{}
	fail := func(s HandInstallStep, note string) HandInstallStep {
		if failed[s.TenantID] == nil {
			failed[s.TenantID] = map[string]bool{}
		}
		failed[s.TenantID][s.Extension] = true
		s.Outcome, s.Note = HandFailed, note
		return s
	}
	for _, s := range plan.Steps {
		if s.Outcome != HandWouldInstall {
			run.Steps = append(run.Steps, s)
			continue
		}
		if i := slices.IndexFunc(s.requires, func(r string) bool { return failed[s.TenantID][r] }); i >= 0 {
			run.Steps = append(run.Steps, fail(s, s.requires[i]+" failed"))
			continue
		}
		created, err := install(ctx, s.TenantID, s.Extension)
		switch {
		case err != nil:
			s = fail(s, err.Error())
		case !created:
			s.Outcome = HandAlreadyInstalled
		default:
			s.Outcome = HandInstalled
			e := s.auditEntry(operator)
			if err := record(ctx, e); err != nil {
				entry, _ := json.Marshal(e)
				s.AuditFailed = true
				s.Note = "installed, but the audit entry failed (" + err.Error() + "); write it by hand: " + string(entry)
			}
		}
		run.Steps = append(run.Steps, s)
	}
	return run
}

// RecordHandInstall writes a hand install's platform audit entry.
func RecordHandInstall(pool *pgxpool.Pool) func(ctx context.Context, e HandAuditEntry) error {
	return func(ctx context.Context, e HandAuditEntry) error {
		tid := e.TenantID
		return audit.Record(tenant.Platform(ctx), db.New(pool), audit.Entry{Action: e.Action, EntityType: e.EntityType, Tenant: &tid,
			Changes: e.Changes})
	}
}

// Failed counts the failed steps.
func (r HandInstallRun) Failed() int {
	n := 0
	for _, s := range r.Steps {
		if s.Outcome == HandFailed || s.AuditFailed {
			n++
		}
	}
	return n
}

// WriteJSON writes the run as indented JSON.
func (r HandInstallRun) WriteJSON(w io.Writer) error {
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ")
	return enc.Encode(r)
}

var handLabels = map[string]string{HandWouldInstall: "would install", HandInstalled: "installed", HandAlreadyInstalled: "already installed",
	HandNeedsOwner: "needs the owner", HandNeedsSwitch: "needs a platform switch", HandFailed: "failed"}

// WriteText writes the run as a table per workspace and a summary.
func (r HandInstallRun) WriteText(w io.Writer) error {
	tw := tabwriter.NewWriter(w, 0, 0, 2, ' ', 0)
	p := func(format string, a ...any) { _, _ = fmt.Fprintf(tw, format, a...) }
	if r.DryRun {
		p("Hand installs, dry run: nothing was installed or changed. Add --yes to install.\n\n")
	} else {
		p("Hand installs\n\n")
	}
	count := map[string]int{}
	var switches []string
	last := uuid.Nil
	for _, s := range r.Steps {
		count[s.Outcome]++
		if s.Switch != "" && !slices.Contains(switches, s.Switch) {
			switches = append(switches, s.Switch)
		}
		if s.TenantID != last {
			if last != uuid.Nil {
				p("\n")
			}
			last = s.TenantID
			p("%s · %s\n", s.Slug, s.TenantID)
		}
		if s.Extension == "" {
			p("  %s: %s\n", handLabels[s.Outcome], s.Note)
			continue
		}
		p("  %s\t%s\t%s\t%s\t%s\n", handLabels[s.Outcome], s.Extension, s.Offer, strings.Join(s.Because, ", "), s.Note)
	}
	if len(r.Steps) > 0 {
		p("\n")
	}
	if r.DryRun {
		p("%d to install, %d need the owner, %d need a platform switch, %d failed.\n", count[HandWouldInstall], count[HandNeedsOwner],
			count[HandNeedsSwitch], r.Failed())
	} else {
		p("%d installed, %d already installed, %d need the owner, %d need a platform switch, %d failed.\n", count[HandInstalled],
			count[HandAlreadyInstalled], count[HandNeedsOwner], count[HandNeedsSwitch], r.Failed())
	}
	p("Needs the owner: purchasable or hidden on the plan (a purchase, a right or the platform admin's override), or it requires one that is.\n")
	if len(switches) > 0 {
		slices.Sort(switches)
		is, it := "is", "it"
		if len(switches) > 1 {
			is, it = "are", "them"
		}
		p("Needs a platform switch: %s %s off. Nothing is lost while a switch is off: the feature does not exist on the platform.\n",
			strings.Join(switches, " and "), is)
		p("Where MCP or assistant installs are wanted, turn %s on in the platform admin (Feature flags) and run this again.\n", it)
	}
	return tw.Flush()
}
