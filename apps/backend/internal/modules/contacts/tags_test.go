package contacts

import "testing"

func TestRenameTag(t *testing.T) {
	cases := []struct{ in, want string }{
		{`{"op":"and","rules":[{"field":"tag","operator":"has","value":"Şikayet"},{"field":"name","operator":"eq","value":"Şikayet"}]}`,
			`{"op":"and","rules":[{"field":"tag","operator":"has","value":"Destek"},{"field":"name","operator":"eq","value":"Şikayet"}]}`},
		{`{"field":"tag","operator":"has_any","value":["Destek","sikayet","vip"]}`, `{"field":"tag","operator":"has_any","value":["Destek","vip"]}`},
		{`{"field":"tag","operator":"is_set"}`, ""},
		{`[{"type":"condition","if":{"field":"contact.tag","operator":"equals","value":"şikayet"},"then":[{"type":"add_tag","tag":"Şikâyet"}]}]`,
			`[{"if":{"field":"contact.tag","operator":"equals","value":"Destek"},"then":[{"tag":"Destek","type":"add_tag"}],"type":"condition"}]`},
		{`{"type":"http_request","headers":{"tag":"şikayet"},"seconds":2592000}`, ""},
	}
	for _, tc := range cases {
		out, changed, err := renameTag([]byte(tc.in), "Şikayet", "Destek")
		if err != nil || changed != (tc.want != "") {
			t.Fatalf("%s: changed %v, %v", tc.in, changed, err)
		}
		if want := tc.want; want != "" && string(out) != want {
			t.Errorf("%s\n got %s\nwant %s", tc.in, out, want)
		}
	}
}
