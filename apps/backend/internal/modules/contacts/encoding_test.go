package contacts

import (
	"os"
	"path/filepath"
	"testing"

	"golang.org/x/text/encoding/charmap"
)

func TestTurkishToUTF8(t *testing.T) {
	const text = "ad;şehir\nÇiğdem Işık;İzmir\n"
	turkish, err := charmap.Windows1254.NewEncoder().String(text)
	if err != nil {
		t.Fatal(err)
	}
	for name, tc := range map[string]struct{ in, want string }{
		"Turkish Excel":      {turkish, text},
		"UTF-8":              {text, text},
		"one faulty row":     {text + "a\xff;b\n", text + "a\xff;b\n"},
		"plain ASCII":        {"a;b\n", "a;b\n"},
		"binary with a zero": {"\x00\xff\xfe", "\x00\xff\xfe"},
	} {
		p := filepath.Join(t.TempDir(), "f.csv")
		if err := os.WriteFile(p, []byte(tc.in), 0o600); err != nil {
			t.Fatal(err)
		}
		if err := turkishToUTF8(p); err != nil {
			t.Fatal(name, err)
		}
		if got, _ := os.ReadFile(p); string(got) != tc.want {
			t.Errorf("%s: %q, want %q", name, got, tc.want)
		}
	}
}
