package site

import (
	"bufio"
	"bytes"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// robots are the rules of a robots.txt (RFC 9309) that apply to us.
type robots struct {
	rules    []rule
	delay    time.Duration
	sitemaps []string
}

type rule struct {
	allow bool
	path  string
}

// maxDelay is the longest pause between two pages a site may ask for.
const maxDelay = 5 * time.Second

// parseRobots reads the groups of agent, or else those of "*".
func parseRobots(b []byte, agent string) robots {
	agent = strings.ToLower(agent)
	var own, star robots
	var ownFound bool
	var agents []string
	inRules := false
	sc := bufio.NewScanner(bytes.NewReader(bytes.TrimPrefix(b, []byte("\xef\xbb\xbf"))))
	sc.Buffer(nil, 64<<10)
	var maps []string
	for sc.Scan() {
		line, _, _ := strings.Cut(sc.Text(), "#")
		k, v, ok := strings.Cut(line, ":")
		if !ok {
			continue
		}
		k, v = strings.ToLower(strings.TrimSpace(k)), strings.TrimSpace(v)
		switch k {
		case "user-agent":
			if inRules {
				agents, inRules = nil, false
			}
			agents = append(agents, strings.ToLower(v))
			ownFound = ownFound || strings.ToLower(v) == agent
		case "sitemap":
			maps = append(maps, v)
		case "allow", "disallow", "crawl-delay":
			inRules = true
			for _, a := range agents {
				r := &star
				if a == agent {
					r = &own
				} else if a != "*" {
					continue
				}
				switch {
				case k == "crawl-delay":
					if s, err := strconv.ParseFloat(v, 64); err == nil && s > 0 {
						r.delay = min(time.Duration(min(s, 60)*float64(time.Second)), maxDelay)
					}
				case v != "" && len(r.rules) < 5000:
					r.rules = append(r.rules, rule{allow: k == "allow", path: v})
				}
			}
		}
	}
	out := star
	if ownFound {
		out = own
	}
	out.sitemaps = maps
	return out
}

// allowed reports whether u may be read: the longest matching rule decides,
// allow wins a tie.
func (r robots) allowed(u *url.URL) bool {
	path := u.EscapedPath()
	if path == "" {
		path = "/"
	}
	if u.RawQuery != "" {
		path += "?" + u.RawQuery
	}
	best, allow := -1, true
	for _, x := range r.rules {
		if len(x.path) < best || !matches(x.path, path) {
			continue
		}
		if len(x.path) > best || x.allow {
			best, allow = len(x.path), x.allow
		}
	}
	return allow
}

// matches applies a rule's pattern: a prefix with "*" for anything and "$"
// for the end.
func matches(pattern, path string) bool {
	end := strings.HasSuffix(pattern, "$")
	parts := strings.Split(strings.TrimSuffix(pattern, "$"), "*")
	if !strings.HasPrefix(path, parts[0]) {
		return false
	}
	rest := path[len(parts[0]):]
	for i, p := range parts[1:] {
		if end && i == len(parts)-2 {
			return strings.HasSuffix(rest, p)
		}
		j := strings.Index(rest, p)
		if j < 0 {
			return false
		}
		rest = rest[j+len(p):]
	}
	return !end || rest == ""
}
