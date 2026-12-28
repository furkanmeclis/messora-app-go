-- name: ListCampaignLabels :many
SELECT l.*, (SELECT count(*) FROM campaign_label_links k WHERE k.label_id = l.id)::bigint AS campaigns
FROM campaign_labels l ORDER BY lower(l.group_name) = '' , lower(l.group_name), lower(l.name), l.id;

-- name: GetCampaignLabel :one
SELECT l.*, (SELECT count(*) FROM campaign_label_links k WHERE k.label_id = l.id)::bigint AS campaigns
FROM campaign_labels l WHERE l.id = @id;

-- name: CountCampaignLabels :one
SELECT count(*) FROM campaign_labels;

-- name: FindCampaignLabel :one
-- A label by its name, whatever the case and accents.
SELECT * FROM campaign_labels WHERE fold_text(name) = fold_text(@name::text);

-- name: InsertCampaignLabel :one
-- No row when the name is taken.
INSERT INTO campaign_labels (name, color, group_name, created_by)
VALUES (@name, @color, @group_name, sqlc.narg(created_by))
ON CONFLICT DO NOTHING
RETURNING *;

-- name: UpdateCampaignLabel :one
UPDATE campaign_labels SET name = coalesce(sqlc.narg(name), name), color = coalesce(sqlc.narg(color), color),
    group_name = coalesce(sqlc.narg(group_name), group_name)
WHERE id = @id RETURNING *;

-- name: LockCampaignLabels :many
SELECT * FROM campaign_labels WHERE id = ANY(@ids::uuid[]) ORDER BY id FOR UPDATE;

-- name: MoveCampaignLabelLinks :execrows
INSERT INTO campaign_label_links (campaign_id, label_id, created_at)
SELECT k.campaign_id, @into_id::uuid, k.created_at FROM campaign_label_links k WHERE k.label_id = @label_id
ON CONFLICT DO NOTHING;

-- name: DeleteCampaignLabel :execrows
DELETE FROM campaign_labels WHERE id = @id;

-- name: LabelsOfCampaigns :many
SELECT k.campaign_id, l.id, l.name, l.color, l.group_name
FROM campaign_label_links k JOIN campaign_labels l ON l.id = k.label_id
WHERE k.campaign_id = ANY(@campaign_ids::uuid[])
ORDER BY lower(l.group_name) = '', lower(l.group_name), lower(l.name), l.id;

-- name: ExistingCampaigns :many
SELECT id FROM campaigns WHERE id = ANY(@ids::uuid[]);

-- name: LinkCampaignLabels :execrows
INSERT INTO campaign_label_links (campaign_id, label_id)
SELECT c.id, l.id FROM campaigns c, campaign_labels l
WHERE c.id = ANY(@campaign_ids::uuid[]) AND l.id = ANY(@label_ids::uuid[])
ON CONFLICT DO NOTHING;

-- name: UnlinkCampaignLabels :execrows
DELETE FROM campaign_label_links WHERE campaign_id = ANY(@campaign_ids::uuid[]) AND label_id = ANY(@label_ids::uuid[]);

-- name: KeepCampaignLabels :execrows
-- Takes every label off a campaign but these.
DELETE FROM campaign_label_links WHERE campaign_id = @campaign_id AND NOT (label_id = ANY(@label_ids::uuid[]));

-- name: MostLabelsOnACampaign :one
SELECT coalesce(max(n), 0)::bigint FROM (SELECT count(*) AS n FROM campaign_label_links
    WHERE campaign_id = ANY(@campaign_ids::uuid[]) GROUP BY campaign_id) x;

-- name: CopyCampaignLabels :exec
INSERT INTO campaign_label_links (campaign_id, label_id)
SELECT @to_id, k.label_id FROM campaign_label_links k WHERE k.campaign_id = @from_id
ON CONFLICT DO NOTHING;
