package audit

import (
	"encoding/json"
	"testing"
)

func TestHidePlatformChoices(t *testing.T) {
	own := &OwnAI{connections: map[string]bool{"own": true}, models: map[string]bool{"own-model": true}}
	for _, c := range []struct{ action, in, want string }{
		{"ai.settings.update", `{"default_provider_id":[null,"platform"],"default_model":["","secret"],"enabled":[false,true]}`,
			`{"default_model":["","Messora AI"],"default_provider_id":[null,null],"enabled":[false,true]}`},
		{"ai.profile.update", `{"provider_id":["platform","own"],"model":["secret","deleted-model"]}`,
			`{"model":["Messora AI","deleted-model"],"provider_id":[null,"own"]}`},
		{"ai.profile.update", `{"model":["own-model","secret"]}`, `{"model":["own-model","Messora AI"]}`},
		{"ai.profile.create", `{"model":[null,null],"name":["","Sales"]}`, `{"model":[null,null],"name":["","Sales"]}`},
		{"campaign.update", `{"model":["a","b"]}`, `{"model":["a","b"]}`},
	} {
		var m map[string]any
		if err := json.Unmarshal([]byte(c.in), &m); err != nil {
			t.Fatal(err)
		}
		own.Hide(c.action, m)
		if got, _ := json.Marshal(m); string(got) != c.want {
			t.Errorf("%s %s\n got %s\nwant %s", c.action, c.in, got, c.want)
		}
	}
}
