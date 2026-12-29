// Package autoreply recognises the automatic greeting and away messages
// that customers' WhatsApp Business apps send (docs/AUTO_REPLIES.md). Meta
// marks them in no way, so it is a guess from signals: how soon the reply
// came, what it says, whether the same text came before and whether our
// message was read at all. A company may turn it off, only label the
// messages, or also leave out what a customer message normally starts.
//
// It rather misses an automatic message than hides a customer: what is not
// clearly automatic is a real message, and a message that waits for a
// decision is in the inbox from the first moment.
package autoreply

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/consent"
	"github.com/furkanmeclis/messora-app-go/internal/modules/messaging"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Modes.
const (
	ModeOff   = "off"
	ModeLabel = "label" // only the label
	ModeApply = "apply" // the label and the chosen effects
)

// Signals of an automatic message.
const (
	SignalTiming   = "timing"
	SignalPhrase   = "phrase"
	SignalRepeated = "repeated"
	SignalNotRead  = "not_read"
)

// Limits of the settings.
const (
	MaxDelaySeconds = 60
	MaxPhrases      = 300
	MinPhraseLength = 4
	MaxPhraseLength = 120
	MaxMonthlyLimit = 100_000
)

// Timing is how soon after the delivery of our message a reply counts as
// fast, both ends included.
type Timing struct {
	Enabled    bool `json:"enabled"`
	MinSeconds int  `json:"min_seconds"`
	MaxSeconds int  `json:"max_seconds"`
}

// Phrases are the default lists without what the company removed, and what
// it added.
type Phrases struct {
	Enabled bool     `json:"enabled"`
	Added   []string `json:"added"`
	Removed []string `json:"removed"`
}

// Detection is how a message is recognised.
type Detection struct {
	Timing  Timing  `json:"timing"`
	Phrases Phrases `json:"phrases"`
	// Repeated: the same text came from the person before.
	Repeated bool `json:"repeated"`
	// NotRead: our message was not read when the reply came.
	NotRead bool `json:"not_read"`
	// MinSignals is how many of them must agree.
	MinSignals int `json:"min_signals"`
}

// Effects are what an automatic message does not do (ModeApply).
type Effects struct {
	Unread        bool       `json:"unread"`
	Notifications bool       `json:"notifications"`
	Campaign      bool       `json:"campaign"`
	Automation    bool       `json:"automation"`
	TagID         *uuid.UUID `json:"tag_id"`
}

// AI is the second opinion on messages the signals leave undecided. It is
// one for the workspace, also for numbers with settings of their own.
type AI struct {
	Enabled      bool `json:"enabled"`
	MonthlyLimit int  `json:"monthly_limit"`
}

// Settings are the settings of the workspace or of one number.
type Settings struct {
	Mode      string    `json:"mode"`
	Detection Detection `json:"detection"`
	Effects   Effects   `json:"effects"`
	AI        AI        `json:"ai"`

	phrases []phrase // compiled
}

// Defaults only label, on two agreeing signals.
func Defaults() Settings {
	return Settings{Mode: ModeLabel,
		Detection: Detection{Timing: Timing{Enabled: true, MaxSeconds: 5}, Phrases: Phrases{Enabled: true, Added: []string{}, Removed: []string{}},
			Repeated: true, NotRead: true, MinSignals: 2},
		AI: AI{MonthlyLimit: 500}}
}

// phrase is a phrase as written and as it is compared.
type phrase struct{ text, folded string }

// List is the phrases in use: the company's own first, then the defaults.
func (p Phrases) List() []string {
	gone := map[string]bool{}
	for _, r := range p.Removed {
		gone[consent.Normalize(r)] = true
	}
	out := slices.Clone(p.Added)
	for _, l := range PhraseLanguages {
		for _, d := range DefaultPhrases[l] {
			if !gone[consent.Normalize(d)] {
				out = append(out, d)
			}
		}
	}
	return out
}

// PhrasesOf turns the list a person saved into what differs from the
// defaults, so that a default added in a later version reaches everyone.
func PhrasesOf(enabled bool, list []string) Phrases {
	out := Phrases{Enabled: enabled, Added: []string{}, Removed: []string{}}
	want := map[string]bool{}
	for _, t := range list {
		want[consent.Normalize(t)] = true
	}
	known := map[string]bool{}
	for _, l := range PhraseLanguages {
		for _, d := range DefaultPhrases[l] {
			n := consent.Normalize(d)
			known[n] = true
			if !want[n] {
				out.Removed = append(out.Removed, d)
			}
		}
	}
	for _, t := range list {
		if n := consent.Normalize(t); !known[n] {
			known[n] = true
			out.Added = append(out.Added, strings.Join(strings.Fields(t), " "))
		}
	}
	return out
}

// Validate checks s.
func (s *Settings) Validate() error {
	if !slices.Contains([]string{ModeOff, ModeLabel, ModeApply}, s.Mode) {
		return apperr.Validation("mode", "Use off, label or apply.")
	}
	d := &s.Detection
	if d.Timing.MinSeconds < 0 || d.Timing.MinSeconds > MaxDelaySeconds {
		return apperr.Validation("detection.timing.min_seconds", fmt.Sprintf("Use 0 to %d seconds.", MaxDelaySeconds))
	}
	if d.Timing.MaxSeconds < d.Timing.MinSeconds || d.Timing.MaxSeconds > MaxDelaySeconds {
		return apperr.Validation("detection.timing.max_seconds", fmt.Sprintf("Use at least the minimum and at most %d seconds.", MaxDelaySeconds))
	}
	for _, t := range d.Phrases.Added {
		if len([]rune(consent.Normalize(t))) < 3 {
			return apperr.Validation("detection.phrases.list", "A phrase needs at least 3 letters or digits.")
		}
	}
	if len(d.Phrases.Added) > MaxPhrases {
		return apperr.Validation("detection.phrases.list", fmt.Sprintf("At most %d phrases of your own.", MaxPhrases))
	}
	for _, p := range d.Phrases.Added {
		if n := utf8.RuneCountInString(p); n > MaxPhraseLength || utf8.RuneCountInString(consent.Normalize(p)) < MinPhraseLength {
			return apperr.Validation("detection.phrases.list", fmt.Sprintf("A phrase has %d to %d characters.", MinPhraseLength, MaxPhraseLength))
		}
	}
	on := d.signals()
	if s.Mode != ModeOff && on == 0 {
		return apperr.Validation("detection", "Turn on at least one signal, or turn the recognition off.")
	}
	if d.MinSignals < 1 || d.MinSignals > max(on, 1) {
		return apperr.Validation("detection.min_signals", "Use at least 1 and at most the number of signals that are on.")
	}
	if s.Mode == ModeApply && s.Effects == (Effects{}) {
		return apperr.Validation("effects", "Choose at least one effect, or only label the messages.")
	}
	if s.AI.MonthlyLimit < 0 || s.AI.MonthlyLimit > MaxMonthlyLimit || (s.AI.Enabled && s.AI.MonthlyLimit == 0) {
		return apperr.Validation("ai.monthly_limit", fmt.Sprintf("Use 1 to %d messages a month.", MaxMonthlyLimit))
	}
	return nil
}

// signals counts the signals that are on.
func (d Detection) signals() int {
	n := 0
	for _, on := range []bool{d.Timing.Enabled, d.Phrases.Enabled, d.Repeated, d.NotRead} {
		if on {
			n++
		}
	}
	return n
}

// compile prepares the phrases for comparing.
func (s *Settings) compile() {
	s.phrases = nil
	if !s.Detection.Phrases.Enabled {
		return
	}
	for _, t := range s.Detection.Phrases.List() {
		if n := consent.Normalize(t); n != "" {
			s.phrases = append(s.phrases, phrase{text: t, folded: " " + n})
		}
	}
}

// skips are the consequences an automatic message is left without.
func (s Settings) skips() []string {
	out := []string{}
	if s.Mode != ModeApply {
		return out
	}
	for _, e := range []struct {
		on   bool
		what string
	}{{s.Effects.Unread, messaging.SkipUnread}, {s.Effects.Notifications, messaging.SkipNotifications},
		{s.Effects.Campaign, messaging.SkipCampaign}, {s.Effects.Automation, messaging.SkipAutomation}} {
		if e.on {
			out = append(out, e.what)
		}
	}
	return out
}

// tag is the tag an automatic message gives (nil: none).
func (s Settings) tag() *uuid.UUID {
	if s.Mode != ModeApply {
		return nil
	}
	return s.Effects.TagID
}

// settingsKey is the workspace's row; a number's own is settingsKey + "." +
// its id without dashes.
const settingsKey = "auto_replies"

func keyOf(phone *uuid.UUID) string {
	if phone == nil {
		return settingsKey
	}
	return settingsKey + "." + strings.ReplaceAll(phone.String(), "-", "")
}

// Stored is the workspace's settings with those of the numbers.
type Stored struct {
	Workspace Settings
	Numbers   map[uuid.UUID]Settings
}

// For is the settings in effect for a number.
func (s Stored) For(phone uuid.UUID) Settings {
	out, ok := s.Numbers[phone]
	if !ok {
		return s.Workspace
	}
	out.AI = s.Workspace.AI
	return out
}

// Load reads the context tenant's settings (the defaults when unset).
func Load(ctx context.Context, q db.Querier) (Stored, error) {
	out := Stored{Workspace: Defaults(), Numbers: map[uuid.UUID]Settings{}}
	rows, err := q.AutoReplySettings(ctx)
	if err != nil {
		return out, err
	}
	for _, r := range rows {
		s := Defaults()
		if err := json.Unmarshal(r.Value, &s); err != nil {
			return out, fmt.Errorf("auto replies: corrupt settings %s: %w", r.Key, err)
		}
		s.compile()
		if r.Key == settingsKey {
			out.Workspace = s
		} else if id, err := uuid.Parse(strings.TrimPrefix(r.Key, settingsKey+".")); err == nil {
			out.Numbers[id] = s
		}
	}
	if out.Workspace.phrases == nil {
		out.Workspace.compile()
	}
	return out, nil
}

func store(ctx context.Context, q db.Querier, phone *uuid.UUID, s Settings, by *uuid.UUID) error {
	if err := s.Validate(); err != nil {
		return err
	}
	b, err := json.Marshal(s)
	if err != nil {
		return err
	}
	return q.UpsertSetting(ctx, db.UpsertSettingParams{Key: keyOf(phone), Value: b, UpdatedBy: by})
}
