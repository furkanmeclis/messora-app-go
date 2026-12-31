package ai

import (
	"context"
	"encoding/base64"
	"strings"
	"testing"
)

// A picture reaches every provider in its own shape, before or beside the
// text of the same user message.
func TestPicturesReachTheProviders(t *testing.T) {
	s := emulator(t)
	data := []byte("\xff\xd8\xff picture")
	b64 := base64.StdEncoding.EncodeToString(data)
	for kind, c := range map[Kind]struct {
		provider, path string
		want           []string
	}{
		KindOpenAI:    {"openai", "/responses", []string{`"type":"input_image"`, `"image_url":"data:image/jpeg;base64,` + b64, `"type":"input_text"`}},
		KindAnthropic: {"anthropic", "/v1/messages", []string{`"type":"image"`, `"media_type":"image/jpeg"`, `"data":"` + b64}},
		KindGemini:    {"gemini", ":generateContent", []string{`"mimeType":"image/jpeg"`, `"data":"` + b64}},
	} {
		client, err := NewClient(cfgFor(s, kind))
		if err != nil {
			t.Fatal(err)
		}
		req := sampleRequest("model-x")
		req.Messages = []Message{{Role: RoleUser, Text: "Bu ne?", Images: []Image{{MIME: "image/jpeg", Data: data}}}}
		if _, err := client.Generate(context.Background(), req); err != nil {
			t.Fatalf("%s: %v", kind, err)
		}
		got, ok := s.Last(c.provider, c.path)
		if !ok {
			t.Fatalf("%s: no request", kind)
		}
		body := strings.ReplaceAll(string(got.Body), ": ", ":")
		for _, w := range append(c.want, "Bu ne?") {
			if !strings.Contains(body, w) {
				t.Errorf("%s: no %s in %s", kind, w, body)
			}
		}
	}
}

func TestPicturesAModelCannotSee(t *testing.T) {
	req := Request{Messages: []Message{{Role: RoleUser, Text: "Bu ne?", Images: []Image{{MIME: "image/png"}, {MIME: "image/png"}}}, {Role: RoleAssistant, Text: "…"}}}
	got := withoutImages(req)
	if hasImages(got) || !strings.HasPrefix(got.Messages[0].Text, "Bu ne?\n[2 picture(s)") || !strings.Contains(got.Messages[0].Text, "cannot see") {
		t.Errorf("messages %+v", got.Messages)
	}
	if !hasImages(req) || req.Messages[0].Text != "Bu ne?" {
		t.Error("the caller's request changed")
	}
}
