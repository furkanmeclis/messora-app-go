package audit

import (
	"encoding/json"
	"testing"
)

func TestHideAIChoices(t *testing.T) {
	for _, c := range []struct{ action, in, want string }{
		{"ai.settings.update", `{"default_provider_id":[null,"platform"],"default_model":["","secret"],"enabled":[false,true]}`,
			`{"default_model":["","Messora AI"],"default_provider_id":[null,null],"enabled":[false,true]}`},
		{"ai.profile.update", `{"provider_id":["platform","own"],"model":["secret","deleted-model"]}`,
			`{"model":["Messora AI","Messora AI"],"provider_id":[null,null]}`},
		{"ai.profile.create", `{"model":[null,null],"name":["","Sales"]}`, `{"model":[null,null],"name":["","Sales"]}`},
		{"campaign.update", `{"model":["a","b"]}`, `{"model":["a","b"]}`},
	} {
		var m map[string]any
		if err := json.Unmarshal([]byte(c.in), &m); err != nil {
			t.Fatal(err)
		}
		HideAI(c.action, m)
		if got, _ := json.Marshal(m); string(got) != c.want {
			t.Errorf("%s %s\n got %s\nwant %s", c.action, c.in, got, c.want)
		}
	}
}
