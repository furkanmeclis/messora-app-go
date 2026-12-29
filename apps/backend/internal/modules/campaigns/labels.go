package campaigns

import (
	"context"
	"errors"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
)

// Labels of campaigns (docs/CAMPAIGN_ANALYTICS.md "Labels"). A label can be
// put on a campaign in any status, sent ones included: it never changes the
// campaign itself, not even its updated_at. The optional group is a name on
// the label, so that labels which exclude each other ("with price", "without
// price") can be compared as one question.

// Label limits.
const (
	MaxLabels            = 500
	MaxLabelsPerCampaign = 20
	// MaxLabelCampaigns is how many campaigns one bulk change takes.
	MaxLabelCampaigns = 500
)

// Label is a campaign label; Campaigns is how many campaigns carry it.
type Label struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	Color     string    `json:"color"`
	Group     string    `json:"group"`
	Campaigns int64     `json:"campaigns"`
}

// LabelInput is a new label or the changed parts of one.
type LabelInput struct{ Name, Color, Group *string }

func (in *LabelInput) clean() error {
	trim := func(p *string, field string, least, most int) error {
		if p == nil {
			return nil
		}
		*p = strings.Join(strings.Fields(*p), " ")
		if n := utf8.RuneCountInString(*p); n < least || n > most {
			return apperr.Validation(field, "Too short or too long.")
		}
		return nil
	}
	if err := trim(in.Name, "name", 1, 60); err != nil {
		return err
	}
	return trim(in.Group, "group", 0, 40)
}

// Labels lists the workspace's campaign labels, by group and name.
func (s *Service) Labels(ctx context.Context) ([]Label, error) {
	rows, err := s.q.ListCampaignLabels(ctx)
	out := make([]Label, len(rows))
	for i, l := range rows {
		out[i] = Label{ID: l.ID, Name: l.Name, Color: l.Color, Group: l.GroupName, Campaigns: l.Campaigns}
	}
	return out, err
}

func (s *Service) label(ctx context.Context, q *db.Queries, id uuid.UUID) (Label, error) {
	l, err := q.GetCampaignLabel(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return Label{}, apperr.NotFound("Label not found.")
	}
	return Label{ID: l.ID, Name: l.Name, Color: l.Color, Group: l.GroupName, Campaigns: l.Campaigns}, err
}

// CreateLabel adds a label. A name that only differs in case or accents
// from an existing label's answers with that label.
func (s *Service) CreateLabel(ctx context.Context, in LabelInput) (Label, error) {
	if in.Name == nil {
		return Label{}, apperr.Validation("name", "Name is required.")
	}
	if err := in.clean(); err != nil {
		return Label{}, err
	}
	color, group := "gray", ""
	if in.Color != nil {
		color = *in.Color
	}
	if in.Group != nil {
		group = *in.Group
	}
	var out Label
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		n, err := q.CountCampaignLabels(ctx)
		if err != nil {
			return err
		}
		if n < MaxLabels {
			member, _ := creator(ctx)
			l, err := q.InsertCampaignLabel(ctx, db.InsertCampaignLabelParams{Name: *in.Name, Color: color, GroupName: group, CreatedBy: member})
			if err == nil {
				out = Label{ID: l.ID, Name: l.Name, Color: l.Color, Group: l.GroupName}
				return audit.Record(ctx, q, audit.Entry{Action: "campaign_label.create", EntityType: "campaign_label", EntityID: &l.ID,
					Changes: map[string]any{"name": l.Name, "color": l.Color, "group": l.GroupName}})
			}
			if !errors.Is(err, pgx.ErrNoRows) {
				return err
			}
		}
		l, err := q.FindCampaignLabel(ctx, *in.Name)
		if errors.Is(err, pgx.ErrNoRows) {
			return apperr.Conflict("LABEL_LIMIT", "A workspace has at most 500 campaign labels.")
		}
		if err != nil {
			return err
		}
		out, err = s.label(ctx, q, l.ID)
		return err
	})
	return out, err
}

// UpdateLabel renames, recolours or regroups a label.
func (s *Service) UpdateLabel(ctx context.Context, id uuid.UUID, in LabelInput) (Label, error) {
	if err := in.clean(); err != nil {
		return Label{}, err
	}
	var out Label
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		before, err := s.label(ctx, q, id)
		if err != nil {
			return err
		}
		l, err := q.UpdateCampaignLabel(ctx, db.UpdateCampaignLabelParams{ID: id, Name: in.Name, Color: in.Color, GroupName: in.Group})
		var pg *pgconn.PgError
		if errors.As(err, &pg) && pg.Code == "23505" {
			return apperr.Conflict("LABEL_EXISTS", "Another label already has this name.")
		}
		if err != nil {
			return err
		}
		out = Label{ID: l.ID, Name: l.Name, Color: l.Color, Group: l.GroupName, Campaigns: before.Campaigns}
		if out == before {
			return nil
		}
		changes := map[string]any{}
		for k, v := range map[string][2]string{"name": {before.Name, out.Name}, "color": {before.Color, out.Color}, "group": {before.Group, out.Group}} {
			if v[0] != v[1] {
				changes[k] = v
			}
		}
		return audit.Record(ctx, q, audit.Entry{Action: "campaign_label.update", EntityType: "campaign_label", EntityID: &id, Changes: changes})
	})
	return out, err
}

// MergeLabel moves label id's campaigns to into and deletes it.
func (s *Service) MergeLabel(ctx context.Context, id, into uuid.UUID) (Label, error) {
	if id == into {
		return Label{}, apperr.Validation("into_label_id", "A label cannot be merged with itself.")
	}
	var out Label
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		both, err := q.LockCampaignLabels(ctx, []uuid.UUID{id, into})
		if err != nil {
			return err
		}
		if len(both) != 2 {
			return apperr.NotFound("Label not found.")
		}
		from, to := both[0].Name, both[1].Name
		if both[0].ID != id {
			from, to = to, from
		}
		moved, err := q.MoveCampaignLabelLinks(ctx, db.MoveCampaignLabelLinksParams{IntoID: into, LabelID: id})
		if err != nil {
			return err
		}
		if _, err := q.DeleteCampaignLabel(ctx, id); err != nil {
			return err
		}
		if out, err = s.label(ctx, q, into); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "campaign_label.merge", EntityType: "campaign_label", EntityID: &into,
			Changes: map[string]any{"from": from, "to": to, "merged_label_id": id, "campaigns": moved}})
	})
	return out, err
}

// DeleteLabel takes a label off every campaign and deletes it.
func (s *Service) DeleteLabel(ctx context.Context, id uuid.UUID) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		l, err := s.label(ctx, q, id)
		if err != nil {
			return err
		}
		if _, err := q.DeleteCampaignLabel(ctx, id); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "campaign_label.delete", EntityType: "campaign_label", EntityID: &id,
			Changes: map[string]any{"name": l.Name, "campaigns": l.Campaigns}})
	})
}

func uniqueIDs(ids []uuid.UUID) []uuid.UUID {
	out := make([]uuid.UUID, 0, len(ids))
	for _, id := range ids {
		if !slices.Contains(out, id) {
			out = append(out, id)
		}
	}
	return out
}

// checkLabels refuses labels that do not exist (or are another
// workspace's), and locks them against a merge or deletion.
func checkLabels(ctx context.Context, q *db.Queries, field string, ids []uuid.UUID) error {
	if len(ids) == 0 {
		return nil
	}
	rows, err := q.LockCampaignLabels(ctx, ids)
	if err != nil {
		return err
	}
	if len(rows) != len(ids) {
		return apperr.Validation(field, "Unknown label.")
	}
	return nil
}

// setLabels gives a campaign exactly the labels ids.
func setLabels(ctx context.Context, q *db.Queries, campaign uuid.UUID, ids []uuid.UUID) (changed bool, err error) {
	ids = uniqueIDs(ids)
	if len(ids) > MaxLabelsPerCampaign {
		return false, apperr.Validation("label_ids", "A campaign has at most 20 labels.")
	}
	if err := checkLabels(ctx, q, "label_ids", ids); err != nil {
		return false, err
	}
	gone, err := q.KeepCampaignLabels(ctx, db.KeepCampaignLabelsParams{CampaignID: campaign, LabelIds: ids})
	if err != nil {
		return false, err
	}
	added, err := q.LinkCampaignLabels(ctx, db.LinkCampaignLabelsParams{CampaignIds: []uuid.UUID{campaign}, LabelIds: ids})
	return gone+added > 0, err
}

// SetLabels gives a campaign, whatever its status, exactly these labels.
func (s *Service) SetLabels(ctx context.Context, campaign uuid.UUID, ids []uuid.UUID) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if _, err := q.GetCampaign(ctx, campaign); errors.Is(err, pgx.ErrNoRows) {
			return apperr.NotFound("Campaign not found.")
		} else if err != nil {
			return err
		}
		changed, err := setLabels(ctx, q, campaign, ids)
		if err != nil || !changed {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "campaign.labels_set", EntityType: "campaign", EntityID: &campaign,
			Changes: map[string]any{"label_ids": uniqueIDs(ids)}})
	})
}

// AssignLabels adds and removes labels on many campaigns at once; it
// returns how many labels were put on or taken off.
func (s *Service) AssignLabels(ctx context.Context, campaigns, add, remove []uuid.UUID) (int64, error) {
	campaigns, add, remove = uniqueIDs(campaigns), uniqueIDs(add), uniqueIDs(remove)
	switch {
	case len(campaigns) == 0 || len(campaigns) > MaxLabelCampaigns:
		return 0, apperr.Validation("campaign_ids", "Choose 1 to 500 campaigns.")
	case len(add)+len(remove) == 0:
		return 0, apperr.Validation("add", "Choose a label to add or remove.")
	case slices.ContainsFunc(add, func(id uuid.UUID) bool { return slices.Contains(remove, id) }):
		return 0, apperr.Validation("remove", "A label cannot be added and removed at once.")
	}
	var n int64
	err := s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		found, err := q.ExistingCampaigns(ctx, campaigns)
		if err != nil {
			return err
		}
		if len(found) != len(campaigns) {
			return apperr.Validation("campaign_ids", "Unknown campaign.")
		}
		if err := checkLabels(ctx, q, "add", add); err != nil {
			return err
		}
		off, err := q.UnlinkCampaignLabels(ctx, db.UnlinkCampaignLabelsParams{CampaignIds: campaigns, LabelIds: remove})
		if err != nil {
			return err
		}
		on, err := q.LinkCampaignLabels(ctx, db.LinkCampaignLabelsParams{CampaignIds: campaigns, LabelIds: add})
		if err != nil {
			return err
		}
		most, err := q.MostLabelsOnACampaign(ctx, campaigns)
		if err != nil {
			return err
		}
		if on > 0 && most > MaxLabelsPerCampaign {
			return apperr.Validation("add", "A campaign has at most 20 labels.")
		}
		if n = on + off; n == 0 {
			return nil
		}
		return audit.Record(ctx, q, audit.Entry{Action: "campaign.labels_assign", EntityType: "campaign",
			Changes: map[string]any{"campaigns": campaigns, "added": add, "removed": remove}})
	})
	return n, err
}

// labelsOf returns the labels of campaigns (Campaigns is left out).
func labelsOf(ctx context.Context, q *db.Queries, campaigns []uuid.UUID) (map[uuid.UUID][]Label, error) {
	out := map[uuid.UUID][]Label{}
	if len(campaigns) == 0 {
		return out, nil
	}
	rows, err := q.LabelsOfCampaigns(ctx, campaigns)
	for _, r := range rows {
		out[r.CampaignID] = append(out[r.CampaignID], Label{ID: r.ID, Name: r.Name, Color: r.Color, Group: r.GroupName})
	}
	return out, err
}
