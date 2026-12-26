package mobileapp

import (
	"slices"
	"testing"
)

func TestParseVersion(t *testing.T) {
	for in, want := range map[string]string{
		"1.0.1": "1.0.1", "1.2": "1.2.0", "2": "2.0.0", "v1.0.1+45": "1.0.1", " 1.0.1-beta.2 ": "1.0.1-beta.2",
	} {
		v, ok := ParseVersion(in)
		if !ok || v.String() != want {
			t.Errorf("ParseVersion(%q) = %v, %v; want %s", in, v, ok, want)
		}
	}
	for _, in := range []string{"", "abc", "1.0.1.2", "1..2", "1.0.x", "-1.0.0", "1.0.0-"} {
		if _, ok := ParseVersion(in); ok {
			t.Errorf("ParseVersion(%q) accepted", in)
		}
	}
}

func TestCompareVersions(t *testing.T) {
	ordered := []string{"0.9.9", "1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11",
		"1.0.0-rc.1", "1.0.0", "1.0.1", "1.0.10", "1.1.0", "2.0.0", "10.0.0"}
	for i := range ordered {
		for j := range ordered {
			c, ok := CompareStrings(ordered[i], ordered[j])
			want := cmpInt(i, j)
			if !ok || c != want {
				t.Errorf("Compare(%s, %s) = %d, want %d", ordered[i], ordered[j], c, want)
			}
		}
	}
	if c, _ := CompareStrings("1.0", "1.0.0"); c != 0 {
		t.Errorf("1.0 and 1.0.0 differ")
	}
	if c, _ := CompareStrings("1.0.0+1", "1.0.0+2"); c != 0 {
		t.Errorf("build metadata counted")
	}
}

func TestBelow(t *testing.T) {
	cases := []struct {
		version, minimum string
		below            bool
	}{
		{"1.0.0", "1.0.1", true},
		{"1.0.1", "1.0.1", false},
		{"1.0.2", "1.0.1", false},
		{"1.0.1-beta.1", "1.0.1", true},
		{"0.13.0", "1.0.0", true},
		{"1.0.0", "", false}, // no minimum
		{"", "1.0.1", false}, // unknown version: not forced
		{"garbage", "1.0.1", false},
	}
	for _, c := range cases {
		if got := Below(c.version, c.minimum); got != c.below {
			t.Errorf("Below(%q, %q) = %v", c.version, c.minimum, got)
		}
	}
}

func TestVersionsValidateAndChanges(t *testing.T) {
	ok := PlatformVersions{Latest: "1.0.1", Minimum: "1.0.0", StoreURL: DefaultAppStoreURL}
	if err := ok.validate(PlatformIOS); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []PlatformVersions{
		{Latest: "one", StoreURL: DefaultAppStoreURL},
		{Minimum: "1.0.0", StoreURL: "http://insecure.example"},
		{StoreURL: DefaultAppStoreURL, MessageTR: string(make([]rune, 301))},
	} {
		if bad.validate(PlatformIOS) == nil {
			t.Errorf("accepted %+v", bad)
		}
	}
	n := PlatformVersions{Latest: " v1.2 ", StoreURL: ""}.normalize(DefaultPlayStoreURL)
	if n.Latest != "1.2.0" || n.StoreURL != DefaultPlayStoreURL {
		t.Errorf("normalize = %+v", n)
	}
	old := DefaultVersions()
	cur := DefaultVersions()
	cur.IOS.Minimum = "1.0.1"
	ch := versionChanges(old, cur)
	if len(ch) != 1 || ch["ios.minimum_version"].([]string)[1] != "1.0.1" {
		t.Errorf("changes = %v", ch)
	}
	// A stored row that does not validate falls back to the defaults.
	if v := decodeVersions([]byte(`{"ios":{"minimum_version":"nope","store_url":"https://x.example"}}`)); v.IOS != DefaultVersions().IOS {
		t.Errorf("decode kept a bad row: %+v", v.IOS)
	}
}

func TestSortVersionCounts(t *testing.T) {
	v := []VersionCount{{"1.0.0", 1}, {"", 2}, {"1.0.10", 3}, {"1.0.2", 4}}
	sortVersionCounts(v)
	got := []string{v[0].Version, v[1].Version, v[2].Version, v[3].Version}
	want := []string{"1.0.10", "1.0.2", "1.0.0", ""}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("order = %v", got)
		}
	}
}

// The app reports "1.0.1 (1)": builds of one version are counted together,
// and what is no version stays as it is.
func TestMergeBuilds(t *testing.T) {
	got := mergeBuilds([]VersionCount{{"1.0.1 (1)", 2}, {"1.0.1 (45)", 1}, {"1.0.1", 4}, {"0.1.0 (3)", 5}, {"", 6}, {"dev (x)", 7}})
	want := []VersionCount{{"1.0.1", 7}, {"0.1.0", 5}, {"", 6}, {"dev (x)", 7}}
	if !slices.Equal(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
	if _, ok := ParseVersion("1.0.1 (1)"); ok {
		t.Error("a build number is accepted in the version settings")
	}
}
