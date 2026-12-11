// Package mobileapp is the server side of the mobile app's release 1.0.1
// (docs/MOBILE-101.md): the required and latest app versions (forced
// update), the app's own crash and error reports with their source maps,
// and the home-screen widgets' summary.
package mobileapp

import (
	"regexp"
	"strconv"
	"strings"
)

// Version is a parsed semantic version (major.minor.patch with an optional
// pre-release; build metadata is ignored).
type Version struct {
	Major, Minor, Patch int
	Pre                 string
}

var reVersion = regexp.MustCompile(`^v?(\d{1,6})(?:\.(\d{1,6}))?(?:\.(\d{1,6}))?(?:-([0-9A-Za-z.-]{1,40}))?(?:\+[0-9A-Za-z.-]{1,40})?$`)

// ParseVersion parses "1.0.1", "1.2", "2", "1.0.1-beta.2" or "v1.0.1+45";
// ok is false for anything else.
func ParseVersion(s string) (Version, bool) {
	m := reVersion.FindStringSubmatch(strings.TrimSpace(s))
	if m == nil {
		return Version{}, false
	}
	n := func(x string) int {
		if x == "" {
			return 0
		}
		v, _ := strconv.Atoi(x)
		return v
	}
	return Version{Major: n(m[1]), Minor: n(m[2]), Patch: n(m[3]), Pre: m[4]}, true
}

// String is the canonical form ("1.0.1", "1.0.1-beta.2").
func (v Version) String() string {
	s := strconv.Itoa(v.Major) + "." + strconv.Itoa(v.Minor) + "." + strconv.Itoa(v.Patch)
	if v.Pre != "" {
		s += "-" + v.Pre
	}
	return s
}

func cmpInt(a, b int) int {
	switch {
	case a < b:
		return -1
	case a > b:
		return 1
	}
	return 0
}

// Compare returns -1, 0 or 1 as v is older than, equal to or newer than w
// (semantic versioning precedence: a pre-release is older than its
// release).
func (v Version) Compare(w Version) int {
	if c := cmpInt(v.Major, w.Major); c != 0 {
		return c
	}
	if c := cmpInt(v.Minor, w.Minor); c != 0 {
		return c
	}
	if c := cmpInt(v.Patch, w.Patch); c != 0 {
		return c
	}
	switch {
	case v.Pre == w.Pre:
		return 0
	case v.Pre == "":
		return 1
	case w.Pre == "":
		return -1
	}
	a, b := strings.Split(v.Pre, "."), strings.Split(w.Pre, ".")
	for i := 0; i < len(a) && i < len(b); i++ {
		x, xerr := strconv.Atoi(a[i])
		y, yerr := strconv.Atoi(b[i])
		switch {
		case xerr == nil && yerr == nil:
			if c := cmpInt(x, y); c != 0 {
				return c
			}
		case xerr == nil: // numeric identifiers are older
			return -1
		case yerr == nil:
			return 1
		default:
			if c := strings.Compare(a[i], b[i]); c != 0 {
				return c
			}
		}
	}
	return cmpInt(len(a), len(b))
}

// CompareStrings compares two version strings; ok is false when either
// does not parse.
func CompareStrings(a, b string) (c int, ok bool) {
	va, okA := ParseVersion(a)
	vb, okB := ParseVersion(b)
	if !okA || !okB {
		return 0, false
	}
	return va.Compare(vb), true
}

// Below reports whether version is older than minimum. An empty minimum
// requires nothing; a version that does not parse is not counted as below
// (the app reports a version only when it knows it).
func Below(version, minimum string) bool {
	if strings.TrimSpace(minimum) == "" {
		return false
	}
	c, ok := CompareStrings(version, minimum)
	return ok && c < 0
}
