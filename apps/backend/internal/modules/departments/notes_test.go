package departments

import (
	"slices"
	"testing"
)

func TestMentionedCodes(t *testing.T) {
	got := MentionedCodes("@satis and @Destek, again @satis; mail ayse@acme.com, @x too short, (@teknik-servis)")
	want := []string{"satis", "destek", "teknik-servis"}
	if !slices.Equal(got, want) {
		t.Fatalf("got %v want %v", got, want)
	}
	if MentionedCodes("no mentions here") != nil {
		t.Fatal("found a mention in plain text")
	}
}
