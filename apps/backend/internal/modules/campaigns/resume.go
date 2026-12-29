package campaigns

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/modules/channels"
	"github.com/furkanmeclis/messora-app-go/internal/modules/notify"
	"github.com/furkanmeclis/messora-app-go/internal/platform/outbox"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// TypeResumeReconnected is the task that continues the campaigns of an
// account that was connected again (ResumeAfterReconnect).
const TypeResumeReconnected = "campaign:resume_reconnected"

// PauseReasonTemplateUnavailable means the account was connected again, but
// the campaign's template is missing or not approved there.
const PauseReasonTemplateUnavailable = "template_unavailable"

// EndReasonDisconnected is the end_reason of a campaign whose offer ran out
// while its account was disconnected. Its status is cancelled, which every
// client knows: the people it did not reach are cancelled recipients.
const EndReasonDisconnected = "ended_while_disconnected"

// EndReasonOffer is the end_reason when the offer ran out only after the
// reconnect, before the campaign could go on (it waited for quiet hours).
const EndReasonOffer = "offer_ended"

// AccountReleased follows a reconnect in its transaction. The campaigns go
// on in a task of their own: each in its own transaction, without holding
// the account's row.
func (s *Service) AccountReleased(ctx context.Context, tx pgx.Tx, acc db.WhatsappAccount) error {
	if acc.Status != "active" {
		return nil // switched off: they stay paused
	}
	_, err := outbox.Write(ctx, tx, outbox.TaskTopic(TypeResumeReconnected), map[string]string{"account_id": acc.ID.String()}, 0)
	return err
}

// ResumeAfterReconnect continues the campaigns the account's disconnect
// paused: they send to the people who are left. Pauses made by people stay,
// a campaign whose offer ended meanwhile ends, and quiet hours are waited
// for. Running it again changes nothing.
func (s *Service) ResumeAfterReconnect(ctx context.Context, accountID uuid.UUID) error {
	_, err := s.resumeReconnected(ctx, &accountID)
	return err
}

// resumeReconnected is ResumeAfterReconnect for one account, or (nil) for
// every account. StartDue calls it each minute: a dispatcher tick that read
// "disconnected" may store its pause just after the reconnect, when the
// task has run already, and a number may have moved to a connected account.
func (s *Service) resumeReconnected(ctx context.Context, accountID *uuid.UUID) (int, error) {
	ids, err := s.q.DisconnectPausesToResume(ctx, accountID)
	if err != nil {
		return 0, err
	}
	n := 0
	var errs []error
	for _, id := range ids {
		done, err := s.continueReconnected(ctx, id, false)
		if err != nil {
			// The others go on; this one is tried again in a minute.
			errs = append(errs, fmt.Errorf("campaign %s: %w", id, err))
			continue
		}
		if done {
			n++
		}
	}
	return n, errors.Join(errs...)
}

// continueReconnected decides about one campaign that a disconnect paused,
// when its number's account is connected. due means its resume time (set by
// a person, or the end of quiet hours) has come; otherwise a campaign with
// such a time is left alone. The campaign's row is locked and the account's
// is not: a disconnect locks them in the other order. If the account goes
// away just now, the first dispatch pauses the campaign again.
func (s *Service) continueReconnected(ctx context.Context, id uuid.UUID, due bool) (done bool, err error) {
	paused, err := s.q.GetCampaign(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	k, err := s.askCategory(ctx, paused)
	if err != nil {
		return false, err
	}
	err = s.tx(ctx, func(tx pgx.Tx, q *db.Queries) error {
		c, err := q.LockCampaign(ctx, id)
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		if c.Status != "paused" || c.PausedReason == nil || *c.PausedReason != PauseReasonDisconnected || (c.ResumeAt != nil && !due) {
			return nil // resumed already, or a person decided otherwise
		}
		acc, err := senderAccount(ctx, q, c)
		if err != nil {
			return err
		}
		if acc == nil || acc.Status != "active" {
			if due {
				// From now on it waits for the reconnect.
				_, err = q.SetCampaignResumeAt(ctx, db.SetCampaignResumeAtParams{ID: id})
			}
			return err
		}
		done = true
		if at, err := endedAt(ctx, q, c); err != nil {
			return err
		} else if at != nil {
			sending, err := q.CampaignSending(ctx, &id)
			if err != nil {
				return err
			}
			if sending {
				done = false // it ends once the fate of these is known
				return nil
			}
			reason := EndReasonOffer
			if acc.ReconnectedAt != nil && !at.After(*acc.ReconnectedAt) {
				reason = EndReasonDisconnected
			}
			return s.endReconnected(ctx, tx, q, c, *at, reason)
		}
		if trip, err := restrictedMeanwhile(ctx, q, c, acc.ID); err != nil {
			return err
		} else if trip != nil {
			return s.repauseReconnected(ctx, tx, q, c, PauseReasonSpam, trip)
		}
		if reason, err := s.gate(ctx, q, c); reason != "" {
			return s.repauseReconnected(ctx, tx, q, c, reason, nil)
		} else if err != nil {
			return err
		}
		if _, err := s.checkTemplate(ctx, q, c); err != nil {
			if _, ok := apperr.As(err); !ok {
				return err
			}
			if syncPending(*acc) {
				done = false // the account's templates are still being read
				return nil
			}
			return s.repauseReconnected(ctx, tx, q, c, PauseReasonTemplateUnavailable, nil)
		}
		if _, goes, _, _, err := s.decideResume(ctx, tx, q, c, k, ResumeOptions{due: true}, quote{}, quote{}); err != nil || !goes {
			done = false // paused for its category, or Meta is asked again in a minute
			return err
		}
		if s.quiet != nil {
			if until, quiet := s.quiet(ctx); quiet {
				_, err := s.resumeLater(ctx, tx, q, id, until, nil, nil)
				return err
			}
		}
		left, err := q.CountUnsentRecipients(ctx, id)
		if err != nil {
			return err
		}
		c, err = s.goOn(ctx, tx, q, c, map[string]any{"after": PauseReasonDisconnected}, nil)
		if err != nil || left == 0 {
			return err // nobody left: it completes at the next tick
		}
		return tellReconnected(ctx, tx, c, notify.CampaignResumed, map[string]string{"remaining": strconv.FormatInt(left, 10)})
	})
	return done && err == nil, err
}

// endedAt is when the campaign could no longer be sent: its offer, or the
// limited-time offer in its parameters, has ended. nil while it can.
func endedAt(ctx context.Context, q *db.Queries, c db.Campaign) (*time.Time, error) {
	o, err := campaignOffer(ctx, q, c)
	if err != nil {
		return nil, err
	}
	now := time.Now()
	if o != nil {
		if offerEnded(*o, now) {
			return &o.EndsAt, nil
		}
		return nil, nil // the offer's end counts, not the one in the parameters
	}
	var p Params
	if json.Unmarshal(c.TemplateParams, &p) == nil && p.ExpirationTimeMS != nil {
		if at := time.UnixMilli(*p.ExpirationTimeMS); !at.After(now) {
			return &at, nil
		}
	}
	return nil, nil
}

// syncPending reports whether the sync that follows connecting acc may still
// bring its templates.
func syncPending(acc db.WhatsappAccount) bool {
	since := acc.CreatedAt
	if acc.ReconnectedAt != nil && acc.ReconnectedAt.After(since) {
		since = *acc.ReconnectedAt
	}
	return time.Since(since) < channels.ReconnectGrace && (acc.LastSyncedAt == nil || acc.LastSyncedAt.Before(since))
}

// restrictedMeanwhile is what campaign protection says about a restriction
// of the account that arrived while the disconnect had c paused: Protect
// only looks at campaigns that send. nil when nothing arrived or the
// workspace turned the rule off.
func restrictedMeanwhile(ctx context.Context, q *db.Queries, c db.Campaign, account uuid.UUID) (*Trip, error) {
	if c.PausedAt == nil {
		return nil, nil
	}
	kinds := make([]string, 0, len(accountRestrictions))
	for e := range accountRestrictions {
		kinds = append(kinds, accountUpdateKind+strings.ToLower(e))
	}
	kind, err := q.LastAccountEvent(ctx, db.LastAccountEventParams{AccountID: account, Kinds: kinds, Since: *c.PausedAt})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	st, err := CachedAnalyticsSettings(ctx, q)
	if err != nil {
		return nil, err
	}
	return Evaluate(st, Signals{AccountRestriction: strings.ToUpper(strings.TrimPrefix(kind, accountUpdateKind))}), nil
}

// accountUpdateKind starts the kind of a stored account_update event.
const accountUpdateKind = "account_update."

// endReconnected ends a campaign that ran out of time before it could go on.
// Everyone who was left is a cancelled recipient (the not-sent list).
func (s *Service) endReconnected(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Campaign, at time.Time, reason string) error {
	left, err := q.CountUnsentRecipients(ctx, c.ID)
	if err != nil {
		return err
	}
	if left == 0 && c.TotalRecipients > 0 {
		_, err := s.transition(ctx, q, tx, c.ID, "completed", []string{"paused"}, "completed", nil, nil, nil)
		return err
	}
	if _, err := q.CancelPendingRecipients(ctx, c.ID); err != nil {
		return err
	}
	if _, err := q.CancelUnsentMessages(ctx, &c.ID); err != nil {
		return err
	}
	if err := q.SetCampaignEndReason(ctx, db.SetCampaignEndReasonParams{ID: c.ID, EndReason: &reason}); err != nil {
		return err
	}
	c, err = s.transition(ctx, q, tx, c.ID, "cancelled", []string{"paused"}, "cancelled",
		map[string]any{"reason": reason, "ended_at": at.UTC(), "not_sent": left}, nil, nil)
	if err != nil {
		return err
	}
	words := wordsOfferEnded
	if reason == EndReasonDisconnected {
		words = wordsOfferEndedDisconnected
	}
	params := map[string]string{}
	for lang, w := range words {
		if left > 0 {
			w += " " + fmt.Sprintf(wordsNotReached[lang], left)
		}
		params["reason."+lang] = w
	}
	return tellReconnected(ctx, tx, c, notify.CampaignNotResumed, params)
}

// Why a campaign did not go on after the reconnect ({reason} of
// campaign.not_resumed).
var (
	wordsOfferEnded = map[string]string{
		"tr": "Teklifin süresi doldu.",
		"en": "Its offer has ended.",
		"de": "Das Angebot ist abgelaufen.",
		"es": "Su oferta ha terminado.",
		"fr": "Son offre a expiré.",
		"it": "La sua offerta è scaduta.",
	}
	wordsOfferEndedDisconnected = map[string]string{
		"tr": "Bağlantı kesikken teklifin süresi doldu.",
		"en": "Its offer ended while WhatsApp was disconnected.",
		"de": "Das Angebot ist abgelaufen, während WhatsApp getrennt war.",
		"es": "Su oferta terminó mientras WhatsApp estaba desconectado.",
		"fr": "Son offre a expiré pendant que WhatsApp était déconnecté.",
		"it": "La sua offerta è scaduta mentre WhatsApp era scollegato.",
	}
	wordsNotReached = map[string]string{
		"tr": "%d kişiye gönderilmedi.",
		"en": "%d people did not get it.",
		"de": "Nicht erreichte Personen: %d.",
		"es": "Personas que no la recibieron: %d.",
		"fr": "Personnes non atteintes : %d.",
		"it": "Persone non raggiunte: %d.",
	}
	wordsPlan = map[string]string{
		"tr": "Çalışma alanının aboneliği mesaj göndermeye izin vermiyor.",
		"en": "The workspace's subscription does not allow sending.",
		"de": "Das Abonnement des Workspace erlaubt keinen Versand.",
		"es": "La suscripción del espacio de trabajo no permite enviar.",
		"fr": "L’abonnement de l’espace de travail ne permet pas l’envoi.",
		"it": "L’abbonamento dello spazio di lavoro non consente l’invio.",
	}
	wordsSpam = map[string]string{
		"tr": "Meta bu WhatsApp hesabını kısıtladı; kampanya koruması kampanyayı durdurdu.",
		"en": "Meta restricted this WhatsApp account, so campaign protection stopped it.",
		"de": "Meta hat dieses WhatsApp-Konto eingeschränkt, daher hat der Kampagnenschutz sie gestoppt.",
		"es": "Meta ha restringido esta cuenta de WhatsApp y la protección de campañas la ha detenido.",
		"fr": "Meta a restreint ce compte WhatsApp, la protection des campagnes l’a donc arrêtée.",
		"it": "Meta ha limitato questo account WhatsApp, quindi la protezione delle campagne l’ha interrotta.", //nolint:misspell // Italian "limitato"
	}
	wordsTemplate = map[string]string{
		"tr": "Şablonu bu WhatsApp hesabında yok ya da onaylı değil.",
		"en": "Its template is missing on this WhatsApp account or not approved.",
		"de": "Ihre Vorlage fehlt in diesem WhatsApp-Konto oder ist nicht genehmigt.",
		"es": "Su plantilla no existe en esta cuenta de WhatsApp o no está aprobada.",
		"fr": "Son modèle est absent de ce compte WhatsApp ou n’est pas approuvé.",
		"it": "Il suo modello manca in questo account WhatsApp o non è approvato.",
	}
)

// repauseReconnected keeps a campaign paused, now for what stops it after
// the reconnect.
func (s *Service) repauseReconnected(ctx context.Context, tx pgx.Tx, q *db.Queries, c db.Campaign, reason string, trip *Trip) error {
	detail := map[string]any{"reason": reason, "after": PauseReasonDisconnected}
	if trip != nil {
		detail["rule"] = trip.Rule
		maps.Copy(detail, trip.Detail)
	}
	c, err := s.transition(ctx, q, tx, c.ID, "paused", []string{"paused"}, "paused", detail, nil, nil)
	if err != nil {
		return err
	}
	words := wordsPlan
	switch reason {
	case PauseReasonSpam:
		words = wordsSpam
	case PauseReasonTemplateUnavailable:
		words = wordsTemplate
	}
	return tellReconnected(ctx, tx, c, notify.CampaignNotResumed, notify.InLanguages(map[string]string{}, "reason", words))
}

// tellReconnected tells the people who manage campaigns what became of c
// after the reconnect.
func tellReconnected(ctx context.Context, tx pgx.Tx, c db.Campaign, kind notify.Kind, params map[string]string) error {
	params["campaign"] = c.Name
	return notify.Send(ctx, tx, notify.Event{Kind: kind, Permission: "campaigns.start", Link: "/campaigns/" + c.ID.String(),
		Key:  string(kind) + ":" + c.ID.String() + ":" + strconv.FormatInt(c.UpdatedAt.UnixNano(), 36),
		Data: map[string]string{"campaign_id": c.ID.String()}, Params: params})
}

// resumeLater keeps a paused campaign waiting until at.
func (s *Service) resumeLater(ctx context.Context, tx pgx.Tx, q *db.Queries, id uuid.UUID, at time.Time, changes map[string]any, actor *uuid.UUID) (db.Campaign, error) {
	c, err := q.SetCampaignResumeAt(ctx, db.SetCampaignResumeAtParams{ID: id, ResumeAt: &at})
	if err != nil {
		return c, err
	}
	detail := map[string]any{"at": at.UTC(), "changes": changes}
	dj, _ := json.Marshal(detail)
	if err := q.InsertCampaignEvent(ctx, db.InsertCampaignEventParams{CampaignID: id, Kind: "resume_scheduled", Detail: dj, ActorID: actor}); err != nil {
		return c, err
	}
	if err := audit.Record(ctx, q, audit.Entry{Action: "campaign.resume_scheduled", EntityType: "campaign", EntityID: &id, Changes: detail}); err != nil {
		return c, err
	}
	return c, s.publish(ctx, tx, q, c)
}
