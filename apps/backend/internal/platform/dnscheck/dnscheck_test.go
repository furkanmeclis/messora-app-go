package dnscheck

import (
	"context"
	"errors"
	"net"
	"testing"
)

func fake(zones map[string][]string, records map[string][]string, servers map[string]bool) Resolver {
	return Resolver{
		LookupNS: func(_ context.Context, name string) ([]*net.NS, error) {
			var out []*net.NS
			for _, h := range zones[name] {
				out = append(out, &net.NS{Host: h})
			}
			if out == nil {
				return nil, &net.DNSError{Err: "no such host", Name: name, IsNotFound: true}
			}
			return out, nil
		},
		LookupIP: func(_ context.Context, host string) ([]net.IPAddr, error) {
			return []net.IPAddr{{IP: net.ParseIP("192.0.2.1")}}, nil
		},
		TXTAt: func(_ context.Context, server, name string) ([]string, error) {
			if !servers[server] {
				return nil, errors.New("timeout")
			}
			if r, ok := records[name]; ok {
				return r, nil
			}
			return nil, &net.DNSError{Err: "no such host", Name: name, IsNotFound: true}
		},
		Fallback: func(_ context.Context, name string) ([]string, error) {
			return []string{"from-cache"}, nil
		},
	}
}

// The record is read at the zone's own server, not from a cache that
// still remembers "no such record".
func TestReadsTheZoneServer(t *testing.T) {
	r := fake(map[string][]string{"otopoly.app": {"launch1.example."}},
		map[string][]string{"_messora.deneme.otopoly.app": {"messora-verify=abc"}},
		map[string]bool{"192.0.2.1:53": true})
	got, err := r.LookupTXT(context.Background(), "_messora.deneme.otopoly.app")
	if err != nil || len(got) != 1 || got[0] != "messora-verify=abc" {
		t.Fatalf("got %v, %v", got, err)
	}
}

func TestAuthoritativeNotFoundIsTheAnswer(t *testing.T) {
	r := fake(map[string][]string{"otopoly.app": {"launch1.example."}}, nil, map[string]bool{"192.0.2.1:53": true})
	if _, err := r.LookupTXT(context.Background(), "_messora.deneme.otopoly.app"); err == nil {
		t.Fatal("expected not found")
	}
}

func TestFallsBackWhenServersAreUnreachable(t *testing.T) {
	r := fake(map[string][]string{"otopoly.app": {"launch1.example."}}, nil, map[string]bool{})
	got, err := r.LookupTXT(context.Background(), "_messora.deneme.otopoly.app")
	if err != nil || len(got) != 1 || got[0] != "from-cache" {
		t.Fatalf("got %v, %v", got, err)
	}
}
