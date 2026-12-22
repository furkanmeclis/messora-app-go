package conversations

import (
	"context"
	"testing"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
)

type profiles struct {
	access     ai.AccessState
	department *ai.Profile
	number     *ai.Profile
}

func (p profiles) source() profileSource {
	return profileSource{
		access: func(context.Context) (ai.AccessState, error) { return p.access, nil },
		department: func(context.Context, uuid.UUID) (ai.Profile, error) {
			if p.department == nil {
				return ai.Profile{}, ai.ErrNotFound
			}
			return *p.department, nil
		},
		number: func(context.Context, uuid.UUID) (ai.Profile, error) {
			if p.number == nil {
				return ai.Profile{}, ai.ErrNotFound
			}
			return *p.number, nil
		},
	}
}

var (
	deptProfile   = &ai.Profile{Name: "Destek AI"}
	numberProfile = &ai.Profile{Name: "Numara AI"}
)

func placed() db.Conversation {
	d := uuid.New()
	return db.Conversation{DepartmentID: &d}
}

func TestDepartmentProfileWins(t *testing.T) {
	src := profiles{access: ai.AccessState{OK: true}, department: deptProfile, number: numberProfile}.source()
	if p, _ := pickProfile(context.Background(), true, placed(), src); p == nil || p.Name != "Destek AI" {
		t.Fatalf("got %+v", p)
	}
	// Outside Departments mode the number's profile answers.
	if p, _ := pickProfile(context.Background(), false, placed(), src); p == nil || p.Name != "Numara AI" {
		t.Fatalf("outside the mode: %+v", p)
	}
}

func TestFallsBackToNumberProfile(t *testing.T) {
	src := profiles{access: ai.AccessState{OK: true}, number: numberProfile}.source()
	if p, _ := pickProfile(context.Background(), true, placed(), src); p == nil || p.Name != "Numara AI" {
		t.Fatalf("no department profile: %+v", p)
	}
	// Pending (no department yet): the number's profile.
	if p, _ := pickProfile(context.Background(), true, db.Conversation{}, src); p == nil || p.Name != "Numara AI" {
		t.Fatalf("pending: %+v", p)
	}
	if p, why := pickProfile(context.Background(), true, placed(), profiles{}.source()); p != nil || why != "no_profile" {
		t.Fatalf("none: %+v %s", p, why)
	}
}

func TestNoProfileWithoutAccess(t *testing.T) {
	src := profiles{access: ai.AccessState{Reason: ai.AccessNoCredits}, department: deptProfile, number: numberProfile}.source()
	if p, why := pickProfile(context.Background(), true, placed(), src); p != nil || why != "no_access" {
		t.Fatalf("got %+v %s", p, why)
	}
}
