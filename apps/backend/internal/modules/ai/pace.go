package ai

import (
	"fmt"
	"math/rand/v2"
	"time"
	"unicode/utf8"
)

// MaxReplySeconds bounds how long a profile may hold a reply back.
const MaxReplySeconds = 120

// typingRunes is about how many characters a person writes in a second.
const typingRunes = 8

// maxQuiet bounds how long a customer must have been silent before the AI
// composes an answer.
const maxQuiet = 15 * time.Second

// ReplyPace is how fast a profile answers (docs/AI.md "Natural reply speed"):
// off, a reply is sent when it is ready; on, MinSeconds to MaxSeconds after
// the customer's last message. It changes when a reply is sent and never what
// it says: the AI still discloses itself as the profile says.
type ReplyPace struct {
	Enabled    bool `json:"enabled"`
	MinSeconds int  `json:"min_seconds"`
	MaxSeconds int  `json:"max_seconds"`
	// ByLength waits longer for a longer reply instead of at random.
	ByLength bool `json:"by_length"`
	// Typing shows "typing…" in the customer's WhatsApp meanwhile.
	Typing bool `json:"typing"`
}

// DefaultReplyPace is the pace of a profile nobody changed: off.
func DefaultReplyPace() ReplyPace {
	return ReplyPace{MinSeconds: 5, MaxSeconds: 20, ByLength: true, Typing: true}
}

func (p *ReplyPace) validate() error {
	switch {
	case p == nil:
	case p.MinSeconds < 0 || p.MinSeconds > MaxReplySeconds:
		return &FieldError{"reply_pace.min_seconds", fmt.Sprintf("Use 0 to %d seconds.", MaxReplySeconds)}
	case p.MaxSeconds < 1 || p.MaxSeconds > MaxReplySeconds:
		return &FieldError{"reply_pace.max_seconds", fmt.Sprintf("Use 1 to %d seconds.", MaxReplySeconds)}
	case p.MaxSeconds < p.MinSeconds:
		return &FieldError{"reply_pace.max_seconds", "The longest wait cannot be shorter than the shortest."}
	}
	return nil
}

// On reports whether replies are held back.
func (p *ReplyPace) On() bool { return p != nil && p.Enabled }

// Quiet is how long the customer must have been silent before the AI
// composes, at least usual: somebody who writes several messages gets one
// answer.
func (p *ReplyPace) Quiet(usual time.Duration) time.Duration {
	if !p.On() {
		return usual
	}
	return max(usual, min(time.Duration(p.MinSeconds)*time.Second, maxQuiet))
}

// Longest is the longest wait.
func (p *ReplyPace) Longest() time.Duration {
	if !p.On() {
		return 0
	}
	return time.Duration(p.MaxSeconds) * time.Second
}

// Wait is how long after the customer's last message reply is sent.
func (p *ReplyPace) Wait(reply string) time.Duration {
	if !p.On() {
		return 0
	}
	low, high := time.Duration(p.MinSeconds)*time.Second, p.Longest()
	d := low + time.Duration(rand.Float64()*float64(high-low)) //nolint:gosec // no secret
	if p.ByLength {
		writing := time.Duration(utf8.RuneCountInString(reply)) * time.Second / typingRunes
		d = low + time.Duration((0.8+0.4*rand.Float64())*float64(writing)) //nolint:gosec // no secret
	}
	return min(max(d, low), high)
}
