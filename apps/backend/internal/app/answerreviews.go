package app

import (
	"context"

	"github.com/furkanmeclis/messora-app-go/internal/modules/ai"
	"github.com/furkanmeclis/messora-app-go/internal/modules/knowledge"
)

// reviewSources finds the passages of the approved knowledge base a review
// compares an answer with (docs/ANSWER_REVIEWS.md); none while the company
// has no knowledge base.
func reviewSources(k *knowledge.Service) func(ctx context.Context, question, answer string) ([]ai.ReviewSource, error) {
	return func(ctx context.Context, question, answer string) ([]ai.ReviewSource, error) {
		if ok, err := k.Active(ctx); err != nil || !ok {
			return nil, err
		}
		hits, err := k.Search(ctx, question, answer, nil)
		if err != nil {
			return nil, err
		}
		out := make([]ai.ReviewSource, len(hits))
		for i, h := range hits {
			out[i] = ai.ReviewSource{Ref: h.Ref(), Title: h.Title, Text: h.Content}
		}
		return out, nil
	}
}
