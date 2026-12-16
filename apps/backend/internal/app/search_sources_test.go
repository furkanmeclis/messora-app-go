package app

import (
	"encoding/json"
	"os"
	"testing"
)

// A category added to the extensions' schema needs its names here.
func TestEveryMarketCategoryHasSearchWords(t *testing.T) {
	raw, err := os.ReadFile("../../../../extensions/schema/extension.schema.json")
	if err != nil {
		t.Fatal(err)
	}
	var schema struct {
		Properties struct {
			Categories struct {
				Items struct {
					Enum []string `json:"enum"`
				} `json:"items"`
			} `json:"categories"`
		} `json:"properties"`
	}
	if err := json.Unmarshal(raw, &schema); err != nil {
		t.Fatal(err)
	}
	cats := schema.Properties.Categories.Items.Enum
	if len(cats) == 0 {
		t.Fatal("no categories in the schema")
	}
	for _, c := range cats {
		if categoryWords[c] == "" {
			t.Errorf("%s: no words", c)
		}
	}
	if len(categoryWords) != len(cats) {
		t.Errorf("%d entries for %d categories", len(categoryWords), len(cats))
	}
}
