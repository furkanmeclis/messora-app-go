package mcp

import (
	"net"
	"net/url"
	"slices"
	"strings"
)

// Brand is an AI client Messora recognises: the consent screen and the
// connected apps list show its name and logo (frontend/public/mcp-clients).
type Brand struct {
	Key  string
	Name string
	// Hosts are the https hosts of its redirect addresses (sub-domains
	// included), Schemes its private-use URI schemes (desktop apps).
	Hosts   []string
	Schemes []string
	// Names are lower-case words of client_name that name it.
	Names []string
}

// Brands lists the recognised clients. A client is recognised by where
// its codes go (a redirect address on the brand's own domain or app
// scheme); a matching name alone counts only for apps on the member's own
// computer (loopback redirects), never for a web address elsewhere.
var Brands = []Brand{
	{Key: "claude", Name: "Claude", Hosts: []string{"claude.ai", "claude.com"}, Names: []string{"claude"}},
	{Key: "chatgpt", Name: "ChatGPT", Hosts: []string{"chatgpt.com", "chat.openai.com", "platform.openai.com"}, Names: []string{"chatgpt", "openai"}},
	{Key: "cursor", Name: "Cursor", Hosts: []string{"cursor.com", "cursor.sh"}, Schemes: []string{"cursor"}, Names: []string{"cursor"}},
	{Key: "vscode", Name: "Visual Studio Code", Hosts: []string{"vscode.dev"}, Schemes: []string{"vscode", "vscode-insiders"},
		Names: []string{"visual studio code", "vs code", "vscode"}},
	{Key: "windsurf", Name: "Windsurf", Hosts: []string{"windsurf.com", "codeium.com"}, Schemes: []string{"windsurf"}, Names: []string{"windsurf", "codeium"}},
	{Key: "gemini", Name: "Gemini", Hosts: []string{"gemini.google.com"}, Names: []string{"gemini"}},
	{Key: "lechat", Name: "Le Chat", Hosts: []string{"chat.mistral.ai"}, Names: []string{"le chat", "mistral"}},
	{Key: "perplexity", Name: "Perplexity", Hosts: []string{"perplexity.ai"}, Names: []string{"perplexity"}},
	{Key: "zed", Name: "Zed", Hosts: []string{"zed.dev"}, Schemes: []string{"zed"}, Names: []string{"zed"}},
	{Key: "n8n", Name: "n8n", Hosts: []string{"n8n.cloud"}, Names: []string{"n8n"}},
}

// Recognition is what the consent screen says about a client.
type Recognition struct {
	// Brand is the recognised client's key ("" for an unknown client).
	Brand string
	// Verified: the redirect addresses belong to the brand (or to the
	// member's own computer for a brand-named local app).
	Verified bool
	// Claims is the brand an unknown client's name claims while its codes
	// go elsewhere (shown as a warning; Brand stays "").
	Claims string
}

// RecogniseClient decides how a client is shown from its registered name
// and redirect addresses.
func RecogniseClient(name string, redirectURIs []string) Recognition {
	for _, b := range Brands {
		if slices.ContainsFunc(redirectURIs, func(u string) bool { return b.ownsRedirect(u) }) {
			return Recognition{Brand: b.Key, Verified: true}
		}
	}
	lower := strings.ToLower(name)
	for _, b := range Brands {
		if !slices.ContainsFunc(b.Names, func(n string) bool { return containsWord(lower, n) }) {
			continue
		}
		if len(redirectURIs) > 0 && !slices.ContainsFunc(redirectURIs, func(u string) bool { return !isLoopbackRedirect(u) }) {
			return Recognition{Brand: b.Key, Verified: true}
		}
		return Recognition{Claims: b.Key}
	}
	return Recognition{}
}

// BrandByKey returns the brand with key.
func BrandByKey(key string) (Brand, bool) {
	for _, b := range Brands {
		if b.Key == key {
			return b, true
		}
	}
	return Brand{}, false
}

func (b Brand) ownsRedirect(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil {
		return false
	}
	scheme := strings.ToLower(u.Scheme)
	if slices.Contains(b.Schemes, scheme) {
		return true
	}
	if scheme != "https" {
		return false
	}
	host := strings.ToLower(u.Hostname())
	return slices.ContainsFunc(b.Hosts, func(h string) bool { return host == h || strings.HasSuffix(host, "."+h) })
}

// containsWord reports whether s contains w as a whole word (or words).
func containsWord(s, w string) bool {
	for i := 0; ; {
		j := strings.Index(s[i:], w)
		if j < 0 {
			return false
		}
		start, end := i+j, i+j+len(w)
		if (start == 0 || !isWordByte(s[start-1])) && (end == len(s) || !isWordByte(s[end])) {
			return true
		}
		i = start + 1
	}
}

func isWordByte(c byte) bool {
	return c >= 'a' && c <= 'z' || c >= '0' && c <= '9'
}

// isLoopbackRedirect reports an http redirect to the member's own
// computer (RFC 8252 §7.3).
func isLoopbackRedirect(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "http" {
		return false
	}
	return isLoopbackHost(u.Hostname())
}

func isLoopbackHost(h string) bool {
	if strings.EqualFold(h, "localhost") {
		return true
	}
	ip := net.ParseIP(h)
	return ip != nil && ip.IsLoopback()
}

// validRedirectURI checks a redirect address at registration: absolute,
// no fragment; https anywhere, http only to the loopback interface, or a
// private-use scheme of a desktop app (reverse domain or app name, never
// javascript:, data:, file: and the like).
func validRedirectURI(raw string) bool {
	if len(raw) > 500 {
		return false
	}
	u, err := url.Parse(raw)
	if err != nil || u.Scheme == "" || u.Fragment != "" || strings.Contains(raw, "#") {
		return false
	}
	switch scheme := strings.ToLower(u.Scheme); scheme {
	case "https":
		return u.Host != "" && u.User == nil
	case "http":
		return u.User == nil && isLoopbackHost(u.Hostname())
	case "javascript", "data", "file", "vbscript", "blob", "about", "ftp", "ws", "wss", "mailto", "tel":
		return false
	default:
		// Private-use schemes (RFC 8252 §7.1): letters, digits, + - .
		for _, c := range scheme {
			if (c < 'a' || c > 'z') && (c < '0' || c > '9') && c != '+' && c != '-' && c != '.' {
				return false
			}
		}
		return len(scheme) >= 3
	}
}

// redirectMatches compares the redirect address of an authorization
// request with a registered one: exactly, except that a loopback address
// may use any port (RFC 8252 §7.3: native apps pick a free port).
func redirectMatches(registered, requested string) bool {
	if registered == requested {
		return true
	}
	if !isLoopbackRedirect(registered) || !isLoopbackRedirect(requested) {
		return false
	}
	a, err1 := url.Parse(registered)
	b, err2 := url.Parse(requested)
	if err1 != nil || err2 != nil {
		return false
	}
	return strings.EqualFold(a.Hostname(), b.Hostname()) && a.Path == b.Path && a.RawQuery == b.RawQuery
}
