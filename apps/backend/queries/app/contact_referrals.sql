-- Click-to-WhatsApp ad data on contacts (docs/WHATSAPP.md).

-- name: InsertContactReferral :exec
-- One row per inbound ad message; a retry of the same message adds nothing.
INSERT INTO contact_referrals (contact_id, message_id, source_type, source_id, source_url, headline, body, media_type,
                               image_url, video_url, thumbnail_url, ctwa_clid, welcome_text)
VALUES (@contact_id, @message_id, @source_type, @source_id, @source_url, @headline, @body, @media_type,
        @image_url, @video_url, @thumbnail_url, @ctwa_clid, @welcome_text)
ON CONFLICT (message_id) WHERE message_id IS NOT NULL DO NOTHING;

-- name: ListContactReferrals :many
SELECT * FROM contact_referrals WHERE contact_id = @contact_id ORDER BY created_at DESC, id DESC LIMIT 50;

-- name: ContactCameFromAd :one
SELECT EXISTS (SELECT 1 FROM contact_referrals WHERE contact_id = @contact_id);

-- name: ContactAdSourceID :one
-- The ad the contact came from most recently ('' when none).
SELECT coalesce((SELECT source_id FROM contact_referrals WHERE contact_id = @contact_id
                 ORDER BY created_at DESC, id DESC LIMIT 1), '')::text;
