package routines

import (
	"testing"
	"time"

	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
)

// No figure of the model reaches the member: a sentence with one is left out.
func TestWithoutFigures(t *testing.T) {
	for in, want := range map[string]string{
		"Bekleyenlere bakın. Dün 12 kişi yazdı! İade sorusunu ekleyin.": "Bekleyenlere bakın. İade sorusunu ekleyin.",
		"Look at who waits first":   "Look at who waits first",
		"% ٣٤ more.\nAll is quiet.": "All is quiet.",
		"³ kişi bekliyor.":          "",
		"":                          "",
	} {
		if got := withoutFigures(in); got != want {
			t.Errorf("%q: %q, want %q", in, got, want)
		}
	}
}

// A suggestion holds no figure and no address the team did not write.
func TestGrounded(t *testing.T) {
	replies := []string{"Evet, 3 taksit var. Kargo 49,90 TL."}
	for text, want := range map[string]bool{
		"3 taksit yapıyoruz.":           true,
		"Kargo 49,90 TL.":               true,
		"Taksit yapıyoruz.":             true,
		"30 taksit yapıyoruz.":          false,
		"6 taksit yapıyoruz.":           false,
		"3 taksit, www: https://x.test": false,
		"":                              false,
	} {
		if got := grounded(text, replies); got != want {
			t.Errorf("%q: %v", text, got)
		}
	}
}

func TestPeriod(t *testing.T) {
	at := func(s string) time.Time {
		x, err := time.Parse(time.RFC3339, s)
		if err != nil {
			t.Fatal(err)
		}
		return x
	}
	work := Schedule{workdays, 600, time.UTC}
	for _, x := range []struct {
		name      string
		s         Schedule
		due, from string
	}{
		{"since the day before", work, "2027-03-04T10:00:00Z", "2027-03-03T10:00:00Z"},
		{"Monday covers the weekend", work, "2027-03-08T10:00:00Z", "2027-03-05T10:00:00Z"},
		{"at most a week", Schedule{1, 600, time.UTC}, "2027-03-08T10:00:00Z", "2027-03-01T10:00:00Z"},
		{"run by hand: a day", work, "2027-03-08T10:20:00Z", "2027-03-07T10:20:00Z"},
	} {
		if from, to := period(x.s, at(x.due)); !from.Equal(at(x.from)) || !to.Equal(at(x.due)) {
			t.Errorf("%s: from %s", x.name, from)
		}
	}
}

func TestParseTimeAndDays(t *testing.T) {
	for in, want := range map[string]int{"00:00": 0, "09:05": 545, "23:59": 1439, "24:00": -1, "9:05": -1, "09:60": -1, "+9:05": -1, "": -1} {
		got, err := ParseTime(in)
		if (err != nil) != (want < 0) || (err == nil && got != want) {
			t.Errorf("%q: %d %v", in, got, err)
		}
	}
	if b, err := ParseDays([]string{"mon", "sun", "mon"}); err != nil || b != 65 || len(daysOf(b)) != 2 {
		t.Errorf("days: %d %v", b, err)
	}
	if _, err := ParseDays([]string{"monday"}); err == nil {
		t.Error("an unknown day")
	}
}

// Every text of a notification is there in the six languages.
func TestWordsInEveryLanguage(t *testing.T) {
	sets := map[string]map[string]string{"ready": taskReady, "waits": taskWaits, "languages": languages}
	for _, m := range []map[string]map[string]string{kindNames, problems, figureNames} {
		for k, v := range m {
			sets[k] = v
		}
	}
	for name, words := range sets {
		for _, l := range notify.Languages {
			if words[l] == "" {
				t.Errorf("%s in %s", name, l)
			}
		}
	}
}
