package ai

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
)

// Pictures in a request (docs/AI.md "Pictures"). Not every model sees them:
// for one the catalogue says does not, and for one that refuses them, the
// pictures are replaced by a note, so the model can say so instead of
// guessing, and Response.ImagesUnseen tells the caller.

// Image is a picture of a user message.
type Image struct {
	MIME string `json:"mime"` // image/jpeg or image/png
	Data []byte `json:"-"`
}

// ImageEdge is the longest edge of a picture given to a model, in pixels:
// more is scaled down by the providers and only costs.
const ImageEdge = 1568

// unseen stands for pictures the model does not get.
const unseen = "[%d picture(s) were attached here, but the AI model in use cannot see pictures. Say plainly that you cannot see them; never guess what they show.]"

func (i Image) dataURL() string {
	return "data:" + i.MIME + ";base64," + base64.StdEncoding.EncodeToString(i.Data)
}

func hasImages(req Request) bool {
	for _, m := range req.Messages {
		if len(m.Images) > 0 {
			return true
		}
	}
	return false
}

func withoutImages(req Request) Request {
	msgs := make([]Message, len(req.Messages))
	for i, m := range req.Messages {
		if n := len(m.Images); n > 0 {
			m.Text = strings.TrimSpace(m.Text + "\n" + fmt.Sprintf(unseen, n))
			m.Images = nil
		}
		msgs[i] = m
	}
	req.Messages = msgs
	return req
}

// sees reports whether the route's model sees pictures; nil = unknown.
func (s *Service) sees(ctx context.Context, rt route) *bool {
	if rt.platform == nil {
		return nil
	}
	raw, err := s.q.PlatformAIModelCapabilities(ctx, db.PlatformAIModelCapabilitiesParams{ProviderID: rt.platform.ID, ModelID: rt.model})
	if err != nil {
		if !errors.Is(err, pgx.ErrNoRows) {
			s.log.WarnContext(ctx, "ai model capabilities", "err", err)
		}
		return nil
	}
	var c Capabilities
	_ = json.Unmarshal(raw, &c)
	return c.Vision
}

// AssistantSees reports whether the assistant's model sees pictures; nil =
// unknown.
func (s *Service) AssistantSees(ctx context.Context) *bool {
	rt, err := s.assistRoute(ctx)
	if err != nil {
		return nil
	}
	return s.sees(ctx, rt)
}

// callWithImages runs call on req. Pictures the model cannot see are left
// out; when a provider refuses a request with pictures as invalid, it is
// tried once more without them.
func (s *Service) callWithImages(ctx context.Context, rt route, req Request, call func(Request) (Response, error)) (Response, error) {
	if !hasImages(req) {
		return call(req)
	}
	if can := s.sees(ctx, rt); can != nil && !*can || can == nil && Kind(rt.platform.Kind) == KindDeepSeek {
		res, err := call(withoutImages(req))
		res.ImagesUnseen = true
		return res, err
	}
	res, err := call(req)
	if KindOf(err) != KindBadRequest {
		return res, err
	}
	first := res.Usage
	res, err = call(withoutImages(req))
	res.Usage = first.Add(res.Usage)
	res.ImagesUnseen = true
	return res, err
}
