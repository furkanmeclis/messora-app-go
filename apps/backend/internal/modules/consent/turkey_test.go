package consent

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

func phone(s string) *string { return &s }

func TestInTurkeyScope(t *testing.T) {
	tr := db.Contact{PhoneE164: phone("+905321234567")}
	de := db.Contact{PhoneE164: phone("+491701234567")}
	bsuid := db.Contact{WaID: phone("TR.123456")}
	cases := []struct {
		name string
		c    db.Contact
		cat  string
		want bool
	}{
		{"tr marketing", tr, Marketing, true},
		{"de marketing", de, Marketing, false},
		{"phoneless", bsuid, Marketing, false},
		{"tr utility", tr, Utility, false},
		{"tr authentication", tr, Authentication, false},
		{"tr service", tr, Service, false},
	}
	for _, c := range cases {
		if got := InTurkeyScope(c.c, c.cat); got != c.want {
			t.Errorf("%s: %v, want %v", c.name, got, c.want)
		}
	}
}

func TestTurkeyRuleMatrix(t *testing.T) {
	type row struct {
		required, active bool
		consent          Status
		iys              IYSStatus
		verdict          Verdict
		reason           string
	}
	var rows []row
	for _, required := range []bool{true, false} {
		for _, active := range []bool{true, false} {
			for _, cs := range []Status{OptedIn, Unknown, Resubscribed} {
				for _, st := range []IYSStatus{IYSOnay, IYSRet, IYSNone, ""} {
					r := row{required: required, active: active, consent: cs, iys: st}
					switch {
					case active && st == IYSRet:
						r.verdict, r.reason = Block, ReasonIYSRet
					case active && st == IYSNone:
						r.verdict, r.reason = Warn, ReasonIYSUnknown
					case active && st == "":
						r.verdict, r.reason = Block, ReasonIYSUnavailable
					case active:
						r.verdict = Allow
					case required && cs == Unknown:
						r.verdict, r.reason = Block, ReasonIYSRequired
					default:
						r.verdict = Allow
					}
					rows = append(rows, r)
				}
			}
		}
	}
	if len(rows) != 48 {
		t.Fatalf("%d rows", len(rows))
	}
	for _, r := range rows {
		s := State{Marketing: CategoryStatus{Status: r.consent}}
		d := DecideTurkey(s, r.iys, TurkeyRule{Required: r.required, ExtensionActive: r.active})
		if d.Verdict != r.verdict || d.Reason != r.reason {
			t.Errorf("%+v: got %s/%s", r, d.Verdict, d.Reason)
		}
		if r.reason == ReasonIYSRet && !d.Hard {
			t.Errorf("%+v: RET must be a hard block", r)
		}
	}
}

func TestTurkeyErrorCodes(t *testing.T) {
	for reason, want := range map[string]struct {
		code   string
		status int
	}{
		ReasonIYSRequired:    {"IYS_EXTENSION_REQUIRED", http.StatusConflict},
		ReasonIYSRet:         {"IYS_REFUSED", http.StatusUnprocessableEntity},
		ReasonIYSUnavailable: {"IYS_UNAVAILABLE", http.StatusServiceUnavailable},
	} {
		if got := ErrorCode(reason); got != want.code {
			t.Errorf("%s: code %s", reason, got)
		}
		err := Decision{Verdict: Block, Reason: reason}.Err()
		var ae *apperr.Error
		if !errors.As(err, &ae) || ae.Status != want.status || ae.Code != want.code {
			t.Errorf("%s: %v", reason, err)
		}
		text := strings.ToLower(Explain(reason))
		for _, bad := range []string{"complian", "legal", "lawful"} {
			if strings.Contains(text, bad) {
				t.Errorf("%s: Explain mentions %q: %s", reason, bad, text)
			}
		}
	}
	if Explain(ReasonIYSUnknown) == "" {
		t.Error("no text for iys_unknown")
	}
}

func TestObserveOptOutsCallsAll(t *testing.T) {
	savedNames, saved := optOutNames, optOutObservers
	t.Cleanup(func() { optOutNames, optOutObservers = savedNames, saved })
	optOutNames, optOutObservers = nil, map[string]OptOutObserver{}
	var calls []int
	boom := errors.New("boom")
	ObserveOptOuts("a", func(context.Context, pgx.Tx, *db.Queries, uuid.UUID, time.Time) error {
		calls = append(calls, 0)
		return nil
	})
	ObserveOptOuts("b", func(context.Context, pgx.Tx, *db.Queries, uuid.UUID, time.Time) error {
		calls = append(calls, 2)
		return nil
	})
	// Installed again (a rebuilt app): replaces, keeps its place.
	ObserveOptOuts("a", func(context.Context, pgx.Tx, *db.Queries, uuid.UUID, time.Time) error {
		calls = append(calls, 1)
		return boom
	})
	err := notifyOptOut(context.Background(), nil, nil, uuid.New(), time.Now())
	if !errors.Is(err, boom) || len(calls) != 2 || calls[0] != 1 || calls[1] != 2 {
		t.Fatalf("err %v calls %v", err, calls)
	}
}

func TestGuardDefaultIsNoop(t *testing.T) {
	g := Guard()
	r, err := g.Rule(context.Background(), nil)
	if err != nil || r != (TurkeyRule{}) {
		t.Fatalf("%+v %v", r, err)
	}
	st, err := g.Statuses(context.Background(), nil, []string{"+905321234567"})
	if err != nil || len(st) != 0 {
		t.Fatalf("%v %v", st, err)
	}
}
