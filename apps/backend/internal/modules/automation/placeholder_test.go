package automation

import "testing"

func TestUnknownPlaceholdersAreRefused(t *testing.T) {
	for text, ok := range map[string]bool{
		"Merhaba {{first_name}}, {{ name }}":                  true,
		"{{phone}} {{email}} {{var1}} {{var5}} {{message}}":   true,
		"{{attr:Müşteri}}":                                    false,
		"{{attr:city}} {{var:ai_message}} {{event:order_id}}": true,
		"Merhaba {{firstname}}":                               false,
		"Merhaba {{contact.name}}":                            false,
		"Merhaba {{First_Name}}":                              false,
		"{{var6}}":                                            false,
		"{{1}}":                                               false,
		"no { braces }":                                       true,
	} {
		_, err := Compile([]Step{{Type: "reply", Text: text}})
		if (err == nil) != ok {
			t.Errorf("reply %q: %v", text, err)
		}
		_, err = Compile([]Step{{Type: "send_email", To: "a@b.co", Subject: "x", Body: text}})
		if (err == nil) != ok {
			t.Errorf("e-mail %q: %v", text, err)
		}
	}
}
