package channels

import (
	"context"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
)

// newsKind is what people are told about a template.
type newsKind int

const (
	newsApproved newsKind = iota
	newsRejected
	newsPaused
	newsDisabled
	newsQuality
	newsCategory
	newsCategoryAnnounced
)

var newsKinds = map[newsKind]notify.Kind{newsApproved: notify.TemplateApproved, newsRejected: notify.TemplateRejected,
	newsPaused: notify.TemplatePaused, newsDisabled: notify.TemplateDisabled, newsQuality: notify.TemplateQualityDropped,
	newsCategory: notify.TemplateCategoryChanged, newsCategoryAnnounced: notify.TemplateCategoryChanged}

type templateNews struct {
	kind          newsKind
	before, after db.MessageTemplate
}

// maxSingleNews is how many changes of one kind found at once are told one
// by one; more become one notification.
const maxSingleNews = 3

// tellTemplateNews notifies the members who submitted the templates, the
// owners and the admins.
func tellTemplateNews(ctx context.Context, tx pgx.Tx, news []templateNews) error {
	byKind := map[newsKind][]templateNews{}
	for _, n := range news {
		byKind[n.kind] = append(byKind[n.kind], n)
	}
	for kind := newsApproved; kind <= newsCategoryAnnounced; kind++ {
		list := byKind[kind]
		if len(list) > maxSingleNews {
			if err := sendNews(ctx, tx, manyNews(kind, list), submitters(list)); err != nil {
				return err
			}
			continue
		}
		for _, n := range list {
			if err := sendNews(ctx, tx, oneNews(n), submitters([]templateNews{n})); err != nil {
				return err
			}
		}
	}
	return nil
}

// sendNews sends e to users and to everybody who manages templates; the
// shared key keeps it to one per person.
func sendNews(ctx context.Context, tx pgx.Tx, e notify.Event, users []uuid.UUID) error {
	e.Key = "template:" + uuid.NewString()
	e.Permission = "templates.manage"
	if err := notify.Send(ctx, tx, e); err != nil || len(users) == 0 {
		return err
	}
	e.Permission, e.Users = "", users
	return notify.Send(ctx, tx, e)
}

func submitters(list []templateNews) []uuid.UUID {
	var out []uuid.UUID
	for _, n := range list {
		if by := n.after.SubmittedBy; by != nil && !slices.Contains(out, *by) {
			out = append(out, *by)
		}
	}
	return out
}

func templateLabel(t db.MessageTemplate) string { return t.Name + " (" + t.Language + ")" }

func oneNews(n templateNews) notify.Event {
	params := map[string]string{"template": templateLabel(n.after)}
	notify.InLanguages(params, "detail", newsDetail(n))
	addHeadline(params, n.kind)
	return notify.Event{Kind: newsKinds[n.kind], Params: params, Link: "/templates/" + n.after.ID.String(),
		Data: map[string]string{"template_id": n.after.ID.String()}}
}

func manyNews(kind newsKind, list []templateNews) notify.Event {
	names := make([]string, 0, 5)
	for _, n := range list[:min(len(list), 5)] {
		names = append(names, templateLabel(n.after))
	}
	detail := strings.Join(names, ", ")
	if len(list) > len(names) {
		detail += " …"
	}
	params := map[string]string{"detail": detail}
	notify.InLanguages(params, "template", fillWords(templateCount, "n", strconv.Itoa(len(list))))
	addHeadline(params, kind)
	return notify.Event{Kind: newsKinds[kind], Params: params, Link: "/templates"}
}

func addHeadline(params map[string]string, kind newsKind) {
	switch kind {
	case newsCategory:
		notify.InLanguages(params, "headline", categoryChanged)
	case newsCategoryAnnounced:
		notify.InLanguages(params, "headline", categoryWillChange)
	}
}

// words are a text by language code; {x} is filled in by fillWords.
type words map[string]string

func fillWords(w words, name, value string) words {
	out := make(words, len(w))
	for lang, text := range w {
		out[lang] = strings.ReplaceAll(text, "{"+name+"}", value)
	}
	return out
}

func newsDetail(n templateNews) words {
	t := n.after
	switch n.kind {
	case newsApproved:
		if n.before.Status == templatePaused || n.before.Status == templateDisabled {
			return backInUse
		}
		return readyToSend
	case newsRejected:
		out, ok := rejections[t.RejectedReason]
		if !ok {
			out = rejectedOther
		}
		if t.RejectionDetail != "" { // Meta's own words, in the language it wrote them
			out = appendWords(out, " "+t.RejectionDetail)
		}
		return out
	case newsPaused:
		if out, ok := pauses[t.StatusTitle]; ok {
			return out
		}
		return pausedOther
	case newsDisabled:
		return disabledWords
	case newsQuality:
		if strings.EqualFold(t.QualityScore, "RED") {
			return qualityLow
		}
		return qualityMedium
	case newsCategory:
		return categoryDetail(categoryMoved, t.PreviousCategory, t.Category, nil)
	case newsCategoryAnnounced:
		if t.AnnouncedCategoryAt == nil {
			return categoryDetail(categoryMoves, t.Category, t.AnnouncedCategory, nil)
		}
		return categoryDetail(categoryMovesAt, t.Category, t.AnnouncedCategory, t.AnnouncedCategoryAt)
	}
	return nil
}

func appendWords(w words, text string) words {
	out := make(words, len(w))
	for lang, s := range w {
		out[lang] = s + text
	}
	return out
}

// categoryDetail says from what to what, when, and what it costs.
func categoryDetail(text words, from, to string, at *time.Time) words {
	out := make(words, len(text))
	for lang, s := range text {
		r := strings.NewReplacer("{from}", categoryName(from, lang), "{to}", categoryName(to, lang), "{date}", newsDate(at, lang))
		out[lang] = r.Replace(s)
		if to == "MARKETING" {
			out[lang] += " " + marketingPrice[lang]
		}
	}
	return out
}

func categoryName(category, lang string) string {
	if n, ok := categoryNames[category]; ok {
		return n[lang]
	}
	return category
}

// newsDate is a day as lang writes it, in UTC (Meta's own clock).
func newsDate(at *time.Time, lang string) string {
	if at == nil {
		return ""
	}
	switch d := at.UTC(); lang {
	case "tr", "de":
		return d.Format("02.01.2006 15:04") + " UTC"
	case "en":
		return d.Format("2 Jan 2006, 15:04") + " UTC"
	default:
		return fmt.Sprintf("%s UTC", d.Format("02/01/2006 15:04"))
	}
}
