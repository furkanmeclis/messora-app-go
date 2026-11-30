package tenant

import (
	"context"
	"net"
	"net/url"
	"strings"
)

// HostKind says what a request host is.
type HostKind int

// Host kinds. A tenant host is a row of tenant_domains; the platform hosts
// derive from the base domain (TENANT_BASE_DOMAIN).
const (
	// HostUnknown: neither a platform host nor a known tenant domain.
	HostUnknown HostKind = iota
	// HostTenant: a company's sub-domain or verified custom domain.
	HostTenant
	// HostPlatform: the bare base domain and www. (the marketing site is
	// routed there in front of the app; the API serves them tenant-less,
	// like sign-up).
	HostPlatform
	// HostAdmin: admin.<base>, the platform admin panel.
	HostAdmin
	// HostShared: app.<base>, the shared app host (Phase 17 WP10). Without
	// credentials it is the public platform address (sign-in, sign-up,
	// verification, password reset); a session or an API key brings its
	// own tenant, which is authoritative there. Every plan works here; only
	// tenants with own hosts (custom_domain, Kurumsal) also have addresses
	// of their own.
	HostShared
)

func (k HostKind) String() string {
	switch k {
	case HostTenant:
		return "tenant"
	case HostPlatform:
		return "platform"
	case HostAdmin:
		return "admin"
	case HostShared:
		return "shared"
	}
	return "unknown"
}

// AdminLabel is the sub-domain of the platform admin panel.
const AdminLabel = "admin"

// SharedLabel is the sub-domain of the shared app host.
const SharedLabel = "app"

// Hosts knows the platform's addresses: the base domain whose sub-domains
// are the tenants, the admin host, and how links are built (the scheme and
// port of PUBLIC_APP_URL, so a development stack on http://localhost:8090
// links to http://acme.messora.localhost:8090).
type Hosts struct {
	// Base is the platform domain (e.g. messora.tech); empty disables the
	// platform hosts.
	Base   string
	scheme string
	port   string
}

// NewHosts derives the platform addresses from PUBLIC_APP_URL and the base
// domain.
func NewHosts(publicAppURL, base string) Hosts {
	h := Hosts{Base: NormalizeHost(base), scheme: "https"}
	if u, err := url.Parse(publicAppURL); err == nil && u.Host != "" {
		if u.Scheme == "http" {
			h.scheme = "http"
		}
		h.port = u.Port()
	}
	return h
}

// Secure reports whether links use https.
func (h Hosts) Secure() bool { return h.scheme == "https" }

// Admin returns the admin panel host ("" without a base domain).
func (h Hosts) Admin() string {
	if h.Base == "" {
		return ""
	}
	return AdminLabel + "." + h.Base
}

// TenantHost returns the platform sub-domain of slug ("" without a base
// domain).
func (h Hosts) TenantHost(slug string) string {
	if h.Base == "" {
		return ""
	}
	return slug + "." + h.Base
}

// Kind classifies host without looking up tenant domains: HostAdmin,
// HostShared, HostPlatform, or HostTenant for anything else (which may
// still be unknown).
func (h Hosts) Kind(host string) HostKind {
	host = NormalizeHost(host)
	if h.Base == "" || host == "" {
		return HostTenant
	}
	switch host {
	case h.Admin():
		return HostAdmin
	case h.SharedHost():
		return HostShared
	case h.Base, "www." + h.Base:
		return HostPlatform
	}
	return HostTenant
}

// URL returns the origin of host: scheme://host[:port].
func (h Hosts) URL(host string) string {
	if h.port != "" {
		host = net.JoinHostPort(host, h.port)
	}
	return h.scheme + "://" + host
}

// WorkspaceOrigin is the origin of a workspace sub-domain with the
// placeholder {workspace} (e.g. https://{workspace}.messora.tech), or ""
// without a base domain.
func (h Hosts) WorkspaceOrigin() string {
	if h.Base == "" {
		return ""
	}
	return h.URL("{workspace}." + h.Base)
}

// SharedHost is the shared app host (app.<base>), or "" without a base
// domain.
func (h Hosts) SharedHost() string {
	if h.Base == "" {
		return ""
	}
	return SharedLabel + "." + h.Base
}

// SharedURL is the origin of the shared app host (https://app.<base>), or
// "" without a base domain: where every workspace without hosts of its own
// is used, and the public platform address (sign-in, sign-up).
func (h Hosts) SharedURL() string {
	if h.Base == "" {
		return ""
	}
	return h.URL(h.SharedHost())
}

// PlatformURL is SharedURL (the public platform address).
func (h Hosts) PlatformURL() string { return h.SharedURL() }

// LinkOrigin is the origin a workspace's links and e-mails point at: its
// own primary host when it may serve hosts of its own (ownHosts: the
// custom_domain feature, Kurumsal) and has one, else the shared app host,
// else primaryHost or fallback (PUBLIC_APP_URL) without a base domain.
// shared reports the shared host: links there name the workspace
// (?workspace=<id>), since the host does not.
func (h Hosts) LinkOrigin(ownHosts bool, primaryHost, fallback string) (origin string, shared bool) {
	switch {
	case ownHosts && primaryHost != "":
		return h.URL(primaryHost), false
	case h.Base != "":
		return h.SharedURL(), true
	case primaryHost != "":
		return h.URL(primaryHost), false
	}
	return strings.TrimRight(fallback, "/"), false
}

// WorkspaceParam is the query parameter of links into the shared host that
// name their workspace (the panel forwards it as WorkspaceHeader).
const WorkspaceParam = "workspace"

// AdminURL is the origin of the admin panel ("" without a base domain).
func (h Hosts) AdminURL() string {
	if h.Base == "" {
		return ""
	}
	return h.URL(h.Admin())
}

// IsPlatformLabel reports whether host is one of the platform's own
// addresses under base (used to keep them out of tenant_domains).
func (h Hosts) IsPlatformLabel(host string) bool {
	k := h.Kind(host)
	return k == HostAdmin || k == HostPlatform || k == HostShared || (h.Base != "" && strings.HasSuffix(NormalizeHost(host), "."+h.Base) &&
		IsReserved(strings.TrimSuffix(NormalizeHost(host), "."+h.Base)))
}

type hostKindKey struct{}

// WithHostKind records what kind of host the request came to.
func WithHostKind(ctx context.Context, k HostKind) context.Context {
	return context.WithValue(ctx, hostKindKey{}, k)
}

// HostKindOf returns the kind of host the request came to (HostUnknown
// outside requests).
func HostKindOf(ctx context.Context) HostKind {
	k, _ := ctx.Value(hostKindKey{}).(HostKind)
	return k
}
