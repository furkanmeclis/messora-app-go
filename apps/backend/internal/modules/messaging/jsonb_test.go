package messaging

import "testing"

func TestStorableJSON(t *testing.T) {
	for in, want := range map[string]string{
		`{"a":"plain"}`:        `{"a":"plain"}`,
		`"a\u0000b"`:           `"ab"`,
		`"\\u0000 \\\u0000"`:   `"\\u0000 \\"`,
		`"\ud83d\ude00"`:       `"\ud83d\ude00"`,
		`"\uD83D\uDE00"`:       `"\uD83D\uDE00"`,
		`"\ud83d x"`:           `" x"`,
		`"\ude00"`:             `""`,
		`"\ud83d\ud83d\ude00"`: `"\ud83d\ude00"`,
		`"\ud83d\u0000\ude00"`: `""`,
		`"\u00fc\n\"\u011f"`:   `"\u00fc\n\"\u011f"`,
		"\"\xff\"":             "\"�\"",
		`"\u12`:                `"\u12`,
		`"\`:                   `"\`,
	} {
		if got := string(storableJSON([]byte(in))); got != want {
			t.Errorf("%s: %s, want %s", in, got, want)
		}
	}
}
