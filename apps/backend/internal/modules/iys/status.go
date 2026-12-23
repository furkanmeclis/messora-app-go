package iys

import (
	"context"
	"errors"
	"regexp"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/iys/provider"
	"github.com/furkanmeclis/messora-app-go/internal/platform/tenant"
)

// turkishNumber is the shape of a Turkish number in İYS.
var turkishNumber = regexp.MustCompile(`^\+90[0-9]{10}$`)

// statusTTL is how long a looked-up status is used without asking again.
const statusTTL = 24 * time.Hour

// fresh is a status looked up now, to cache.
type fresh struct {
	phone, message, call string
}

func toStatus(s string) consent.IYSStatus {
	switch s {
	case provider.Onay:
		return consent.IYSOnay
	case provider.Ret:
		return consent.IYSRet
	}
	return consent.IYSNone
}

// resolve answers phones from the cache when checked within statusTTL and
// asks check (in batches of size) for the rest. Numbers check could not
// answer are left out; the first check error is returned with what was
// answered.
func resolve(ctx context.Context, now time.Time, cached []db.IysStatus, phones []string, size int,
	check func(context.Context, []provider.Recipient) ([]provider.Status, error)) (map[string]consent.IYSStatus, []fresh, error) {
	out := make(map[string]consent.IYSStatus, len(phones))
	byPhone := make(map[string]db.IysStatus, len(cached))
	for _, c := range cached {
		byPhone[c.PhoneE164] = c
	}
	var ask []provider.Recipient
	seen := map[string]bool{}
	for _, p := range phones {
		if seen[p] {
			continue
		}
		seen[p] = true
		if c, ok := byPhone[p]; ok && now.Sub(c.CheckedAt) < statusTTL {
			out[p] = toStatus(c.MessageStatus)
			continue
		}
		ask = append(ask, provider.Recipient{Phone: p})
	}
	var got []fresh
	if size <= 0 {
		size = 1
	}
	for _, ch := range provider.Chunks(len(ask), size) {
		res, err := check(ctx, ask[ch[0]:ch[1]])
		for _, r := range res {
			out[r.Phone] = toStatus(r.Message)
			got = append(got, fresh{phone: r.Phone, message: string(toStatus(r.Message)), call: r.Call})
		}
		if err != nil {
			return out, got, err
		}
	}
	return out, got, nil
}

// checkBatch is how many recipients one status lookup asks at most (the
// providers ask one per request; this bounds one loop).
const checkBatch = 50

// Rule implements consent.MarketingGuard.
func (s *Service) Rule(ctx context.Context, q *db.Queries) (consent.TurkeyRule, error) {
	id := tenant.ID(ctx)
	req, err := s.enf.Required(ctx, id)
	if err != nil {
		return consent.TurkeyRule{}, err
	}
	st, err := s.extensionState(ctx, id)
	if err != nil {
		return consent.TurkeyRule{}, err
	}
	r := consent.TurkeyRule{Required: req}
	if active(st) && st != "" {
		row, _, err := load(ctx, q)
		if err != nil {
			return r, err
		}
		r.ExtensionActive = configuredOf(row)
	}
	return r, nil
}

// Statuses implements consent.MarketingGuard: the cache within a day,
// else the integrator. An integrator failure leaves those numbers out (the
// caller blocks them as iys_unavailable); a credentials failure also
// unverifies the settings and tells the company.
func (s *Service) Statuses(ctx context.Context, q *db.Queries, phones []string) (map[string]consent.IYSStatus, error) {
	// A +90 number that is not a Turkish number's shape (ten digits)
	// cannot be in İYS: no record, not asked.
	out := map[string]consent.IYSStatus{}
	valid := phones[:0:0]
	for _, p := range phones {
		if turkishNumber.MatchString(p) {
			valid = append(valid, p)
		} else {
			out[p] = consent.IYSNone
		}
	}
	if len(valid) == 0 {
		return out, nil
	}
	phones = valid
	cached, err := q.GetIysStatuses(ctx, phones)
	if err != nil {
		return nil, err
	}
	row, _, err := load(ctx, q)
	if err != nil {
		return nil, err
	}
	p, cfg, cerr := s.config(row)
	check := func(ctx context.Context, rs []provider.Recipient) ([]provider.Status, error) {
		if cerr != nil {
			return nil, cerr
		}
		for i := range rs {
			rs[i].Type = row.RecipientType
		}
		return p.Check(ctx, cfg, rs)
	}
	got0, got, perr := resolve(ctx, s.o.Now(), cached, phones, checkBatch, check)
	for k, v := range got0 {
		out[k] = v
	}
	for _, f := range got {
		var call *string
		if f.call != "" {
			call = &f.call
		}
		if err := q.UpsertIysStatus(ctx, db.UpsertIysStatusParams{PhoneE164: f.phone, MessageStatus: f.message, CallStatus: call,
			Source: "check", CheckedAt: s.o.Now()}); err != nil {
			return nil, err
		}
	}
	if perr != nil && !errors.Is(perr, errNotConfigured) {
		// Unverified outside the caller's transaction: a refused send
		// rolls that back, the failed credentials stay failed.
		s.onProviderError(ctx, q, perr, func() error { return s.q.MarkIysVerified(ctx, nil) })
	}
	return out, nil
}

// CachedStatuses implements consent.CachedStatuses: the cache only,
// whatever its age.
func (s *Service) CachedStatuses(ctx context.Context, q *db.Queries, phones []string) (map[string]consent.IYSStatus, error) {
	rows, err := q.GetIysStatuses(ctx, phones)
	if err != nil {
		return nil, err
	}
	out := make(map[string]consent.IYSStatus, len(rows))
	for _, r := range rows {
		out[r.PhoneE164] = toStatus(r.MessageStatus)
	}
	return out, nil
}

// onProviderError: a credentials failure unverifies the settings and tells
// the company once; anything else is only logged.
func (s *Service) onProviderError(ctx context.Context, q *db.Queries, err error, unverify func() error) {
	if !errors.Is(err, provider.ErrAuth) {
		s.o.Logger.WarnContext(ctx, "iys: provider unavailable", "err", err)
		return
	}
	s.o.Logger.WarnContext(ctx, "iys: provider refused the credentials", "err", err)
	if uerr := unverify(); uerr != nil {
		s.o.Logger.ErrorContext(ctx, "iys: unverify settings", "err", uerr)
	}
	if s.o.Notifier != nil {
		if nerr := s.o.Notifier.NotifyIYS(ctx, s.pool, "iys.connection_failed", nil, map[string]string{}, settingsLink); nerr != nil {
			s.o.Logger.ErrorContext(ctx, "iys: notify connection failure", "err", nerr)
		}
	}
}

var _ consent.MarketingGuard = (*Service)(nil)
var _ consent.CachedStatuses = (*Service)(nil)
