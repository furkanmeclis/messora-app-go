package mcp

import (
	"encoding/json"
	"testing"
)

func TestWithoutIcons(t *testing.T) {
	for in, want := range map[string]string{
		`[{"key":"a","icon_svg":"<svg/>"},{"key":"b"}]`: `[{"key":"a"},{"key":"b"}]`,
		`{"key":"a","icon_svg":"<svg/>"}`:               `{"key":"a"}`,
		`{"key":"a"}`:                                   `{"key":"a"}`,
		`[]`:                                            `[]`,
		`"text"`:                                        `"text"`,
	} {
		if got := string(withoutIcons(json.RawMessage(in))); got != want {
			t.Errorf("%s: got %s, want %s", in, got, want)
		}
	}
}
