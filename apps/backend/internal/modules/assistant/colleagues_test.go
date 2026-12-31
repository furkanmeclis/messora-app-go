package assistant

import (
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// Only what the member typed may go to a colleague: neither an option the
// model wrote nor what a file is called.
func TestForeignWord(t *testing.T) {
	said := typed([]db.AssistantMessage{
		{Role: "user", Parts: encodeParts([]Part{{Type: PartText, Text: "Mehmet'e sor: Işıklı vitrin ne zaman gelir?"},
			{Type: PartFile, File: &FileRef{Name: "Zeynep.pdf"}}})},
		{Role: "assistant", Parts: encodeParts([]Part{{Type: PartText, Text: "Zeynep Yıldız yazdı"},
			{Type: PartTool, View: &View{Question: &Question{State: QuestionAnswered, Other: "depodaki"}}}})},
		{Role: "user", Parts: encodeParts([]Part{{Type: PartText, Text: "Zeynep Yıldız, depodaki"}})},
	})
	for question, want := range map[string]string{
		"Işıklı vitrin ne zaman gelir?":          "",
		"isikli vitrin NE ZAMAN gelir":           "",
		"depodaki vitrin ne zaman gelir":         "",
		"Zeynep Yıldız'ın vitrini ne zaman":      "zeynep",
		"vitrin ne zaman gelir +90 532 000 0000": "90",
	} {
		if got := foreignWord(question, said); got != want {
			t.Errorf("%q: %q, want %q", question, got, want)
		}
	}
}
