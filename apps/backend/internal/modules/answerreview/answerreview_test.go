package answerreview

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/api"
	"github.com/furkanmeclis/messora-app-go/internal/db"
)

func at(h int) *time.Time {
	t := time.Date(2027, 1, 5, h, 0, 0, 0, time.UTC)
	return &t
}

func TestGate(t *testing.T) {
	platform, _ := json.Marshal(platformSwitch{EnabledAt: at(3)})
	off, _ := json.Marshal(platformSwitch{})
	for name, c := range map[string]struct {
		row           db.AnswerReviewGateRow
		available, on bool
		since         *time.Time
	}{
		"nothing is set":            {row: db.AnswerReviewGateRow{Country: "TR"}},
		"only the company":          {row: db.AnswerReviewGateRow{Country: "TR", EnabledAt: at(4)}},
		"the platform is off again": {row: db.AnswerReviewGateRow{Country: "TR", Platform: off, EnabledAt: at(4)}},
		"a broken row":              {row: db.AnswerReviewGateRow{Country: "TR", Platform: []byte("true"), EnabledAt: at(4)}},
		"only the platform":         {row: db.AnswerReviewGateRow{Country: "TR", Platform: platform}, available: true},
		"both":                      {row: db.AnswerReviewGateRow{Country: "TR", Platform: platform, EnabledAt: at(4)}, available: true, on: true, since: at(4)},
		"the platform came later":   {row: db.AnswerReviewGateRow{Country: "TR", Platform: platform, EnabledAt: at(1)}, available: true, on: true, since: at(3)},
		"Europe without a permit":   {row: db.AnswerReviewGateRow{Country: "DE", Platform: platform, EnabledAt: at(4)}},
		"Europe with one": {row: db.AnswerReviewGateRow{Country: "DE", Platform: platform, EnabledAt: at(4), PermittedAt: at(6)},
			available: true, on: true, since: at(6)},
	} {
		g := toGate(c.row)
		if g.Available() != c.available || g.On() != c.on || g.Managers() || (c.since != nil && !g.Since.Equal(*c.since)) {
			t.Errorf("%s: %+v", name, g)
		}
	}
	if g := toGate(db.AnswerReviewGateRow{Country: "TR", EnabledAt: at(4), ManagersAt: at(5)}); g.Managers() {
		t.Error("managers see topics while the platform is off")
	}
}

func TestGroupNeedsThreeConversations(t *testing.T) {
	a, b, c, d := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	row := func(conv uuid.UUID, topic string) db.ListAnswerReviewFindingsRow {
		return db.ListAnswerReviewFindingsRow{ConversationID: conv, Topic: topic, Helped: "no", HelpedReason: "r", Tone: "fits", Facts: "unknown"}
	}
	got := group(findings([]db.ListAnswerReviewFindingsRow{row(a, "price"), row(a, "price"), row(b, "price"), row(a, "delivery"), row(b, "delivery"),
		row(c, "price"), row(d, "price")}))
	if len(got) != 1 || got[0].Topic != "price" || got[0].Issue != IssueIncomplete || got[0].Conversations != 4 || len(got[0].Examples) != 3 {
		t.Fatalf("%+v", got)
	}
}

func TestFirstID(t *testing.T) {
	id := firstID(*at(3))
	if id.Version() != 7 || !strings.HasPrefix(id.String(), firstID(at(3).Add(time.Microsecond)).String()) || firstID(*at(4)).String() <= id.String() {
		t.Fatal(id)
	}
}

// Nothing the API says about reviews has a place for a score, a rank, a mood
// or, to managers, a member.
func TestAPIHasNoRating(t *testing.T) {
	seen := map[reflect.Type]bool{}
	var walk func(reflect.Type, string)
	walk = func(x reflect.Type, path string) {
		for x.Kind() == reflect.Pointer || x.Kind() == reflect.Slice {
			x = x.Elem()
		}
		if x.Kind() != reflect.Struct || seen[x] || x == reflect.TypeFor[time.Time]() {
			return
		}
		seen[x] = true
		for i := range x.NumField() {
			f := x.Field(i)
			name := path + "." + strings.Split(f.Tag.Get("json"), ",")[0]
			for _, bad := range []string{"score", "rating", "rank", "star", "percent", "sentiment", "emotion", "mood", "personality", "member", "user", "author", "agent"} {
				if strings.Contains(name, bad) {
					t.Errorf("%s holds %q", name, bad)
				}
			}
			switch f.Type.Kind() {
			case reflect.Float32, reflect.Float64:
				t.Errorf("%s is a number", name)
			case reflect.Int:
				if f.Tag.Get("json") != "conversations" {
					t.Errorf("%s is a number", name)
				}
			}
			walk(f.Type, name)
		}
	}
	walk(reflect.TypeFor[api.AnswerReview](), "review")
	walk(reflect.TypeFor[api.AnswerReviewTopic](), "topic")
}
