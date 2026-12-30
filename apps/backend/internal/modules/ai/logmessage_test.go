package ai

import (
	"strings"
	"testing"
)

func TestLogMessageKeepsTheConversationOut(t *testing.T) {
	req := Request{Messages: []Message{{Role: RoleUser, Text: "Siparişim gelmedi\nadresim Lale Sokak"}}}
	got := logMessage(`messages.3: "Siparişim gelmedi" near ayse@example.com, +90 555 111 22 33: must end with a user message `+
		`"`+strings.Repeat("x", 50)+`"`, req)
	for _, s := range []string{"Sipariş", "example.com", "555", "xxxx"} {
		if strings.Contains(got, s) {
			t.Errorf("%q in %q", s, got)
		}
	}
	if !strings.Contains(got, "messages.3") || !strings.Contains(got, "must end with a user message") {
		t.Errorf("cause lost: %q", got)
	}
	if n := len([]rune(logMessage(strings.Repeat("a b ", 200), Request{}))); n > 201 {
		t.Errorf("length %d", n)
	}
}
