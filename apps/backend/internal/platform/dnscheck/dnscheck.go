// Package dnscheck looks DNS records up at the zone's own name servers.
//
// Domain verification asks for a record the owner has just added. A
// recursive resolver (the cloud provider's, the host's) that answered
// "no such record" a moment earlier keeps that answer for the zone's
// negative TTL, often an hour, so a correct record would still fail. The
// zone's authoritative servers have no such cache.
package dnscheck

import (
	"context"
	"errors"
	"net"
	"strings"
	"time"
)

// Resolver looks records up at the authoritative servers of a name's zone,
// falling back to the system resolver when none can be reached.
type Resolver struct {
	// LookupNS and LookupIP resolve the zone's servers (the system
	// resolver when nil); tests replace them.
	LookupNS func(ctx context.Context, name string) ([]*net.NS, error)
	LookupIP func(ctx context.Context, host string) ([]net.IPAddr, error)
	// TXTAt queries one server (a direct DNS query when nil).
	TXTAt func(ctx context.Context, server, name string) ([]string, error)
	// Fallback is the system resolver's lookup (net.DefaultResolver when nil).
	Fallback func(ctx context.Context, name string) ([]string, error)
}

// LookupTXT returns the TXT records of name as its zone's servers see them.
func (r Resolver) LookupTXT(ctx context.Context, name string) ([]string, error) {
	servers := r.zoneServers(ctx, name)
	var lastErr error
	for _, s := range servers {
		recs, err := r.txtAt(ctx, s, name)
		if err == nil {
			return recs, nil
		}
		var dnsErr *net.DNSError
		if errors.As(err, &dnsErr) && dnsErr.IsNotFound {
			// An authoritative "no such record" is the answer.
			return nil, err
		}
		lastErr = err
	}
	fb := r.Fallback
	if fb == nil {
		fb = net.DefaultResolver.LookupTXT
	}
	recs, err := fb(ctx, name)
	if err != nil && lastErr != nil && len(servers) > 0 {
		return nil, err
	}
	return recs, err
}

// zoneServers finds the name servers of the closest enclosing zone that
// has any (walking up from name), as host:53 addresses.
func (r Resolver) zoneServers(ctx context.Context, name string) []string {
	lookupNS := r.LookupNS
	if lookupNS == nil {
		lookupNS = net.DefaultResolver.LookupNS
	}
	lookupIP := r.LookupIP
	if lookupIP == nil {
		lookupIP = net.DefaultResolver.LookupIPAddr
	}
	labels := strings.Split(strings.TrimSuffix(name, "."), ".")
	for i := 0; i < len(labels)-1; i++ {
		zone := strings.Join(labels[i:], ".")
		ns, err := lookupNS(ctx, zone)
		if err != nil || len(ns) == 0 {
			continue
		}
		var out []string
		for _, n := range ns {
			ips, err := lookupIP(ctx, strings.TrimSuffix(n.Host, "."))
			if err != nil {
				continue
			}
			for _, ip := range ips {
				out = append(out, net.JoinHostPort(ip.IP.String(), "53"))
			}
		}
		return out
	}
	return nil
}

func (r Resolver) txtAt(ctx context.Context, server, name string) ([]string, error) {
	if r.TXTAt != nil {
		return r.TXTAt(ctx, server, name)
	}
	d := net.Dialer{Timeout: 3 * time.Second}
	res := &net.Resolver{PreferGo: true, Dial: func(ctx context.Context, network, _ string) (net.Conn, error) {
		return d.DialContext(ctx, network, server)
	}}
	return res.LookupTXT(ctx, name)
}
