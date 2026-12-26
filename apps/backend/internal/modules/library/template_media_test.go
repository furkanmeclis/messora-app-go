package library

import (
	"slices"
	"testing"
)

func TestHeaderImages(t *testing.T) {
	for in, want := range map[string][]string{
		`[{"type":"HEADER","format":"IMAGE","example":{"header_handle":["https://scontent.whatsapp.net/a.jpg"]}},{"type":"BODY","text":"x","example":{"body_text":[["a"]]}}]`:                                                             {"https://scontent.whatsapp.net/a.jpg"},
		`[{"type":"CAROUSEL","cards":[{"components":[{"type":"header","format":"image","example":{"header_handle":["https://a/1"]}}]},{"components":[{"type":"HEADER","format":"IMAGE","example":{"header_handle":["https://a/2"]}}]}]}]`: {"https://a/1", "https://a/2"},
		`[{"type":"HEADER","format":"VIDEO","example":{"header_handle":["https://a/v.mp4"]}}]`:                                                                                                                                            nil,
		`[{"type":"HEADER","format":"IMAGE","example":{"header_handle":["4::aW1hZ2U="]}}]`:                                                                                                                                                nil,
		`[{"type":"HEADER","format":"IMAGE"}]`:                                           nil,
		`[{"type":"HEADER","format":"IMAGE","example":{"header_handle":"https://a/1"}}]`: nil,
		`[]`: nil, `{}`: nil,
	} {
		if got := headerImages([]byte(in)); !slices.Equal(got, want) {
			t.Errorf("%s: %v", in, got)
		}
	}
}

func TestTemplateImageHosts(t *testing.T) {
	c := metaImages()
	for raw, ok := range map[string]bool{
		"https://scontent.whatsapp.net/v/a.jpg?x=1":     true,
		"https://scontent-ist1-1.xx.fbcdn.net/a.jpg":    true,
		"https://lookaside.fbsbx.com/a":                 true,
		"http://scontent.whatsapp.net/a.jpg":            false,
		"https://scontent.whatsapp.net:8443/a.jpg":      false,
		"https://evilwhatsapp.net/a.jpg":                false,
		"https://scontent.whatsapp.net.evil.test/a.jpg": false,
		"https://example.com/a.jpg":                     false,
		"https://127.0.0.1/a.jpg":                       false,
	} {
		if _, err := c.CheckURL(raw); (err == nil) != ok {
			t.Errorf("%s: %v", raw, err)
		}
	}
}
